import { formatBeijingTime } from '@/lib/date';
import { foodLabel, servingText } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { sumMacros } from '@/lib/nutrition';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { Tick } from '@/components/streak/HabitChips';
import { Button } from '@/components/ui';

/** What a chat message put in the diary, read live so it stays true after edits and undo */
export function MealReceipt({ ids }: { ids: string[] }) {
  const locale = useLocale();
  const logs = useHealthStore((s) => s.foodLogs);
  const sessions = useHealthStore((s) => s.fastingSessions);
  const undo = useHealthStore((s) => s.undoFoodBatch);
  const rows = logs.filter((f) => ids.includes(f.id));
  if (!rows.length) {
    return <p className="mt-2 text-xs text-ink-3">{tr(locale, '这餐已撤销或移除', 'Meal removed')}</p>;
  }
  const ended = sessions.find((s) => s.endedByFoodId && ids.includes(s.endedByFoodId));
  const total = sumMacros(rows);
  return (
    <section aria-label={tr(locale, '入账明细', 'Logged foods')} className="mt-3 rounded-2xl bg-panel px-4 py-3 text-sm tabular-nums">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="inline-flex items-center gap-1.5 font-semibold text-leaf-t">
          <Tick /> {tr(locale, '已经记上了', 'Logged')}
        </strong>
        <span className="text-xs text-ink-3">{rows[0].date}</span>
      </div>
      <ul className="mt-2 divide-y divide-line border-y border-line">
        {rows.map((f) => (
          <li key={f.id} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0 break-words text-ink">
              {foodLabel(f, locale, true)}
              <span className="ml-1.5 text-xs text-ink-3">
                {servingText(f, locale)}{tr(locale, '，', ', ')}{f.eatenAt} {MEAL_LABEL[f.mealType][locale]}
              </span>
            </span>
            <span className="shrink-0 text-ink">{f.calories}</span>
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-ink-2">
          <strong className="font-semibold text-ink">{total.calories}</strong> {tr(locale, '千卡，蛋白质', 'kcal, protein')} {total.protein} g
        </span>
        <Button size="sm" variant="ghost" className="-mr-3" onClick={() => undo(rows.map((f) => f.id))}>
          {tr(locale, '撤销这餐', 'Undo meal')}
        </Button>
      </div>
      {ended?.endAt && (
        <p className="mt-1 text-xs text-leaf-t">{tr(locale, '断食结束于', 'Fast ended at')} {formatBeijingTime(ended.endAt)}</p>
      )}
    </section>
  );
}
