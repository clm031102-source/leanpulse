import { useMemo, useState } from 'react';
import { BookMarked, Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useHealthStore } from '@/store/useHealthStore';
import { scaleFoodMacros } from '@/lib/nutrition';
import type { FoodItem, MealType } from '@/types/health';
import { Badge, Button, Card } from '@/components/ui/Primitives';

interface DraftForm {
  name: string;
  energyValue: string;
  energyUnit: 'kcal' | 'kj';
  protein: string;
  carbs: string;
  fat: string;
  fiber: string;
  servingGrams: string;
  servingName: string;
}

const EMPTY_FORM: DraftForm = {
  name: '',
  energyValue: '',
  energyUnit: 'kj',
  protein: '',
  carbs: '',
  fat: '',
  fiber: '0',
  servingGrams: '100',
  servingName: '1份',
};

export function CustomFoodLibraryCard({
  selectedDate,
  targetMeal,
}: {
  selectedDate: string;
  targetMeal: MealType;
}) {
  const customFoods = useHealthStore((s) => s.customFoods);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);
  const updateCustomFood = useHealthStore((s) => s.updateCustomFood);
  const deleteCustomFood = useHealthStore((s) => s.deleteCustomFood);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const showToast = useHealthStore((s) => s.showToast);

  const [query, setQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [form, setForm] = useState<DraftForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    name: string;
    caloriesPer100g: string;
    proteinPer100g: string;
    carbsPer100g: string;
    fatPer100g: string;
    defaultServingGrams: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customFoods;
    return customFoods.filter((f) => f.name.toLowerCase().includes(q));
  }, [customFoods, query]);

  const handleCreate = () => {
    const name = form.name.trim();
    const rawEnergy = Number(form.energyValue);
    if (!name || !Number.isFinite(rawEnergy) || rawEnergy <= 0) {
      showToast('请填写食物名称与每 100g 能量值');
      return;
    }
    const caloriesPer100g =
      form.energyUnit === 'kj' ? Math.round(rawEnergy / 4.184) : Math.round(rawEnergy);
    const defaultServingGrams = Math.max(10, Math.round(Number(form.servingGrams) || 100));

    addCustomFood({
      name,
      category: 'custom',
      caloriesPer100g,
      proteinPer100g: Math.max(0, Number(form.protein) || 0),
      carbsPer100g: Math.max(0, Number(form.carbs) || 0),
      fatPer100g: Math.max(0, Number(form.fat) || 0),
      fiberPer100g: Math.max(0, Number(form.fiber) || 0),
      defaultServingName: form.servingName.trim() || `${defaultServingGrams}g`,
      defaultServingGrams,
      tags: ['自定义', '我的食物库'],
    });
    setForm(EMPTY_FORM);
    setShowAddForm(false);
  };

  const startEdit = (food: FoodItem) => {
    setEditingId(food.id);
    setEditDraft({
      name: food.name,
      caloriesPer100g: String(food.caloriesPer100g),
      proteinPer100g: String(food.proteinPer100g),
      carbsPer100g: String(food.carbsPer100g),
      fatPer100g: String(food.fatPer100g),
      defaultServingGrams: String(food.defaultServingGrams),
    });
  };

  const commitEdit = () => {
    if (!editingId || !editDraft) return;
    const name = editDraft.name.trim();
    if (!name) return;
    updateCustomFood(editingId, {
      name,
      caloriesPer100g: Math.max(0, Math.round(Number(editDraft.caloriesPer100g) || 0)),
      proteinPer100g: Math.max(0, Number(editDraft.proteinPer100g) || 0),
      carbsPer100g: Math.max(0, Number(editDraft.carbsPer100g) || 0),
      fatPer100g: Math.max(0, Number(editDraft.fatPer100g) || 0),
      defaultServingGrams: Math.max(10, Math.round(Number(editDraft.defaultServingGrams) || 100)),
    });
    setEditingId(null);
    setEditDraft(null);
  };

  const handleQuickLog = (food: FoodItem) => {
    const scaled = scaleFoodMacros(food, food.defaultServingGrams);
    addFoodLog({
      date: selectedDate,
      mealType: targetMeal,
      foodId: food.id,
      name: food.name,
      grams: food.defaultServingGrams,
      servingLabel: food.defaultServingName,
      ...scaled,
    });
  };

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BookMarked className="h-4 w-4 text-emerald-500" />
          <h2 className="text-sm font-bold text-[var(--text-primary)]">
            我的自定义食物库 ({customFoods.length})
          </h2>
          <Badge tone="emerald">AI 拍照沉淀</Badge>
        </div>
        <Button size="sm" variant="subtle" onClick={() => setShowAddForm((v) => !v)}>
          {showAddForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5 text-emerald-500" />}
          {showAddForm ? '收起' : '手动录入'}
        </Button>
      </div>
      <p className="mt-1 text-xs text-[var(--text-muted)]">
        由 AI 识图顺手保存的包装食品都会沉淀在此，支持随时微调每 100g 营养表或一键记入当前餐次
      </p>

      {/* Add Custom Food Form with kJ -> kcal auto conversion */}
      {showAddForm && (
        <div className="lp-surface-2 mt-3 space-y-2.5 rounded-xl p-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
              placeholder="食物名称，如：山姆无糖酸奶"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
            />
            <div className="flex gap-1.5">
              <input
                type="number"
                value={form.energyValue}
                onChange={(e) => setForm((p) => ({ ...p, energyValue: e.target.value }))}
                placeholder={form.energyUnit === 'kj' ? '每100g 千焦 (kJ)' : '每100g 千卡 (kcal)'}
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
              />
              <button
                type="button"
                onClick={() =>
                  setForm((p) => ({ ...p, energyUnit: p.energyUnit === 'kj' ? 'kcal' : 'kj' }))
                }
                className="cursor-pointer rounded-lg border border-emerald-500/35 bg-emerald-500/12 px-2 py-1 text-[11px] font-semibold text-emerald-500"
                title="点击切换千焦 kJ / 千卡 kcal"
              >
                {form.energyUnit === 'kj' ? 'kJ ÷4.184' : 'kcal'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <input
              type="number"
              value={form.protein}
              onChange={(e) => setForm((p) => ({ ...p, protein: e.target.value }))}
              placeholder="蛋白 g/100g"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs"
            />
            <input
              type="number"
              value={form.carbs}
              onChange={(e) => setForm((p) => ({ ...p, carbs: e.target.value }))}
              placeholder="碳水 g/100g"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs"
            />
            <input
              type="number"
              value={form.fat}
              onChange={(e) => setForm((p) => ({ ...p, fat: e.target.value }))}
              placeholder="脂肪 g/100g"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs"
            />
            <input
              type="number"
              value={form.servingGrams}
              onChange={(e) => setForm((p) => ({ ...p, servingGrams: e.target.value }))}
              placeholder="单份克重 g"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5 text-xs"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-[var(--text-muted)]">
              {form.energyValue && Number(form.energyValue) > 0
                ? `换算预览：${
                    form.energyUnit === 'kj'
                      ? Math.round(Number(form.energyValue) / 4.184)
                      : Math.round(Number(form.energyValue))
                  } kcal / 100g`
                : '支持直接照抄中国包装袋上的千焦 (kJ) 数值'}
            </span>
            <Button size="sm" onClick={handleCreate}>
              存入食物库
            </Button>
          </div>
        </div>
      )}

      {customFoods.length > 3 && (
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索已保存的自建食物..."
            className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-2)] py-1.5 pr-3 pl-8 text-xs"
          />
        </div>
      )}

      <div className="mt-3 space-y-2">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-4 text-center text-xs text-[var(--text-muted)]">
            {customFoods.length === 0
              ? '暂无自定义食物。在「AI 助手」拍完包装后勾选“同时存入我的食物库”，或点右上角手动录入即可。'
              : '未找到匹配的自定义食物'}
          </div>
        ) : (
          filtered.map((food) => {
            const isEditing = editingId === food.id && editDraft !== null;
            if (isEditing && editDraft) {
              return (
                <div
                  key={food.id}
                  className="lp-surface-2 space-y-2 rounded-xl border border-emerald-500/40 p-2.5 text-xs"
                >
                  <input
                    value={editDraft.name}
                    onChange={(e) => setEditDraft((p) => (p ? { ...p, name: e.target.value } : p))}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-semibold"
                  />
                  <div className="grid grid-cols-5 gap-1.5 text-[11px]">
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">kcal/100g</span>
                      <input
                        type="number"
                        value={editDraft.caloriesPer100g}
                        onChange={(e) =>
                          setEditDraft((p) => (p ? { ...p, caloriesPer100g: e.target.value } : p))
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">蛋白g</span>
                      <input
                        type="number"
                        value={editDraft.proteinPer100g}
                        onChange={(e) =>
                          setEditDraft((p) => (p ? { ...p, proteinPer100g: e.target.value } : p))
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">碳水g</span>
                      <input
                        type="number"
                        value={editDraft.carbsPer100g}
                        onChange={(e) =>
                          setEditDraft((p) => (p ? { ...p, carbsPer100g: e.target.value } : p))
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">脂肪g</span>
                      <input
                        type="number"
                        value={editDraft.fatPer100g}
                        onChange={(e) =>
                          setEditDraft((p) => (p ? { ...p, fatPer100g: e.target.value } : p))
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1"
                      />
                    </label>
                    <label className="space-y-0.5">
                      <span className="text-[10px] text-[var(--text-muted)]">默认g</span>
                      <input
                        type="number"
                        value={editDraft.defaultServingGrams}
                        onChange={(e) =>
                          setEditDraft((p) =>
                            p ? { ...p, defaultServingGrams: e.target.value } : p,
                          )
                        }
                        className="w-full rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-1.5">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingId(null);
                        setEditDraft(null);
                      }}
                    >
                      取消
                    </Button>
                    <Button size="sm" onClick={commitEdit}>
                      <Check className="h-3.5 w-3.5" />
                      保存修改
                    </Button>
                  </div>
                </div>
              );
            }

            const servingMacros = scaleFoodMacros(food, food.defaultServingGrams);
            return (
              <div
                key={food.id}
                className="lp-surface-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold text-[var(--text-primary)]">
                    {food.name}
                  </div>
                  <div className="mt-0.5 tabular-nums text-[11px] text-[var(--text-muted)]">
                    每份 {food.defaultServingGrams}g · {servingMacros.calories} kcal · P{' '}
                    {servingMacros.protein}g
                    <span className="ml-1.5 opacity-75">
                      ({food.caloriesPer100g} kcal/100g)
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button size="sm" variant="subtle" onClick={() => handleQuickLog(food)}>
                    记入
                  </Button>
                  <button
                    type="button"
                    onClick={() => startEdit(food)}
                    aria-label={`编辑 ${food.name}`}
                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-slate-500/10 hover:text-[var(--text-primary)]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteCustomFood(food.id)}
                    aria-label={`删除 ${food.name}`}
                    className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-orange-500/10 hover:text-orange-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </Card>
  );
}
