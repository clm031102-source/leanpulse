import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { usualCup } from '@/lib/cup';
import { tr } from '@/lib/i18n';
import { formatWeightNumber, weightUnitLabel } from '@/lib/units';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Roll } from '@/components/ui/Roll';

const HOLD_MS = 360;
const POUR_ML_PER_S = 160;

function Corner({ value, label, right, className, children, ...rest }: {
  value: React.ReactNode;
  label: React.ReactNode;
  right?: boolean;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'value'>) {
  return (
    <button type="button" data-own-touch className={cn('corner', right && 'corner-right', className)} {...rest}>
      {children}
      <span className="min-w-0 whitespace-nowrap">
        <span className="corner-value">{value}</span>
        <span className="corner-label">{label}</span>
      </span>
    </button>
  );
}

/** A glass that fills with the day. A tap is one glass, holding it down pours until it is let go */
function Glass({ data, onSip }: { data: DayData; onSip: (from: DOMRect) => void }) {
  const locale = useLocale();
  const clip = useId();
  const addWater = useHealthStore((s) => s.addWater);
  const waterLogs = useHealthStore((s) => s.waterLogs);
  const cup = useMemo(() => usualCup(waterLogs, data.today), [waterLogs, data.today]);
  const [pour, setPour] = useState<number | null>(null);
  const press = useRef<{ at: number; raf: number; ml: number } | null>(null);
  const byPointer = useRef(false);
  const glass = useRef<SVGSVGElement>(null);
  const target = data.profile.waterTargetMl;
  const shown = data.waterMl + (pour ?? 0);
  const level = Math.min(1, shown / Math.max(1, target));

  const add = (ml: number) => {
    addWater(data.date, ml);
    if (glass.current) onSip(glass.current.getBoundingClientRect());
  };
  const letGo = (keep: boolean) => {
    const p = press.current;
    if (!p) return;
    press.current = null;
    cancelAnimationFrame(p.raf);
    setPour(null);
    if (keep) add(p.ml > 0 ? Math.max(50, Math.round(p.ml / 10) * 10) : cup);
  };
  useEffect(() => () => cancelAnimationFrame(press.current?.raf ?? 0), []);

  return (
    <Corner
      right
      className="bottom-0 right-[var(--edge)]"
      value={pour ? `+${Math.round(pour / 10) * 10}` : <Roll value={data.waterMl.toLocaleString()} />}
      label={tr(locale, data.waterMl >= target ? '毫升，喝够了' : '毫升水', data.waterMl >= target ? 'ml, done' : 'ml water')}
      aria-label={tr(
        locale,
        `喝水 ${data.waterMl} / ${target} 毫升。点一下加 ${cup}，按住一直倒`,
        `Water ${data.waterMl} of ${target} ml. Tap to add ${cup}, hold to pour`,
      )}
      style={{ touchAction: 'none' }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        byPointer.current = true;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        const p = { at: performance.now(), raf: 0, ml: 0 };
        press.current = p;
        const tick = (now: number) => {
          if (press.current !== p) return;
          const held = now - p.at - HOLD_MS;
          if (held > 0) {
            p.ml = Math.min(1500, (held / 1000) * POUR_ML_PER_S);
            setPour(p.ml);
          }
          p.raf = requestAnimationFrame(tick);
        };
        p.raf = requestAnimationFrame(tick);
      }}
      onPointerUp={() => letGo(true)}
      onPointerCancel={() => letGo(false)}
      onClick={() => {
        if (byPointer.current) byPointer.current = false;
        else add(cup);
      }}
    >
      <svg ref={glass} viewBox="0 0 48 48" aria-hidden="true">
        <defs><clipPath id={clip}><path d="M8 4H40L36.6 40.4A4 4 0 0 1 32.6 44H15.4A4 4 0 0 1 11.4 40.4Z" /></clipPath></defs>
        <g clipPath={`url(#${clip})`}>
          <rect width="48" height="48" fill="var(--ink)" fillOpacity="0.1" />
          <g className="corner-move" style={{ transform: `translateY(${44 - 38 * level}px)`, transitionDuration: pour ? '120ms' : undefined }}>
            <g key={data.waterMl} className="glass-slosh">
              <path d="M-12 0q9 -3.6 18 0t18 0t18 0t18 0V60H-12Z" fill="var(--water)" />
            </g>
          </g>
          <path d="M13.5 9L16 36" stroke="#fff" strokeOpacity="0.5" strokeWidth="2.6" strokeLinecap="round" />
        </g>
        <circle cx="39" cy="39" r="8.5" fill="var(--canvas)" />
        <circle cx="39" cy="39" r="6.6" fill="var(--ink)" />
        <path d="M39 35.6V42.4M35.6 39H42.4" stroke="var(--canvas)" strokeWidth="2" strokeLinecap="round" />
      </svg>
    </Corner>
  );
}

/** The four things a day has besides food, each within reach of a thumb */
export function Corners({ data, mode, setting, onOpen, onSip }: {
  data: DayData;
  /** What is being set right now, shown before it is saved */
  setting: { weigh?: number; steps?: number; sleep?: number };
  /** The one that is being changed right now */
  mode: string;
  onOpen: (what: 'weigh' | 'steps' | 'sleep') => void;
  onSip: (from: DOMRect) => void;
}) {
  const locale = useLocale();
  const moon = useId();
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const loggedSteps = useHealthStore((s) => s.dailySteps[data.date] ?? 0);
  const steps = setting.steps ?? loggedSteps;
  const loggedHours = useHealthStore((s) => s.sleepLogs.find((x) => x.date === data.date)?.hours);
  const hours = setting.sleep ?? loggedHours;
  const { profile, series } = data;
  const weightKg = setting.weigh ?? data.weightKg;
  const span = profile.startWeightKg - profile.targetWeightKg;
  const along = Math.abs(span) < 0.1 ? 0.5 : Math.min(1, Math.max(0, (profile.startWeightKg - weightKg) / span));
  const walked = Math.min(1, steps / Math.max(1, profile.stepTarget));
  const slept = Math.min(1, (hours ?? 0) / 9);
  const ahead = data.when === 'ahead';

  return (
    <>
      <Corner
        className="left-[var(--edge)] top-0"
        value={<>{formatWeightNumber(weightKg, unit, 1)}<span className="ml-1 text-xs font-medium text-ink-3">{weightUnitLabel(unit)}</span></>}
        label={series.length === 0 ? tr(locale, '还没称过', 'Not weighed yet') : tr(locale, '体重', 'Weight')}
        aria-label={tr(locale, `体重 ${formatWeightNumber(weightKg, unit, 1)} ${weightUnitLabel(unit)}，点一下记体重`, `Weight ${formatWeightNumber(weightKg, unit, 1)} ${weightUnitLabel(unit)}. Tap to log`)}
        aria-expanded={mode === 'weigh'}
        disabled={ahead}
        onClick={() => onOpen('weigh')}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <rect x="3" y="3" width="42" height="42" rx="12" fill="var(--panel-2)" />
          <path d="M8.5 27A15.5 15.5 0 0 1 39.5 27A3 3 0 0 1 36.5 30H11.5A3 3 0 0 1 8.5 27Z" fill="var(--canvas)" />
          {[-60, -30, 0, 30, 60].map((a) => <path key={a} d="M24 14.4V17" stroke="var(--ink-3)" strokeWidth="1.8" strokeLinecap="round" transform={`rotate(${a} 24 27)`} />)}
          <g className="corner-move" style={{ transformOrigin: '24px 27px', transform: `rotate(${-60 + 120 * along}deg)` }}>
            <path d="M24 27V16.5" stroke="var(--protein)" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="24" cy="27" r="3.6" fill="var(--ink)" />
          <path d="M18 38H30" stroke="var(--ink-3)" strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      </Corner>

      <Corner
        right
        className="right-[var(--edge)] top-0"
        value={steps ? (setting.steps === undefined ? <Roll value={steps.toLocaleString()} /> : steps.toLocaleString()) : '–'}
        label={walked >= 1 ? tr(locale, '步，走够了', 'steps, done') : tr(locale, '步', 'steps')}
        aria-label={tr(locale, `步数 ${steps} / ${profile.stepTarget}，点一下改`, `Steps ${steps} of ${profile.stepTarget}. Tap to change`)}
        aria-expanded={mode === 'steps'}
        disabled={ahead}
        onClick={() => onOpen('steps')}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <path d="M6 36A18 18 0 0 1 42 36" fill="none" stroke="var(--ink)" strokeOpacity="0.14" strokeWidth="6" strokeLinecap="round" />
          <path className="corner-line" d="M6 36A18 18 0 0 1 42 36" fill="none" stroke="var(--leaf)" strokeWidth="6" strokeLinecap="round" pathLength={100} strokeDasharray={`${walked * 100} 200`} opacity={walked > 0.01 ? 1 : 0} />
          <g className="corner-move" style={{ transformOrigin: '24px 36px', transform: `rotate(${180 * walked}deg)` }}>
            <circle cx="6" cy="36" r="6.4" fill="var(--canvas)" />
            <circle cx="6" cy="36" r="4.4" fill="var(--ink)" />
          </g>
        </svg>
      </Corner>

      <Corner
        className="bottom-0 left-[var(--edge)]"
        value={hours ?? '–'}
        label={tr(locale, data.isToday ? '昨晚睡了' : '前一晚睡了', 'hours slept')}
        aria-label={tr(locale, `${data.isToday ? '昨晚' : '前一晚'}睡了 ${hours ?? '–'} 小时，点一下改`, `Slept ${hours ?? '–'} hours. Tap to change`)}
        aria-expanded={mode === 'sleep'}
        disabled={ahead}
        onClick={() => onOpen('sleep')}
      >
        <svg viewBox="0 0 48 48" aria-hidden="true">
          <mask id={moon}>
            <rect width="48" height="48" fill="#fff" />
            <circle className="corner-move" cx="24" cy="24" r="20.5" fill="#000" style={{ transform: `translateX(${-42 * slept}px)` }} />
          </mask>
          <circle cx="24" cy="24" r="19" fill="var(--ink)" fillOpacity="0.12" />
          <g mask={`url(#${moon})`}>
            <circle cx="24" cy="24" r="19" fill="var(--moon)" />
            <g fill="var(--moon-shade)"><circle cx="17" cy="17.5" r="4.6" /><circle cx="29.5" cy="28" r="6" /><circle cx="17.5" cy="31.5" r="2.7" /><circle cx="31" cy="14.5" r="2.4" /></g>
          </g>
        </svg>
      </Corner>

      <Glass data={data} onSip={onSip} />
    </>
  );
}
