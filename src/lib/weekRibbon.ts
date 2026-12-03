import { addDaysIso, diffDaysIso, parseIsoDate } from '@/lib/date';
import { calculateDailyTargetPlan, sumMacros } from '@/lib/nutrition';
import type { ExerciseLogEntry, FoodLogEntry, UserProfile, WaterLogEntry } from '@/types/health';

export type CalorieDotStatus = 'on-target' | 'over' | 'empty';
export type ProteinDotStatus = 'hit' | 'partial' | 'empty';
export type WaterDotStatus = 'hit' | 'empty';

export interface WeekRibbonDay {
  date: string;
  dayNum: number;
  weekdayZh: string;
  weekdayEn: string;
  isToday: boolean;
  isSelected: boolean;
  calories: number;
  calorieTarget: number;
  calorieStatus: CalorieDotStatus;
  proteinG: number;
  proteinTargetG: number;
  proteinStatus: ProteinDotStatus;
  waterMl: number;
  waterTargetMl: number;
  waterStatus: WaterDotStatus;
  adherenceScore: 0 | 1 | 2 | 3;
}

export interface WeekRibbonSummary {
  days: WeekRibbonDay[];
  windowStart: string;
  windowEnd: string;
  onTargetCalorieDays: number;
  proteinHitDays: number;
  waterHitDays: number;
  perfectDays: number;
  loggedDays: number;
}

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'] as const;
const WEEKDAY_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function buildSevenDayAdherenceWindow(params: {
  todayIso: string;
  selectedDate: string;
  profile: UserProfile;
  currentWeightKg: number;
  foodLogs: FoodLogEntry[];
  waterLogs: WaterLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
}): WeekRibbonSummary {
  const {
    todayIso,
    selectedDate,
    profile,
    currentWeightKg,
    foodLogs,
    waterLogs,
    exerciseLogs,
  } = params;

  const daysBehindToday = diffDaysIso(selectedDate, todayIso);
  let windowEnd = todayIso;
  if (daysBehindToday > 6) {
    // Shift window cleanly around selected historical date without exceeding today
    const candidateEnd = addDaysIso(selectedDate, 3);
    windowEnd = diffDaysIso(candidateEnd, todayIso) < 0 ? todayIso : candidateEnd;
  } else if (daysBehindToday < 0) {
    // If user jumped to a future date, anchor window to selectedDate
    windowEnd = selectedDate;
  }
  const windowStart = addDaysIso(windowEnd, -6);

  // Pre-group logs by date for O(N) lookup across the 7-day window
  const foodByDate = new Map<string, FoodLogEntry[]>();
  for (const f of foodLogs) {
    if (f.date < windowStart || f.date > windowEnd) continue;
    const arr = foodByDate.get(f.date);
    if (arr) arr.push(f);
    else foodByDate.set(f.date, [f]);
  }

  const waterByDate = new Map<string, number>();
  for (const w of waterLogs) {
    if (w.date < windowStart || w.date > windowEnd) continue;
    waterByDate.set(w.date, (waterByDate.get(w.date) ?? 0) + w.amountMl);
  }

  const exerciseBurnByDate = new Map<string, number>();
  for (const ex of exerciseLogs) {
    if (ex.date < windowStart || ex.date > windowEnd) continue;
    exerciseBurnByDate.set(ex.date, (exerciseBurnByDate.get(ex.date) ?? 0) + ex.caloriesBurned);
  }

  const waterTargetMl = Math.max(500, profile.waterTargetMl || 2200);
  const days: WeekRibbonDay[] = [];
  let onTargetCalorieDays = 0;
  let proteinHitDays = 0;
  let waterHitDays = 0;
  let perfectDays = 0;
  let loggedDays = 0;

  for (let i = 0; i < 7; i += 1) {
    const date = addDaysIso(windowStart, i);
    const parsed = parseIsoDate(date);
    const dow = parsed.getDay();
    const dayNum = parsed.getDate();

    const dayFoods = foodByDate.get(date) ?? [];
    const macros = sumMacros(dayFoods);
    const exBurn = exerciseBurnByDate.get(date) ?? 0;
    const plan = calculateDailyTargetPlan(profile, currentWeightKg, date, exBurn);
    const waterMl = waterByDate.get(date) ?? 0;

    const calorieStatus: CalorieDotStatus =
      macros.calories <= 0
        ? 'empty'
        : macros.calories <= plan.targetCalories + 120
          ? 'on-target'
          : 'over';

    const proteinStatus: ProteinDotStatus =
      macros.protein >= plan.proteinG * 0.85
        ? 'hit'
        : macros.protein >= plan.proteinG * 0.5
          ? 'partial'
          : 'empty';

    const waterStatus: WaterDotStatus = waterMl >= waterTargetMl * 0.8 ? 'hit' : 'empty';

    const score = ((calorieStatus === 'on-target' ? 1 : 0) +
      (proteinStatus === 'hit' ? 1 : 0) +
      (waterStatus === 'hit' ? 1 : 0)) as 0 | 1 | 2 | 3;

    if (macros.calories > 0 || waterMl > 0) loggedDays += 1;
    if (calorieStatus === 'on-target') onTargetCalorieDays += 1;
    if (proteinStatus === 'hit') proteinHitDays += 1;
    if (waterStatus === 'hit') waterHitDays += 1;
    if (score === 3) perfectDays += 1;

    days.push({
      date,
      dayNum,
      weekdayZh: WEEKDAY_ZH[dow],
      weekdayEn: WEEKDAY_EN[dow],
      isToday: date === todayIso,
      isSelected: date === selectedDate,
      calories: Math.round(macros.calories),
      calorieTarget: plan.targetCalories,
      calorieStatus,
      proteinG: Math.round(macros.protein),
      proteinTargetG: plan.proteinG,
      proteinStatus,
      waterMl: Math.round(waterMl),
      waterTargetMl,
      waterStatus,
      adherenceScore: score,
    });
  }

  return {
    days,
    windowStart,
    windowEnd,
    onTargetCalorieDays,
    proteinHitDays,
    waterHitDays,
    perfectDays,
    loggedDays,
  };
}
