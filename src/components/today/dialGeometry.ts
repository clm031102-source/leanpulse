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

/** The slightly uneven edge of a fried egg */
export function eggWhitePath(c: number, r: number): string {
  let d = '';
  for (let i = 0; i <= 120; i++) {
    const t = (i / 120) * Math.PI * 2;
    const rr = r + 4 * Math.sin(2 * t + 0.6) + 2.8 * Math.sin(3 * t + 2) + 1.6 * Math.sin(5 * t + 1);
    d += `${i ? 'L' : 'M'}${(c + rr * Math.cos(t)).toFixed(1)} ${(c + rr * Math.sin(t)).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Bar length for a meal; 750 kcal and up fills the space */
export function mealBarLength(kcal: number, max: number): number {
  return max * (0.17 + 0.83 * Math.min(1, Math.max(0, kcal) / 750));
}
