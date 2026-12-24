import { useMemo, useState } from 'react';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { dayTicks, formatPastDay } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { calculateBmi, computeSleepWeightCorrelation } from '@/lib/nutrition';
import { formatWeightDelta, toDisplayWeight, weightUnitLabel, type WeightUnit } from '@/lib/units';
import type { BodyMeasurementEntry } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { Chart, ScatterChart } from '@/components/charts/Chart';
import { Button, Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { StrengthCard } from './StrengthCard';

const FIELDS = [
  { id: 'waistCm', zh: '腰围', en: 'Waist' },
  { id: 'hipCm', zh: '臀围', en: 'Hips' },
  { id: 'chestCm', zh: '胸围', en: 'Chest' },
  { id: 'thighCm', zh: '大腿围', en: 'Thigh' },
  { id: 'armCm', zh: '臂围', en: 'Arm' },
] as const;
type Field = (typeof FIELDS)[number]['id'];

function MeasureForm({ date, latest, onDone }: { date: string; latest?: BodyMeasurementEntry; onDone: () => void }) {
  const locale = useLocale();
  const add = useHealthStore((s) => s.addBodyMeasurement);
  const [v, setV] = useState<Record<Field, string>>(
    () => Object.fromEntries(FIELDS.map((f) => [f.id, latest?.[f.id] ? String(latest[f.id]) : ''])) as Record<Field, string>,
  );
  return (
    <form
      className="fade-in mt-4 flex flex-wrap items-end gap-3 rounded-2xl bg-canvas p-4"
      onSubmit={(e) => {
        e.preventDefault();
        add({ date, ...Object.fromEntries(FIELDS.map((f) => [f.id, Number(v[f.id]) || undefined])) });
        onDone();
      }}
    >
      {FIELDS.map((f) => (
        <label key={f.id} className="text-xs text-ink-2">
          {tr(locale, f.zh, f.en)}
          <input
            type="number"
            step="0.1"
            inputMode="decimal"
            value={v[f.id]}
            onChange={(e) => setV((o) => ({ ...o, [f.id]: e.target.value }))}
            className="lp-field no-spinner mt-1 block h-10 w-20 rounded-xl px-3 text-sm"
          />
        </label>
      ))}
      <Button type="submit">{tr(locale, '保存', 'Save')}</Button>
    </form>
  );
}

export function BodyTrend({ date, unit, weightKg }: { date: string; unit: WeightUnit; weightKg: number }) {
  const locale = useLocale();
  const profile = useHealthStore((s) => s.profile);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const exerciseLogs = useHealthStore((s) => s.exerciseLogs);
  const measurements = useHealthStore((s) => s.bodyMeasurements);
  const sleepLogs = useHealthStore((s) => s.sleepLogs);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const [formOpen, setFormOpen] = useState(false);

  const comp = useMemo(
    () => analyzeBodyCompositionAndDeficit({ profile, weightLogs, foodLogs, exerciseLogs, referenceDateIso: date, windowDays: 30, weightUnit: unit }),
    [profile, weightLogs, foodLogs, exerciseLogs, date, unit],
  );
  const sleep = useMemo(() => computeSleepWeightCorrelation(sleepLogs, weightLogs), [sleepLogs, weightLogs]);
  const mean = (list: typeof sleep) => (list.length ? list.reduce((s, p) => s + p.nextDayWeightDelta, 0) / list.length : null);
  const short = mean(sleep.filter((p) => p.sleepHours < 6.5));
  const long = mean(sleep.filter((p) => p.sleepHours >= 7));

  // The command line tool can add an older one at the end
  const upTo = measurements.filter((m) => m.date <= date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const latest = upTo[upTo.length - 1];
  const u = weightUnitLabel(unit);
  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(2));
  const signed = (kg: number) => formatWeightDelta(kg, unit, 1);
  const bmi = calculateBmi(weightKg, profile.heightCm);
  const fields = FIELDS.filter((f) => upTo.filter((m) => typeof m[f.id] === 'number').length >= 2).slice(0, 4);
  // Charts side by side share a scale: 1 cm off the chest must not look like 4 cm off the waist
  const spanOf = (list: number[]) => Math.max(...list) - Math.min(...list);
  const cmSpan = Math.max(4, ...fields.map((f) => spanOf(upTo.flatMap((m) => m[f.id] ?? []))));
  const massSpan = comp.series.length ? Math.max(show(2), spanOf(comp.series.map((p) => show(p.fatMassKg))), spanOf(comp.series.map((p) => show(p.leanMassKg)))) : 0;

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <PanelTitle zh="围度" en="Measurements" />
            <p className="mt-1.5 text-sm text-ink-2">{tr(locale, '体重不动的时候，腰围常常还在变小。两周量一次就够。', 'When weight stalls, the waist often keeps shrinking. Every two weeks is enough.')}</p>
          </div>
          <Button size="sm" variant="subtle" onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? tr(locale, '收起', 'Close') : tr(locale, '记围度', 'Add')}
          </Button>
        </div>
        {formOpen && <MeasureForm date={date} latest={latest} onDone={() => setFormOpen(false)} />}
        {fields.length === 0 ? (
          <p className="py-6 text-sm text-ink-3">{tr(locale, '量过两次之后，这里会画出每个部位的变化。', 'Measure twice and each area gets its own line here.')}</p>
        ) : (
          <div className="mt-5 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {fields.map((f) => {
              const pts = upTo.filter((m) => typeof m[f.id] === 'number');
              const first = pts[0][f.id] as number;
              const last = pts[pts.length - 1][f.id] as number;
              return (
                <div key={f.id}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-ink-2">{tr(locale, f.zh, f.en)}</span>
                    <span className="text-ink">
                      <strong className="text-[22px] font-bold leading-none">{last}</strong>
                      <span className="ml-1 text-xs text-ink-3">cm</span>
                    </span>
                  </div>
                  <Chart
                    label={tr(locale, `${f.zh}变化`, `${f.en} over time`)}
                    height={120}
                    names={pts.map((p) => p.date)}
                    ticks={dayTicks(pts.map((p) => p.date))}
                    series={[{ id: f.id, label: tr(locale, f.zh, f.en), color: 'var(--ink)', kind: 'line', values: pts.map((p) => p[f.id] as number) }]}
                    format={(v) => `${v} cm`}
                    axisFormat={(v) => String(v)}
                    minSpan={cmSpan}
                  />
                  <p className="text-xs text-ink-3">
                    {tr(locale, `从 ${formatPastDay(pts[0].date, date)} 起 ${last - first > 0 ? '+' : ''}${(last - first).toFixed(1)} cm`, `${last - first > 0 ? '+' : ''}${(last - first).toFixed(1)} cm since ${formatPastDay(pts[0].date, date)}`)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <PanelTitle zh="掉的是脂肪吗" en="Is it fat you are losing" />
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{tr(locale, comp.coachingInsightZh, comp.coachingInsightEn)}</p>
          {comp.series.length >= 2 ? (
            <div className="mt-4 grid grid-cols-1 gap-6 sm:grid-cols-2">
              {[
                { zh: '脂肪', en: 'Fat mass', v: comp.series.map((p) => show(p.fatMassKg)), d: comp.fatDeltaKg, now: comp.latestFatKg },
                { zh: '瘦体重（肌肉、骨骼和水）', en: 'Lean mass', v: comp.series.map((p) => show(p.leanMassKg)), d: comp.leanDeltaKg, now: comp.latestLeanKg },
              ].map((k) => (
                <div key={k.zh}>
                  <div className="text-sm text-ink-2">{tr(locale, k.zh, k.en)}</div>
                  <div className="text-ink">
                    <strong className="text-[22px] font-bold">{k.now !== null ? show(k.now).toFixed(1) : ''}</strong>
                    <span className="ml-1 text-xs text-ink-3">{u}{k.d !== null && tr(locale, `，${comp.days} 天 ${signed(k.d)}`, `, ${signed(k.d)} in ${comp.days} d`)}</span>
                  </div>
                  <Chart
                    label={tr(locale, k.zh, k.en)}
                    height={140}
                    names={comp.series.map((p) => p.date)}
                    ticks={comp.series.map((p) => p.label)}
                    series={[{ id: k.en, label: tr(locale, k.zh, k.en), color: 'var(--ink)', kind: 'line', values: k.v }]}
                    format={(v) => `${v.toFixed(1)} ${u}`}
                    axisFormat={(v) => v.toFixed(Number.isInteger(v) ? 0 : 1)}
                    minSpan={massSpan}
                  />
                </div>
              ))}
            </div>
          ) : (
            <Button className="mt-4" variant="subtle" onClick={() => setQuickWeighOpen(true)}>{tr(locale, '记体重和体脂', 'Log weight and body fat')}</Button>
          )}
        </Card>

        <Card className="lg:col-span-5">
          <PanelTitle zh="算的和称的对得上吗" en="Does the maths match" />
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{tr(locale, comp.alignmentNoteZh, comp.alignmentNoteEn)}</p>
          {comp.comparable && <div className="mt-5 space-y-4">
            {[
              { zh: `按饮食算（${comp.loggedFoodDays} 天）`, en: `From food (${comp.loggedFoodDays} d)`, v: comp.theoreticalFatLossKg, c: 'var(--yolk)' },
              { zh: '体重趋势', en: 'From the scale', v: comp.actualTrendLossKg, c: 'var(--ink)' },
            ].map((b) => {
              const top = Math.max(0.1, Math.abs(comp.theoreticalFatLossKg), Math.abs(comp.actualTrendLossKg));
              return (
                <div key={b.zh}>
                  <div className="flex justify-between text-sm">
                    <span className="text-ink-2">{tr(locale, b.zh, b.en)}</span>
                    <strong className="font-semibold text-ink">{formatWeightDelta(-b.v, unit, 1)}</strong>
                  </div>
                  <div className="mt-1.5 h-4 rounded-[4px]" style={{ background: b.c, width: `${Math.max(1, (Math.abs(b.v) / top) * 100)}%` }} />
                </div>
              );
            })}
          </div>}
          <p className="mt-6 border-t border-line pt-4 text-sm text-ink-2">
            BMI <strong className="font-semibold text-ink">{bmi.bmi}</strong>
            {tr(locale, `，按国内标准属于${bmi.labelZh}。`, '.')}
            {latest?.waistCm && latest.waistCm > 0 &&
              tr(
                locale,
                `腰围是身高的 ${(latest.waistCm / profile.heightCm).toFixed(2)} 倍，低于 0.5 更理想。`,
                ` Waist is ${(latest.waistCm / profile.heightCm).toFixed(2)} of height; under 0.5 is better.`,
              )}
          </p>
        </Card>
      </div>

      <StrengthCard date={date} unit={unit} />

      <Card>
        <PanelTitle zh="睡得少，第二天会重吗" en="Does short sleep show on the scale" />
        {sleep.length < 5 || short === null || long === null ? (
          <p className="mt-1.5 text-sm text-ink-2">{tr(locale, '睡眠和体重都记上几天，就能看出你自己的规律。', 'Log sleep and weight for a few days to see your own pattern.')}</p>
        ) : (
          <>
            <p className="mt-1.5 max-w-[70ch] text-sm leading-relaxed text-ink-2">
              {tr(
                locale,
                `你睡不到 6 个半小时的第二天，体重平均 ${signed(short)}；睡够 7 小时的第二天是 ${signed(long)}。${short - long > 0.1 ? '多出来的主要是水分，过两天就回去了。' : '差别不大。'}`,
                `After under 6.5 h of sleep you average ${signed(short)} the next day, against ${signed(long)} after 7 h or more. ${short - long > 0.1 ? 'The extra is mostly water and passes in a day or two.' : 'Not much between them.'}`,
              )}
            </p>
            <div className="mt-3">
              <ScatterChart
                label={tr(locale, '睡眠时长和第二天体重变化', 'Sleep length and next-day weight change')}
                xRange={[Math.min(5, Math.floor(Math.min(...sleep.map((p) => p.sleepHours)))), Math.max(9, Math.ceil(Math.max(...sleep.map((p) => p.sleepHours))))]}
                xFormat={(v) => tr(locale, `${v} 小时`, `${v} h`)}
                yFormat={(v) => `${v > 0 ? '+' : ''}${show(v).toFixed(1)}`}
                points={sleep.map((p) => ({
                  x: p.sleepHours,
                  y: p.nextDayWeightDelta,
                  name: `${p.date}${p.highSodium ? tr(locale, '，吃得咸', ', salty dinner') : ''}`,
                  color: p.highSodium ? 'var(--brine)' : 'var(--water)',
                }))}
              />
            </div>
            <p className="mt-1 flex gap-4 text-xs text-ink-3">
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-water" />{tr(locale, '普通的一晚', 'Ordinary night')}</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-brine" />{tr(locale, '那晚吃得咸', 'Salty dinner')}</span>
              <span>{tr(locale, `纵轴是第二天的变化（${u}）`, `Vertical axis: next-day change (${u})`)}</span>
            </p>
          </>
        )}
      </Card>
    </div>
  );
}
