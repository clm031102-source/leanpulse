import { useMemo, useState } from 'react';
import { Check, Copy, RotateCcw, ShoppingBasket } from 'lucide-react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { buildWeeklyGroceryPlan, formatGroceryListText } from '@/lib/groceryPlanner';
import { useHealthStore } from '@/store/useHealthStore';
import { Badge, Button, Modal, ProgressBar } from '@/components/ui/Primitives';

export function GroceryPlannerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const mealTemplates = useHealthStore((s) => s.mealTemplates);
  const customFoods = useHealthStore((s) => s.customFoods);
  const showToast = useHealthStore((s) => s.showToast);

  const [prepDays, setPrepDays] = useState<3 | 5 | 7>(5);
  const [selectedTplIds, setSelectedTplIds] = useState<string[]>(() =>
    mealTemplates.slice(0, 3).map((t) => t.id),
  );
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const catalog = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);

  const groups = useMemo(
    () => buildWeeklyGroceryPlan(mealTemplates, selectedTplIds, prepDays, catalog),
    [mealTemplates, selectedTplIds, prepDays, catalog],
  );

  const totalItems = groups.reduce((s, g) => s + g.items.length, 0);
  const checkedCount = groups.reduce(
    (s, g) => s + g.items.filter((it) => checkedIds.includes(it.id)).length,
    0,
  );

  const toggleTpl = (id: string) => {
    setSelectedTplIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleCopy = async () => {
    const text = formatGroceryListText(groups, prepDays, checkedIds);
    try {
      await navigator.clipboard.writeText(text);
      showToast('采买清单已复制，可直接发到微信 / 盒马 / 备忘录！');
    } catch {
      showToast('清单已生成，请手动复制或直接勾选采买');
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="智能周采买与备餐清单"
      subtitle="按你的常吃减脂套餐自动合并采购重量，去超市/盒马照单全收不踩雷"
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Prep days + Template selector */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-[var(--text-secondary)]">备餐天数：</span>
            {([3, 5, 7] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPrepDays(d)}
                className={`cursor-pointer rounded-lg px-2.5 py-1 font-semibold transition ${
                  prepDays === d
                    ? 'bg-emerald-500 text-slate-950'
                    : 'lp-surface-2 text-[var(--text-secondary)]'
                }`}
              >
                {d} 天
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Badge tone="emerald">
              已购 {checkedCount}/{totalItems}
            </Badge>
            {checkedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setCheckedIds([])}
                className="inline-flex cursor-pointer items-center gap-1 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                重置勾选
              </button>
            )}
          </div>
        </div>

        <ProgressBar value={checkedCount} max={Math.max(1, totalItems)} heightClass="h-1.5" />

        {/* Template toggles */}
        <div>
          <div className="mb-1.5 text-xs font-medium text-[var(--text-secondary)]">
            选择本周轮换套餐：
          </div>
          <div className="flex flex-wrap gap-1.5">
            {mealTemplates.map((tpl) => {
              const active = selectedTplIds.includes(tpl.id);
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => toggleTpl(tpl.id)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition ${
                    active
                      ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-2)] text-[var(--text-muted)]'
                  }`}
                >
                  {active ? '✓ ' : '+ '}
                  {tpl.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped supermarket aisles */}
        {groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] py-8 text-center text-xs text-[var(--text-muted)]">
            请至少勾选上方 1 个常吃套餐，立即自动生成按超市分区归类的采购单
          </div>
        ) : (
          <div className="space-y-3">
            {groups.map((g) => (
              <div key={g.aisle} className="lp-surface-2 rounded-2xl p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-primary)]">
                    <ShoppingBasket className="h-3.5 w-3.5 text-emerald-500" />
                    {g.labelZh}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">{g.items.length} 项</span>
                </div>
                <div className="space-y-1.5">
                  {g.items.map((item) => {
                    const done = checkedIds.includes(item.id);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => toggleCheck(item.id)}
                        className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs transition ${
                          done ? 'bg-emerald-500/10 opacity-70' : 'bg-[var(--bg-surface)] hover:bg-emerald-500/6'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span
                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              done
                                ? 'border-emerald-500 bg-emerald-500 text-slate-950'
                                : 'border-[var(--border-strong)]'
                            }`}
                          >
                            {done && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span
                            className={`truncate font-medium ${
                              done ? 'text-[var(--text-muted)] line-through' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {item.name}
                          </span>
                        </div>
                        <span className="shrink-0 whitespace-nowrap font-bold tabular-nums text-emerald-500">
                          {item.displayAmount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="sticky bottom-0 -mx-5 -mb-4 flex justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 shadow-[0_-8px_20px_-10px_rgba(0,0,0,0.35)]">
          <Button variant="ghost" size="sm" onClick={onClose}>
            关闭
          </Button>
          <Button size="sm" onClick={handleCopy} disabled={groups.length === 0}>
            <Copy className="h-3.5 w-3.5" />
            复制采买清单
          </Button>
        </div>
      </div>
    </Modal>
  );
}
