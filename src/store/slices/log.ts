import type {
  BodyMeasurementEntry,
  ExerciseLogEntry,
  FoodItem,
  FoodLogEntry,
  HealthDataState,
  SleepLogEntry,
  WaterLogEntry,
  WeightLogEntry,
} from '@/types/health';
import { getNow, toHhMm } from '@/lib/clock';
import { addDaysIso } from '@/lib/date';
import { defaultEatenAt } from '@/lib/dayClock';
import { scaleEntryToGrams } from '@/lib/foodEntry';
import { foodLabel } from '@/lib/foodNames';
import { exerciseLabel } from '@/lib/labels';
import { closeFastOnMeal, nextFastUpdate, reconcileRemovedMeals } from '@/lib/mealFasting';
import { formatWeight } from '@/lib/units';
import { removeWithUndo, revive, tombstones, uid, withoutTombstone } from '../helpers';
import type { LogSlice, SliceTools } from '../types';

const byDate = <T extends { date: string }>(a: T, b: T) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** Removing food can re-open a fast that the food had ended */
function withoutFoods(state: HealthDataState, ids: Set<string>) {
  const foodLogs = state.foodLogs.filter((f) => !ids.has(f.id));
  return {
    foodLogs,
    fastingSessions: reconcileRemovedMeals(state.fastingSessions, foodLogs, ids),
    deletedIds: tombstones(state.deletedIds, ids),
  };
}

export function createLogSlice(tools: SliceTools): LogSlice {
  const { set, get, say, toast } = tools;

  return {
    commitQuickLog: (batch, source) => {
      const before = get();
      const isEn = before.preferences.locale === 'en';
      const now = getNow(before.preferences.showDemoBanner);
      const stamp = Date.now();

      const foods: FoodLogEntry[] = (batch.foods ?? []).map((entry) => {
        const guess = entry.eatenAt ? null : defaultEatenAt(entry.mealType, entry.date, now);
        return { ...entry, ...(guess !== null ? { eatenAt: toHhMm(guess) } : {}), id: uid('fl'), timestamp: stamp };
      });
      const waters: WaterLogEntry[] = (batch.waterMl ?? []).map((w) => ({
        id: uid('wtr'), date: w.date, amountMl: w.ml, timestamp: now.getTime(),
      }));
      const exercises: ExerciseLogEntry[] = (batch.exercises ?? []).map((e) => ({ ...e, id: uid('ex'), timestamp: now.getTime() }));
      const weight: WeightLogEntry | null = batch.weight ? { ...batch.weight, id: uid('wt'), createdAt: now.getTime() } : null;
      const sleep: SleepLogEntry | null = batch.sleep ? { ...batch.sleep, id: uid('slp') } : null;
      const count =
        foods.length + waters.length + exercises.length + (weight ? 1 : 0) + (sleep ? 1 : 0) +
        (batch.steps ? 1 : 0) + (batch.measurement ? 1 : 0);
      if (count === 0) return 0;

      const fast = closeFastOnMeal(before.fastingSessions, foods);
      const kcal = foods.reduce((sum, f) => sum + f.calories, 0);

      let message: string;
      if (count === 1 && foods.length === 1) {
        message = isEn ? `Logged ${foodLabel(foods[0], 'en')}, ${kcal} kcal` : `记下了：${foodLabel(foods[0], 'zh', true)}，${kcal} 千卡`;
      } else if (count === 1 && waters.length === 1) {
        message = isEn ? `Water +${waters[0].amountMl} ml` : `喝水 +${waters[0].amountMl} 毫升`;
      } else if (count === 1 && weight) {
        const shown = formatWeight(weight.weightKg, before.preferences.weightUnit ?? 'kg', 1);
        message = isEn ? `Weight logged: ${shown}` : `体重记下了：${shown}`;
      } else if (count === 1 && exercises.length === 1) {
        message = isEn
          ? `Logged ${exerciseLabel(exercises[0].name, 'en')}, ${exercises[0].caloriesBurned} kcal burned`
          : `记下了：${exerciseLabel(exercises[0].name, 'zh')}，消耗约 ${exercises[0].caloriesBurned} 千卡`;
      } else if (count === 1 && sleep) {
        message = isEn ? `Sleep logged: ${sleep.hours} h` : `睡眠记下了：${sleep.hours} 小时`;
      } else if (count === 1 && batch.steps) {
        const n = Math.round(batch.steps.steps).toLocaleString();
        message = isEn ? `Steps logged: ${n}` : `步数记下了：${n}`;
      } else if (count === 1 && batch.measurement) {
        message = isEn ? 'Measurements saved' : '围度记下了';
      } else {
        message = isEn
          ? `Logged ${count} records${kcal > 0 ? `, ${kcal} kcal eaten` : ''}`
          : `一次记下 ${count} 条${kcal > 0 ? `，共 ${kcal} 千卡` : ''}`;
      }
      if (fast.closedHours !== null) {
        message += isEn
          ? `. Fast ended at ${fast.closedHours.toFixed(1)} h`
          : `。断食到此结束，共 ${fast.closedHours.toFixed(1)} 小时`;
      }

      // What this batch replaces, so one undo puts all of it back
      const prevSteps = batch.steps ? before.dailySteps[batch.steps.date] : undefined;
      const prevSleep = sleep ? before.sleepLogs.filter((x) => x.date === sleep.date) : [];
      // One weigh-in a day: a second reading corrects the first instead of hiding behind it
      const prevWeight = weight ? before.weightLogs.filter((x) => x.date === weight.date) : [];
      const prevMeasure = batch.measurement ? before.bodyMeasurements.filter((x) => x.date === batch.measurement!.date) : [];
      const measurement: BodyMeasurementEntry | null = batch.measurement
        ? { ...prevMeasure[0], ...batch.measurement, id: uid('bm') }
        : null;
      const prevBodyFat = before.profile.bodyFatPct;

      const undo = () =>
        set((curr) => {
          const ids = new Set([
            ...foods.map((f) => f.id),
            ...waters.map((w) => w.id),
            ...exercises.map((e) => e.id),
            ...(weight ? [weight.id] : []),
            ...(sleep ? [sleep.id] : []),
            ...(measurement ? [measurement.id] : []),
          ]);
          const steps = { ...curr.dailySteps };
          if (batch.steps) {
            if (prevSteps === undefined) delete steps[batch.steps.date];
            else steps[batch.steps.date] = prevSteps;
          }
          return {
            ...withoutFoods(curr, ids),
            waterLogs: curr.waterLogs.filter((w) => !ids.has(w.id)),
            exerciseLogs: curr.exerciseLogs.filter((e) => !ids.has(e.id)),
            weightLogs: [...curr.weightLogs.filter((w) => !ids.has(w.id)), ...prevWeight.map((x) => revive(x, 'wt'))],
            ...(weight?.bodyFatPct ? { profile: { ...curr.profile, bodyFatPct: prevBodyFat } } : {}),
            ...(sleep
              ? { sleepLogs: [...curr.sleepLogs.filter((x) => !ids.has(x.id)), ...prevSleep.map((x) => revive(x, 'slp'))] }
              : {}),
            ...(measurement
              ? {
                  bodyMeasurements: [
                    ...curr.bodyMeasurements.filter((x) => !ids.has(x.id)),
                    ...prevMeasure.map((x) => revive(x, 'bm')),
                  ].sort(byDate),
                }
              : {}),
            ...(batch.steps ? { dailySteps: steps } : {}),
            toast: null,
          };
        });

      set((s) => ({
        ...(foods.length ? { foodLogs: [...foods, ...s.foodLogs] } : {}),
        ...(waters.length ? { waterLogs: [...s.waterLogs, ...waters] } : {}),
        ...(exercises.length ? { exerciseLogs: [...exercises, ...s.exerciseLogs] } : {}),
        ...(weight ? { weightLogs: [...s.weightLogs.filter((x) => x.date !== weight.date), weight] } : {}),
        ...(weight?.bodyFatPct && weight.bodyFatPct > 3 ? { profile: { ...s.profile, bodyFatPct: weight.bodyFatPct } } : {}),
        ...(sleep ? { sleepLogs: [...s.sleepLogs.filter((x) => x.date !== sleep.date), sleep] } : {}),
        ...(measurement
          ? { bodyMeasurements: [...s.bodyMeasurements.filter((x) => x.date !== measurement.date), measurement].sort(byDate) }
          : {}),
        ...(batch.steps
          ? { dailySteps: { ...s.dailySteps, [batch.steps.date]: Math.max(0, Math.round(batch.steps.steps)) } }
          : {}),
        ...(fast.closedHours !== null ? { fastingSessions: fast.sessions } : {}),
        // Replaced records are tombstoned so another device does not hand them back
        ...(prevSleep.length || prevMeasure.length || prevWeight.length
          ? { deletedIds: tombstones(s.deletedIds, [...prevSleep, ...prevMeasure, ...prevWeight].map((x) => x.id)) }
          : {}),
        toast: { ...toast(message, undo), mealReceipt: source === 'chat' },
      }));
      return count;
    },

    addFoodLog: (entry) => {
      get().commitQuickLog({ foods: [entry] });
    },

    addFoodBatch: (foods) => {
      const count = get().commitQuickLog({ foods }, 'chat');
      return get().foodLogs.slice(0, count).map((food) => food.id);
    },

    undoFoodBatch: (ids) =>
      set((s) => {
        const wanted = new Set(ids);
        const existing = new Set(s.foodLogs.filter((food) => wanted.has(food.id)).map((food) => food.id));
        if (existing.size === 0) return {};
        return { ...withoutFoods(s, existing), toast: null };
      }),

    setFoodTime: (ids, minutes) =>
      set((s) => {
        const wanted = new Set(ids);
        return { foodLogs: s.foodLogs.map((f) => (wanted.has(f.id) ? { ...f, eatenAt: toHhMm(minutes) } : f)) };
      }),

    setFoodGrams: (id, grams) =>
      set((s) => ({ foodLogs: s.foodLogs.map((f) => (f.id === id ? scaleEntryToGrams(f, grams) : f)) })),

    deleteFoodLog: (id) => {
      const before = get();
      const target = before.foodLogs.find((f) => f.id === id);
      if (!target) return;
      const removed = withoutFoods(before, new Set([id]));
      const affected = before.fastingSessions.find((s) => s.endedByFoodId === id);
      const after = removed.fastingSessions.find((s) => s.id === affected?.id);
      set({
        ...removed,
        toast: toast(say(`删掉了${foodLabel(target, 'zh', true)}`, `Removed ${foodLabel(target, 'en')}`), () =>
          set((curr) => {
            const restored = revive(target, 'fl');
            return {
              foodLogs: [restored, ...curr.foodLogs],
              // Re-close the fast only if nothing else touched it in the meantime
              fastingSessions: curr.fastingSessions.map((s) =>
                affected && s.id === affected.id && s.updatedAt === after?.updatedAt && s.endAt === after?.endAt
                  ? { ...affected, endedByFoodId: restored.id, updatedAt: nextFastUpdate(s, Date.now()) }
                  : s),
              toast: null,
            };
          }),
        ),
      });
    },

    copyMealFromYesterday: (targetDate, mealType) => {
      const yesterday = addDaysIso(targetDate, -1);
      const source = get().foodLogs.filter((f) => f.date === yesterday && f.mealType === mealType);
      if (source.length === 0) {
        get().showToast(say('昨天这一餐没记', 'Nothing logged for this meal yesterday'));
        return 0;
      }
      // No eatenAt: the new meal gets a time of its own
      return get().commitQuickLog({
        foods: source.map((f) => ({
          date: targetDate, mealType: f.mealType, foodId: f.foodId, name: f.name, grams: f.grams, servingLabel: f.servingLabel,
          calories: f.calories, protein: f.protein, carbs: f.carbs, fat: f.fat, fiber: f.fiber,
        })),
      });
    },

    applyMealTemplate: (templateId, targetDate, mealTypeOverride) => {
      const tpl = get().mealTemplates.find((t) => t.id === templateId);
      if (!tpl) return;
      const mealType = mealTypeOverride ?? tpl.mealType;
      get().commitQuickLog({ foods: tpl.items.map((item) => ({ ...item, date: targetDate, mealType })) });
    },

    addMealTemplate: (tpl) =>
      set((s) => ({
        mealTemplates: [{ ...tpl, id: uid('tpl') }, ...s.mealTemplates],
        toast: toast(say('存成套餐了，在食物库的“套餐”里', 'Saved under Saved meals in the food list')),
      })),

    deleteMealTemplate: (id) => removeWithUndo(tools, 'mealTemplates', id, 'tpl', say('套餐删掉了', 'Saved meal removed')),

    toggleFavoriteFood: (foodId) =>
      set((s) => ({
        favoriteFoodIds: s.favoriteFoodIds.includes(foodId)
          ? s.favoriteFoodIds.filter((id) => id !== foodId)
          : [foodId, ...s.favoriteFoodIds],
      })),

    addCustomFood: (food) => {
      const created: FoodItem = { ...food, id: uid('food'), isCustom: true };
      set((s) => ({
        customFoods: [created, ...s.customFoods],
        favoriteFoodIds: [created.id, ...s.favoriteFoodIds],
        toast: toast(say(`存下了${created.name}`, `Saved ${created.name}`)),
      }));
      return created;
    },

    updateCustomFood: (id, patch) =>
      set((s) => ({
        customFoods: s.customFoods.map((f) => (f.id === id ? { ...f, ...patch, id: f.id, isCustom: true } : f)),
      })),

    deleteCustomFood: (id) => {
      const target = get().customFoods.find((f) => f.id === id);
      if (!target) return;
      const wasFavorite = get().favoriteFoodIds.includes(id);
      set((s) => ({
        customFoods: s.customFoods.filter((f) => f.id !== id),
        favoriteFoodIds: s.favoriteFoodIds.filter((fid) => fid !== id),
        deletedIds: tombstones(s.deletedIds, [id]),
        // Food already eaten keeps its numbers; only the library entry goes
        toast: toast(say(`删掉了${target.name}`, `Removed ${target.name}`), () =>
          set((curr) => ({
            customFoods: [target, ...curr.customFoods],
            favoriteFoodIds: wasFavorite && !curr.favoriteFoodIds.includes(id) ? [id, ...curr.favoriteFoodIds] : curr.favoriteFoodIds,
            deletedIds: withoutTombstone(curr.deletedIds, id),
            toast: null,
          })),
        ),
      }));
    },

    addWeightLog: (entry) => {
      get().commitQuickLog({ weight: entry });
    },

    deleteWeightLog: (id) => {
      const target = get().weightLogs.find((w) => w.id === id);
      if (!target) return;
      // Diaries from before 3.5 can hold several readings for one day. Removing the day's
      // weigh-in removes all of them, so an older reading does not surface in its place.
      const gone = get().weightLogs.filter((w) => w.date === target.date);
      set((s) => ({
        weightLogs: s.weightLogs.filter((w) => w.date !== target.date),
        deletedIds: tombstones(s.deletedIds, gone.map((w) => w.id)),
        toast: toast(say('这次称重删掉了', 'Weigh-in removed'), () =>
          set((curr) => ({ weightLogs: [...curr.weightLogs, ...gone.map((w) => revive(w, 'wt'))], toast: null })),
        ),
      }));
    },

    addBodyMeasurement: (entry) => {
      get().commitQuickLog({ measurement: entry });
    },

    addWater: (date, amountMl) => {
      get().commitQuickLog({ waterMl: [{ date, ml: amountMl }] });
    },

    undoLastWater: (date) =>
      set((s) => {
        const last = s.waterLogs.filter((w) => w.date === date).at(-1);
        if (!last) return {};
        return { waterLogs: s.waterLogs.filter((w) => w.id !== last.id), deletedIds: tombstones(s.deletedIds, [last.id]) };
      }),

    addExerciseLog: (entry) => {
      get().commitQuickLog({ exercises: [entry] });
    },

    deleteExerciseLog: (id) => removeWithUndo(tools, 'exerciseLogs', id, 'ex', say('这次运动删掉了', 'Workout removed')),

    setStepsForDate: (date, steps) =>
      set((s) => ({ dailySteps: { ...s.dailySteps, [date]: Math.max(0, Math.min(200_000, Math.round(steps))) } })),

    upsertSleepLog: (entry) => {
      get().commitQuickLog({ sleep: entry });
    },
  };
}
