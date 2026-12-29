import { useId, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { fastingStageText, getProtocolHours, trendDeltaOverDays } from '@/lib/nutrition';
import { formatWeightDelta, formatWeightNumber, weightUnitLabel } from '@/lib/units';
import type { DayData } from '@/lib/useDayData';
import { useActiveHabits } from '@/lib/useActiveHabits';
import { useLocale } from '@/lib/useLocale';
import type { NextSteps } from '@/lib/useNextSteps';
import { useHealthStore } from '@/store/useHealthStore';
import { TrendSketch } from '@/components/charts/TrendSketch';
import { HabitChips } from '@/components/streak/HabitChips';
import { Button, Collapse, Num, PanelTitle, ProgressBar } from '@/components/ui';

/**
 * One line of the side list. The line itself carries the number and the one action used
 * most; everything else is folded under it.
 */
function Tracker({
  label,
  value,
  unit,
  bar,
  action,
  children,
  open,
  onToggle,
}: {
  label: string;
  value: ReactNode;
  unit?: ReactNode;
  bar?: ReactNode;
  action?: ReactNode;
  children?: ReactNode;
  open?: boolean;
  onToggle?: () => void;
}) {
  const id = useId();
  const head = (
    <>
      <span className="text-sm text-ink-2">{label}</span>
      <span className="ml-auto text-right tabular-nums text-ink">
        <strong className="text-[22px] font-bold leading-none">{value}</strong>
        {unit && <span className="ml-1.5 text-xs text-ink-3">{unit}</span>}
      </span>
    </>
  );
  return (
    <div className="border-b border-line-2 py-3.5 last:border-0">
      <div className="flex items-center gap-2">
        {children ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={id}
            onClick={onToggle}
            className="-mx-2 flex min-w-0 flex-1 cursor-pointer items-baseline gap-2 rounded-lg px-2 py-0.5 text-left transition-colors hover:bg-ink/6"
          >
            <ChevronDown className="lp-chevron h-3.5 w-3.5 shrink-0 self-center text-ink-3" data-open={open} />
            {head}
          </button>
        ) : (
          <div className="flex min-w-0 flex-1 items-baseline gap-2 py-0.5">{head}</div>
        )}
        {action}
      </div>
      {bar}
      {children && (
        <Collapse id={id} open={Boolean(open)}>
          <div className="pt-3">{children}</div>
        </Collapse>
      )}
    </div>
  );
}

type Key = 'water' | 'fast' | 'sleep' | 'habits' | 'weight';

export function Trackers({ data, next }: { data: DayData; next: NextSteps }) {
  const locale = useLocale();
  const { date, profile, waterMl, series } = data;
  const [openKey, setOpenKey] = useState<Key | null>(null);
  const toggle = (k: Key) => () => setOpenKey((cur) => (cur === k ? null : k));

  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const addWater = useHealthStore((s) => s.addWater);
  const undoLastWater = useHealthStore((s) => s.undoLastWater);
  const steps = useHealthStore((s) => s.dailySteps[date] ?? 0);
  const setStepsForDate = useHealthStore((s) => s.setStepsForDate);
  const sleep = useHealthStore((s) => s.sleepLogs.find((x) => x.date === date));
  const upsertSleepLog = useHealthStore((s) => s.upsertSleepLog);
  const startFasting = useHealthStore((s) => s.startFasting);
  const stopFasting = useHealthStore((s) => s.stopFasting);
  const adjustFastingStart = useHealthStore((s) => s.adjustFastingStart);
  const doneIds = useHealthStore((s) => s.habitCheckIns[date]);
  const openSheet = useHealthStore((s) => s.openSheet);
  const openLog = useHealthStore((s) => s.openLog);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const [stepDraft, setStepDraft] = useState<string | null>(null);

  const { activeFast, gap } = next;
  const goalHours = activeFast?.targetHours ?? getProtocolHours(profile.fastingProtocol, profile.customFastingHours);
  const fastHours = activeFast ? (data.now.getTime() - activeFast.startAt) / 3_600_000 : (gap?.hours ?? null);
  const hh = fastHours !== null ? Math.floor(fastHours) : 0;
  const mm = fastHours !== null ? Math.floor((fastHours - hh) * 60) : 0;
  const stage = fastHours !== null ? fastingStageText(fastHours) : null;

  const activeHabits = useActiveHabits();
  const habitsDone = activeHabits.filter((h) => doneIds?.includes(h.id)).length;

  const upTo = useMemo(() => series.filter((p) => p.date <= date), [series, date]);
  const week = trendDeltaOverDays(series, date, 7);

  return (
    <section>
      <PanelTitle zh="顺手记" en="Quick notes" />
      <div className="mt-1">
        <Tracker
          label={tr(locale, '喝水', 'Water')}
          value={<Num value={waterMl} />}
          unit={tr(locale, `/ ${profile.waterTargetMl.toLocaleString()} 毫升`, `/ ${profile.waterTargetMl.toLocaleString()} ml`)}
          bar={<ProgressBar value={waterMl} max={profile.waterTargetMl} colorClass="bg-water" className="mt-2.5" />}
          action={
            <Button size="sm" variant="subtle" onClick={() => addWater(date, 250)} className="tabular-nums" aria-label={tr(locale, '喝了 250 毫升', 'Drank 250 ml')}>
              +250
            </Button>
          }
          open={openKey === 'water'}
          onToggle={toggle('water')}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {[150, 350, 500].map((ml) => (
              <Button key={ml} size="sm" variant="subtle" onClick={() => addWater(date, ml)} className="tabular-nums">+{ml}</Button>
            ))}
            {waterMl > 0 && (
              <Button size="sm" variant="ghost" onClick={() => undoLastWater(date)} className="ml-auto">{tr(locale, '退一杯', 'Remove last')}</Button>
            )}
          </div>
        </Tracker>

        {data.isToday && (
          <Tracker
            label={activeFast ? tr(locale, '断食计时中', 'Fasting') : tr(locale, '距离上一口', 'Since last bite')}
            value={fastHours === null ? '–' : `${hh}:${String(mm).padStart(2, '0')}`}
            unit={tr(locale, `/ ${goalHours} 小时`, `/ ${goalHours} h`)}
            bar={<ProgressBar value={fastHours ?? 0} max={goalHours} colorClass={activeFast ? 'bg-yolk' : 'bg-ink-3'} className="mt-2.5" />}
            action={
              <Button size="sm" variant={activeFast ? 'secondary' : 'subtle'} onClick={() => (activeFast ? stopFasting() : startFasting())}>
                {activeFast ? tr(locale, '结束', 'End') : tr(locale, '计时', 'Start')}
              </Button>
            }
            open={openKey === 'fast'}
            onToggle={toggle('fast')}
          >
            <p className="text-xs leading-relaxed text-ink-2">
              {activeFast || (fastHours ?? 0) >= 4
                ? tr(locale, `${stage?.zh ?? ''}。`, `${stage?.en ?? ''}.`)
                : tr(locale, '不计时也行：记了晚餐和第二天第一餐，空腹多久会自己算出来。', 'No timer needed: log dinner and the next first meal, and the fast is worked out for you.')}
            </p>
            <div className="-ml-3.5 mt-1 flex flex-wrap">
              {activeFast && (
                <Button size="sm" variant="ghost" onClick={() => adjustFastingStart((fastHours ?? 0) + 1)}>{tr(locale, '其实早 1 小时就开始了', 'It started 1 h earlier')}</Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => openSheet({ kind: 'fasting' })}>{tr(locale, '断食记录和补录', 'History and add a past fast')}</Button>
            </div>
          </Tracker>
        )}

        <Tracker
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
              onChange={(e) => setStepDraft(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
              onBlur={() => {
                if (stepDraft !== null && stepDraft !== '' && Number(stepDraft) !== steps) setStepsForDate(date, Number(stepDraft));
                setStepDraft(null);
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              aria-label={tr(locale, '这一天的步数，点一下修改', 'Steps for this day. Tap to change')}
              className="lp-inline w-24 rounded-md bg-ink/8 px-1.5 text-right text-[22px] font-bold tabular-nums leading-tight outline-none transition-colors hover:bg-ink/12 focus:bg-ink/12"
            />
          }
          unit={tr(locale, `/ ${profile.stepTarget.toLocaleString()} 步`, `/ ${profile.stepTarget.toLocaleString()}`)}
          bar={<ProgressBar value={steps} max={profile.stepTarget} colorClass="bg-leaf" className="mt-2.5" />}
        />

        <Tracker
          label={tr(locale, '昨晚睡了', 'Slept')}
          value={sleep ? sleep.hours : '–'}
          unit={tr(locale, '小时', 'h')}
          open={openKey === 'sleep'}
          onToggle={toggle('sleep')}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            {[5, 6, 7, 8, 9].map((h) => {
              const on = Boolean(sleep && Math.round(sleep.hours) === h);
              return (
                <button
                  key={h}
                  type="button"
                  aria-pressed={on}
                  aria-label={tr(locale, `${h} 小时`, `${h} hours`)}
                  onClick={() => upsertSleepLog({ date, hours: h, quality: h >= 7 ? 5 : h >= 6 ? 4 : 2, highSodium: sleep?.highSodium })}
                  className={cn('lp-press h-8 w-9 cursor-pointer rounded-full text-xs font-medium tabular-nums', on ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink hover:bg-ink/14')}
                >
                  {h}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={Boolean(sleep?.highSodium)}
              onClick={() => upsertSleepLog({ date, hours: sleep?.hours ?? 7, quality: sleep?.quality ?? 4, highSodium: !sleep?.highSodium })}
              className={cn('lp-press ml-auto h-8 cursor-pointer rounded-full px-3 text-xs font-medium', sleep?.highSodium ? 'bg-brine/22 text-brine-t' : 'bg-ink/8 text-ink-2 hover:bg-ink/14')}
            >
              {sleep?.highSodium ? tr(locale, '昨晚吃得咸', 'Salty dinner') : tr(locale, '昨晚吃得咸？', 'Salty dinner?')}
            </button>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-3">
            {tr(locale, '睡得少或吃得咸，第二天会多存水。标记后，趋势不会把它当成长胖。', 'Short sleep or a salty dinner holds water the next day. Flagging it keeps the trend from reading it as fat.')}
          </p>
        </Tracker>

        {activeHabits.length > 0 && (
          <Tracker
            label={tr(locale, '小习惯', 'Habits')}
            value={<span key={habitsDone} className={habitsDone === activeHabits.length ? 'pop-in inline-block text-yolk-t' : undefined}>{habitsDone}</span>}
            unit={`/ ${activeHabits.length}`}
            open={openKey === 'habits'}
            onToggle={toggle('habits')}
          >
            <HabitChips date={date} />
          </Tracker>
        )}

        <Tracker
          label={tr(locale, '体重', 'Weight')}
          value={upTo.length ? formatWeightNumber(data.weightKg, unit, 1) : '–'}
          unit={
            upTo.length >= 2
              ? tr(locale, `${weightUnitLabel(unit)}，7 天 ${formatWeightDelta(week, unit, 1)}`, `${weightUnitLabel(unit)}, ${formatWeightDelta(week, unit, 1)} in 7 d`)
              : weightUnitLabel(unit)
          }
          action={<Button size="sm" variant="subtle" onClick={() => openLog({ mode: 'weight' })}>{tr(locale, '记体重', 'Weigh in')}</Button>}
          open={openKey === 'weight'}
          onToggle={toggle('weight')}
        >
          {upTo.length >= 2 ? (
            <TrendSketch points={upTo.slice(-42)} height={120} label={tr(locale, '最近的称重和趋势线', 'Recent readings with trend line')} />
          ) : (
            <p className="text-xs leading-relaxed text-ink-2">{tr(locale, '称两次之后，这里会画出趋势。', 'Weigh in twice and the trend is drawn here.')}</p>
          )}
          <div className="mt-1 flex items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-ink-3">
              {tr(locale, '这是去掉水分波动后的趋势体重，不是今天称出来的数。', 'This is trend weight with daily water swings removed, not today’s reading.')}
            </p>
            <Button size="sm" variant="ghost" className="-mr-3.5 shrink-0" onClick={() => setActiveTab('trends')}>{tr(locale, '看趋势', 'See trends')}</Button>
          </div>
        </Tracker>
      </div>
    </section>
  );
}
