import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { addDaysIso, deviceIsOnBeijingTime, toLocalIsoDate } from '@/lib/date';
import { lowestHealthyKg } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import { useLayer } from '@/lib/layers';
import { calm } from '@/lib/motion';
import { ACTIVITY_MULTIPLIERS, calculateBmr, calculateDailyTargetPlan, computeWeightTrendSeries } from '@/lib/nutrition';
import { roughly } from '@/lib/roughDate';
import { directionOf, growing, pacesFor, profileFrom, slimness, suggestGoal, typicalBody, weeksToGoal, type Answers } from '@/lib/setup';
import { stopCloudSync } from '@/lib/stopSync';
import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { useLocale } from '@/lib/useLocale';
import { weightTypeStyle } from '@/lib/weightType';
import { useHealthStore } from '@/store/useHealthStore';
import type { ActivityLevel, Gender } from '@/types/health';
import type { EggInTheMaking } from '@/components/stage/Stage';
import { ClockChoice } from '@/components/ui/ClockChoice';
import { HealthyFloor } from '@/components/ui/HealthyFloor';
import { Button, Segmented } from '@/components/ui/Primitives';
import { Tape } from '@/components/ui/Tape';

type Step = 'body' | 'now' | 'goal' | 'moves' | 'start';

/** A figure that can be typed. What is out of range waits until it is not */
function Figure({ value, digits = 0, min, max, unit, label, big = false, slim = 0, onChange, onEnter }: {
  value: number;
  digits?: number;
  min: number;
  max: number;
  unit: string;
  label: string;
  big?: boolean;
  /** How light a weight is, which its figure is set to match */
  slim?: number;
  onChange: (v: number) => void;
  onEnter: () => void;
}) {
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? value.toFixed(digits);
  return (
    <label className="flex items-baseline justify-center gap-1.5">
      <input
        type="text"
        inputMode={digits ? 'decimal' : 'numeric'}
        enterKeyHint="next"
        value={shown}
        aria-label={label}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const t = e.target.value.replace(digits ? /[^\d.]/g : /\D/g, '').slice(0, 5);
          setText(t);
          const n = Number(t);
          if (t && n >= min && n <= max) onChange(n);
        }}
        onBlur={() => setText(null)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.currentTarget.blur();
          onEnter();
        }}
        className={cn('lp-inline bg-transparent text-center leading-none text-ink outline-none', big ? 'text-[76px]' : 'text-[44px] font-extrabold tabular-nums tracking-tight')}
        style={{ ...(big ? weightTypeStyle(slim) : {}), width: `${Math.max(2, shown.length) * (big ? 0.62 - 0.22 * slim : 0.6) + 0.22}em` }}
      />
      <span className="text-sm text-ink-2">{unit}</span>
    </label>
  );
}

function Choice({ on, title, note, onPick }: { on: boolean; title: string; note: string; onPick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onPick} className={cn('setup-choice press', on && 'is-on')}>
      <span className="shrink-0 font-semibold">{title}</span>
      <span className="text-right text-xs opacity-75">{note}</span>
    </button>
  );
}

const feet = (cm: number) => {
  const inches = Math.round(cm / 2.54);
  return `${Math.floor(inches / 12)}′${inches % 12}″`;
};

/**
 * The first minute: one thing at a time on the tape, and every answer goes into the egg above.
 * What stands in the yolk at the end is what they can eat a day.
 */
export function Setup({ onMaking, onLean }: { onMaking: (m: EggInTheMaking | null) => void; onLean: (by: number) => void }) {
  const locale = useLocale();
  const base = useHealthStore((s) => s.profile);
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const lastKg = useHealthStore((s) => computeWeightTrendSeries(s.weightLogs).at(-1)?.scaleKg);
  const syncing = useHealthStore((s) => s.cloudSyncEnabled);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setUnit = useHealthStore((s) => s.setWeightUnit);
  const start = useHealthStore((s) => s.resetToFreshProfile);
  const setOpen = useHealthStore((s) => s.setOnboardingOpen);

  // Someone who starts over has said most of it before
  const [mine] = useState(() => (isDemo ? null : { ...base, kg: lastKg ?? base.startWeightKg }));
  const [gender, setGender] = useState<Gender>(mine?.gender ?? 'female');
  const [age, setAge] = useState(mine?.age ?? 30);
  const [height, setHeight] = useState<number | null>(mine?.heightCm ?? null);
  const [weight, setWeight] = useState<number | null>(mine?.kg ?? null);
  const [aim, setAim] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityLevel>(mine?.activityLevel ?? 'light');
  const [pace, setPace] = useState<number | null>(null);
  // Outside China, English readers most likely want their own midnight
  const [clock, setClock] = useState<Answers['clock']>(() => base.clock ?? (locale === 'en' && !deviceIsOnBeijingTime() ? 'device' : undefined));
  const [at, setAt] = useState(0);
  const [side, setSide] = useState(0);
  const wait = useRef(0);
  useEffect(() => () => window.clearTimeout(wait.current), []);

  const today = toLocalIsoDate();
  const heightCm = height ?? typicalBody(gender).heightCm;
  const nowKg = weight ?? typicalBody(gender).kg;
  const goalKg = aim ?? suggestGoal(nowKg, heightCm);
  const answers: Answers = { gender, age, heightCm, nowKg, goalKg, activity, pace, clock };
  const direction = directionOf(answers);
  const profile = profileFrom(base, answers, mine?.name || tr(locale, '我', 'Me'));
  const plan = useMemo(() => calculateDailyTargetPlan(profile, profile.startWeightKg, today, 0), [profile, today]);
  const weeks = weeksToGoal(profile);

  const steps: Step[] = growing(age) ? ['body', 'now', 'moves', 'start'] : ['body', 'now', 'goal', 'moves', 'start'];
  const step = steps[Math.min(at, steps.length - 1)];
  const go = (to: number) => {
    window.clearTimeout(wait.current);
    if (to < 0 || to >= steps.length) return;
    setSide(Math.sign(to - at));
    setAt(to);
  };
  const next = () => go(at + 1);
  const leave = () => setOpen(false);
  useLayer(true, () => (at > 0 ? go(at - 1) : leave()), true);

  // ------------------------------------------------------------ the egg
  const kcal = step === 'body' ? null : step === 'now' ? calculateBmr(profile, nowKg).bmr : plan.targetCalories;
  const level = (at + 1) / steps.length;
  const resting = step === 'now';
  const tell = useRef(onMaking);
  useEffect(() => { tell.current = onMaking; }, [onMaking]);
  useEffect(() => {
    tell.current({
      say: kcal === null ? { zh: '', en: '', kcal } : resting ? { zh: '躺着也要烧', en: 'Burned at rest', kcal } : { zh: '每天吃', en: 'Eat', kcal },
      level,
    });
  }, [kcal, level, resting]);
  useEffect(() => () => tell.current(null), []);
  const lean = (from: number, to: number) => onLean(Math.max(-0.3, Math.min(0.3, (to - from) * 0.12)));

  // ------------------------------------------------------------ the tapes
  const u = weightUnitLabel(unit);
  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(1));
  const back = (v: number) => Number(fromDisplayWeight(v, unit).toFixed(3));
  const range = { min: Math.ceil(toDisplayWeight(30, unit)), max: Math.floor(toDisplayWeight(250, unit)) };
  const way = Math.abs(goalKg - nowKg);
  // A figure and what it counts stay on one line
  const whole = (text: string) => text.replace(/ /g, '\u00a0');
  const by = weeks === null ? '' : whole(roughly(addDaysIso(today, weeks * 7), locale));
  const floor = lowestHealthyKg(heightCm);

  const heads: Record<Step, string> = {
    body: tr(locale, '先认识一下你', 'First, about you'),
    now: tr(locale, '现在多重？', 'What do you weigh?'),
    goal: tr(locale, '想到多少？', 'Where to?'),
    moves: tr(locale, '平时动得多吗？', 'How much do you move?'),
    start: weeks !== null
      ? tr(locale, `${by}到 ${whole(formatWeight(goalKg, unit))}`, `${whole(formatWeight(goalKg, unit))} by ${by}`)
      : growing(age) ? tr(locale, '先吃够，慢慢长', 'Eat enough and grow') : tr(locale, `守住 ${whole(formatWeight(nowKg, unit))}`, `Hold ${whole(formatWeight(nowKg, unit))}`),
  };

  return (
    <div className="setup">
      {/* On the page itself, so that nothing that moves takes it along */}
      {createPortal(<div className="setup-bar safe-top">
        <button type="button" onClick={() => go(at - 1)} aria-label={tr(locale, '上一步', 'Back')} className={cn('setup-side press', at === 0 && 'invisible')}>
          <ChevronLeft className="h-5 w-5" />
        </button>
        <div className="flex gap-2" role="img" aria-label={tr(locale, `第 ${at + 1} 步，共 ${steps.length} 步`, `Step ${at + 1} of ${steps.length}`)}>
          {steps.map((s, i) => <i key={s} className={cn('setup-dot', i <= at && 'is-on')} />)}
        </div>
        <button type="button" onClick={leave} aria-label={tr(locale, '先不填了', 'Not now')} className="setup-side press">
          <X className="h-5 w-5" />
        </button>
      </div>, document.body)}

      <div key={step} className="setup-step" style={{ '--side': `${side * 34}px` } as React.CSSProperties}>
        <div className="flex min-h-10 flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <h2 className="font-display break-keep text-[30px] leading-[1.18] text-ink lg:text-[38px]">{heads[step]}</h2>
          {step === 'body' && (
            <Segmented label={tr(locale, '性别，用来算基础代谢', 'Sex, used for resting burn')} value={gender} onChange={setGender} options={[{ id: 'female', label: tr(locale, '女', 'Female') }, { id: 'male', label: tr(locale, '男', 'Male') }]} />
          )}
          {(step === 'now' || step === 'goal') && (
            <Segmented label={tr(locale, '体重单位', 'Weight unit')} value={unit} onChange={setUnit} options={[{ id: 'kg', label: tr(locale, '公斤', 'kg') }, { id: 'jin', label: tr(locale, '斤', 'jin') }, { id: 'lbs', label: tr(locale, '磅', 'lbs') }]} />
          )}
        </div>

        {step === 'body' && (
          <>
            <div className="mt-4">
              <Figure value={heightCm} min={120} max={230} unit={tr(locale, 'cm', `cm, ${feet(heightCm)}`)} label={tr(locale, '身高，厘米', 'Height in centimetres')} onChange={setHeight} onEnter={next} />
              <Tape
                value={heightCm} min={120} max={230} step={1} gap={10}
                label={tr(locale, '滑动选身高', 'Slide to set your height')} text={`${heightCm} cm`} mark={String}
                onChange={(v) => { lean(heightCm, v); setHeight(v); }}
              />
            </div>
            <div className="mt-2">
              <Figure value={age} min={12} max={100} unit={tr(locale, '岁', 'years old')} label={tr(locale, '年龄', 'Age')} onChange={setAge} onEnter={next} />
              <Tape
                value={age} min={12} max={100} step={1} gap={14} every={5}
                label={tr(locale, '滑动选年龄', 'Slide to set your age')} text={String(age)} mark={String}
                onChange={(v) => { lean(age, v); setAge(v); }}
              />
            </div>
            {growing(age) && (
              <p className="mt-1 rounded-2xl bg-ink/7 px-4 py-3 text-sm leading-relaxed text-ink-2">
                {tr(locale, '还在长身体，这里只帮你记录和吃够，不设减重目标。想减的话先问医生。', 'While you are growing this will track and help you eat enough, with no weight-loss target. Ask a doctor first if you want to lose.')}
              </p>
            )}
          </>
        )}

        {step === 'now' && (
          <div className="mt-5">
            <Figure
              big digits={1} value={show(nowKg)} {...range} unit={u} slim={slimness(nowKg, heightCm)}
              label={tr(locale, `体重，单位${u}`, `Weight in ${u}`)} onChange={(v) => setWeight(back(v))} onEnter={next}
            />
            <p className="mb-2 mt-3 text-center text-sm text-ink-2">{tr(locale, '最近一次称的就行。', 'Your last reading will do.')}</p>
            <Tape
              value={show(nowKg)} {...range} step={0.1}
              label={tr(locale, '滑动选体重', 'Slide to set the weight')} text={formatWeight(nowKg, unit)} mark={(v) => String(Math.round(v))}
              onChange={(v) => { lean(show(nowKg), v); setWeight(back(v)); }}
            />
          </div>
        )}

        {step === 'goal' && (
          <div className="mt-5">
            <Figure
              big digits={1} value={show(goalKg)} {...range} unit={u} slim={slimness(goalKg, heightCm)}
              label={tr(locale, `目标体重，单位${u}`, `Goal weight in ${u}`)} onChange={(v) => setAim(back(v))} onEnter={next}
            />
            <p className="mb-2 mt-3 text-center text-sm text-ink-2" aria-live="polite">
              {direction === 0
                ? tr(locale, '和现在一样，帮你守住。', 'Same as now, so this will help you hold it.')
                : tr(locale, `比现在${direction < 0 ? '轻' : '重'} ${formatWeight(way, unit)}`, `${formatWeight(way, unit)} ${direction < 0 ? 'lighter' : 'heavier'} than now`)}
            </p>
            <Tape
              value={show(goalKg)} {...range} step={0.1}
              label={tr(locale, '滑动选目标', 'Slide to set the goal')} text={formatWeight(goalKg, unit)} mark={(v) => String(Math.round(v))}
              onChange={(v) => { lean(show(goalKg), v); setAim(back(v)); }}
            />
            {direction <= 0 && goalKg < floor && <div className="mt-2"><HealthyFloor heightCm={heightCm} unit={unit} /></div>}
          </div>
        )}

        {step === 'moves' && (
          <div className="mt-4 grid gap-1.5">
            {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).slice(0, 4).map((k) => (
              <Choice
                key={k} on={activity === k}
                title={tr(locale, ACTIVITY_MULTIPLIERS[k].labelZh, ACTIVITY_MULTIPLIERS[k].labelEn)}
                note={tr(locale, ACTIVITY_MULTIPLIERS[k].descZh, ACTIVITY_MULTIPLIERS[k].descEn)}
                onPick={() => {
                  onLean(0.25);
                  setActivity(k);
                  // Long enough to see what was picked
                  if (calm()) next();
                  else {
                    window.clearTimeout(wait.current);
                    wait.current = window.setTimeout(next, 260);
                  }
                }}
              />
            ))}
          </div>
        )}

        {step === 'start' && (
          <>
            <p className="mt-2 max-w-[44ch] text-sm leading-relaxed text-ink-2 lg:text-[15px]">
              {weeks !== null && tr(locale, `大约 ${weeks} 周。`, `About ${weeks} weeks. `)}
              {tr(locale, `每天吃 ${plan.targetCalories.toLocaleString()} 千卡，其中蛋白质 ${plan.proteinG} 克。`, `${plan.targetCalories.toLocaleString()} kcal a day, with ${plan.proteinG} g of protein.`)}
            </p>
            {direction !== 0 && (
              <div className="mt-4 grid gap-1.5" role="group" aria-label={tr(locale, '想多快', 'How fast')}>
                {pacesFor(direction).map((p) => (
                  <Choice
                    key={p.kg} on={Math.abs(profile.weeklyRateKg) === p.kg}
                    title={tr(locale, `${p.zh}，每周 ${formatWeight(p.kg, unit, 2)}`, `${p.en}, ${formatWeight(p.kg, unit, 2)} a week`)}
                    note={tr(locale, p.noteZh, p.noteEn)}
                    onPick={() => { onLean(0.25); setPace(p.kg); }}
                  />
                ))}
              </div>
            )}
            <div className="mt-4"><ClockChoice value={clock} onChange={setClock} /></div>
          </>
        )}
      </div>

      <div className="setup-foot">
        {step === 'start' ? (
          <>
            <Button size="lg" className="w-full" onClick={() => { if (isDemo || !syncing || stopCloudSync()) start(profile); }}>{tr(locale, '开始', 'Start')}</Button>
            <p className="mt-2.5 text-center text-xs leading-relaxed text-ink-3">
              {isDemo
                ? tr(locale, '示范数据会清掉。你的记录只存在这台设备。', 'The sample is cleared. Your records stay on this device.')
                : tr(locale, '现在的记录会清掉，清之前会自动存一份。', 'Your current records are cleared. A copy is kept first.')}
            </p>
          </>
        ) : (
          <Button size="lg" className="w-full" onClick={next}>{tr(locale, '下一步', 'Next')}</Button>
        )}
      </div>
    </div>
  );
}
