import { addDaysIso } from '@/lib/date';
import { KCAL_PER_KG, LEAST_PACE_KG } from '@/lib/nutrition';

export const KJ_PER_KCAL = 4.184;

export interface NutritionLabelInput {
  energyValue: number;
  energyUnit: 'kj' | 'kcal';
  /** Reference basis on package, e.g. per 100g or per 100ml or per 35g serving */
  basisGrams: number;
  proteinPerBasis: number;
  carbsPerBasis: number;
  fatPerBasis: number;
  sodiumMgPerBasis?: number;
  /** Actual grams/ml eaten right now */
  eatenGrams: number;
}

export interface NutritionLabelResult {
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  eatenCalories: number;
  eatenProtein: number;
  eatenCarbs: number;
  eatenFat: number;
  eatenSodiumMg: number;
  highSodiumAlert: boolean;
  proteinCaloriePct: number;
  grade: 'green' | 'amber' | 'coral';
  gradeLabel: string;
  insights: string[];
}

/**
 * Converts Chinese nutrition facts tables (usually printed in kJ/100g) into kcal,
 * computes exact eaten macros, and gives an adherence-neutral traffic-light rating.
 */
export function analyzeChineseNutritionLabel(input: NutritionLabelInput): NutritionLabelResult {
  const basis = Math.max(1, input.basisGrams || 100);
  const eaten = Math.max(1, input.eatenGrams || basis);
  const rawEnergy = Math.max(0, input.energyValue || 0);
  const kcalPerBasis = input.energyUnit === 'kj' ? rawEnergy / KJ_PER_KCAL : rawEnergy;

  const scaleTo100 = 100 / basis;
  const kcalPer100g = Math.round(kcalPerBasis * scaleTo100);
  const proteinPer100g = Number((Math.max(0, input.proteinPerBasis || 0) * scaleTo100).toFixed(1));
  const carbsPer100g = Number((Math.max(0, input.carbsPerBasis || 0) * scaleTo100).toFixed(1));
  const fatPer100g = Number((Math.max(0, input.fatPerBasis || 0) * scaleTo100).toFixed(1));

  const scaleToEaten = eaten / basis;
  const eatenCalories = Math.round(kcalPerBasis * scaleToEaten);
  const eatenProtein = Number((Math.max(0, input.proteinPerBasis || 0) * scaleToEaten).toFixed(1));
  const eatenCarbs = Number((Math.max(0, input.carbsPerBasis || 0) * scaleToEaten).toFixed(1));
  const eatenFat = Number((Math.max(0, input.fatPerBasis || 0) * scaleToEaten).toFixed(1));
  const eatenSodiumMg = Math.round(Math.max(0, input.sodiumMgPerBasis || 0) * scaleToEaten);
  const sodiumPer100g = Math.round(Math.max(0, input.sodiumMgPerBasis || 0) * scaleTo100);
  const highSodiumAlert = eatenSodiumMg >= 450 || sodiumPer100g >= 600;

  const proteinCaloriePct =
    eatenCalories > 0 ? Math.min(100, Math.round(((eatenProtein * 4) / eatenCalories) * 100)) : 0;
  const fatCaloriePct =
    eatenCalories > 0 ? Math.min(100, Math.round(((eatenFat * 9) / eatenCalories) * 100)) : 0;

  const insights: string[] = [];
  if (input.energyUnit === 'kj') {
    insights.push(`${rawEnergy} kJ ÷ 4.184 ≈ ${Math.round(kcalPerBasis)} kcal / ${basis}g`);
  }

  let grade: NutritionLabelResult['grade'] = 'amber';
  let gradeLabel = '热量中等';

  if (proteinCaloriePct >= 24 || (kcalPer100g <= 120 && fatCaloriePct <= 30)) {
    grade = 'green';
    gradeLabel = '顶饱';
    insights.push(`蛋白质供能占比达 ${proteinCaloriePct}%，饱腹感与保肌性价比出色`);
  } else if (kcalPer100g >= 380 && proteinCaloriePct < 12) {
    grade = 'coral';
    gradeLabel = '热量高，少量吃';
    insights.push(`每 100g 达 ${kcalPer100g} kcal 且蛋白偏低，建议分次吃或搭配蛋白/蔬菜`);
  } else {
    insights.push(`热量密度适中（${kcalPer100g} kcal/100g），纳入今日预算即可安心吃`);
  }

  if (highSodiumAlert) {
    insights.push(`本份含钠约 ${eatenSodiumMg}mg（偏咸），明早体重若微涨属正常水分滞留，多喝水即可`);
  }

  return {
    kcalPer100g,
    proteinPer100g,
    carbsPer100g,
    fatPer100g,
    eatenCalories,
    eatenProtein,
    eatenCarbs,
    eatenFat,
    eatenSodiumMg,
    highSodiumAlert,
    proteinCaloriePct,
    grade,
    gradeLabel,
    insights,
  };
}

export interface WhatIfInput {
  currentWeightKg: number;
  targetWeightKg: number;
  baselineWeeklyRateKg: number;
  startDateIso: string;
  /** Extra NEAT steps per day (0 to 6000) */
  extraDailySteps: number;
  /** Daily intake shift in kcal (-250 to +250, negative = eat less) */
  dailyCalorieShift: number;
  /** Maintenance / social refeed days per 30 days (0 to 4) */
  refeedDaysPerMonth: number;
}

export interface WhatIfPoint {
  week: number;
  label: string;
  baselineKg: number;
  simulatedKg: number;
}

export interface WhatIfSimulationResult {
  points: WhatIfPoint[];
  baselineWeeklyRateKg: number;
  simulatedWeeklyRateKg: number;
  extraDailyBurnKcal: number;
  netDailyDeficitChangeKcal: number;
  baselineWeeks: number | null;
  simulatedWeeks: number | null;
  daysSaved: number;
  baselineEta: string | null;
  simulatedEta: string | null;
  safetyNoteZh: string | null;
  safetyNoteEn: string | null;
}

const MAX_DAYS_AHEAD = 730;

/**
 * Projects dual weight-loss curves (Baseline vs What-If) up to 20 weeks.
 */
export function simulateWhatIfTrajectory(input: WhatIfInput): WhatIfSimulationResult {
  const {
    currentWeightKg,
    targetWeightKg,
    baselineWeeklyRateKg,
    startDateIso,
    extraDailySteps,
    dailyCalorieShift,
    refeedDaysPerMonth,
  } = input;

  // Where the weight is really going now, up included
  const baseRate = baselineWeeklyRateKg;
  const baseDailyDeficit = -(baseRate * KCAL_PER_KG) / 7;

  // Realistic NEAT expenditure: ~40 kcal per 1,000 steps at 70 kg, scaled by weight
  const extraDailyBurnKcal = Math.round(extraDailySteps * 0.04 * (currentWeightKg / 70));
  const rawDailyDeficit = baseDailyDeficit + extraDailyBurnKcal - dailyCalorieShift;

  // Social / refeed days bring that day's deficit to ~0 (maintenance)
  const effectiveDeficitDaysRatio = Math.max(0.5, (30 - Math.max(0, Math.min(8, refeedDaysPerMonth))) / 30);
  const effectiveDailyDeficit = rawDailyDeficit > 0 ? rawDailyDeficit * effectiveDeficitDaysRatio : rawDailyDeficit;

  const simulatedWeeklyRateKg = Number((-((effectiveDailyDeficit * 7) / KCAL_PER_KG)).toFixed(2));
  const netDailyDeficitChangeKcal = Math.round(effectiveDailyDeficit - baseDailyDeficit);

  const remainingKg = Math.max(0, currentWeightKg - targetWeightKg);
  /** No date for a weight that is not coming down, nor for one further off than anyone can plan */
  const daysTo = (rate: number): number | null => {
    if (remainingKg <= 0.1) return 0;
    if (rate > -LEAST_PACE_KG) return null;
    const days = Math.round((remainingKg / -rate) * 7);
    return days <= MAX_DAYS_AHEAD ? days : null;
  };
  const baselineDays = daysTo(baseRate);
  const simulatedDays = daysTo(simulatedWeeklyRateKg);
  const weeks = (days: number | null) => (days === null ? null : Number((days / 7).toFixed(1)));
  const baselineWeeks = weeks(baselineDays);
  const simulatedWeeks = weeks(simulatedDays);
  const baselineEta = baselineDays === null ? null : addDaysIso(startDateIso, baselineDays);
  const simulatedEta = simulatedDays === null ? null : addDaysIso(startDateIso, simulatedDays);
  const daysSaved = baselineDays !== null && simulatedDays !== null ? baselineDays - simulatedDays : 0;

  const horizonWeeks = Math.max(
    8,
    Math.min(24, Math.ceil(Math.max(baselineWeeks ?? 12, simulatedWeeks ?? 12))),
  );

  const points: WhatIfPoint[] = [];
  for (let w = 0; w <= horizonWeeks; w++) {
    const bVal = Math.max(targetWeightKg, currentWeightKg + baseRate * w);
    const sVal = Math.max(targetWeightKg, currentWeightKg + simulatedWeeklyRateKg * w);
    points.push({
      week: w,
      label: w === 0 ? '今天' : `${w}周`,
      baselineKg: Number(bVal.toFixed(2)),
      simulatedKg: Number(sVal.toFixed(2)),
    });
  }

  let safetyNoteZh: string | null = null;
  let safetyNoteEn: string | null = null;
  if (effectiveDailyDeficit > 850) {
    safetyNoteZh = `这样每天要少 ${Math.round(effectiveDailyDeficit)} 千卡，太急了，容易掉肌肉也很难坚持。少砍一点吃的，多走几步更稳。`;
    safetyNoteEn = `That is ${Math.round(effectiveDailyDeficit)} kcal short every day. Too fast: it costs muscle and is hard to keep up. Cut less food and walk a little more.`;
  } else if (refeedDaysPerMonth >= 2 && daysSaved >= -5) {
    safetyNoteZh = `每月留 ${refeedDaysPerMonth} 天放松吃，几乎不影响到达时间，坚持起来轻松很多。`;
    safetyNoteEn = `${refeedDaysPerMonth} easier days a month barely change when you arrive, and make it much easier to keep going.`;
  }

  return {
    points,
    baselineWeeklyRateKg: Number(baseRate.toFixed(2)),
    simulatedWeeklyRateKg,
    extraDailyBurnKcal,
    netDailyDeficitChangeKcal,
    baselineWeeks,
    simulatedWeeks,
    daysSaved,
    baselineEta,
    simulatedEta,
    safetyNoteZh,
    safetyNoteEn,
  };
}
