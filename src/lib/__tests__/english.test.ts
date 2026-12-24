import { describe, expect, it } from 'vitest';
import { createFreshHealthState } from '@/data/demoSeed';
import { analyzeBodyCompositionAndDeficit } from '@/lib/bodyComposition';
import { addDaysIso } from '@/lib/date';
import { formatGroceryListText, type GroceryAisleGroup } from '@/lib/groceryPlanner';
import { analyzeHabitAdherence, habitTip } from '@/lib/habitAnalytics';
import { simulateWhatIfTrajectory } from '@/lib/labelAndSimulator';
import { habitNote } from '@/lib/labels';
import { analyzeMealRhythm } from '@/lib/mealRhythm';
import { calculateBmr } from '@/lib/nutrition';
import type { ExerciseLogEntry, FoodLogEntry, MealType, UserProfile, WeightLogEntry } from '@/types/health';

const TODAY = '2026-12-20';
const profile: UserProfile = { ...createFreshHealthState().profile, gender: 'male', age: 30, heightCm: 175, startWeightKg: 76, targetWeightKg: 70, bodyFatPct: 22 };

const numbers = (text: string) => (text.match(/\d+(?:\.\d+)?/g) ?? []).sort();

/** The two languages say the same thing: same figures, and no Chinese left in the English */
function expectSame(zh: string, en: string) {
  expect(en).not.toBe('');
  expect(en).not.toMatch(/[一-鿿「」“”]/);
  expect(numbers(en)).toEqual(numbers(zh));
}

const eat = (daysAgo: number, mealType: MealType, calories: number, protein: number): FoodLogEntry => ({
  id: `${daysAgo}-${mealType}`, name: 'x', date: addDaysIso(TODAY, -daysAgo), mealType, calories, protein, carbs: 30, fat: 8, fiber: 4, grams: 200, servingLabel: '1份', timestamp: 0,
});
const weigh = (daysAgo: number, weightKg: number, bodyFatPct?: number): WeightLogEntry => ({
  id: `w${daysAgo}`, date: addDaysIso(TODAY, -daysAgo), weightKg, bodyFatPct, mood: 'calm', createdAt: 0,
});
const every = <T,>(n: number, make: (i: number) => T) => Array.from({ length: n }, (_, i) => make(i));

const bench = (daysAgo: number, kg: number): ExerciseLogEntry => ({
  id: `e${daysAgo}`, date: addDaysIso(TODAY, -daysAgo), name: '器械抗阻 / 力量训练', category: 'strength', durationMin: 45, met: 5, caloriesBurned: 290,
  timestamp: 0, lifts: [{ id: 'bench-press', sets: [{ kg, reps: 5 }] }],
});

function body(weightLogs: WeightLogEntry[], foodLogs: FoodLogEntry[] = [], exerciseLogs: ExerciseLogEntry[] = []) {
  return analyzeBodyCompositionAndDeficit({ profile, weightLogs, foodLogs, exerciseLogs, referenceDateIso: TODAY, todayIso: TODAY });
}

describe('insights read the same in both languages', () => {
  it('body composition, whatever the scale says', () => {
    const cases = {
      none: body([]),
      fat: body(every(30, (i) => weigh(i, 74 + i * 0.07, 20 + i * 0.07))),
      lean: body(every(30, (i) => weigh(i, 74 + i * 0.07, 22))),
      leanButStrong: body(every(30, (i) => weigh(i, 74 + i * 0.07, 22)), [], every(14, (i) => bench(i * 3, 60))),
      leanAndWeaker: body(every(30, (i) => weigh(i, 74 + i * 0.07, 22)), [], every(14, (i) => bench(i * 3, i > 6 ? 70 : 60))),
      flat: body(every(30, (i) => weigh(i, 75, 22))),
    };
    expect(cases.fat.qualityTone).toBe('emerald');
    expect(cases.lean.qualityTone).toBe('amber');
    expect(new Set(Object.values(cases).map((c) => c.coachingInsightZh)).size).toBe(6);
    for (const c of Object.values(cases)) expectSame(c.coachingInsightZh, c.coachingInsightEn);
  });

  it('food against the scale, matching or not', () => {
    const losing = every(30, (i) => weigh(i, 74 + i * 0.03));
    const cases = [
      body(losing),
      body(losing, every(20, (i) => eat(i + 1, 'lunch', 2300, 90))),
      body(losing, every(20, (i) => eat(i + 1, 'lunch', 1200, 90))),
      body(every(30, (i) => weigh(i, 74 + i * 0.1)), every(20, (i) => eat(i + 1, 'lunch', 2500, 90))),
      body(every(30, (i) => weigh(i, 77 - i * 0.05)), every(20, (i) => eat(i + 1, 'lunch', 3300, 90))),
      body(every(30, (i) => weigh(i, 75)), every(8, (i) => eat(i + 1, 'lunch', 2100, 90))),
    ];
    expect(new Set(cases.map((c) => c.alignmentNoteZh.replace(/[\d.]+/g, '#'))).size).toBeGreaterThanOrEqual(5);
    expect(cases[4].alignmentNoteZh).toContain('重了');
    for (const c of cases) expectSame(c.alignmentNoteZh, c.alignmentNoteEn);
  });

  it('which meals the food lands in', () => {
    const day = (b: number, l: number, d: number, p: number) => [eat(1, 'breakfast', b, p), eat(1, 'lunch', l, p), eat(1, 'dinner', d, p)];
    const cases = [
      analyzeMealRhythm([], TODAY),
      analyzeMealRhythm(day(500, 700, 600, 30), TODAY),
      analyzeMealRhythm(day(100, 400, 1200, 30), TODAY),
      analyzeMealRhythm(day(500, 700, 600, 10), TODAY),
    ];
    expect(new Set(cases.map((c) => c.verdictAdvice)).size).toBe(4);
    for (const c of cases) expectSame(c.verdictAdvice, c.verdictAdviceEn);
  });

  it('the warning about losing too fast is not kept from English readers', () => {
    const run = (extraDailySteps: number, dailyCalorieShift: number, refeedDaysPerMonth: number) =>
      simulateWhatIfTrajectory({ currentWeightKg: 80, targetWeightKg: 70, baselineWeeklyRateKg: -0.65, startDateIso: TODAY, extraDailySteps, dailyCalorieShift, refeedDaysPerMonth });
    const fast = run(5000, -250, 0);
    const refeed = run(3000, 0, 3);
    expect(fast.safetyNoteZh).toContain('太急了');
    expect(refeed.safetyNoteZh).toContain('放松吃');
    for (const s of [fast, refeed]) expectSame(s.safetyNoteZh!, s.safetyNoteEn!);
    expect(run(0, 0, 0).safetyNoteEn).toBeNull();
  });

  it('the resting-burn formula and its fallback', () => {
    for (const bmrAlgorithm of ['mifflin', 'katch', 'cunningham', 'harris'] as const) {
      const c = calculateBmr({ ...profile, bmrAlgorithm }, 76);
      expect(c.formulaLabelEn).not.toMatch(/[一-鿿]/);
      expect(c.formulaLabel).toContain(c.formulaLabelEn.split(' (')[0]);
    }
    const fallback = calculateBmr({ ...profile, bodyFatPct: null, bmrAlgorithm: 'katch' }, 76);
    expectSame(fallback.fallbackNotice!, fallback.fallbackNoticeEn!);
  });

  it('the habit tip, in the names shown on the page', () => {
    const { habits } = createFreshHealthState();
    const checks = (pick: (ago: number) => string[]) => Object.fromEntries(every(60, (i) => [addDaysIso(TODAY, -i), pick(i)]));
    const ids = habits.map((h) => h.id);
    const cases = [
      analyzeHabitAdherence(habits, {}, TODAY),
      analyzeHabitAdherence(habits, checks(() => ids.slice(0, 3)), TODAY),
      analyzeHabitAdherence(habits, checks((i) => (i < 14 || i > 27 ? ids : ids.slice(0, 5))), TODAY),
      analyzeHabitAdherence(habits, checks(() => ids), TODAY),
      analyzeHabitAdherence(habits, checks((i) => (i > 20 ? ids : [])), TODAY),
      analyzeHabitAdherence(habits, checks((i) => (i < 3 ? ids : [])), TODAY),
    ];
    const name = (locale: 'zh' | 'en') => (h: { habitId: string }) => `${locale === 'en' ? 'Habit' : '习惯'} ${ids.indexOf(h.habitId)}`;
    const said = cases.map((c) => habitTip(c, 'zh', name('zh')));
    expect(new Set(said).size).toBe(6);
    expect(said[1]).toContain('习惯 ');
    cases.forEach((c, i) => expectSame(said[i], habitTip(c, 'en', name('en'))));
  });

  it('the line under each default habit, but never a line the person wrote', () => {
    for (const h of createFreshHealthState().habits) {
      expect(habitNote(h, 'zh')).toBe(h.description);
      expect(habitNote(h, 'en')).not.toMatch(/[一-鿿]/);
      expect(habitNote(h, 'en')).not.toBe('');
    }
    expect(habitNote({ id: 'h-water', description: '办公桌上放个大杯子' }, 'en')).toBe('办公桌上放个大杯子');
    expect(habitNote({ id: 'own-1', description: 'Stretch' }, 'zh')).toBe('Stretch');
  });

  it('the copied shopping list', () => {
    const groups: GroceryAisleGroup[] = [{ aisle: 'meat', labelZh: '肉和海鲜', items: [{ id: 'chicken-breast-cooked', name: '香煎/水煮鸡胸肉', aisle: 'meat', totalGrams: 850, displayAmount: '850 g', sourceTemplates: [] }] }];
    expect(formatGroceryListText(groups, 5, ['chicken-breast-cooked'], 'zh')).toContain('[x] 香煎');
    const en = formatGroceryListText(groups, 5, [], 'en');
    expect(en).toMatch(/5 days/);
    expect(en).toMatch(/\[ \] .*chicken.* 850 g/i);
    expect(en).not.toMatch(/[一-鿿]/);
  });
});
