import { useState } from 'react';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { NumberField } from '@/components/ui/NumberField';
import { ClockChoice } from '@/components/ui/ClockChoice';
import { useHealthStore } from '@/store/useHealthStore';
import { ACTIVITY_MULTIPLIERS, calculateDailyTargetPlan } from '@/lib/nutrition';
import { addDaysIso, deviceIsOnBeijingTime, toLocalIsoDate } from '@/lib/date';
import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { tr } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { stopCloudSync } from '@/lib/stopSync';
import type { ActivityLevel, Gender, UserProfile } from '@/types/health';

const PACES = [
  { rate: -0.35, zh: '慢慢来', en: 'Gentle', noteZh: '几乎不觉得饿', noteEn: 'Barely hungry' },
  { rate: -0.5, zh: '正常速度', en: 'Steady', noteZh: '多数人坚持得住', noteEn: 'Most people can keep it' },
  { rate: -0.7, zh: '快一点', en: 'Faster', noteZh: '体重基数大的人适合', noteEn: 'If you have more to lose' },
  { rate: 0, zh: '不减了，保持', en: 'Hold', noteZh: '体重不变，练得更结实', noteEn: 'Same weight, fitter body' },
];

export function OnboardingModal() {
  const locale = useLocale();
  const setOpen = useHealthStore((s) => s.setOnboardingOpen);
  const start = useHealthStore((s) => s.resetToFreshProfile);
  const base = useHealthStore((s) => s.profile);
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const syncing = useHealthStore((s) => s.cloudSyncEnabled);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setUnit = useHealthStore((s) => s.setWeightUnit);

  const [name, setName] = useState('');
  const [gender, setGender] = useState<Gender>('female');
  const [age, setAge] = useState<number | null>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [nowKg, setNowKg] = useState<number | null>(null);
  const [goalKg, setGoalKg] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityLevel>('light');
  const [pickedRate, setRate] = useState(-0.5);
  // Outside China, English readers most likely want their own midnight
  const [clock, setClock] = useState<UserProfile['clock']>(() => base.clock ?? (locale === 'en' && !deviceIsOnBeijingTime() ? 'device' : undefined));

  const today = toLocalIsoDate();
  const u = weightUnitLabel(unit);
  const show = (kg: number | null) => (kg === null ? null : Number(toDisplayWeight(kg, unit).toFixed(1)));
  const minor = age !== null && age < 18;
  // Growing bodies get a maintenance target, never a deficit
  const rate = minor ? 0 : pickedRate;
  const ready = age !== null && height !== null && nowKg !== null && (rate === 0 || goalKg !== null);
  const lowestHealthy = height ? 18.5 * (height / 100) ** 2 : null;
  const goalTooLow = !minor && rate < 0 && goalKg !== null && lowestHealthy !== null && goalKg < lowestHealthy;
  const goalAbove = rate < 0 && goalKg !== null && nowKg !== null && goalKg >= nowKg;

  const profile: UserProfile = {
    ...base,
    name: name.trim() || tr(locale, '我', 'Me'),
    gender,
    age: age ?? 30,
    heightCm: height ?? 168,
    startWeightKg: nowKg ?? 68,
    targetWeightKg: rate === 0 ? (nowKg ?? 68) : (goalKg ?? nowKg ?? 62),
    bodyFatPct: null,
    activityLevel: activity,
    weeklyRateKg: rate,
    goalMode: rate < 0 ? 'lose' : 'maintain',
    calibratedTdee: null,
    calorieCyclingEnabled: false,
    clock,
  };
  const plan = ready ? calculateDailyTargetPlan(profile, profile.startWeightKg, today, 0) : null;
  const weeks = rate < 0 && nowKg && goalKg && nowKg > goalKg ? Math.ceil((nowKg - goalKg) / -rate) : null;
  const eta = weeks ? addDaysIso(today, weeks * 7) : null;

  const pick = 'flex w-full cursor-pointer items-baseline justify-between gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm transition';

  return (
    <Modal open onClose={() => setOpen(false)} title={tr(locale, '先认识一下你', 'First, about you')} subtitle={tr(locale, '填完就能用，以后都能改', 'Takes a minute. You can change it all later')} maxWidth="max-w-3xl">
      <div className="grid grid-cols-1 gap-7 md:grid-cols-[1fr_260px]">
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <label className="col-span-2 block text-xs text-ink-2 sm:col-span-1">
              {tr(locale, '怎么称呼你', 'Your name')}
              <input value={name} onChange={(e) => setName(e.target.value)} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
            </label>
            <NumberField live label={tr(locale, '年龄', 'Age')} min={12} max={100} optional value={age} onCommit={setAge} />
            <NumberField live label={tr(locale, '身高', 'Height')} suffix="cm" min={120} max={230} optional value={height} onCommit={setHeight} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Segmented label={tr(locale, '性别，用来算基础代谢', 'Sex, used for resting burn')} value={gender} onChange={setGender} options={[{ id: 'female', label: tr(locale, '女', 'Female') }, { id: 'male', label: tr(locale, '男', 'Male') }]} />
            <Segmented label={tr(locale, '体重单位', 'Weight unit')} value={unit} onChange={setUnit} options={[{ id: 'kg', label: tr(locale, '公斤', 'kg') }, { id: 'jin', label: tr(locale, '斤', 'jin') }, { id: 'lbs', label: tr(locale, '磅', 'lbs') }]} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField live label={tr(locale, '现在多重', 'Weight now')} suffix={u} step={0.1} min={toDisplayWeight(30, unit)} max={toDisplayWeight(300, unit)} optional value={show(nowKg)} onCommit={(v) => setNowKg(v === null ? null : Number(fromDisplayWeight(v, unit).toFixed(2)))} />
            {rate !== 0 && (
              <NumberField live label={tr(locale, '想到多少', 'Goal weight')} suffix={u} step={0.5} min={toDisplayWeight(35, unit)} max={toDisplayWeight(300, unit)} optional value={show(goalKg)} onCommit={(v) => setGoalKg(v === null ? null : Number(fromDisplayWeight(v, unit).toFixed(2)))} />
            )}
          </div>
          {goalTooLow && lowestHealthy !== null && (
            <p className="rounded-2xl bg-brine/16 px-4 py-3 text-sm leading-relaxed text-brine-t">
              {tr(locale, `按你的身高，低于 ${formatWeight(lowestHealthy, unit, 1)} 就偏瘦了。目标定在这上面更好。`, `For your height, anything under ${formatWeight(lowestHealthy, unit, 1)} is underweight. A goal above that is better for you.`)}
            </p>
          )}
          {goalAbove && (
            <p className="rounded-2xl bg-brine/16 px-4 py-3 text-sm text-brine-t">{tr(locale, '目标比现在还重，要减的话往下填。', 'That goal is above your weight now.')}</p>
          )}

          <fieldset>
            <legend className="text-xs text-ink-2">{tr(locale, '平时动得多吗', 'How active are you?')}</legend>
            <div className="mt-2 grid gap-1">
              {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).slice(0, 4).map((k) => (
                <button key={k} type="button" aria-pressed={activity === k} onClick={() => setActivity(k)} className={cn(pick, activity === k ? 'bg-ink text-canvas' : 'bg-ink/6 text-ink hover:bg-ink/10')}>
                  <span className="shrink-0 font-medium">{tr(locale, ACTIVITY_MULTIPLIERS[k].labelZh, ACTIVITY_MULTIPLIERS[k].labelEn)}</span>
                  <span className="text-right text-xs opacity-75">{tr(locale, ACTIVITY_MULTIPLIERS[k].descZh, ACTIVITY_MULTIPLIERS[k].descEn)}</span>
                </button>
              ))}
            </div>
          </fieldset>

          {minor ? (
            <p className="rounded-2xl bg-ink/7 px-4 py-3 text-sm leading-relaxed text-ink-2">
              {tr(locale, '还在长身体，这里只帮你记录和吃够，不设减重目标。想减的话先问医生。', 'While you are growing this will track and help you eat enough, with no weight-loss target. Ask a doctor first if you want to lose.')}
            </p>
          ) : (
            <fieldset>
              <legend className="text-xs text-ink-2">{tr(locale, '想多快', 'How fast?')}</legend>
              <div className="mt-2 grid grid-cols-1 gap-1 sm:grid-cols-2">
                {PACES.map((p) => (
                  <button key={p.rate} type="button" aria-pressed={pickedRate === p.rate} onClick={() => setRate(p.rate)} className={cn(pick, 'flex-col items-start gap-0.5', pickedRate === p.rate ? 'bg-ink text-canvas' : 'bg-ink/6 text-ink hover:bg-ink/10')}>
                    <span className="font-medium">
                      {tr(locale, p.zh, p.en)}
                      {p.rate !== 0 && <span className="font-normal opacity-75">{tr(locale, `，每周 ${formatWeight(-p.rate, unit, 2)}`, `, ${formatWeight(-p.rate, unit, 2)} a week`)}</span>}
                    </span>
                    <span className="text-xs opacity-75">{tr(locale, p.noteZh, p.noteEn)}</span>
                  </button>
                ))}
              </div>
            </fieldset>
          )}

          <ClockChoice value={clock} onChange={setClock} />
        </div>

        <aside className="flex flex-col items-center text-center md:sticky md:top-0 md:self-start">
          <div className={cn('relative flex h-[230px] w-[230px] items-center justify-center transition-opacity duration-500', !plan && 'opacity-60')}>
            <svg viewBox="0 0 230 230" className="absolute inset-0" aria-hidden="true">
              <path d="M115 8c38-4 74 14 92 46 17 30 14 72-8 100-20 26-52 62-94 60-40-2-70-26-86-58C3 124 4 84 24 54 43 26 78 12 115 8Z" className="fill-canvas dark:fill-egg-white" />
              <circle cx="115" cy="112" r="74" fill="var(--yolk)" />
              <path d="M66 96a52 52 0 0 1 26-32" fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="7" strokeLinecap="round" />
            </svg>
            <div className="relative -mt-1 text-on-yolk">
              <div className="text-xs">{tr(locale, '每天吃', 'Eat')}</div>
              <div className="text-[44px] font-bold leading-none">{plan ? plan.targetCalories.toLocaleString() : '?'}</div>
              <div className="mt-1 text-xs">{tr(locale, '千卡', 'kcal a day')}</div>
            </div>
          </div>
          <p className="mt-2 min-h-10 max-w-[24ch] text-balance text-sm leading-relaxed text-ink-2">
            {!plan
              ? tr(locale, '填完年龄、身高和体重就算得出来。', 'Add age, height and weight to see it.')
              : tr(
                  locale,
                  `其中蛋白质 ${plan.proteinG} 克。${eta ? `大约 ${weeks} 周，${Number(eta.slice(0, 4))} 年 ${Number(eta.slice(5, 7))} 月到目标。` : ''}`,
                  `${plan.proteinG} g of protein.${eta ? ` About ${weeks} weeks to your goal.` : ''}`,
                )}
          </p>
          <Button size="lg" className="mt-4 w-full" disabled={!plan || goalAbove} onClick={() => { if (isDemo || !syncing || stopCloudSync()) start(profile); }}>
            {tr(locale, '开始', 'Start')}
          </Button>
          <p className="mt-2 text-xs leading-relaxed text-ink-3">
            {isDemo
              ? tr(locale, '示范数据会清掉，记录只存在这台设备。', 'The sample is cleared. Records stay on this device.')
              : tr(locale, '现在的记录会清掉，清之前会自动存一份。', 'Your current records are cleared. A copy is kept first.')}
          </p>
        </aside>
      </div>
    </Modal>
  );
}
