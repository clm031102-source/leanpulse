import { useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import { Check } from 'lucide-react';
import { isAutoHabit } from '@/lib/autoHabits';
import { tr } from '@/lib/i18n';
import { habitLabel, habitNote } from '@/lib/labels';
import { getFastingStage, getProtocolHours } from '@/lib/nutrition';
import { useCheckIns } from '@/lib/useCheckIns';
import type { DayData } from '@/lib/useDayData';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { Button, PanelTitle, ProgressBar } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import type { NextSteps } from '@/lib/useNextSteps';

function Note({
  label,
  value,
  unit,
  children,
}: {
  label: string;
  value: React.ReactNode;
  unit?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <div className="border-b border-line-2 py-4 last:border-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm text-ink-2">{label}</span>
        <span className="tabular-nums text-ink">
          <strong className="text-[22px] font-bold leading-none">{value}</strong>
          {unit && <span className="ml-1.5 text-xs text-ink-3">{unit}</span>}
        </span>
      </div>
      {children}
    </div>
  );
}

export function SideNotes({ data, next }: { data: DayData; next: NextSteps }) {
  const locale = useLocale();
  const { date, profile, waterMl } = data;
  const addWater = useHealthStore((s) => s.addWater);
  const undoLastWater = useHealthStore((s) => s.undoLastWater);
  const steps = useHealthStore((s) => s.dailySteps[date] ?? 0);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);
  const sleep = useHealthStore((s) => s.sleepLogs.find((x) => x.date === date));
  const upsertSleepLog = useHealthStore((s) => s.upsertSleepLog);
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);
  const adjustFastingStart = useHealthStore((s) => s.adjustFastingStart);
  const [stepDraft, setStepDraft] = useState<string | null>(null);

  const { activeFast, gap } = next;
  const nowMs = data.now.getTime();
  const goalHours = activeFast?.targetHours ?? getProtocolHours(profile.fastingProtocol, profile.customFastingHours);
  const fastHours = activeFast ? (nowMs - activeFast.startAt) / 3_600_000 : (gap?.hours ?? null);
  const stage = fastHours !== null ? getFastingStage(fastHours) : null;
  const hh = fastHours !== null ? Math.floor(fastHours) : 0;
  const mm = fastHours !== null ? Math.floor((fastHours - hh) * 60) : 0;

  return (
    <section>
      <PanelTitle zh="顺手记" en="Quick notes" />
      <div className="mt-1">
        <Note
          label={tr(locale, '喝水', 'Water')}
          value={waterMl.toLocaleString()}
          unit={tr(locale, `/ ${profile.waterTargetMl.toLocaleString()} 毫升`, `/ ${profile.waterTargetMl.toLocaleString()} ml`)}
        >
          <ProgressBar value={waterMl} max={profile.waterTargetMl} colorClass="bg-water" className="mt-2.5" />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {[200, 350, 500].map((ml) => (
              <Button key={ml} size="sm" variant="subtle" onClick={() => addWater(date, ml)} className="tabular-nums">
                +{ml}
              </Button>
            ))}
            {waterMl > 0 && (
              <Button size="sm" variant="ghost" onClick={() => undoLastWater(date)} className="ml-auto">
                {tr(locale, '退一杯', 'Remove last')}
              </Button>
            )}
          </div>
        </Note>

        {data.isToday && (
          <Note
            label={activeFast ? tr(locale, '断食计时中', 'Fasting') : tr(locale, '距离上一口', 'Since last bite')}
            value={fastHours === null ? '–' : `${hh}:${String(mm).padStart(2, '0')}`}
            unit={tr(locale, `/ ${goalHours} 小时`, `/ ${goalHours} h`)}
          >
            <ProgressBar value={fastHours ?? 0} max={goalHours} colorClass="bg-ink-3" className="mt-2.5" />
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <p className="text-xs leading-relaxed text-ink-3">
                {activeFast || (fastHours ?? 0) >= 4
                  ? tr(locale, stage?.descZh ?? '', `Hour ${hh} without food`)
                  : tr(locale, '按饮食记录自动算，不用专门计时。', 'Read from your food log. No timer needed.')}
              </p>
              {activeFast && (
                <Button size="sm" variant="ghost" onClick={() => adjustFastingStart((fastHours ?? 0) + 1)}>
                  {tr(locale, '早 1 小时', '1 h earlier')}
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => (activeFast ? stopFasting() : startFasting())}>
                {activeFast ? tr(locale, '结束', 'End') : tr(locale, '手动计时', 'Start timer')}
              </Button>
            </div>
          </Note>
        )}

        <Note
          label={tr(locale, '步数', 'Steps')}
          value={
            <input
              type="text"
              inputMode="numeric"
              value={stepDraft ?? steps.toLocaleString()}
              onFocus={(e) => {
                setStepDraft(steps ? String(steps) : '');
                e.target.select();
              }}
              onChange={(e) => setStepDraft(e.target.value.replace(/[^\d]/g, ''))}
              onBlur={() => {
                if (stepDraft !== null && stepDraft !== '') setStepsForDate(date, Number(stepDraft));
                setStepDraft(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              aria-label={tr(locale, '这天的步数', 'Steps this day')}
              className="w-24 rounded-md bg-transparent text-right font-bold tabular-nums outline-none hover:bg-ink/8 focus:bg-ink/8"
            />
          }
          unit={tr(locale, `/ ${profile.stepTarget.toLocaleString()} 步`, `/ ${profile.stepTarget.toLocaleString()}`)}
        >
          <ProgressBar value={steps} max={profile.stepTarget} colorClass="bg-leaf" className="mt-2.5" />
        </Note>

        <Note
          label={tr(locale, data.isToday ? '昨晚睡了' : '前一晚睡了', 'Slept')}
          value={sleep ? sleep.hours : '–'}
          unit={tr(locale, '小时', 'h')}
        >
          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            {[5, 6, 7, 8, 9].map((h) => {
              const on = sleep && Math.round(sleep.hours) === h;
              return (
                <button
                  key={h}
                  type="button"
                  aria-pressed={Boolean(on)}
                  onClick={() =>
                    upsertSleepLog({ date, hours: h, quality: h >= 7 ? 5 : h >= 6 ? 4 : 2, highSodium: sleep?.highSodium })
                  }
                  className={cn(
                    'h-8 w-9 cursor-pointer rounded-full text-xs font-medium tabular-nums transition',
                    on ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink hover:bg-ink/14',
                  )}
                >
                  {h}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={Boolean(sleep?.highSodium)}
              onClick={() =>
                upsertSleepLog({
                  date,
                  hours: sleep?.hours ?? 7,
                  quality: sleep?.quality ?? 4,
                  highSodium: !sleep?.highSodium,
                })
              }
              title={tr(
                locale,
                '吃咸了第二天会多存一些水，标记后趋势页不会把它当成长胖',
                'Salty food holds water. Flagging it keeps the trend from reading it as fat',
              )}
              className={cn(
                'ml-auto h-8 cursor-pointer rounded-full px-3 text-xs font-medium transition',
                sleep?.highSodium ? 'bg-brine/22 text-brine-t' : 'bg-ink/8 text-ink-2 hover:bg-ink/14',
              )}
            >
              {tr(locale, `${data.isToday ? '昨晚' : '前一晚'}吃得咸${sleep?.highSodium ? '' : '？'}`, `Salty dinner${sleep?.highSodium ? '' : '?'}`)}
            </button>
          </div>
        </Note>
      </div>
    </section>
  );
}

export function HabitChecks({ date }: { date: string }) {
  const locale = useLocale();
  const habits = useHealthStore((s) => s.habits);
  const profile = useHealthStore((s) => s.profile);
  const toggle = useHealthStore((s) => s.toggleHabitCheckIn);
  const showToast = useHealthStore((s) => s.showToast);
  const { all, auto } = useCheckIns();
  const doneIds = all[date];
  const active = useMemo(() => habits.filter((h) => !h.archived), [habits]);
  const done = active.filter((h) => doneIds?.includes(h.id)).length;

  // The last one may be ticked by hand or by something just logged
  const before = useRef({ date, done });
  useEffect(() => {
    const was = before.current;
    before.current = { date, done };
    if (was.date !== date || done <= was.done || done < active.length) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    void confetti({ particleCount: 50, spread: 60, origin: { y: 0.75 }, colors: ['#ffb81f', '#f0664c', '#9a84ee', '#bfd062'] });
  }, [date, done, active.length]);

  if (active.length === 0) return null;

  return (
    <section>
      <div className="flex items-baseline justify-between">
        <PanelTitle zh="小习惯" en="Habits" />
        <span className="text-sm tabular-nums text-ink-3">
          {done} / {active.length}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {active.map((h) => {
          const on = doneIds?.includes(h.id) ?? false;
          const itself = auto[date]?.includes(h.id) ?? false;
          return (
            <button
              key={h.id}
              type="button"
              aria-pressed={on}
              title={habitNote(h, locale)}
              onClick={() =>
                itself
                  ? showToast(tr(locale, '这个是按记录自动打的勾，改记录它会跟着变', 'Ticked from your log. Change the log and it follows'))
                  : toggle(date, h.id)
              }
              className={cn(
                'inline-flex cursor-pointer items-center gap-1.5 rounded-full py-2 pl-3 pr-4 text-sm transition',
                on ? 'bg-yolk font-medium text-on-yolk' : 'bg-ink/8 text-ink-2 hover:bg-ink/14 hover:text-ink',
              )}
            >
              {on ? <Check className="h-4 w-4 stroke-[2.6]" /> : <span className="h-4 w-4 rounded-full border-[1.5px] border-current opacity-50" />}
              {habitLabel(h, locale, profile)}
            </button>
          );
        })}
      </div>
      {active.some(isAutoHabit) && (
        <p className="mt-2.5 text-xs text-ink-3">
          {tr(locale, '蛋白质、喝水、步数、睡眠这些，记录里够了会自己打勾。', 'Protein, water, steps and sleep tick themselves once the log says enough.')}
        </p>
      )}
    </section>
  );
}
