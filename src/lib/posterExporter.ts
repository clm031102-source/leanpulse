import { withinTarget, type DayMark } from '@/lib/dayMarks';
import type { UserProfile } from '@/types/health';
import { polar } from '@/components/today/dialGeometry';

export type PosterTheme = 'aubergine' | 'scallion' | 'yolk';

export interface PosterData {
  today: string;
  days: DayMark[];
  streak: number;
  /** How far they have come, in their own unit. Null when it did not go the way they want */
  move: { heavier: boolean; amount: number; progress: number } | null;
  unit: string;
  avgKcal: number;
  avgProtein: number;
  workouts: number;
  weightNow: string;
}

export interface PosterOptions {
  locale: 'zh' | 'en';
  theme: PosterTheme;
  showWeight: boolean;
}

/** The change in weight since the start, as long as it goes the way they want */
export function posterMove(
  profile: Pick<UserProfile, 'startWeightKg' | 'targetWeightKg'>,
  nowKg: number,
): { heavier: boolean; kg: number; progress: number } | null {
  const wanted = profile.targetWeightKg - profile.startWeightKg;
  const change = nowKg - profile.startWeightKg;
  if (wanted * change <= 0) return null;
  return { heavier: wanted > 0, kg: Math.abs(change), progress: change / wanted };
}

/** What stands along the foot. A poster is no place for a zero */
export function posterFacts(
  data: Pick<PosterData, 'streak' | 'avgKcal' | 'avgProtein' | 'workouts' | 'weightNow' | 'unit'>,
  showWeight: boolean,
  say: (zh: string, en: string) => string,
): [value: string, label: string][] {
  const facts: [number, string, string][] = [
    [data.streak, String(data.streak), say('天连续记录', 'days in a row')],
    [data.avgKcal, data.avgKcal.toLocaleString('en-US'), say('千卡，平均每天', 'kcal a day')],
    [data.avgProtein, String(data.avgProtein), say('克蛋白质，每天', 'g protein a day')],
    showWeight
      ? [1, data.weightNow, say(`${data.unit}，现在`, `${data.unit} now`)]
      : [data.workouts, String(data.workouts), say('次运动，近 7 天', 'workouts this week')],
  ];
  return facts.filter(([amount]) => amount > 0).map(([, value, label]) => [value, label]);
}

const W = 1080;
const H = 1440;

const THEMES: Record<PosterTheme, { bg: string; ink: string; sub: string; disc: string; pale: string; over: string }> = {
  aubergine: { bg: '#1f1120', ink: '#f7eff2', sub: '#cdbbc9', disc: '#ffb81f', pale: 'rgba(255,184,31,0.24)', over: '#f0842b' },
  scallion: { bg: '#eff3e6', ink: '#2a1526', sub: '#5d4759', disc: '#ffb81f', pale: 'rgba(255,184,31,0.32)', over: '#ee7f2a' },
  yolk: { bg: '#ffb81f', ink: '#2a1526', sub: '#5a3514', disc: '#2a1526', pale: 'rgba(42,21,38,0.16)', over: '#c9353a' },
};

const SANS = '"Lean Figures", "PingFang SC", "HarmonyOS Sans SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';
const DISPLAY = '"Lean Display", "Lean Figures", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif';

/** Same mark as MiniDial, on canvas */
function drawDay(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, d: DayMark, t: (typeof THEMES)[PosterTheme]) {
  const k = size / 48;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(k, k);
  if (d.meals.length === 0) {
    ctx.fillStyle = t.pale;
    ctx.beginPath();
    ctx.arc(24, 24, 3.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }
  const R = 9.5;
  const f = Math.min(1, d.kcal / Math.max(1, d.target));
  ctx.fillStyle = t.pale;
  ctx.beginPath();
  ctx.arc(24, 24, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(24, 24, R, 0, Math.PI * 2);
  ctx.clip();
  ctx.fillStyle = withinTarget(d) ? t.disc : t.over;
  ctx.fillRect(24 - R, 24 + R - 2 * R * f, 2 * R, 2 * R);
  ctx.restore();
  ctx.strokeStyle = t.ink;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  for (const m of d.meals) {
    const a = polar(24, 13.5, m.minutes);
    const b = polar(24, 13.5 + 1.6 + 7.6 * Math.min(1, m.calories / 750), m.minutes);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderPoster(data: PosterData, options: PosterOptions): Promise<string | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const t = THEMES[options.theme];
  const say = (zh: string, en: string) => (options.locale === 'en' ? en : zh);

  if (document.fonts) {
    // Canvas does not wait for web fonts by itself
    await Promise.all([
      document.fonts.load(`600 80px ${DISPLAY}`, '轻律天轻了重了每天一颗蛋黄'),
      document.fonts.load(`900 80px ${SANS}`, '0123456789'),
      document.fonts.load(`400 80px ${SANS}`, '0123456789'),
    ]).catch(() => undefined);
  }

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  const M = 76;

  // Headline
  const logged = data.days.filter((d) => d.meals.length > 0).length;
  ctx.fillStyle = t.ink;
  ctx.textBaseline = 'alphabetic';
  const big = 250;
  ctx.font = `900 ${big}px ${SANS}`;
  const num = String(logged);
  ctx.fillText(num, M - 12, 292);
  const numW = ctx.measureText(num).width;
  ctx.font = `400 104px ${DISPLAY}`;
  ctx.fillText(say('天', 'days'), M + numW + 14, 292);

  // Second number, set as light as the progress made
  if (data.move && data.move.amount >= 0.1) {
    const far = Math.min(1, Math.max(0.12, data.move.progress));
    const wght = Math.round((data.move.heavier ? 220 + 680 * far : 900 - 680 * far) / 50) * 50;
    ctx.textAlign = 'right';
    ctx.font = `400 46px ${DISPLAY}`;
    ctx.fillStyle = t.sub;
    ctx.fillText(data.move.heavier ? say('重了', 'heavier by') : say('轻了', 'lighter by'), W - M, 160);
    ctx.fillStyle = t.ink;
    ctx.font = `${wght} 118px ${SANS}`;
    const unitGap = 74;
    ctx.fillText(data.move.amount.toFixed(1), W - M - unitGap, 292);
    ctx.font = `500 38px ${SANS}`;
    ctx.fillText(data.unit, W - M, 292);
    ctx.textAlign = 'left';
  }

  // The days
  const show = data.days;
  const top = 352;
  const areaH = 850;
  const areaW = W - 2 * M + 24;
  // Pick the grid that makes each day as large as the sheet allows
  let cols = 1;
  let cell = 0;
  for (let c = 4; c <= 16; c++) {
    const size = Math.min(areaW / c, areaH / Math.ceil(show.length / c), 190);
    if (size > cell + 0.5) {
      cell = size;
      cols = c;
    }
  }
  const rows = Math.ceil(show.length / cols);
  const left = M - 12 + (areaW - cell * cols) / 2;
  const y0 = top + (areaH - cell * rows) / 2;
  show.forEach((d, i) => drawDay(ctx, left + (i % cols) * cell, y0 + Math.floor(i / cols) * cell, cell, d, t));

  // Footer
  const fy = 1296;
  const facts = posterFacts(data, options.showWeight, say);
  const step = (W - 2 * M) / 4;
  facts.forEach(([v, k], i) => {
    ctx.fillStyle = t.ink;
    ctx.font = `700 52px ${SANS}`;
    ctx.fillText(v, M + step * i, fy);
    ctx.fillStyle = t.sub;
    ctx.font = `400 25px ${SANS}`;
    ctx.fillText(k, M + step * i, fy + 40);
  });
  ctx.fillStyle = t.ink;
  ctx.font = `400 40px ${DISPLAY}`;
  ctx.fillText(say('轻律', 'LeanPulse'), M, H - 48);
  const brandW = ctx.measureText(say('轻律', 'LeanPulse')).width;
  ctx.fillStyle = t.sub;
  ctx.font = `400 22px ${SANS}`;
  ctx.fillText(say('每颗蛋黄是一天，每根光芒是一餐', 'One yolk a day, one ray a meal'), M + brandW + 18, H - 52);
  ctx.textAlign = 'right';
  ctx.fillText(data.today.replace(/-/g, '.'), W - M, H - 52);

  return canvas.toDataURL('image/png');
}

export function posterFile(dataUrl: string): Blob {
  const bytes = Uint8Array.from(atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: 'image/png' });
}
