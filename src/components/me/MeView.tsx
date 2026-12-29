import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { APP_VERSION } from '@/lib/appUpdater';
import { cn } from '@/lib/cn';
import { toLocalIsoDate, WEEKDAY_KEYS, WEEKDAY_LABELS_EN, WEEKDAY_LABELS_ZH } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { useInstallPrompt } from '@/lib/installPrompt';
import { withViewTransition } from '@/lib/motion';
import { ACTIVITY_MULTIPLIERS, ADULT_AGE, calculateDailyTargetPlan, calorieFloor, computeAdaptiveTdee } from '@/lib/nutrition';
import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { useWeightSeries, weightAsOf } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { MeSection } from '@/store/types';
import type { ActivityLevel, BmrAlgorithm, FastingProtocol, Gender, WeekdayKey } from '@/types/health';
import { Button, Caution, Collapse, Num, NumberField, Segmented, Slider } from '@/components/ui';
import { BackupSettings } from './BackupSettings';
import { SyncSettings } from './SyncSettings';

const BMR_OPTIONS: { id: BmrAlgorithm; name: string; zh: string; en: string }[] = [
  { id: 'mifflin', name: 'Mifflin-St Jeor', zh: '最通用，不知道选什么就选它', en: 'The usual choice' },
  { id: 'katch', name: 'Katch-McArdle', zh: '知道自己体脂率时更准', en: 'Better if you know your body fat' },
  { id: 'cunningham', name: 'Cunningham', zh: '肌肉多、训练量大的人', en: 'For muscular, highly active people' },
  { id: 'harris', name: 'Harris-Benedict', zh: '较早的经典公式', en: 'An older classic' },
];

const SPLITS: { id: string; zh: string; en: string; noteZh: string; noteEn: string; offsets: Record<WeekdayKey, number> }[] = [
  {
    id: 'even', zh: '每天一样', en: 'Same every day', noteZh: '最省心', noteEn: 'Simplest',
    offsets: { mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0, sun: 0 },
  },
  {
    id: 'weekend', zh: '周末多吃点', en: 'More at weekends', noteZh: '平时每天省 90，留给周六周日', noteEn: 'Save 90 on weekdays for Saturday and Sunday',
    offsets: { mon: -90, tue: -90, wed: -90, thu: -90, fri: -90, sat: 250, sun: 200 },
  },
  {
    id: 'training', zh: '练的那天多吃', en: 'More on training days', noteZh: '周二、周四、周六多一些', noteEn: 'Extra on Tuesday, Thursday and Saturday',
    offsets: { mon: -80, tue: 100, wed: -80, thu: 100, fri: -100, sat: 160, sun: -100 },
  },
];

const FASTING: { id: FastingProtocol; zh: string; en: string }[] = [
  { id: '14:10', zh: '晚 8 点到早 10 点不吃，新手从这个开始', en: '8 pm to 10 am. Start here' },
  { id: '16:8', zh: '晚 8 点到中午 12 点不吃', en: '8 pm to noon' },
  { id: '18:6', zh: '一天两餐，适应了再试', en: 'Two meals a day, once you are used to it' },
  { id: '20:4', zh: '很难吃够蛋白质，不建议长期', en: 'Hard to get enough protein. Not for long' },
];

function usePlan() {
  const profile = useHealthStore((s) => s.profile);
  const series = useWeightSeries();
  const today = toLocalIsoDate();
  const weightKg = weightAsOf(series, today, profile.startWeightKg);
  const plan = useMemo(
    () => calculateDailyTargetPlan({ ...profile, calorieCyclingEnabled: false }, weightKg, today, 0),
    [profile, weightKg, today],
  );
  return { profile, weightKg, plan, today };
}

/** One settings group: its name, what it is set to now, and the controls folded under it */
function Group({
  id, title, value, open, onToggle, children,
}: {
  id: MeSection;
  title: string;
  value: ReactNode;
  open: boolean;
  onToggle: (id: MeSection) => void;
  children: ReactNode;
}) {
  return (
    <section className="border-b border-line-2" data-open={open}>
      <h2>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`me-${id}`}
          onClick={() => onToggle(id)}
          className="flex w-full cursor-pointer items-center gap-4 py-4 text-left"
        >
          <span className="shrink-0 text-base font-semibold text-ink">{title}</span>
          <span className={cn('min-w-0 flex-1 truncate text-right text-sm text-ink-2 transition-opacity duration-200', open && 'opacity-0')}>{value}</span>
          <ChevronDown className="lp-chevron h-4 w-4 shrink-0 text-ink-3" />
        </button>
      </h2>
      <Collapse id={`me-${id}`} open={open}>
        <div className="pb-6 pt-1">{children}</div>
      </Collapse>
    </section>
  );
}

/** The number everything else serves, and the one lever most people ever need */
function DailyTarget() {
  const locale = useLocale();
  const { profile, weightKg, plan, today } = usePlan();
  const update = useHealthStore((s) => s.updateProfile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const adaptive = useMemo(() => computeAdaptiveTdee(profile, foodLogs, weightLogs, today), [profile, foodLogs, weightLogs, today]);
  const pct = (Math.abs(profile.weeklyRateKg) / Math.max(1, weightKg)) * 100;
  const floor = calorieFloor(profile.gender);
  const atFloor = plan.activeTdee + plan.dailyDeficitOrSurplus < floor;
  const minor = profile.age < ADULT_AGE;

  return (
    <section>
      <p className="text-sm text-ink-2">{tr(locale, `${profile.name}，每天吃`, `${profile.name}, each day`)}</p>
      <p className="mt-2 flex items-end gap-2.5 text-ink">
        <Num value={plan.targetCalories} className="block text-[88px] font-extrabold leading-[0.82] tracking-tight sm:text-[104px]" />
        <span className="pb-1 text-base text-ink-2">{tr(locale, '千卡', 'kcal')}</span>
      </p>

      <label className="mt-8 block">
        <span className="flex items-baseline justify-between gap-3">
          <span className="text-sm text-ink-2">{tr(locale, '想多快', 'How fast')}</span>
          <span className="text-base font-semibold text-ink">
            {profile.weeklyRateKg === 0 || plan.growthGuard
              ? tr(locale, '保持现在的体重', 'Hold this weight')
              : tr(
                  locale,
                  `每周${profile.weeklyRateKg < 0 ? '减' : '增'} ${formatWeight(Math.abs(profile.weeklyRateKg), unit, 2)}`,
                  `${profile.weeklyRateKg < 0 ? 'Lose' : 'Gain'} ${formatWeight(Math.abs(profile.weeklyRateKg), unit, 2)} a week`,
                )}
          </span>
        </span>
        <Slider
          min={minor ? 0 : -0.8}
          max={0.3}
          step={0.05}
          value={minor ? Math.max(0, profile.weeklyRateKg) : profile.weeklyRateKg}
          onChange={(e) => {
            const rate = Number(e.target.value);
            update({ weeklyRateKg: rate, goalMode: rate < 0 ? 'lose' : rate > 0 ? 'gain' : 'maintain' });
          }}
          className="mt-3 w-full"
        />
        <span className="mt-2 block text-xs leading-relaxed text-ink-3">
          {minor
            ? tr(locale, '还在长身体的年纪，这里不设减重目标，只帮你记录和吃够。想减的话先问医生。', 'While you are still growing there is no weight-loss target here, only tracking and eating enough. Ask a doctor first if you want to lose.')
            : profile.weeklyRateKg < 0
              ? pct > 0.9
                ? tr(locale, `相当于每周掉体重的 ${pct.toFixed(1)}%，偏快，容易饿也容易掉肌肉。`, `That is ${pct.toFixed(1)}% of body weight a week. Fast: expect hunger and some muscle loss.`)
                : tr(locale, `相当于每周掉体重的 ${pct.toFixed(1)}%，在比较好坚持的范围里。`, `That is ${pct.toFixed(1)}% of body weight a week, a pace most people can keep.`)
              : tr(locale, '体重稳住或慢慢长，适合练力量的阶段。', 'Holding or slowly gaining suits a strength phase.')}
        </span>
      </label>

      {atFloor && !minor && (
        <Caution className="mt-4">
          {tr(locale, `按这个速度算会低于 ${floor} 千卡，已经停在这条安全线上。想更快，靠多动，不靠再少吃。`, `This pace would go under ${floor} kcal, so it stops at that floor. To go faster, move more rather than eat less.`)}
        </Caution>
      )}

      <dl className="mt-6 divide-y divide-line text-sm">
        {[
          [plan.tdeeSource === 'adaptive' ? tr(locale, '每天消耗，按你的记录算的', 'Daily burn, from your log') : tr(locale, '每天消耗，公式估的', 'Daily burn, by formula'), plan.activeTdee.toLocaleString()],
          [tr(locale, '计划的差额', 'Planned gap'), `${plan.dailyDeficitOrSurplus > 0 ? '+' : ''}${plan.dailyDeficitOrSurplus.toLocaleString()}`],
          [tr(locale, '蛋白质、碳水、脂肪', 'Protein, carbs, fat'), `${plan.proteinG} · ${plan.carbsG} · ${plan.fatG} g`],
          ...(adaptive.projectedGoalDate && !plan.growthGuard ? [[tr(locale, '大概到目标的日子', 'Goal reached around'), adaptive.projectedGoalDate]] : []),
        ].map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3 py-2.5">
            <dt className="text-ink-2">{k}</dt>
            <dd className="font-semibold tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      {profile.calibratedTdee && (
        <Button size="sm" variant="ghost" className="-ml-3.5 mt-1" onClick={() => update({ calibratedTdee: null })}>
          {tr(locale, '改回公式估算', 'Go back to the formula')}
        </Button>
      )}
    </section>
  );
}

function BodySettings() {
  const locale = useLocale();
  const profile = useHealthStore((s) => s.profile);
  const update = useHealthStore((s) => s.updateProfile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const u = weightUnitLabel(unit);
  const lowestHealthy = 18.5 * (profile.heightCm / 100) ** 2;
  return (
    <>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
        <label className="block text-xs text-ink-2">
          {tr(locale, '怎么称呼你', 'Name')}
          <input value={profile.name} maxLength={40} onChange={(e) => update({ name: e.target.value })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
        </label>
        <label className="block text-xs text-ink-2">
          {tr(locale, '性别', 'Sex')}
          <select value={profile.gender} onChange={(e) => update({ gender: e.target.value as Gender })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base">
            <option value="male">{tr(locale, '男', 'Male')}</option>
            <option value="female">{tr(locale, '女', 'Female')}</option>
          </select>
        </label>
        <NumberField label={tr(locale, '年龄', 'Age')} value={profile.age} min={12} max={100} onCommit={(v) => v && update({ age: Math.round(v) })} />
        <NumberField label={tr(locale, '身高', 'Height')} suffix="cm" value={profile.heightCm} min={120} max={230} onCommit={(v) => v && update({ heightCm: v })} />
        <NumberField
          label={tr(locale, '起始体重', 'Start weight')} suffix={u} step={0.1} min={toDisplayWeight(30, unit)} max={toDisplayWeight(300, unit)}
          value={Number(toDisplayWeight(profile.startWeightKg, unit).toFixed(1))}
          onCommit={(v) => v && update({ startWeightKg: Number(fromDisplayWeight(v, unit).toFixed(2)) })}
        />
        <NumberField
          label={tr(locale, '目标体重', 'Goal weight')} suffix={u} step={0.5} min={toDisplayWeight(35, unit)} max={toDisplayWeight(300, unit)}
          value={Number(toDisplayWeight(profile.targetWeightKg, unit).toFixed(1))}
          onCommit={(v) => v && update({ targetWeightKg: Number(fromDisplayWeight(v, unit).toFixed(2)) })}
        />
        <NumberField className="col-span-2" label={tr(locale, '体脂率，可不填', 'Body fat, optional')} suffix="%" step={0.5} min={4} max={60} optional value={profile.bodyFatPct ?? null} onCommit={(v) => update({ bodyFatPct: v })} />
        <label className="col-span-2 block text-xs text-ink-2 sm:col-span-4">
          {tr(locale, '平时的活动量', 'Usual activity')}
          <select value={profile.activityLevel} onChange={(e) => update({ activityLevel: e.target.value as ActivityLevel })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base">
            {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).map((k) => (
              <option key={k} value={k}>
                {tr(locale, `${ACTIVITY_MULTIPLIERS[k].labelZh}：${ACTIVITY_MULTIPLIERS[k].descZh}`, ACTIVITY_MULTIPLIERS[k].labelEn)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {profile.weeklyRateKg < 0 && profile.age >= ADULT_AGE && profile.targetWeightKg < lowestHealthy && (
        <Caution className="mt-4">
          {tr(locale, `按你的身高，低于 ${formatWeight(lowestHealthy, unit, 1)} 就偏瘦了。目标定在这上面更好。`, `For your height, anything under ${formatWeight(lowestHealthy, unit, 1)} is underweight. A goal above that is better for you.`)}
        </Caution>
      )}
    </>
  );
}

function splitOf(on: boolean, offsets: Record<WeekdayKey, number>) {
  if (!on || WEEKDAY_KEYS.every((k) => !offsets[k])) return SPLITS[0];
  return SPLITS.find((p) => WEEKDAY_KEYS.every((k) => (offsets[k] ?? 0) === p.offsets[k])) ?? null;
}

function WeekSettings() {
  const locale = useLocale();
  const { profile, plan } = usePlan();
  const update = useHealthStore((s) => s.updateProfile);
  const floor = calorieFloor(profile.gender);
  const on = profile.calorieCyclingEnabled;
  const net = WEEKDAY_KEYS.reduce((s, k) => s + (profile.calorieCyclingOffsets[k] ?? 0), 0);
  const current = splitOf(on, profile.calorieCyclingOffsets);

  return (
    <>
      <p className="max-w-[60ch] text-sm leading-relaxed text-ink-2">
        {tr(locale, '一周吃的总量不变，把多一点的日子挪到聚餐或训练那天。也可以上下拖动每一天。', 'Same weekly total, with more on the days you train or eat out. You can also drag each day up or down.')}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        {SPLITS.map((p) => {
          const same = current?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              aria-pressed={same}
              onClick={() => update({ calorieCyclingEnabled: p.id !== 'even', calorieCyclingOffsets: p.offsets })}
              className={cn('lp-press cursor-pointer rounded-2xl px-4 py-3 text-left', same ? 'bg-yolk text-on-yolk' : 'bg-ink/8 text-ink hover:bg-ink/14')}
            >
              <span className="block text-sm font-semibold">{tr(locale, p.zh, p.en)}</span>
              <span className={cn('mt-0.5 block text-xs', same ? 'opacity-80' : 'text-ink-3')}>{tr(locale, p.noteZh, p.noteEn)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-7 grid grid-cols-7 gap-1 sm:gap-3">
        {WEEKDAY_KEYS.map((k) => {
          const v = on ? (profile.calorieCyclingOffsets[k] ?? 0) : 0;
          const kcal = Math.max(floor, plan.targetCalories + v);
          const h = 28 + ((v + 250) / 550) * 72;
          return (
            <div key={k} className="flex flex-col items-center">
              <span className="text-xs font-semibold tabular-nums text-ink sm:text-sm">{kcal.toLocaleString()}</span>
              <span className="text-xs tabular-nums text-ink-3">{v === 0 ? ' ' : `${v > 0 ? '+' : ''}${v}`}</span>
              <div className="relative mt-2 h-36 w-full max-w-14">
                <div
                  className="absolute inset-x-0 bottom-0 rounded-xl bg-yolk transition-[height,opacity] duration-300 ease-[var(--ease-out)]"
                  style={{ height: `${h}%`, opacity: v > 0 ? 1 : v < 0 ? 0.5 : 0.75 }}
                />
                <Slider
                  min={-250}
                  max={300}
                  step={10}
                  value={v}
                  onChange={(e) => update({ calorieCyclingEnabled: true, calorieCyclingOffsets: { ...profile.calorieCyclingOffsets, [k]: Number(e.target.value) } })}
                  aria-label={tr(locale, `${WEEKDAY_LABELS_ZH[k]}调整多少千卡`, `${WEEKDAY_LABELS_EN[k]} kcal adjustment`)}
                  className="absolute inset-0 h-full w-full cursor-ns-resize opacity-0 focus-visible:opacity-40"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl', touchAction: 'none' }}
                />
              </div>
              <span className="mt-2 text-xs text-ink-2">{tr(locale, WEEKDAY_LABELS_ZH[k], WEEKDAY_LABELS_EN[k])}</span>
            </div>
          );
        })}
      </div>
      <p className={cn('mt-5 text-sm', on && Math.abs(net) > 150 ? 'text-brine-t' : 'text-ink-2')}>
        {!on || Math.abs(net) <= 150
          ? tr(locale, '一周加起来和原计划一样。', 'The week adds up to the original plan.')
          : tr(
              locale,
              `一周加起来${net > 0 ? '多' : '少'}了 ${Math.abs(net)} 千卡，速度会${net > 0 ? '慢' : '快'}一点。`,
              `The week is ${Math.abs(net)} kcal ${net > 0 ? 'over' : 'under'} plan, so progress will be a little ${net > 0 ? 'slower' : 'faster'}.`,
            )}
      </p>
    </>
  );
}

function FastingSettings() {
  const locale = useLocale();
  const protocol = useHealthStore((s) => s.profile.fastingProtocol);
  const update = useHealthStore((s) => s.updateProfile);
  return (
    <>
      <div className="divide-y divide-line">
        {FASTING.map((p) => (
          <label key={p.id} className="flex cursor-pointer items-center gap-3 py-2.5">
            <input type="radio" name="fast" checked={protocol === p.id} onChange={() => update({ fastingProtocol: p.id })} className="h-4 w-4 accent-[var(--yolk)]" />
            <span className="w-12 text-base font-bold tabular-nums text-ink">{p.id}</span>
            <span className="text-xs leading-snug text-ink-2">{tr(locale, p.zh, p.en)}</span>
          </label>
        ))}
      </div>
      <p className="mt-3 max-w-[64ch] text-xs leading-relaxed text-ink-3">
        {tr(
          locale,
          '断食只是控制进食时间的办法，瘦不瘦看全天总量。怀孕、哺乳、未成年、有糖尿病或吃过饮食失调苦头的人不要用。',
          'Fasting only limits when you eat; total intake decides weight. Skip it if you are pregnant, breastfeeding, under 18, diabetic or have had an eating disorder.',
        )}
      </p>
    </>
  );
}

function TargetSettings() {
  const locale = useLocale();
  const { profile, plan } = usePlan();
  const update = useHealthStore((s) => s.updateProfile);
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <NumberField label={tr(locale, '每天喝水', 'Water a day')} suffix="ml" step={100} min={1000} max={6000} value={profile.waterTargetMl} onCommit={(v) => v && update({ waterTargetMl: Math.round(v) })} />
        <NumberField label={tr(locale, '每天步数', 'Steps a day')} step={500} min={2000} max={40000} value={profile.stepTarget} onCommit={(v) => v && update({ stepTarget: Math.round(v) })} />
        <NumberField label={tr(locale, '想睡几小时', 'Sleep goal')} suffix="h" step={0.5} min={5} max={11} value={profile.sleepTargetHours} onCommit={(v) => v && update({ sleepTargetHours: v })} />
      </div>
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <label className="block">
          <span className="flex justify-between text-sm">
            <span className="text-ink-2">{tr(locale, '每公斤体重吃多少蛋白质', 'Protein per kg')}</span>
            <strong className="font-semibold tabular-nums text-ink">{profile.proteinPerKg.toFixed(1)} g</strong>
          </span>
          <Slider min={1.2} max={2.4} step={0.1} value={profile.proteinPerKg} onChange={(e) => update({ proteinPerKg: Number(e.target.value) })} className="mt-3 w-full" />
        </label>
        <label className="block">
          <span className="flex justify-between text-sm">
            <span className="text-ink-2">{tr(locale, '运动消耗加回多少到饮食', 'Exercise added back to food')}</span>
            <strong className="font-semibold tabular-nums text-ink">{Math.round(profile.exerciseEatBackRatio * 100)}%</strong>
          </span>
          <Slider min={0} max={1} step={0.1} value={profile.exerciseEatBackRatio} onChange={(e) => update({ exerciseEatBackRatio: Number(e.target.value) })} className="mt-3 w-full" />
          <span className="mt-1.5 block text-xs text-ink-3">{tr(locale, '手表和公式常把运动消耗估高，加回一部分更稳。', 'Watches and formulas often overestimate, so a part is safer.')}</span>
        </label>
      </div>
      <fieldset>
        <legend className="text-sm text-ink-2">{tr(locale, '基础代谢的计算公式', 'Resting burn formula')}</legend>
        <div className="mt-2 divide-y divide-line border-y border-line">
          {BMR_OPTIONS.map((o) => (
            <label key={o.id} className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
              <input type="radio" name="bmr" checked={profile.bmrAlgorithm === o.id} onChange={() => update({ bmrAlgorithm: o.id })} className="h-4 w-4 accent-[var(--yolk)]" />
              <span className="font-medium text-ink">{o.name}</span>
              <span className="text-xs text-ink-3">{tr(locale, o.zh, o.en)}</span>
            </label>
          ))}
        </div>
        {plan.bmrCalc.fallbackNotice && <p className="mt-2 text-xs text-brine-t">{plan.bmrCalc.fallbackNotice}</p>}
      </fieldset>
    </div>
  );
}

function LookSettings() {
  const locale = useLocale();
  const theme = useHealthStore((s) => s.preferences.theme);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setTheme = useHealthStore((s) => s.setTheme);
  const setLocale = useHealthStore((s) => s.setLocale);
  const setWeightUnit = useHealthStore((s) => s.setWeightUnit);
  const row = 'flex flex-wrap items-center justify-between gap-3 py-2.5';
  return (
    <div className="divide-y divide-line">
      <div className={row}>
        <span className="text-sm text-ink-2">{tr(locale, '外观', 'Appearance')}</span>
        <Segmented
          label={tr(locale, '外观', 'Appearance')}
          value={theme}
          onChange={(t) => withViewTransition(() => setTheme(t))}
          options={[{ id: 'dark', label: tr(locale, '深色', 'Dark') }, { id: 'light', label: tr(locale, '浅色', 'Light') }]}
        />
      </div>
      <div className={row}>
        <span className="text-sm text-ink-2">{tr(locale, '语言', 'Language')}</span>
        <Segmented label={tr(locale, '语言', 'Language')} value={locale} onChange={setLocale} options={[{ id: 'zh', label: '中文' }, { id: 'en', label: 'English' }]} />
      </div>
      <div className={row}>
        <span className="text-sm text-ink-2">{tr(locale, '体重单位', 'Weight unit')}</span>
        <Segmented
          label={tr(locale, '体重单位', 'Weight unit')}
          value={unit}
          onChange={setWeightUnit}
          options={[{ id: 'kg', label: tr(locale, '公斤', 'kg') }, { id: 'jin', label: tr(locale, '斤', 'jin') }, { id: 'lbs', label: tr(locale, '磅', 'lbs') }]}
        />
      </div>
    </div>
  );
}

function AppSettings() {
  const locale = useLocale();
  const openSheet = useHealthStore((s) => s.openSheet);
  const install = useInstallPrompt();
  return (
    <div className="flex flex-wrap gap-2">
      {install && <Button onClick={() => void install()}>{tr(locale, '安装到桌面', 'Install app')}</Button>}
      <Button variant="subtle" onClick={() => openSheet({ kind: 'apps' })}>{tr(locale, '手机和电脑版，检查更新', 'Phone and desktop apps, updates')}</Button>
      <Button variant="subtle" className="max-md:hidden" onClick={() => openSheet({ kind: 'shortcuts' })}>{tr(locale, '键盘快捷键', 'Keyboard shortcuts')}</Button>
    </div>
  );
}

/** Your number, then everything that shapes it, each group saying what it is set to */
export function MeView() {
  const locale = useLocale();
  const profile = useHealthStore((s) => s.profile);
  const prefs = useHealthStore((s) => s.preferences);
  const asked = useHealthStore((s) => s.meSection);
  const openMe = useHealthStore((s) => s.openMe);
  const syncOn = useHealthStore((s) => s.cloudSyncEnabled);
  const syncStatus = useHealthStore((s) => s.cloudSyncStatus);
  const records = useHealthStore((s) => s.foodLogs.length + s.weightLogs.length + s.exerciseLogs.length + s.waterLogs.length + s.sleepLogs.length);
  const [open, setOpen] = useState<MeSection | null>(asked);
  const unit = prefs.weightUnit ?? 'kg';

  // Another part of the app can ask for a group, e.g. the sync button in the rail
  useEffect(() => {
    if (!asked) return;
    setOpen(asked);
    openMe(null);
    window.requestAnimationFrame(() => document.getElementById(`me-${asked}`)?.parentElement?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }, [asked, openMe]);

  const toggle = (id: MeSection) => setOpen((cur) => (cur === id ? null : id));
  const split = splitOf(profile.calorieCyclingEnabled, profile.calorieCyclingOffsets);
  const g = (id: MeSection) => ({ id, open: open === id, onToggle: toggle });

  return (
    <div className="grid gap-x-16 gap-y-10 lg:grid-cols-12 lg:items-start">
      <div className="lg:sticky lg:top-24 lg:col-span-5">
        <DailyTarget />
      </div>

      <div className="border-t border-line-2 lg:col-span-7">
        <Group
          {...g('body')}
          title={tr(locale, '身体和目标', 'Body and goal')}
          value={tr(
            locale,
            `${profile.gender === 'male' ? '男' : '女'}，${profile.age} 岁，${profile.heightCm} cm，目标 ${formatWeight(profile.targetWeightKg, unit, 1)}`,
            `${profile.gender === 'male' ? 'Male' : 'Female'}, ${profile.age}, ${profile.heightCm} cm, goal ${formatWeight(profile.targetWeightKg, unit, 1)}`,
          )}
        >
          <BodySettings />
        </Group>
        <Group {...g('week')} title={tr(locale, '一周怎么分', 'Across the week')} value={split ? tr(locale, split.zh, split.en) : tr(locale, '自己调的', 'Custom')}>
          <WeekSettings />
        </Group>
        <Group {...g('fasting')} title={tr(locale, '断食窗口', 'Fasting window')} value={profile.fastingProtocol === 'custom' ? `${profile.customFastingHours} h` : profile.fastingProtocol}>
          <FastingSettings />
        </Group>
        <Group
          {...g('targets')}
          title={tr(locale, '喝水、步数和算法', 'Water, steps and maths')}
          value={tr(locale, `${profile.waterTargetMl.toLocaleString()} ml，${profile.stepTarget.toLocaleString()} 步`, `${profile.waterTargetMl.toLocaleString()} ml, ${profile.stepTarget.toLocaleString()} steps`)}
        >
          <TargetSettings />
        </Group>
        <Group
          {...g('sync')}
          title={tr(locale, '多设备同步', 'Sync devices')}
          value={
            !syncOn
              ? tr(locale, '没开', 'Off')
              : syncStatus === 'error'
                ? <span className="text-brine-t">{tr(locale, '没同步上', 'Failed')}</span>
                : syncStatus === 'syncing'
                  ? tr(locale, '同步中', 'Syncing')
                  : syncStatus === 'offline'
                    ? tr(locale, '离线，联网后同步', 'Offline')
                    : <span className="text-leaf-t">{tr(locale, '开着', 'On')}</span>
          }
        >
          <SyncSettings />
        </Group>
        <Group {...g('backup')} title={tr(locale, '备份和导出', 'Backup and export')} value={tr(locale, `${records.toLocaleString()} 条记录`, `${records.toLocaleString()} records`)}>
          <BackupSettings />
        </Group>
        <Group
          {...g('look')}
          title={tr(locale, '外观和语言', 'Look and language')}
          value={`${prefs.theme === 'dark' ? tr(locale, '深色', 'Dark') : tr(locale, '浅色', 'Light')}，${locale === 'en' ? 'English' : '中文'}，${weightUnitLabel(unit)}`}
        >
          <LookSettings />
        </Group>
        <Group {...g('app')} title={tr(locale, '应用', 'App')} value={`${tr(locale, '轻律', 'LeanPulse')} ${APP_VERSION}`}>
          <AppSettings />
        </Group>
      </div>
    </div>
  );
}
