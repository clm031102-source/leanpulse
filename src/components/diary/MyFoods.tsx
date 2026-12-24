import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Button, Card, PanelTitle } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { NumberField } from '@/components/ui/NumberField';
import { PackageForm } from '@/components/food/PackageForm';
import { scaleFoodMacros } from '@/lib/nutrition';
import { tr } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';

export function MyFoods({ date, meal }: { date: string; meal: MealType }) {
  const locale = useLocale();
  const foods = useHealthStore((s) => s.customFoods);
  const update = useHealthStore((s) => s.updateCustomFood);
  const remove = useHealthStore((s) => s.deleteCustomFood);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const shown = foods.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <PanelTitle zh="我加的食物" en="Foods I added" />
        <Button size="sm" variant="subtle" onClick={() => setAdding((v) => !v)} aria-expanded={adding}>
          {adding ? tr(locale, '收起', 'Close') : tr(locale, '抄一个包装', 'Copy a label')}
        </Button>
      </div>

      {adding && (
        <div className="fade-in mt-4 border-b border-line pb-5">
          <PackageForm date={date} meal={meal} onDone={() => setAdding(false)} />
        </div>
      )}

      {foods.length === 0 ? (
        !adding && (
          <p className="mt-2 text-sm leading-relaxed text-ink-2">
            {tr(locale, '食物库里没有的，照着包装抄一次，或者', 'Copy the label once, or ')}
            <button type="button" onClick={() => setActiveTab('ai')} className="cursor-pointer text-ink underline decoration-line-2 underline-offset-4 hover:decoration-ink">
              {tr(locale, '让 AI 看照片', 'let AI read a photo')}
            </button>
            {tr(locale, '。以后点一下就能记。', '. After that it is one tap.')}
          </p>
        )
      ) : (
        <>
          {foods.length > 8 && (
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tr(locale, '找一找', 'Search')} aria-label={tr(locale, '找我加的食物', 'Search my foods')} className="mt-3 h-10 w-full rounded-full bg-ink/8 px-4 text-sm text-ink outline-none placeholder:text-ink-3" />
          )}
          <ul className="mt-2 max-h-96 divide-y divide-line overflow-y-auto">
            {shown.map((f) => {
              const m = scaleFoodMacros(f, f.defaultServingGrams);
              return (
                <li key={f.id} className="py-3">
                  <div className="flex items-center gap-1">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium text-ink">{f.name}</div>
                      <div className="mt-0.5 text-xs text-ink-2">
                        {tr(locale, `${f.defaultServingGrams} 克，${m.calories} 千卡，蛋白质 ${m.protein} 克`, `${f.defaultServingGrams} g, ${m.calories} kcal, ${m.protein} g protein`)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="subtle"
                      onClick={() => addFoodLog({ date, mealType: meal, foodId: f.id, name: f.name, grams: f.defaultServingGrams, servingLabel: f.defaultServingName, ...m })}
                    >
                      {tr(locale, '记上', 'Log')}
                    </Button>
                    <button type="button" onClick={() => setEditing(editing === f.id ? null : f.id)} aria-expanded={editing === f.id} aria-label={tr(locale, `改 ${f.name}`, `Edit ${f.name}`)} className="cursor-pointer rounded-full p-2 text-ink-3 hover:bg-ink/8 hover:text-ink">
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button type="button" onClick={() => remove(f.id)} aria-label={tr(locale, `删除 ${f.name}`, `Delete ${f.name}`)} className="-mr-2 cursor-pointer rounded-full p-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t">
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  {editing === f.id && (
                    <div className="fade-in mt-3 grid grid-cols-2 gap-3 pb-1 sm:grid-cols-3">
                      <label className="block text-xs text-ink-2">
                        {tr(locale, '叫什么', 'Name')}
                        <input defaultValue={f.name} onBlur={(e) => e.target.value.trim() && update(f.id, { name: e.target.value.trim() })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
                      </label>
                      <NumberField label={tr(locale, '一份多少', 'One serving')} suffix="g" min={1} max={3000} value={f.defaultServingGrams} onCommit={(v) => v && update(f.id, { defaultServingGrams: v, defaultServingName: `${v}g` })} />
                      <NumberField label={tr(locale, '每 100 克热量', 'kcal per 100 g')} suffix="kcal" min={0} max={950} value={f.caloriesPer100g} onCommit={(v) => v !== null && update(f.id, { caloriesPer100g: Math.round(v) })} />
                      <NumberField label={tr(locale, '每 100 克蛋白质', 'Protein per 100 g')} suffix="g" step={0.1} min={0} max={100} value={f.proteinPer100g} onCommit={(v) => v !== null && update(f.id, { proteinPer100g: v })} />
                      <NumberField label={tr(locale, '每 100 克碳水', 'Carbs per 100 g')} suffix="g" step={0.1} min={0} max={100} value={f.carbsPer100g} onCommit={(v) => v !== null && update(f.id, { carbsPer100g: v })} />
                      <NumberField label={tr(locale, '每 100 克脂肪', 'Fat per 100 g')} suffix="g" step={0.1} min={0} max={100} value={f.fatPer100g} onCommit={(v) => v !== null && update(f.id, { fatPer100g: v })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Card>
  );
}
