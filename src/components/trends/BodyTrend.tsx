import { useMemo, useState } from 'react';
import { analyzeBodyComposition } from '@/lib/bodyComposition';
import { formatMonthDay } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { calculateBmi } from '@/lib/nutrition';
import { formatWeight, formatWeightDelta, toDisplayWeight, weightUnitLabel, type WeightUnit } from '@/lib/units';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { BodyMeasurementEntry } from '@/types/health';
import { Chart } from '@/components/charts/Chart';
import { Button, Card, Collapse, NumberField, PanelTitle } from '@/components/ui';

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
  const [v, setV] = useState<Record<Field, number | null>>(
    () => Object.fromEntries(FIELDS.map((f) => [f.id, latest?.[f.id] ?? null])) as Record<Field, number | null>,
  );
  const any = FIELDS.some((f) => v[f.id]);
  return (
    <form
      className="flex flex-wrap items-end gap-3 pb-1 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!any) return;
        add({ date, ...Object.fromEntries(FIELDS.map((f) => [f.id, v[f.id] ?? undefined])) });
        onDone();
      }}
    >
      {FIELDS.map((f) => (
        <NumberField
          key={f.id}
          className="w-[104px]"
          label={tr(locale, f.zh, f.en)}
          suffix="cm"
          step={0.1}
          min={10}
          max={250}
          optional
          value={v[f.id]}
          onCommit={(n) => setV((o) => ({ ...o, [f.id]: n }))}
        />
      ))}
      <Button type="submit" disabled={!any}>{tr(locale, '保存', 'Save')}</Button>
    </form>
  );
}

/** Tape measure and body fat: the two things that keep moving when the scale does not */
export function BodyTrend({ date, unit, weightKg }: { date: string; unit: WeightUnit; weightKg: number }) {
  const locale = useLocale();
  const profile = useHealthStore((s) => s.profile);
  const weightLogs = useHealthStore((s) => s.weightLogs);
  const measurements = useHealthStore((s) => s.bodyMeasurements);
  const openLog = useHealthStore((s) => s.openLog);
  const [formOpen, setFormOpen] = useState(false);

  const comp = useMemo(() => analyzeBodyComposition({ profile, weightLogs, referenceDateIso: date }), [profile, weightLogs, date]);
  const upTo = measurements.filter((m) => m.date <= date);
  const latest = upTo[upTo.length - 1];
  const u = weightUnitLabel(unit);
  const show = (kg: number) => Number(toDisplayWeight(kg, unit).toFixed(2));
  const bmi = calculateBmi(weightKg, profile.heightCm);
  const fields = FIELDS.filter((f) => upTo.filter((m) => typeof m[f.id] === 'number').length >= 2);
  const fatD = comp.fatDeltaKg !== null ? formatWeightDelta(comp.fatDeltaKg, unit, 1) : '';
  const leanD = comp.leanDeltaKg !== null ? formatWeightDelta(comp.leanDeltaKg, unit, 1) : '';

  const reading = {
    none: tr(locale, '称重时顺手填体脂率，这里就能看出掉的是脂肪还是肌肉。', 'Add body fat when you weigh in and this shows whether you are losing fat or muscle.'),
    fat: tr(
      locale,
      `近 30 天脂肪 ${fatD}，瘦体重 ${leanD}${comp.fatSharePct !== null ? `，掉的 ${comp.fatSharePct}% 是脂肪` : ''}。蛋白质和力量训练保持住就行。`,
      `Fat ${fatD} and lean mass ${leanD} in 30 days${comp.fatSharePct !== null ? `, so ${comp.fatSharePct}% of the loss was fat` : ''}. Keep the protein and the lifting going.`,
    ),
    lean: tr(
      locale,
      `近 30 天瘦体重 ${leanD}。蛋白质先吃够，每周加 2 到 3 次力量训练。家用体脂秤误差不小，看一个月以上的变化更可靠。`,
      `Lean mass ${leanD} in 30 days. Get protein in first and lift two or three times a week. Home scales are rough, so trust a month or more of change.`,
    ),
    steady: tr(locale, `近 30 天脂肪 ${fatD}，瘦体重 ${leanD}，变化不大。可以和腰围一起看。`, `Fat ${fatD} and lean mass ${leanD} in 30 days. Not much change; read it next to your waist.`),
  }[comp.verdict];

  return (
    <div className="space-y-5">
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <PanelTitle zh="围度" en="Measurements" />
            <p className="mt-1.5 max-w-[56ch] text-sm leading-relaxed text-ink-2">
              {tr(locale, '体重不动的时候，腰围常常还在变小。两周量一次就够。', 'When weight stalls, the waist often keeps shrinking. Every two weeks is enough.')}
            </p>
          </div>
          <Button size="sm" variant="subtle" aria-expanded={formOpen} onClick={() => setFormOpen((v) => !v)}>
            {formOpen ? tr(locale, '收起', 'Close') : tr(locale, '量一次', 'Add')}
          </Button>
        </div>
        <Collapse open={formOpen}>
          <MeasureForm date={date} latest={latest} onDone={() => setFormOpen(false)} />
        </Collapse>
        {fields.length === 0 ? (
          <p className="pt-5 text-sm text-ink-3">
            {latest
              ? tr(locale, '量过一次了。下次再量，这里会画出每个部位的变化。', 'One measurement so far. Measure again and each area gets its own line.')
              : tr(locale, '量过两次之后，这里会画出每个部位的变化。', 'Measure twice and each area gets its own line here.')}
          </p>
        ) : (
          <div className="mt-6 grid gap-x-8 gap-y-7 sm:grid-cols-2 lg:grid-cols-4">
            {fields.slice(0, 4).map((f) => {
              const pts = upTo.filter((m) => typeof m[f.id] === 'number');
              const first = pts[0][f.id] as number;
              const last = pts[pts.length - 1][f.id] as number;
              const d = `${last - first > 0 ? '+' : ''}${(last - first).toFixed(1)} cm`;
              return (
                <div key={f.id}>
                  <div className="flex items-baseline justify-between">
                    <span className="text-sm text-ink-2">{tr(locale, f.zh, f.en)}</span>
                    <span className="text-ink">
                      <strong className="text-[22px] font-bold leading-none tabular-nums">{last}</strong>
                      <span className="ml-1 text-xs text-ink-3">cm</span>
                    </span>
                  </div>
                  <Chart
                    label={tr(locale, `${f.zh}变化`, `${f.en} over time`)}
                    height={120}
                    names={pts.map((p) => p.date)}
                    ticks={pts.map((p) => formatMonthDay(p.date))}
                    series={[{ id: f.id, label: tr(locale, f.zh, f.en), color: 'var(--ink)', kind: 'line', values: pts.map((p) => p[f.id] as number) }]}
                    format={(v) => `${v} cm`}
                    axisFormat={(v) => String(v)}
                    pad={0.3}
                  />
                  <p className="text-xs text-ink-3">{tr(locale, `从 ${formatMonthDay(pts[0].date)} 起 ${d}`, `${d} since ${formatMonthDay(pts[0].date)}`)}</p>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Card>
        <PanelTitle zh="掉的是脂肪吗" en="Is it fat you are losing" />
        <p className="mt-1.5 max-w-[64ch] text-sm leading-relaxed text-ink-2">{reading}</p>
        {comp.series.length >= 2 ? (
          <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-6 sm:grid-cols-2">
            {[
              { id: 'fat', zh: '脂肪', en: 'Fat mass', v: comp.series.map((p) => show(p.fatMassKg)), now: comp.latestFatKg },
              { id: 'lean', zh: '瘦体重（肌肉、骨骼和水）', en: 'Lean mass (muscle, bone, water)', v: comp.series.map((p) => show(p.leanMassKg)), now: comp.latestLeanKg },
            ].map((k) => (
              <div key={k.id}>
                <div className="flex items-baseline justify-between">
                  <span className="text-sm text-ink-2">{tr(locale, k.zh, k.en)}</span>
                  <span className="text-ink">
                    <strong className="text-[22px] font-bold leading-none tabular-nums">{k.now !== null ? show(k.now).toFixed(1) : ''}</strong>
                    <span className="ml-1 text-xs text-ink-3">{u}</span>
                  </span>
                </div>
                <Chart
                  label={tr(locale, k.zh, k.en)}
                  height={150}
                  names={comp.series.map((p) => p.date)}
                  ticks={comp.series.map((p) => formatMonthDay(p.date))}
                  series={[{ id: k.id, label: tr(locale, k.zh, k.en), color: 'var(--ink)', kind: 'line', values: k.v }]}
                  format={(v) => `${v.toFixed(1)} ${u}`}
                  axisFormat={(v) => v.toFixed(Number.isInteger(v) ? 0 : 1)}
                  pad={0.1}
                />
              </div>
            ))}
          </div>
        ) : (
          <Button className="mt-4" variant="subtle" onClick={() => openLog({ mode: 'weight' })}>{tr(locale, '记体重和体脂', 'Log weight and body fat')}</Button>
        )}
        <p className="mt-5 border-t border-line pt-4 text-sm leading-relaxed text-ink-2">
          {tr(locale, `现在 ${formatWeight(weightKg, unit, 1)}，BMI `, `At ${formatWeight(weightKg, unit, 1)} your BMI is `)}
          <strong className="font-semibold text-ink">{bmi.bmi}</strong>
          {tr(locale, `，按国内标准属于${bmi.labelZh}。`, '. ')}
          {latest?.waistCm && latest.waistCm > 0
            ? tr(
                locale,
                `腰围是身高的 ${(latest.waistCm / profile.heightCm).toFixed(2)} 倍，低于 0.5 更理想。`,
                `Your waist is ${(latest.waistCm / profile.heightCm).toFixed(2)} of your height; under 0.5 is the healthier side.`,
              )
            : null}
        </p>
      </Card>
    </div>
  );
}
