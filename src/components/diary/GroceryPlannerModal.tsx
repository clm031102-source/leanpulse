import { useMemo, useState } from 'react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { AISLE_META, buildWeeklyGroceryPlan, formatGroceryListText } from '@/lib/groceryPlanner';
import { foodLabel, mealSetLabel } from '@/lib/foodNames';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { tr } from '@/lib/i18n';
import { cn } from '@/lib/cn';

export function GroceryPlannerModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  const sets = useHealthStore((s) => s.mealTemplates);
  const customFoods = useHealthStore((s) => s.customFoods);
  const showToast = useHealthStore((s) => s.showToast);
  const [days, setDays] = useState<number>(5);
  const [picked, setPicked] = useState<string[]>(() => sets.slice(0, 3).map((t) => t.id));
  const [bought, setBought] = useState<string[]>([]);

  const catalog = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);
  const groups = useMemo(() => buildWeeklyGroceryPlan(sets, picked, days, catalog), [sets, picked, days, catalog]);
  const items = groups.flatMap((g) => g.items);
  const left = items.filter((i) => !bought.includes(i.id)).length;
  const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(formatGroceryListText(groups, days, bought, locale));
      showToast(tr(locale, '清单已复制', 'List copied'));
    } catch {
      showToast(tr(locale, '这里不让自动复制，长按清单可以选中', 'Copying is blocked here. Select the list by hand'));
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={tr(locale, '采购清单', 'Shopping list')} subtitle={tr(locale, '选几样这周想吃的，算出要买多少', 'Pick what you want this week')} maxWidth="max-w-lg">
      <div className="flex flex-wrap items-center gap-2">
        {sets.map((t) => {
          const on = picked.includes(t.id);
          return (
            <button key={t.id} type="button" aria-pressed={on} onClick={() => setPicked((p) => toggle(p, t.id))} className={cn('cursor-pointer rounded-full px-3.5 py-1.5 text-sm transition', on ? 'bg-ink font-medium text-canvas' : 'bg-ink/8 text-ink-2 hover:text-ink')}>
              {mealSetLabel(t, locale)}
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Segmented label={tr(locale, '买几天的', 'How many days')} value={days} onChange={setDays} options={[3, 5, 7].map((d) => ({ id: d, label: tr(locale, `${d} 天`, `${d} days`) }))} />
        {items.length > 0 && <span className="text-sm text-ink-2">{left === 0 ? tr(locale, '都买齐了', 'All bought') : tr(locale, `还差 ${left} 样`, `${left} to go`)}</span>}
      </div>

      {groups.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-2">
          {sets.length === 0
            ? tr(locale, '先在“这一天”里把常吃的一餐存成套餐。', 'Save a meal you eat often first.')
            : tr(locale, '上面选一样，清单就出来了。', 'Pick a meal above to build the list.')}
        </p>
      ) : (
        <div className="mt-4 space-y-5">
          {groups.map((g) => (
            <section key={g.aisle}>
              <h3 className="text-sm font-semibold text-ink">{tr(locale, AISLE_META[g.aisle].labelZh, AISLE_META[g.aisle].labelEn)}</h3>
              <ul className="mt-1 divide-y divide-line">
                {g.items.map((i) => {
                  const done = bought.includes(i.id);
                  return (
                    <li key={i.id}>
                      <label className="flex cursor-pointer items-center gap-3 py-2.5 text-sm">
                        <input type="checkbox" checked={done} onChange={() => setBought((b) => toggle(b, i.id))} />
                        <span className={cn('min-w-0 flex-1 truncate', done ? 'text-ink-3 line-through' : 'text-ink')}>{foodLabel({ name: i.name, foodId: i.id }, locale)}</span>
                        <span className={cn('shrink-0 tabular-nums', done ? 'text-ink-3' : 'text-ink-2')}>{locale === 'en' ? `${i.totalGrams} g` : i.displayAmount}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
      <div className="sticky -bottom-5 z-10 -mx-5 mt-4 border-t border-line bg-panel px-5 py-3">
        <Button className="w-full" onClick={copy} disabled={groups.length === 0}>{tr(locale, '复制清单', 'Copy list')}</Button>
      </div>
    </Modal>
  );
}
