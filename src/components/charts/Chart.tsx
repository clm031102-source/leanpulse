import { useEffect, useId, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { useSeen } from '@/lib/useSeen';
import { labelGap, labelIndices, niceTicks } from './scale';

export interface Series {
  id: string;
  label: string;
  color: string;
  kind: 'line' | 'dots' | 'bars' | 'step';
  values: (number | null)[];
  /** Per-point colour, for bars that change state */
  colors?: (string | undefined)[];
  dash?: string;
  /** Leave out of the legend, e.g. raw readings behind their trend */
  quiet?: boolean;
}

interface Props {
  /** One per point, shown in the tooltip */
  names: string[];
  /** One per point, shown on the axis */
  ticks: string[];
  series: Series[];
  label: string;
  height?: number;
  format: (v: number) => string;
  axisFormat?: (v: number) => string;
  /** Shaded range around a line */
  band?: { lo: (number | null)[]; hi: (number | null)[]; color: string };
  refLine?: { y: number; label: string };
  fromZero?: boolean;
  pad?: number;
  /** The least the axis covers, so that a small change is not drawn as a cliff */
  minSpan?: number;
  note?: (i: number) => string | null;
}

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(Math.max(240, el.clientWidth));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** Lines, dots and bars on one shared axis, with a pointer and keyboard readout */
export function Chart({
  names, ticks, series, label, height = 240, format, axisFormat = format, band, refLine, fromZero = false, pad = 0, minSpan = 0, note,
}: Props) {
  const [ref, W] = useWidth();
  const uid = useId().replace(/:/g, '');
  const seen = useSeen(ref);
  const [hover, setHover] = useState<number | null>(null);
  const n = names.length;
  const bars = series.filter((s) => s.kind === 'bars');
  const all = [
    ...series.flatMap((s) => s.values),
    ...(band ? [...band.lo, ...band.hi] : []),
  ].filter((v): v is number => v !== null && Number.isFinite(v));
  const dataLo = all.length ? Math.min(...all) : 0;
  const dataHi = all.length ? Math.max(...all) : 1;
  const room = Math.max(pad, (minSpan - (dataHi - dataLo)) / 2);
  const lo0 = fromZero ? 0 : dataLo - room;
  const hi0 = Math.max(dataHi + room, refLine && (fromZero || refLine.y <= dataHi + (dataHi - dataLo)) ? refLine.y : -Infinity);
  const yt = niceTicks(lo0, hi0);
  const lo = yt[0];
  const hi = yt[yt.length - 1];

  const L = Math.max(...yt.map((t) => axisFormat(t).length)) * 7.2 + 12;
  const R = 10;
  const T = 12;
  const B = 26;
  const iw = W - L - R;
  const ih = height - T - B;
  const slot = iw / Math.max(1, bars.length ? n : n - 1);
  const x = (i: number) => L + (bars.length ? slot * (i + 0.5) : n === 1 ? iw / 2 : slot * i);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * ih;
  const legend = series.filter((s) => !s.quiet);

  const path = (vals: (number | null)[], step = false) => {
    let d = '';
    let pen = false;
    vals.forEach((v, i) => {
      if (v === null) {
        pen = false;
        return;
      }
      if (step) {
        const a = bars.length ? x(i) - slot / 2 : x(i);
        d += `${pen ? 'L' : 'M'}${a.toFixed(1)} ${y(v).toFixed(1)}H${(a + slot).toFixed(1)}`;
      } else d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      pen = true;
    });
    return d;
  };

  const pick = (clientX: number, box: DOMRect) => {
    const px = ((clientX - box.left) / box.width) * W;
    const i = bars.length ? Math.floor((px - L) / slot) : Math.round((px - L) / Math.max(1e-6, slot));
    setHover(Math.max(0, Math.min(n - 1, i)));
  };

  const barW = Math.min(26, (slot * 0.68) / Math.max(1, bars.length));

  return (
    <figure className="m-0">
      {legend.length > 1 && (
        <figcaption className="mb-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
          {legend.map((s) => (
            <span key={s.id} className="inline-flex items-center gap-1.5">
              <svg width="16" height="10" aria-hidden="true">
                {s.kind === 'bars' ? (
                  <rect x="3" width="10" height="10" rx="2.5" fill={s.color} />
                ) : (
                  <line x1="0" x2="16" y1="5" y2="5" stroke={s.color} strokeWidth="2.5" strokeDasharray={s.dash} />
                )}
              </svg>
              {s.label}
            </span>
          ))}
        </figcaption>
      )}
      <div ref={ref} className="relative">
        <svg
          viewBox={`0 0 ${W} ${height}`}
          width="100%"
          height={height}
          role="img"
          aria-label={label}
          tabIndex={0}
          className="block touch-pan-y"
          onPointerMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerDown={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onPointerLeave={() => setHover(null)}
          onBlur={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
            e.preventDefault();
            setHover((h) => Math.max(0, Math.min(n - 1, (h ?? n) + (e.key === 'ArrowRight' ? 1 : -1))));
          }}
        >
          {yt.map((t) => (
            <g key={t}>
              <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" />
              <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--ink-3)">
                {axisFormat(t)}
              </text>
            </g>
          ))}
          {labelIndices(n, iw, labelGap(ticks)).map((i) => (
            <text key={i} x={Math.min(W - R - 2, Math.max(L, x(i)))} y={height - 6} textAnchor={i === n - 1 && !bars.length ? 'end' : 'middle'} fontSize={12} fill="var(--ink-3)">
              {ticks[i]}
            </text>
          ))}
          {hover !== null && !bars.length && (
            <line x1={x(hover)} x2={x(hover)} y1={T} y2={T + ih} stroke="var(--line-2)" />
          )}
          <defs>
            <clipPath id={`${uid}-in`}><rect key={n} className={cn('chart-open', seen && 'is-in')} x={0} y={-20} width={W} height={height + 40} /></clipPath>
          </defs>
          {band && (
            <path
              clipPath={`url(#${uid}-in)`}
              d={`${path(band.hi)}${[...band.lo].map((v, i) => ({ v, i })).reverse().filter((p) => p.v !== null).map((p) => `L${x(p.i).toFixed(1)} ${y(p.v as number).toFixed(1)}`).join('')}Z`}
              fill={band.color}
              fillOpacity={0.1}
            />
          )}
          {bars.map((s, k) =>
            s.values.map((v, i) => {
              if (v === null || v === 0) return null;
              const top = y(Math.max(v, lo));
              const h = Math.max(1, y(lo) - top);
              const bx = x(i) - (barW * bars.length) / 2 + barW * k + 1;
              const r = Math.min(4, h, barW / 2);
              return (
                <path
                  key={`${s.id}-${i}`}
                  d={`M${bx} ${top + h}V${top + r}q0 ${-r} ${r} ${-r}h${barW - 2 - 2 * r}q${r} 0 ${r} ${r}V${top + h}Z`}
                  fill={s.colors?.[i] ?? s.color}
                  opacity={hover === null || hover === i ? 1 : 0.45}
                  className={cn('chart-bar', seen && 'is-in')}
                  style={{ transitionDelay: `${Math.round((i / Math.max(1, n)) * 380)}ms` }}
                />
              );
            }),
          )}
          {refLine && refLine.y >= lo && refLine.y <= hi && (
            <g>
              <line x1={L} x2={W - R} y1={y(refLine.y)} y2={y(refLine.y)} stroke="var(--ink-3)" strokeDasharray="5 5" />
              <text x={W - R} y={y(refLine.y) - 6} textAnchor="end" fontSize={12} fill="var(--ink-2)" stroke="var(--panel)" strokeWidth={4} paintOrder="stroke">
                {refLine.label}
              </text>
            </g>
          )}
          <g clipPath={`url(#${uid}-in)`}>
          {series.map((s) =>
            s.kind === 'line' || s.kind === 'step' ? (
              <path
                key={s.id}
                d={path(s.values, s.kind === 'step')}
                fill="none"
                stroke={s.color}
                strokeWidth={s.kind === 'step' ? 2 : 2.6}
                strokeDasharray={s.dash}
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ) : s.kind === 'dots' ? (
              s.values.map((v, i) =>
                v === null ? null : (
                  <circle key={i} cx={x(i)} cy={y(v)} r={hover === i ? 5.5 : n > 60 ? 2.6 : 3.6} fill={s.colors?.[i] ?? s.color} />
                ),
              )
            ) : null,
          )}
          </g>
          {hover !== null &&
            series
              .filter((s) => s.kind === 'line')
              .map((s) =>
                s.values[hover] === null || s.values[hover] === undefined ? null : (
                  <circle key={s.id} cx={x(hover)} cy={y(s.values[hover] as number)} r={6} fill={s.color} stroke="var(--panel)" strokeWidth={2.5} />
                ),
              )}
        </svg>
        {hover !== null && (
          <div
            role="status"
            className={cn(
              'pointer-events-none absolute top-0 z-10 w-max max-w-52 rounded-xl bg-ink px-3 py-2 text-xs text-canvas',
              x(hover) > W * 0.6 ? '-translate-x-full' : '',
            )}
            style={{ left: `${((x(hover) + (x(hover) > W * 0.6 ? -12 : 12)) / W) * 100}%` }}
          >
            <div className="font-semibold">{names[hover]}</div>
            {series.map((s) =>
              s.values[hover] === null || s.values[hover] === undefined ? null : (
                <div key={s.id} className="flex justify-between gap-4">
                  <span className="opacity-75">{s.label}</span>
                  <span className="font-medium">{format(s.values[hover] as number)}</span>
                </div>
              ),
            )}
            {note?.(hover) && <div className="mt-0.5 opacity-75">{note(hover)}</div>}
          </div>
        )}
        <table className="sr-only">
          <caption>{label}</caption>
          <thead>
            <tr>
              <td />
              {series.map((s) => <th key={s.id} scope="col">{s.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {names.map((name, i) => (
              <tr key={name + i}>
                <th scope="row">{name}</th>
                {series.map((s) => <td key={s.id}>{s.values[i] === null || s.values[i] === undefined ? '' : format(s.values[i] as number)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Two numbers per point */
export function ScatterChart({
  points, label, height = 230, xFormat, yFormat, xRange, zeroLabel,
}: {
  points: { x: number; y: number; name: string; color: string }[];
  label: string;
  height?: number;
  xFormat: (v: number) => string;
  yFormat: (v: number) => string;
  xRange: [number, number];
  zeroLabel?: string;
}) {
  const [ref, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const ys = points.map((p) => p.y);
  const yt = niceTicks(Math.min(...ys, 0), Math.max(...ys, 0));
  const lo = yt[0];
  const hi = yt[yt.length - 1];
  const L = 50;
  const T = 10;
  const B = 26;
  const x = (v: number) => L + ((v - xRange[0]) / (xRange[1] - xRange[0])) * (W - L - 12);
  const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (height - T - B);
  const xs = Array.from({ length: Math.floor(xRange[1] - xRange[0]) + 1 }, (_, i) => xRange[0] + i);
  const h = hover !== null ? points[hover] : null;
  return (
    <div ref={ref} className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label={label}
        className="block touch-pan-y"
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          const px = ((e.clientX - box.left) / box.width) * W;
          const py = e.clientY - box.top;
          let best = -1;
          let dist = 26 ** 2;
          points.forEach((p, i) => {
            const d = (x(p.x) - px) ** 2 + (y(p.y) - py) ** 2;
            if (d < dist) {
              dist = d;
              best = i;
            }
          });
          setHover(best < 0 ? null : best);
        }}
      >
        {yt.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - 12} y1={y(t)} y2={y(t)} stroke={t === 0 ? 'var(--line-2)' : 'var(--line)'} />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" fontSize={12} fill="var(--ink-3)">{yFormat(t)}</text>
          </g>
        ))}
        {zeroLabel && <text x={W - 12} y={y(0) - 6} textAnchor="end" fontSize={12} fill="var(--ink-3)">{zeroLabel}</text>}
        {xs.map((t) => (
          <text key={t} x={x(t)} y={height - 6} textAnchor={x(t) > W - 24 ? 'end' : x(t) < 24 ? 'start' : 'middle'} fontSize={12} fill="var(--ink-3)">{xFormat(t)}</text>
        ))}
        {points.map((p, i) => (
          <circle key={i} cx={x(p.x)} cy={y(p.y)} r={hover === i ? 7 : 5} fill={p.color} fillOpacity={0.85} stroke="var(--panel)" strokeWidth={1.5} />
        ))}
      </svg>
      {h && (
        <div
          className={cn('pointer-events-none absolute z-10 w-max rounded-xl bg-ink px-3 py-2 text-xs text-canvas', x(h.x) > W * 0.6 && '-translate-x-full')}
          style={{ left: `${((x(h.x) + (x(h.x) > W * 0.6 ? -12 : 12)) / W) * 100}%`, top: Math.max(0, y(h.y) - 48) }}
        >
          <div className="font-semibold">{h.name}</div>
          {xFormat(h.x)}, {yFormat(h.y)}
        </div>
      )}
    </div>
  );
}
