import type { FoodLogEntry, HealthDataState } from '@/types/health';
import type { DailyWeightPoint } from '@/lib/nutrition';
import { parseHhMm } from '@/lib/clock';
import { clockName } from '@/lib/date';
import { MAIN_SNAPSHOT_KEY } from '@/lib/durableStorage';
import { foodLabel } from '@/lib/foodNames';
import { MOOD_LABEL } from '@/lib/labels';
import { MEAL_LABEL } from '@/lib/mealLabels';

/** How much room the records take on this device */
export function recordsSize(state: HealthDataState): string {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(MAIN_SNAPSHOT_KEY);
  } catch {
    // Not allowed to look, so weigh the records themselves
  }
  // They may also have moved to IndexedDB, where a size is not to be had
  const kb = new Blob([raw ?? JSON.stringify({ state })]).size / 1024;
  return kb < 1024 ? `${Math.max(1, Math.round(kb))} KB` : `${(kb / 1024).toFixed(1)} MB`;
}

function escapeCsvCell(val: string | number | undefined): string {
  if (val === undefined || val === null) return '';
  const str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildFoodCsv(foodLogs: FoodLogEntry[], locale: 'zh' | 'en' = 'zh'): string {
  const clock = clockName(locale);
  const header =
    locale === 'en'
      ? `Date,Meal,Food,Grams,Calories kcal,Protein g,Carbs g,Fat g,Fibre g,Eaten at${clock ? ` (${clock})` : ''}`
      : `日期,餐次,食物名称,克重,热量kcal,蛋白g,碳水g,脂肪g,纤维g,进食时间${clock ? `（${clock}）` : ''}`;
  const rows = foodLogs.map((f) =>
    [
      f.date,
      MEAL_LABEL[f.mealType][locale],
      escapeCsvCell(foodLabel(f, locale)),
      f.grams,
      f.calories,
      f.protein,
      f.carbs,
      f.fat,
      f.fiber,
      parseHhMm(f.eatenAt) === null ? '' : f.eatenAt,
    ].join(','),
  );
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

export function buildWeightCsv(weightSeries: DailyWeightPoint[], locale: 'zh' | 'en' = 'zh'): string {
  const header =
    locale === 'en' ? 'Date,Scale kg,Trend kg,Difference kg,Body fat %,Felt' : '日期,称重kg,趋势kg,差值kg,体脂率%,当天感觉';
  const rows = weightSeries.map((w) => {
    const noise = Number((w.scaleKg - w.trendKg).toFixed(2));
    return [
      w.date,
      w.scaleKg.toFixed(1),
      w.trendKg.toFixed(2),
      noise.toFixed(2),
      w.bodyFatPct !== undefined ? w.bodyFatPct.toFixed(1) : '',
      MOOD_LABEL[w.mood ?? 'calm'][locale],
    ].join(',');
  });
  return `\uFEFF${[header, ...rows].join('\n')}`;
}

export function registerLeanPulseServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;
  window.addEventListener('load', () => {
    try {
      // Reading the property itself throws inside a sandboxed frame
      navigator.serviceWorker.register('./sw.js').catch(() => undefined);
    } catch {
      // The app works without offline support
    }
  });
}
