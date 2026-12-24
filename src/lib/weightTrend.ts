/**
 * Lag-free weight trend.
 *
 * The previous trend was an EMA (alpha 0.1/day). An EMA of a falling series always
 * sits above it: at 0.5 kg/week it reads ~0.6 kg too heavy, every single day. That
 * pushed goal dates out and labelled ordinary readings as "water noise".
 *
 * This is a local-linear-trend filter: it tracks level AND slope, so a steady loss
 * leaves no lag. Readings far from the forecast (a salty dinner, bad sleep) get less
 * weight, and a backward pass then settles past days using what came after them.
 */
export interface TrendInput {
  /** Days since the first reading, strictly increasing */
  day: number;
  kg: number;
}

export interface TrendPoint {
  trendKg: number;
  /** Current slope in kg per week */
  weeklyRateKg: number;
  /** ± uncertainty of the trend, one standard deviation */
  sdKg: number;
}

// Tuned on 150 simulated journeys, checked on 300 others (see weightTrend.test.ts)
const READING_VAR = 0.2;
const LEVEL_VAR_PER_DAY = 0.002;
const SLOPE_VAR_PER_DAY = 0.00004;
const START_SLOPE_VAR = 0.006;
const OUTLIER_SD = 1.5;

interface FilterState {
  x: number;
  v: number;
  p00: number;
  p01: number;
  p11: number;
}

export function fitWeightTrend(readings: TrendInput[]): TrendPoint[] {
  if (readings.length === 0) return [];

  const filtered: FilterState[] = [
    { x: readings[0].kg, v: 0, p00: READING_VAR, p01: 0, p11: START_SLOPE_VAR },
  ];
  const predicted: FilterState[] = [filtered[0]];

  for (let i = 1; i < readings.length; i++) {
    const dt = Math.max(1, readings[i].day - readings[i - 1].day);
    const s = filtered[i - 1];
    const px = s.x + s.v * dt;
    const pv = s.v;
    const a = s.p00 + 2 * dt * s.p01 + dt * dt * s.p11 + LEVEL_VAR_PER_DAY * dt + (SLOPE_VAR_PER_DAY * dt ** 3) / 3;
    const b = s.p01 + dt * s.p11 + (SLOPE_VAR_PER_DAY * dt * dt) / 2;
    const c = s.p11 + SLOPE_VAR_PER_DAY * dt;
    predicted.push({ x: px, v: pv, p00: a, p01: b, p11: c });

    const surprise = readings[i].kg - px;
    const z = Math.abs(surprise) / Math.sqrt(a + READING_VAR);
    const readingVar = z > OUTLIER_SD ? READING_VAR * (z / OUTLIER_SD) ** 2 : READING_VAR;
    const total = a + readingVar;
    const k0 = a / total;
    const k1 = b / total;
    filtered.push({
      x: px + k0 * surprise,
      v: pv + k1 * surprise,
      p00: a * (1 - k0),
      p01: b * (1 - k0),
      p11: c - k1 * b,
    });
  }

  // Backward pass (Rauch–Tung–Striebel): past days are refined by later readings,
  // today's value is unchanged by it.
  const smoothed: FilterState[] = [...filtered];
  for (let i = readings.length - 2; i >= 0; i--) {
    const f = filtered[i];
    const p = predicted[i + 1];
    const n = smoothed[i + 1];
    const dt = Math.max(1, readings[i + 1].day - readings[i].day);
    const det = p.p00 * p.p11 - p.p01 * p.p01;
    if (det <= 1e-12) continue;
    const c00 = f.p00 + dt * f.p01;
    const c10 = f.p01 + dt * f.p11;
    const g00 = (c00 * p.p11 - f.p01 * p.p01) / det;
    const g01 = (f.p01 * p.p00 - c00 * p.p01) / det;
    const g10 = (c10 * p.p11 - f.p11 * p.p01) / det;
    const g11 = (f.p11 * p.p00 - c10 * p.p01) / det;
    const dx = n.x - p.x;
    const dv = n.v - p.v;
    const d00 = n.p00 - p.p00;
    const d01 = n.p01 - p.p01;
    const d11 = n.p11 - p.p11;
    smoothed[i] = {
      x: f.x + g00 * dx + g01 * dv,
      v: f.v + g10 * dx + g11 * dv,
      p00: f.p00 + g00 * (g00 * d00 + g01 * d01) + g01 * (g00 * d01 + g01 * d11),
      p01: f.p01 + g00 * (g10 * d00 + g11 * d01) + g01 * (g10 * d01 + g11 * d11),
      p11: f.p11 + g10 * (g10 * d00 + g11 * d01) + g11 * (g10 * d01 + g11 * d11),
    };
  }

  return smoothed.map((s) => ({
    trendKg: s.x,
    weeklyRateKg: s.v * 7,
    sdKg: Math.sqrt(Math.max(0, s.p00)),
  }));
}
