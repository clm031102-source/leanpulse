import { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';
import { toLocalIsoDate, WEEKDAY_KEYS, WEEKDAY_LABELS_EN, WEEKDAY_LABELS_ZH } from '@/lib/date';
import { goalDirection, goalReached, tooLight } from '@/lib/goal';
import { tr } from '@/lib/i18n';
import { ACTIVITY_MULTIPLIERS, calculateDailyTargetPlan, computeAdaptiveTdee } from '@/lib/nutrition';
import { formatWeight, fromDisplayWeight, toDisplayWeight, weightUnitLabel } from '@/lib/units';
import { weightAsOf } from '@/lib/dayMarks';
import { useWeightSeries } from '@/lib/useDayData';
import type { ActivityLevel, BmrAlgorithm, FastingProtocol, Gender, WeekdayKey } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { NumberField } from '@/components/ui/NumberField';
import { Button, Card, PanelTitle, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { Slider } from '@/components/ui/Slider';
import { ClockChoice } from '@/components/ui/ClockChoice';
import { HealthyFloor } from '@/components/ui/HealthyFloor';
import { CloudSyncCard } from './CloudSyncCard';
import { DataVault } from './DataVault';

type Section = 'goal' | 'week' | 'data';

const BMR_OPTIONS: { id: BmrAlgorithm; name: string; zh: string; en: string }[] = [
  { id: 'mifflin', name: 'Mifflin-St Jeor', zh: '最通用，不知道选什么就选它', en: 'The usual choice' },
  { id: 'katch', name: 'Katch-McArdle', zh: '知道自己体脂率时更准', en: 'Better if you know your body fat' },
  { id: 'cunningham', name: 'Cunningham', zh: '肌肉多、训练量大的人', en: 'For muscular, highly active people' },
  { id: 'harris', name: 'Harris-Benedict', zh: '较早的经典公式', en: 'An older classic' },
];

const PRESETS: { zh: string; en: string; noteZh: string; noteEn: string; offsets: Record<WeekdayKey, number> }[] = [
  {
    zh: '每天一样', en: 'Same every day', noteZh: '最省心', noteEn: 'Simplest',
    offsets: { mon: 0, tue: 0, wed: 0, thu: 0, fri: 0, sat: 0, sun: 0 },
  },
  {
    zh: '周末多吃点', en: 'More at weekends', noteZh: '平时每天省 90，留给周六周日', noteEn: 'Save 90 on weekdays for Saturday and Sunday',
    offsets: { mon: -90, tue: -90, wed: -90, thu: -90, fri: -90, sat: 250, sun: 200 },
  },
  {
    zh: '练的那天多吃', en: 'More on training days', noteZh: '周二、周四、周六多一些', noteEn: 'Extra on Tuesday, Thursday and Saturday',
    offsets: { mon: -80, tue: 100, wed: -80, thu: 100, fri: -100, sat: 160, sun: -100 },
  },
];

const FASTING: { id: FastingProtocol; zh: string; en: string }[] = [
  { id: '14:10', zh: '晚 8 点到早 10 点不吃，新手从这个开始', en: '8 pm to 10 am. Start here' },
  { id: '16:8', zh: '晚 8 点到中午 12 点不吃', en: '8 pm to noon' },
  { id: '18:6', zh: '一天两餐，适应了再试', en: 'Two meals a day, once you are used to it' },
  { id: '20:4', zh: '很难吃够蛋白质，不建议长期', en: 'Hard to get enough protein. Not for long' },
];

export function PlanView() {
  const locale = useLocale();
  const [section, setSection] = useState<Section>('goal');
  return (
    <div className="space-y-6">
      <Segmented<Section>
        label={tr(locale, '方案和数据', 'Plan and data')}
        value={section}
        onChange={setSection}
        options={[
          { id: 'goal', label: tr(locale, '目标', 'Goal') },
          { id: 'week', label: tr(locale, '每周怎么分', 'Week') },
          { id: 'data', label: tr(locale, '同步和备份', 'Sync & backup') },
        ]}
      />
      <div key={section} className="fade-in">
        {section === 'goal' && <GoalSection />}
        {section === 'week' && <WeekSection />}
        {section === 'data' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:items-start">
            <CloudSyncCard />
            <DataVault />
          </div>
        )}
      </div>
    </div>
  );
}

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

function GoalSection() {
  const locale = useLocale();
  const { profile, weightKg, plan, today } = usePlan();
  const update = useHealthStore((s) => s.updateProfile);
  const unit = useHealthStore((s) => s.preferences.weightUnit ?? 'kg');
  const setWeightUnit = useHealthStore((s) => s.setWeightUnit);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const [more, setMore] = useState(false);
  const u = weightUnitLabel(unit);
  const adaptive = useMemo(() => computeAdaptiveTdee(profile, foodLogs, weightLogs, today), [profile, foodLogs, weightLogs, today]);
  const pct = (Math.abs(profile.weeklyRateKg) / weightKg) * 100;
  const floor = profile.gender === 'male' ? 1400 : 1200;
  const atFloor = plan.activeTdee + plan.dailyDeficitOrSurplus < floor;
  const goalTooLow = profile.weeklyRateKg < 0 && tooLight(profile, profile.targetWeightKg);
  const mayGoFaster = !goalTooLow && !tooLight(profile, weightKg);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
      <Card className="lg:col-span-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PanelTitle zh="你和你的目标" en="You and your goal" />
          <Segmented
            label={tr(locale, '体重单位', 'Weight unit')}
            value={unit}
            onChange={setWeightUnit}
            options={[{ id: 'kg', label: 'kg' }, { id: 'jin', label: tr(locale, '斤', 'jin') }, { id: 'lbs', label: 'lbs' }]}
          />
        </div>
        <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-4">
          <label className="block text-xs text-ink-2">
            {tr(locale, '怎么称呼你', 'Name')}
            <input value={profile.name} onChange={(e) => update({ name: e.target.value })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
          </label>
          <label className="block text-xs text-ink-2">
            {tr(locale, '性别', 'Sex')}
            <select value={profile.gender} onChange={(e) => update({ gender: e.target.value as Gender })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base">
              <option value="male">{tr(locale, '男', 'Male')}</option>
              <option value="female">{tr(locale, '女', 'Female')}</option>
            </select>
          </label>
          <NumberField label={tr(locale, '年龄', 'Age')} value={profile.age} min={14} max={100} onCommit={(v) => v && update({ age: Math.round(v) })} />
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
          <NumberField label={tr(locale, '体脂率，可不填', 'Body fat, optional')} suffix="%" step={0.5} min={4} max={60} optional value={profile.bodyFatPct ?? null} onCommit={(v) => update({ bodyFatPct: v })} />
          <NumberField label={tr(locale, '每天喝水', 'Water a day')} suffix="ml" step={100} min={1000} max={6000} value={profile.waterTargetMl} onCommit={(v) => v && update({ waterTargetMl: v })} />
          <NumberField label={tr(locale, '每天步数', 'Steps a day')} step={500} min={2000} max={40000} value={profile.stepTarget} onCommit={(v) => v && update({ stepTarget: v })} />
          <label className="col-span-2 block text-xs text-ink-2 sm:col-span-3">
            {tr(locale, '平时的活动量', 'Usual activity')}
            <select value={profile.activityLevel} onChange={(e) => update({ activityLevel: e.target.value as ActivityLevel })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base">
              {(Object.keys(ACTIVITY_MULTIPLIERS) as ActivityLevel[]).map((k) => (
                <option key={k} value={k}>
                  {tr(locale, `${ACTIVITY_MULTIPLIERS[k].labelZh}：${ACTIVITY_MULTIPLIERS[k].descZh}`, `${ACTIVITY_MULTIPLIERS[k].labelEn}: ${ACTIVITY_MULTIPLIERS[k].descEn}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="col-span-2 empty:hidden sm:col-span-4">
            <ClockChoice value={profile.clock} onChange={(clock) => update({ clock })} />
          </div>
          {goalTooLow && <div className="col-span-2 sm:col-span-4"><HealthyFloor heightCm={profile.heightCm} unit={unit} /></div>}
        </div>

        <label className="mt-7 block">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-sm text-ink-2">{tr(locale, '想多快', 'How fast')}</span>
            <span className="text-lg font-bold text-ink">
              {profile.weeklyRateKg === 0
                ? tr(locale, '保持现在的体重', 'Hold this weight')
                : tr(
                    locale,
                    `每周${profile.weeklyRateKg < 0 ? '减' : '增'} ${formatWeight(Math.abs(profile.weeklyRateKg), unit, 2)}`,
                    `${profile.weeklyRateKg < 0 ? 'Lose' : 'Gain'} ${formatWeight(Math.abs(profile.weeklyRateKg), unit, 2)} a week`,
                  )}
            </span>
          </span>
          <Slider min={-0.8} max={0.3} step={0.05} value={profile.weeklyRateKg} onChange={(e) => update({ weeklyRateKg: Number(e.target.value) })} className="mt-3 w-full" />
          <span className="mt-1.5 block text-xs leading-relaxed text-ink-3">
            {profile.weeklyRateKg < 0
              ? pct > 0.9
                ? tr(locale, `相当于每周掉体重的 ${pct.toFixed(1)}%，偏快，容易饿也容易掉肌肉。`, `That is ${pct.toFixed(1)}% of body weight a week. Fast: expect hunger and some muscle loss.`)
                : tr(locale, `相当于每周掉体重的 ${pct.toFixed(1)}%，在比较好坚持的范围里。`, `That is ${pct.toFixed(1)}% of body weight a week, a pace most people can keep.`)
              : tr(locale, '体重稳住或慢慢长，适合练力量的阶段。', 'Holding or slowly gaining suits a strength phase.')}
          </span>
        </label>

        {profile.age < 18 && (
          <p className="mt-4 rounded-2xl bg-brine/16 px-4 py-3 text-sm text-brine-t">
            {tr(locale, '还在长身体的年纪，控制体重要先问医生，这里的数字不适合直接照做。', 'While you are still growing, ask a doctor before trying to lose weight. These numbers are not meant for you to follow alone.')}
          </p>
        )}

        <button type="button" aria-expanded={more} onClick={() => setMore((v) => !v)} className="mt-6 flex w-full cursor-pointer items-center justify-between border-t border-line pt-4 text-sm text-ink-2 hover:text-ink">
          {tr(locale, '更细的设置：蛋白质、运动加回、计算公式', 'More: protein, exercise credit, formula')}
          <ChevronDown className={cn('h-4 w-4 transition-transform', more && 'rotate-180')} />
        </button>
        {more && (
          <div className="fade-in mt-5 space-y-6">
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <label className="block">
                <span className="flex justify-between text-sm">
                  <span className="text-ink-2">{tr(locale, '每公斤体重吃多少蛋白质', 'Protein per kg')}</span>
                  <strong className="font-semibold text-ink">{profile.proteinPerKg.toFixed(1)} g</strong>
                </span>
                <Slider min={1.2} max={2.4} step={0.1} value={profile.proteinPerKg} onChange={(e) => update({ proteinPerKg: Number(e.target.value) })} className="mt-3 w-full" />
              </label>
              <label className="block">
                <span className="flex justify-between text-sm">
                  <span className="text-ink-2">{tr(locale, '运动消耗加回多少到饮食', 'Exercise added back to food')}</span>
                  <strong className="font-semibold text-ink">{Math.round(profile.exerciseEatBackRatio * 100)}%</strong>
                </span>
                <Slider min={0} max={1} step={0.1} value={profile.exerciseEatBackRatio} onChange={(e) => update({ exerciseEatBackRatio: Number(e.target.value) })} className="mt-3 w-full" />
                <span className="mt-1 block text-xs text-ink-3">{tr(locale, '手表和公式常把运动消耗估高，加回一部分更稳。', 'Watches and formulas often overestimate, so a part is safer.')}</span>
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
              {plan.bmrCalc.fallbackNotice && <p className="mt-2 text-xs text-brine-t">{tr(locale, plan.bmrCalc.fallbackNotice, plan.bmrCalc.fallbackNoticeEn ?? '')}</p>}
            </fieldset>
          </div>
        )}
      </Card>

      <div className="space-y-5 lg:col-span-5">
        <Card>
          <PanelTitle zh="所以每天吃" en="So each day" />
          <p className="mt-3 flex items-baseline gap-2">
            <strong className="text-[64px] font-extrabold leading-none tracking-tight text-ink">{plan.targetCalories.toLocaleString()}</strong>
            <span className="text-base text-ink-2">{tr(locale, '千卡', 'kcal')}</span>
          </p>
          <dl className="mt-5 divide-y divide-line text-sm">
            {[
              [plan.tdeeSource === 'adaptive' ? tr(locale, '每天消耗，按你的记录算的', 'Daily burn, from your log') : tr(locale, '每天消耗，公式估的', 'Daily burn, by formula'), plan.activeTdee.toLocaleString()],
              [tr(locale, '计划的差额', 'Planned gap'), `${plan.dailyDeficitOrSurplus > 0 ? '+' : ''}${plan.dailyDeficitOrSurplus.toLocaleString()}`],
              [tr(locale, '蛋白质', 'Protein'), `${plan.proteinG} g`],
              [tr(locale, '碳水', 'Carbs'), `${plan.carbsG} g`],
              [tr(locale, '脂肪', 'Fat'), `${plan.fatG} g`],
              ...(goalDirection(profile) === 0 ? [] : goalReached(profile, weightKg) ? [[tr(locale, '到目标的日子', 'Goal'), tr(locale, '已经到了', 'Reached')]] : adaptive.projectedGoalDate ? [[adaptive.goalDateByPlan ? tr(locale, '照计划到目标的日子', 'Goal reached, to plan') : tr(locale, '大概到目标的日子', 'Goal reached around'), adaptive.projectedGoalDate]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-3 py-2">
                <dt className="text-ink-2">{k}</dt>
                <dd className="font-semibold text-ink">{v}</dd>
              </div>
            ))}
          </dl>
          {atFloor && (
            <p className="mt-3 text-xs leading-relaxed text-brine-t">
              {tr(locale, `按这个速度算会低于 ${floor.toLocaleString()} 千卡，已经停在这条安全线上。`, `This pace would go under ${floor.toLocaleString()} kcal, so it stops at that floor.`)}
              {mayGoFaster && tr(locale, '想更快，靠多动，不靠再少吃。', ' To go faster, move more rather than eat less.')}
            </p>
          )}
          {profile.calibratedTdee && (
            <Button size="sm" variant="ghost" className="-ml-3.5 mt-2" onClick={() => update({ calibratedTdee: null })}>
              {tr(locale, '改回公式估算', 'Go back to the formula')}
            </Button>
          )}
        </Card>

        <Card>
          <PanelTitle zh="断食窗口" en="Fasting window" />
          <div className="mt-3 divide-y divide-line">
            {FASTING.map((p) => (
              <label key={p.id} className="flex cursor-pointer items-center gap-3 py-2.5">
                <input type="radio" name="fast" checked={profile.fastingProtocol === p.id} onChange={() => update({ fastingProtocol: p.id })} className="h-4 w-4 accent-[var(--yolk)]" />
                <span className="w-12 text-base font-bold text-ink">{p.id}</span>
                <span className="text-xs leading-snug text-ink-2">{tr(locale, p.zh, p.en)}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs leading-relaxed text-ink-3">
            {tr(
              locale,
              '断食只是控制进食时间的办法，瘦不瘦看全天总量。怀孕、哺乳、有糖尿病或吃过饮食失调苦头的人不要用。',
              'Fasting only limits when you eat; total intake decides weight. Skip it if you are pregnant, breastfeeding, diabetic or have had an eating disorder.',
            )}
          </p>
        </Card>
      </div>
    </div>
  );
}

function WeekSection() {
  const locale = useLocale();
  const { profile, plan } = usePlan();
  const update = useHealthStore((s) => s.updateProfile);
  const floor = profile.gender === 'male' ? 1400 : 1200;
  const on = profile.calorieCyclingEnabled;
  const net = WEEKDAY_KEYS.reduce((s, k) => s + (profile.calorieCyclingOffsets[k] ?? 0), 0);

  return (
    <Card>
      <PanelTitle zh="一周的量，怎么分到每天" en="Spread the week across days" />
      <p className="mt-1.5 max-w-[64ch] text-sm leading-relaxed text-ink-2">
        {tr(locale, '一周吃的总量不变，把多一点的日子挪到聚餐或训练那天。上下拖动每一天。', 'Same weekly total, with more on the days you train or eat out. Drag each day up or down.')}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {PRESETS.map((p) => {
          const same = p.offsets.sat === 0 ? !on || WEEKDAY_KEYS.every((k) => !profile.calorieCyclingOffsets[k]) : on && WEEKDAY_KEYS.every((k) => profile.calorieCyclingOffsets[k] === p.offsets[k]);
          return (
            <button
              key={p.zh}
              type="button"
              aria-pressed={same}
              onClick={() => update({ calorieCyclingEnabled: p.offsets.sat !== 0, calorieCyclingOffsets: p.offsets })}
              className={cn('cursor-pointer rounded-2xl px-4 py-3 text-left transition', same ? 'bg-yolk text-on-yolk' : 'bg-ink/8 text-ink hover:bg-ink/14')}
            >
              <span className="block text-sm font-semibold">{tr(locale, p.zh, p.en)}</span>
              <span className={cn('mt-0.5 block text-xs', same ? 'opacity-80' : 'text-ink-2')}>{tr(locale, p.noteZh, p.noteEn)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-8 grid grid-cols-7 gap-1 sm:gap-4">
        {WEEKDAY_KEYS.map((k) => {
          const v = on ? (profile.calorieCyclingOffsets[k] ?? 0) : 0;
          const kcal = Math.max(floor, plan.targetCalories + v);
          const h = 28 + ((v + 250) / 550) * 72;
          return (
            <div key={k} className="flex flex-col items-center">
              <span className="text-xs font-semibold text-ink sm:text-base">{kcal.toLocaleString()}</span>
              <span className="text-xs text-ink-3">{v === 0 ? ' ' : `${v > 0 ? '+' : ''}${v}`}</span>
              <div className="relative mt-2 h-44 w-full max-w-16">
                <div className="absolute inset-x-0 bottom-0 rounded-xl bg-yolk transition-[height] duration-150" style={{ height: `${h}%`, opacity: v > 0 ? 1 : v < 0 ? 0.5 : 0.75 }} />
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
              <span className="mt-2 text-xs text-ink-2 sm:text-sm">{tr(locale, WEEKDAY_LABELS_ZH[k], WEEKDAY_LABELS_EN[k])}</span>
            </div>
          );
        })}
      </div>
      <p className={cn('mt-6 border-t border-line pt-4 text-sm', on && Math.abs(net) > 150 ? 'text-brine-t' : 'text-ink-2')}>
        {!on || Math.abs(net) <= 150
          ? tr(locale, '一周加起来和原计划一样。', 'The week adds up to the original plan.')
          : tr(
              locale,
              `一周加起来${net > 0 ? '多' : '少'}了 ${Math.abs(net)} 千卡，速度会${net > 0 ? '慢' : '快'}一点。`,
              `The week is ${Math.abs(net)} kcal ${net > 0 ? 'over' : 'under'} plan, so progress will be a little ${net > 0 ? 'slower' : 'faster'}.`,
            )}
      </p>
    </Card>
  );
}
