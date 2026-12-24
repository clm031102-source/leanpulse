/** Round axis steps: 1, 2, 2.5 or 5 times a power of ten */
export function niceTicks(lo: number, hi: number, count = 4): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0];
  if (hi - lo < 1e-9) {
    lo -= 0.5;
    hi += 0.5;
  }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? 10 * mag;
  const out: number[] = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.999; v += step) out.push(Number(v.toFixed(6)));
  return out;
}

/** Room each x label needs. The last one is set flush right, so it reaches back by its whole width */
export function labelGap(ticks: string[]): number {
  const longest = ticks.reduce((n, t) => Math.max(n, t.length), 0);
  return Math.max(56, longest * 6.5 * 1.5 + 6);
}

/** Which x labels fit, always keeping the last one */
export function labelIndices(n: number, width: number, minGap = 56): number[] {
  if (n <= 1) return n === 1 ? [0] : [];
  const every = Math.max(1, Math.ceil((minGap * (n - 1)) / Math.max(1, width)));
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i -= every) out.unshift(i);
  return out;
}
