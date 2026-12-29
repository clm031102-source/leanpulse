import { diffDaysIso } from '@/lib/date';
import type { DailyWeightPoint } from '@/lib/nutrition';

/** Readings as dots and the trend as a line, with its margin of error. No axes: it is a glance. */
export function TrendSketch({ points, label, height = 150 }: { points: DailyWeightPoint[]; label: string; height?: number }) {
  if (points.length < 2) return null;
  const W = 640;
  const H = height;
  const first = points[0].date;
  const span = Math.max(1, diffDaysIso(first, points[points.length - 1].date));
  const all = points.flatMap((p) => [p.scaleKg, p.trendKg]);
  const lo = Math.min(...all) - 0.25;
  const hi = Math.max(...all) + 0.25;
  const x = (d: string) => 6 + (diffDaysIso(first, d) / span) * (W - 12);
  const y = (kg: number) => 8 + (1 - (kg - lo) / (hi - lo)) * (H - 16);
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.trendKg).toFixed(1)}`).join('');
  const band =
    points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date).toFixed(1)} ${y(p.trendKg + p.trendSdKg).toFixed(1)}`).join('') +
    [...points].reverse().map((p) => `L${x(p.date).toFixed(1)} ${y(p.trendKg - p.trendSdKg).toFixed(1)}`).join('') +
    'Z';
  const end = points[points.length - 1];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} className="block h-auto w-full overflow-visible">
      <path d={band} fill="var(--ink)" fillOpacity={0.08} className="chart-fade" />
      <g className="chart-fade">
        {points.map((p) => (
          <circle key={p.date} cx={x(p.date)} cy={y(p.scaleKg)} r={3} fill="var(--ink-3)" fillOpacity={0.6}>
            <title>{`${p.date}  ${p.scaleKg.toFixed(1)} kg`}</title>
          </circle>
        ))}
      </g>
      <path d={line} pathLength={1} className="chart-line" fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(end.date)} cy={y(end.trendKg)} r={7} fill="var(--yolk)" stroke="var(--canvas)" strokeWidth={3} className="dial-dot" style={{ animationDelay: '700ms' }} />
    </svg>
  );
}
