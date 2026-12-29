import type { ActivityLevel, BmrAlgorithm, Gender, UserProfile, WeekdayKey } from '@/types/health';
import { getWeekdayKey } from '@/lib/date';

export const KCAL_PER_KG = 7700;

/** Below this, a day cannot cover protein and micronutrients; no target ever goes under it */
export function calorieFloor(gender: Gender): number {
  return gender === 'male' ? 1400 : 1200;
}

export const ACTIVITY_MULTIPLIERS: Record<
  ActivityLevel,
  { factor: number; labelZh: string; labelEn: string; descZh: string }
> = {
  sedentary: {
    factor: 1.2,
    labelZh: '久坐办公',
    labelEn: 'Sedentary',
    descZh: '日常步数 < 5,000，极少系统运动',
  },
  light: {
    factor: 1.375,
    labelZh: '轻度活跃',
    labelEn: 'Lightly Active',
    descZh: '每周运动 1-3 次，或日均 6,000-8,000 步',
  },
  moderate: {
    factor: 1.55,
    labelZh: '中度活跃',
    labelEn: 'Moderately Active',
    descZh: '每周训练 3-5 次，或日均 8,000-10,000 步',
  },
  active: {
    factor: 1.725,
    labelZh: '高度活跃',
    labelEn: 'Very Active',
    descZh: '每周 6-7 次高强度训练或体力劳动',
  },
  athlete: {
    factor: 1.9,
    labelZh: '竞技强度',
    labelEn: 'Athlete',
    descZh: '每日双练或高消耗专项体能训练',
  },
};

export interface BmrCalculation {
  bmr: number;
  algorithmUsed: BmrAlgorithm;
  fallbackNotice?: string;
  formulaLabel: string;
  mathSteps: string;
}

/** Resting burn, with the arithmetic kept as text so the app can show its working */
export function calculateBmr(profile: UserProfile, weightKg: number): BmrCalculation {
  const w = Number(weightKg.toFixed(2));
  const h = Number(profile.heightCm.toFixed(1));
  const a = profile.age;

  if (profile.bmrAlgorithm === 'katch' || profile.bmrAlgorithm === 'cunningham') {
    if (profile.bodyFatPct && profile.bodyFatPct > 3 && profile.bodyFatPct < 65) {
      const bf = Number(profile.bodyFatPct.toFixed(1));
      const lbm = w * (1 - bf / 100);
      if (profile.bmrAlgorithm === 'katch') {
        const bmr = Math.round(370 + 21.6 * lbm);
        return {
          bmr,
          algorithmUsed: 'katch',
          formulaLabel: 'Katch-McArdle (瘦体重法)',
          mathSteps: `370 + 21.6 × (${w} × (1 - ${bf}%)) = 370 + 21.6 × ${lbm.toFixed(1)} = ${bmr} kcal`,
        };
      }
      const bmr = Math.round(500 + 22 * lbm);
      return {
        bmr,
        algorithmUsed: 'cunningham',
        formulaLabel: 'Cunningham (运动人群瘦体重法)',
        mathSteps: `500 + 22 × (${w} × (1 - ${bf}%)) = 500 + 22 × ${lbm.toFixed(1)} = ${bmr} kcal`,
      };
    }
    const fallback = computeMifflin(w, h, a, profile.gender);
    return {
      ...fallback,
      fallbackNotice: '未填写体脂率，已自动回退至 Mifflin-St Jeor 公式',
    };
  }

  if (profile.bmrAlgorithm === 'harris') {
    if (profile.gender === 'male') {
      const bmr = Math.round(13.397 * w + 4.799 * h - 5.677 * a + 88.362);
      return {
        bmr,
        algorithmUsed: 'harris',
        formulaLabel: 'Revised Harris-Benedict (修订哈里斯公式)',
        mathSteps: `13.397×${w} + 4.799×${h} - 5.677×${a} + 88.362 = ${bmr} kcal`,
      };
    }
    const bmr = Math.round(9.247 * w + 3.098 * h - 4.33 * a + 447.593);
    return {
      bmr,
      algorithmUsed: 'harris',
      formulaLabel: 'Revised Harris-Benedict (修订哈里斯公式)',
      mathSteps: `9.247×${w} + 3.098×${h} - 4.33×${a} + 447.593 = ${bmr} kcal`,
    };
  }

  return computeMifflin(w, h, a, profile.gender);
}

function computeMifflin(w: number, h: number, a: number, gender: Gender): BmrCalculation {
  const offset = gender === 'male' ? 5 : -161;
  const bmr = Math.round(10 * w + 6.25 * h - 5 * a + offset);
  const sign = offset >= 0 ? `+ ${offset}` : `- ${Math.abs(offset)}`;
  return {
    bmr,
    algorithmUsed: 'mifflin',
    formulaLabel: 'Mifflin-St Jeor (临床推荐标准)',
    mathSteps: `10×${w} + 6.25×${h} - 5×${a} ${sign} = ${bmr} kcal`,
  };
}

export interface DailyTargetPlan {
  bmrCalc: BmrCalculation;
  formulaTdee: number;
  activeTdee: number;
  tdeeSource: 'adaptive' | 'formula';
  dailyDeficitOrSurplus: number;
  baseCalories: number;
  cyclingOffset: number;
  exerciseBonus: number;
  targetCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG: number;
  /** True when the planned deficit was dropped because the person is under 18 */
  growthGuard: boolean;
}

/** Growing bodies are fed, not put on a deficit */
export const ADULT_AGE = 18;

export function calculateDailyTargetPlan(
  profile: UserProfile,
  currentWeightKg: number,
  dateIso: string,
  exerciseBurnKcal = 0,
): DailyTargetPlan {
  const bmrCalc = calculateBmr(profile, currentWeightKg);
  const activityFactor = ACTIVITY_MULTIPLIERS[profile.activityLevel].factor;
  const formulaTdee = Math.round(bmrCalc.bmr * activityFactor);

  const hasCalibrated =
    typeof profile.calibratedTdee === 'number' &&
    Number.isFinite(profile.calibratedTdee) &&
    profile.calibratedTdee >= 1000 &&
    profile.calibratedTdee <= 6000;

  const activeTdee = hasCalibrated ? Math.round(profile.calibratedTdee!) : formulaTdee;
  const growthGuard = profile.age < ADULT_AGE && profile.weeklyRateKg < 0;
  const dailyDelta = growthGuard ? 0 : Math.round((profile.weeklyRateKg * KCAL_PER_KG) / 7);
  const minFloor = calorieFloor(profile.gender);
  const baseCalories = Math.max(minFloor, Math.round((activeTdee + dailyDelta) / 10) * 10);

  const wk: WeekdayKey = getWeekdayKey(dateIso);
  const cyclingOffset = profile.calorieCyclingEnabled ? profile.calorieCyclingOffsets[wk] ?? 0 : 0;
  const exerciseBonus = Math.round(exerciseBurnKcal * profile.exerciseEatBackRatio);
  const targetCalories = Math.max(minFloor, baseCalories + cyclingOffset + exerciseBonus);

  // Protein anchored to target/current lean requirement for muscle retention during fat loss
  const referenceKg = Math.min(currentWeightKg, Math.max(profile.targetWeightKg, currentWeightKg * 0.92));
  const proteinG = Math.max(70, Math.round(referenceKg * profile.proteinPerKg));
  const proteinKcal = proteinG * 4;

  const fatKcal = Math.max(320, Math.round(targetCalories * profile.fatCalorieShare));
  const fatG = Math.round(fatKcal / 9);

  const remainingForCarbs = Math.max(200, targetCalories - proteinKcal - fatG * 9);
  const carbsG = Math.round(remainingForCarbs / 4);
  const fiberG = Math.max(22, Math.round((targetCalories / 1000) * 14));

  return {
    bmrCalc,
    formulaTdee,
    activeTdee,
    tdeeSource: hasCalibrated ? 'adaptive' : 'formula',
    dailyDeficitOrSurplus: dailyDelta,
    baseCalories,
    cyclingOffset,
    exerciseBonus,
    targetCalories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    growthGuard,
  };
}

export function estimateExerciseBurn(met: number, weightKg: number, durationMin: number): number {
  // ACSM: kcal = MET × 3.5 × kg / 200 × minutes
  return Math.max(1, Math.round(((met * 3.5 * weightKg) / 200) * durationMin));
}

export function calculateBmi(weightKg: number, heightCm: number): { bmi: number; labelZh: string } {
  const m = heightCm / 100;
  if (m <= 0) return { bmi: 0, labelZh: '-' };
  const bmi = Number((weightKg / (m * m)).toFixed(1));
  // Chinese WS/T 428-2013 adult BMI standard
  if (bmi < 18.5) return { bmi, labelZh: '偏瘦' };
  if (bmi < 24) return { bmi, labelZh: '正常范围' };
  if (bmi < 28) return { bmi, labelZh: '超重' };
  return { bmi, labelZh: '肥胖' };
}
