import { Printer, Sparkles } from 'lucide-react';
import { Button, Modal } from '@/components/ui/Primitives';
import type { AdaptiveTdeeReport, DailyTargetPlan } from '@/lib/nutrition';
import type { PlateauDiagnosis } from '@/lib/plateauEngine';
import type { MealRhythmAnalysis } from '@/lib/mealRhythm';
import type { BodyCompositionSummary } from '@/lib/bodyComposition';
import type { UserProfile } from '@/types/health';
import { formatWeight, formatWeightDelta, type WeightUnit } from '@/lib/units';

export function PrintableReportModal({
  open,
  onClose,
  profile,
  weightUnit,
  dateIso,
  currentWeightKg,
  totalLostKg,
  bmi,
  bmiLabel,
  adaptive,
  plan,
  plateau,
  avgKcal14d,
  avgProtein14d,
  proteinHitDays14d,
  waistStartCm,
  waistCurrentCm,
  mealRhythm,
  bodyComp,
}: {
  open: boolean;
  onClose: () => void;
  profile: UserProfile;
  weightUnit: WeightUnit;
  dateIso: string;
  currentWeightKg: number;
  totalLostKg: number;
  bmi: number;
  bmiLabel: string;
  adaptive: AdaptiveTdeeReport;
  plan: DailyTargetPlan;
  plateau: PlateauDiagnosis;
  avgKcal14d: number;
  avgProtein14d: number;
  proteinHitDays14d: number;
  waistStartCm?: number;
  waistCurrentCm?: number;
  mealRhythm?: MealRhythmAnalysis;
  bodyComp?: BodyCompositionSummary;
}) {
  const handlePrint = () => {
    window.print();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="30 日科学减脂与营养周期报告"
      subtitle="适合保存为 PDF 留档，或发送给私人教练 / 营养师进行专业复盘"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Printable Clinical Sheet */}
        <div
          id="leanpulse-print-sheet"
          className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm"
        >
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-xs font-bold text-white">
                  LP
                </span>
                <span className="text-base font-extrabold tracking-tight text-slate-900">
                  LeanPulse 轻律 · 个人健康与减脂周期报告
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                档案：{profile.name}（{profile.gender === 'male' ? '男' : '女'} · {profile.age}岁 ·{' '}
                {profile.heightCm}cm） · 生成日期：{dateIso}
              </p>
            </div>
            <div className="rounded-lg bg-emerald-50 px-3 py-1.5 text-right text-xs">
              <div className="font-semibold text-emerald-700">{plateau.badgeLabel}</div>
              <div className="text-[11px] text-slate-500">
                目标 {formatWeight(profile.targetWeightKg, weightUnit)}
              </div>
            </div>
          </div>

          {/* 4-column executive metrics */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">当前 EMA 趋势体重</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                {formatWeight(currentWeightKg, weightUnit)}
              </div>
              <div className="text-[11px] text-emerald-700">
                累计 {formatWeightDelta(-totalLostKg, weightUnit, 1)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">实测动态 TDEE</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                {adaptive.observedTdee ?? adaptive.formulaTdee} kcal
              </div>
              <div className="text-[11px] text-slate-500">BMR {plan.bmrCalc.bmr} kcal</div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">近 14 日均值</div>
              <div className="mt-1 text-lg font-extrabold tabular-nums text-slate-900">
                {avgKcal14d} kcal
              </div>
              <div className="text-[11px] text-cyan-700">
                蛋白 {avgProtein14d}g · 达标 {proteinHitDays14d}/14天
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="text-[11px] text-slate-500">体型与围度</div>
              <div className="mt-1 flex flex-wrap items-baseline gap-1.5">
                <span className="whitespace-nowrap text-lg font-extrabold tabular-nums text-slate-900">
                  BMI {bmi}
                </span>
                <span className="whitespace-nowrap rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                  {bmiLabel}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                {waistCurrentCm
                  ? `腰围 ${waistCurrentCm}cm${waistStartCm ? ` (${(waistCurrentCm - waistStartCm).toFixed(1)}cm)` : ''}`
                  : '暂未录入腰围'}
              </div>
            </div>
          </div>

          {/* Transparent Algorithm & Diagnosis */}
          <div className="mt-4 space-y-2.5 text-xs">
            <div className="rounded-xl border border-slate-200 p-3.5">
              <div className="font-bold text-slate-800">代谢估算与当前执行预算</div>
              <div className="mt-1 font-mono text-[11px] text-slate-600">
                {plan.bmrCalc.formulaLabel}: {plan.bmrCalc.mathSteps}
              </div>
              <div className="mt-1.5 text-slate-700">
                基准每日热量目标 <strong>{plan.baseCalories} kcal</strong>（蛋白质 {plan.proteinG}g / 碳水{' '}
                {plan.carbsG}g / 脂肪 {plan.fatG}g），周均速率{' '}
                <strong>
                  {adaptive.weeklyRateKg !== null
                    ? formatWeightDelta(adaptive.weeklyRateKg, weightUnit)
                    : formatWeightDelta(profile.weeklyRateKg, weightUnit)}
                  /周
                </strong>
                {adaptive.projectedGoalDate ? `，按当前趋势预计 ${adaptive.projectedGoalDate} 达标。` : '。'}
              </div>
            </div>

            {(bodyComp || mealRhythm) && (
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {bodyComp && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="font-bold text-slate-800">30 日热缺口与保肌体成分</div>
                    <div className="mt-1 space-y-0.5 text-[11px] tabular-nums text-slate-700">
                      <div>
                        累计热缺口：
                        <strong>
                          {bodyComp.cumulativeDeficitKcal >= 0 ? '-' : '+'}
                          {Math.abs(bodyComp.cumulativeDeficitKcal).toLocaleString()} kcal
                        </strong>
                        （理论纯脂 {formatWeightDelta(-bodyComp.theoreticalFatLossKg, weightUnit, 2)}）
                      </div>
                      <div>
                        瘦体重：{bodyComp.latestLeanKg !== null ? formatWeight(bodyComp.latestLeanKg, weightUnit, 1) : '--'}
                        {bodyComp.leanDeltaKg !== null ? ` (${formatWeightDelta(bodyComp.leanDeltaKg, weightUnit, 2)})` : ''}
                        {' · '}脂肪：{bodyComp.latestFatKg !== null ? formatWeight(bodyComp.latestFatKg, weightUnit, 1) : '--'}
                      </div>
                      <div className="font-medium text-emerald-700">{bodyComp.qualityBadgeZh}</div>
                    </div>
                  </div>
                )}

                {mealRhythm && mealRhythm.loggedDays > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3">
                    <div className="font-bold text-slate-800">近 14 日三餐节奏与蛋白脉冲</div>
                    <div className="mt-1 space-y-0.5 text-[11px] tabular-nums text-slate-700">
                      <div>
                        餐次占比：
                        {mealRhythm.slots.map((s) => `${s.labelZh}${s.calorieSharePct}%`).join(' · ')}
                      </div>
                      <div>
                        日均 ≥25g 保肌蛋白餐：<strong>{mealRhythm.avgProteinPulseMeals} 餐</strong> · 晚间占比{' '}
                        <strong>{mealRhythm.lateLoadPct}%</strong>
                      </div>
                      <div className="font-medium text-cyan-700">{mealRhythm.verdictTitle}</div>
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                14 日诊断结论与下阶段执行建议
              </div>
              <p className="mt-1 font-medium text-slate-800">{plateau.headline}</p>
              <p className="mt-0.5 text-slate-600">{plateau.explanation}</p>
              <ul className="mt-2 space-y-1 text-slate-700">
                {plateau.actionSteps.map((s, idx) => (
                  <li key={idx}>
                    {idx + 1}. {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-[10px] text-slate-400">
            <span>数据本地生成，仅供科学健康管理参考，不替代临床医疗诊断</span>
            <span>LeanPulse 轻律 · Local-First Health OS</span>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex justify-end gap-2 print:hidden">
          <Button variant="ghost" size="sm" onClick={onClose}>
            关闭
          </Button>
          <Button size="sm" onClick={handlePrint}>
            <Printer className="h-4 w-4" />
            打印 / 另存为 PDF
          </Button>
        </div>
      </div>
    </Modal>
  );
}
