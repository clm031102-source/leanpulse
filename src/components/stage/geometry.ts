/** Everything on the stage is measured in these units; it is as wide as 600 of them */
export const STAGE = 600;
export const C = STAGE / 2;
export const R_YOLK = 112;
export const R_PROTEIN = 135;
export const R_WHITE = 158;
export const R_WATER = 185;
export const R_MOVE = 200;
export const R_RING = 214;
export const R_BAR = 227;
export const BAR_MAX = 60;
export const BAR_W = 25;

/** Harmonics of the uneven edge of a fried egg, cosine and sine parts, k = 1..6 */
export const WHITE_REST: [number, number][] = [[0, 0], [3.4, -2.2], [-3.6, 2.6], [1.2, 1.6], [-0.8, 0.5], [0, 0]];

/** 24-hour dial: noon at the top, midnight at the bottom, clockwise like a clock */
export function minuteToAngle(minutes: number): number {
  return (minutes / 1440) * 360 + 180;
}

export function angleToMinute(deg: number): number {
  return ((((deg - 180) % 360) + 360) % 360) * 4;
}

export function polar(c: number, r: number, minutes: number): { x: number; y: number } {
  const a = ((minuteToAngle(minutes) - 90) * Math.PI) / 180;
  return { x: c + r * Math.cos(a), y: c + r * Math.sin(a) };
}

export function arcPath(c: number, r: number, from: number, to: number): string {
  const span = Math.min(1439.5, Math.max(0, to - from));
  const a = polar(c, r, from);
  const b = polar(c, r, from + span);
  return `M${a.x.toFixed(2)} ${a.y.toFixed(2)}A${r} ${r} 0 ${span > 720 ? 1 : 0} 1 ${b.x.toFixed(2)} ${b.y.toFixed(2)}`;
}

/** The white as a path, for screens that cannot draw the living one */
export function eggWhitePath(c: number, r: number): string {
  let d = '';
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const rr = r + WHITE_REST.reduce((s, [x, y], k) => s + x * Math.cos((k + 1) * t) + y * Math.sin((k + 1) * t), 0);
    d += `${i ? 'L' : 'M'}${(c + rr * Math.cos(t)).toFixed(1)} ${(c + rr * Math.sin(t)).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Bar length for a meal; 750 kcal and up fills the space */
export function mealBarLength(kcal: number, max: number): number {
  return max * (0.17 + 0.83 * Math.min(1, Math.max(0, kcal) / 750));
}
