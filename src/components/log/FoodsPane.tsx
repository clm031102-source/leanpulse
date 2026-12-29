import { useMemo, useState } from 'react';
import { Pencil, Plus, Search, Star, Trash2 } from 'lucide-react';
import { BUILTIN_FOODS, FOOD_CATEGORIES } from '@/data/foodCatalog';
import { toHhMm } from '@/lib/clock';
import { cn } from '@/lib/cn';
import { foodLabel, mealSetLabel, servingText } from '@/lib/foodNames';
import { tr } from '@/lib/i18n';
import { scaleFoodMacros } from '@/lib/nutrition';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodItem } from '@/types/health';
import { Button, Collapse, IconButton, NumberField } from '@/components/ui';
import type { MealSlot } from './LogSheet';
import { PackageForm } from './PackageForm';

type Shelf = (typeof FOOD_CATEGORIES)[number]['id'] | 'sets';
type View = 'list' | 'package' | 'kcal';

const ROUGH = [
  ['小份', 'Light', 350, 15],
  ['正常一顿', 'Regular', 600, 25],
  ['吃得挺饱', 'Big', 900, 35],
  ['大餐', 'Feast', 1300, 50],
] as const;

/** The food list: search it, browse a shelf, or add something that is not on it */
export function FoodsPane({ date, slot, onDone }: { date: string; slot: MealSlot; onDone: () => void }) {
  const locale = useLocale();
  const [view, setView] = useState<View>('list');
  const [added, setAdded] = useState({ n: 0, kcal: 0 });
  const eatenAt = slot.time !== null ? { eatenAt: toHhMm(slot.time) } : {};

  if (view === 'package') {
    return (
      <div className="fade-in">
        <BackLine label={tr(locale, '照着包装背面抄一次，以后点一下就能记', 'Copy the back of the packet once. After that it is one tap')} onBack={() => setView('list')} />
        <PackageForm date={date} meal={slot.meal} eatenAt={eatenAt.eatenAt} onDone={onDone} />
      </div>
    );
  }
  if (view === 'kcal') {
    return (
      <div className="fade-in">
        <BackLine label={tr(locale, '聚餐、食堂，说不清吃了多少的时候，估个大概就行', 'For meals you cannot weigh, a rough guess is fine')} onBack={() => setView('list')} />
        <JustCalories date={date} slot={slot} onDone={onDone} />
      </div>
    );
  }

  return (
    <div>
      <Shelves date={date} slot={slot} onAdd={(kcal) => setAdded((a) => ({ n: a.n + 1, kcal: a.kcal + kcal }))} onDone={onDone} />
      <div className="mt-4 flex flex-wrap gap-2 border-t border-line pt-4">
        <span className="w-full text-xs text-ink-3">{tr(locale, '库里没有？', 'Not on the list?')}</span>
        <Button size="sm" variant="subtle" onClick={() => setView('package')}>{tr(locale, '抄一个包装', 'Copy a packet label')}</Button>
        <Button size="sm" variant="subtle" onClick={() => setView('kcal')}>{tr(locale, '只估个热量', 'Just estimate calories')}</Button>
      </div>
      {added.n > 0 && (
        <div className="row-in sticky -bottom-5 z-10 -mx-5 mt-3 flex items-center justify-between gap-3 border-t border-line bg-panel px-5 py-3 text-sm text-ink-2">
          {tr(locale, `加了 ${added.n} 样，${added.kcal} 千卡`, `${added.n} added, ${added.kcal} kcal`)}
          <Button size="sm" onClick={onDone}>{tr(locale, '好了', 'Done')}</Button>
        </div>
      )}
    </div>
  );
}

function BackLine({ label, onBack }: { label: string; onBack: () => void }) {
  const locale = useLocale();
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <p className="text-sm leading-relaxed text-ink-2">{label}</p>
      <Button size="sm" variant="ghost" className="-mr-3.5 -mt-1.5" onClick={onBack}>{tr(locale, '回食物库', 'Back to the list')}</Button>
    </div>
  );
}

function Shelves({ date, slot, onAdd, onDone }: { date: string; slot: MealSlot; onAdd: (kcal: number) => void; onDone: () => void }) {
  const locale = useLocale();
  const customFoods = useHealthStore((s) => s.customFoods);
  const favorites = useHealthStore((s) => s.favoriteFoodIds);
  const sets = useHealthStore((s) => s.mealTemplates);
  const toggleFavorite = useHealthStore((s) => s.toggleFavoriteFood);
  const commit = useHealthStore((s) => s.commitQuickLog);
  const updateCustomFood = useHealthStore((s) => s.updateCustomFood);
  const deleteCustomFood = useHealthStore((s) => s.deleteCustomFood);
  const deleteSet = useHealthStore((s) => s.deleteMealTemplate);
  const [query, setQuery] = useState('');
  const [shelf, setShelf] = useState<Shelf>(favorites.length > 0 ? 'favorites' : 'all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [grams, setGrams] = useState(100);
  const eatenAt = slot.time !== null ? { eatenAt: toHhMm(slot.time) } : {};

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...customFoods, ...BUILTIN_FOODS].filter((f) =>
      q
        ? f.name.toLowerCase().includes(q) || (f.enName?.toLowerCase().includes(q) ?? false) || f.tags.some((t) => t.toLowerCase().includes(q))
        : shelf === 'all' || (shelf === 'favorites' ? favorites.includes(f.id) : f.category === shelf || (shelf === 'custom' && f.isCustom)),
    );
  }, [customFoods, query, shelf, favorites]);

  const add = (food: FoodItem, g: number) => {
    const macros = scaleFoodMacros(food, g);
    commit({
      foods: [{
        date, mealType: slot.meal, foodId: food.id, name: food.name, grams: g,
        servingLabel: g === food.defaultServingGrams ? food.defaultServingName : `${g}g`, ...macros, ...eatenAt,
      }],
    });
    onAdd(macros.calories);
    setOpenId(null);
  };

  const shelves: { id: Shelf; zh: string; en: string }[] = [
    ...FOOD_CATEGORIES.slice(0, 2).map((c) => ({ id: c.id, zh: c.labelZh, en: c.labelEn })),
    { id: 'sets', zh: '套餐', en: 'Saved meals' },
    ...FOOD_CATEGORIES.slice(2).map((c) => ({ id: c.id, zh: c.labelZh, en: c.labelEn })),
  ];
  const showSets = !query && shelf === 'sets';

  return (
    <div>
      <label className="flex h-11 items-center gap-2.5 rounded-full bg-ink/8 px-4 transition-colors focus-within:bg-ink/12">
        <Search className="h-4 w-4 shrink-0 text-ink-3" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={tr(locale, '找食物', 'Search foods')}
          placeholder={tr(locale, '鸡胸、拿铁、饺子', 'Chicken, latte, dumplings')}
          className="lp-inline w-full bg-transparent text-base text-ink outline-none placeholder:text-ink-3"
        />
      </label>
      {!query && (
        <div className="no-scrollbar -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5">
          {shelves.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={shelf === c.id}
              onClick={() => setShelf(c.id)}
              className={cn('lp-press shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs', shelf === c.id ? 'bg-ink font-medium text-canvas' : 'bg-ink/8 text-ink-2 hover:text-ink')}
            >
              {tr(locale, c.zh, c.en)}
            </button>
          ))}
        </div>
      )}

      <div key={showSets ? 'sets' : `${shelf}-${Boolean(query)}`} className="fade-in min-h-[38vh]">
        {showSets ? (
          sets.length === 0 ? (
            <p className="py-10 text-center text-sm leading-relaxed text-ink-2">
              {tr(locale, '还没有套餐。在“这一天”里展开一餐，就能把它存成套餐。', 'No saved meals yet. Open a meal under The day to save it as one.')}
            </p>
          ) : (
            <ul className="mt-2 divide-y divide-line">
              {sets.map((t) => (
                <li key={t.id} className="flex items-center gap-2 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-ink">{mealSetLabel(t, locale)}</div>
                    <div className="mt-0.5 truncate text-xs text-ink-2">{t.items.map((i) => foodLabel(i, locale, true)).join(tr(locale, '、', ', '))}</div>
                  </div>
                  <span className="text-sm tabular-nums text-ink">{t.items.reduce((s, i) => s + i.calories, 0)}</span>
                  <Button
                    size="sm"
                    variant="subtle"
                    onClick={() => {
                      commit({ foods: t.items.map((item) => ({ ...item, date, mealType: slot.meal, ...eatenAt })) });
                      onDone();
                    }}
                  >
                    {tr(locale, '记上', 'Log')}
                  </Button>
                  <IconButton label={tr(locale, `删除 ${t.name}`, `Delete ${t.name}`)} onClick={() => deleteSet(t.id)} className="-mr-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t">
                    <Trash2 className="h-4 w-4" />
                  </IconButton>
                </li>
              ))}
            </ul>
          )
        ) : list.length === 0 ? (
          <p className="py-10 text-center text-sm leading-relaxed text-ink-2">
            {query
              ? tr(locale, '没找到。可以抄一个包装，或者只估个热量。', 'Nothing found. Copy a packet label, or just estimate the calories.')
              : shelf === 'favorites'
                ? tr(locale, '点食物前面的星星，常吃的就会出现在这里。', 'Star a food and it shows up here.')
                : tr(locale, '这一栏还是空的。抄一个包装，或让 AI 助手看照片，存下来的都在这里。', 'Nothing here yet. Foods you copy from a packet or save from a photo land here.')}
          </p>
        ) : (
          <ul className="mt-2 divide-y divide-line">
            {list.map((f) => {
              const open = openId === f.id;
              const editing = editId === f.id;
              const m = scaleFoodMacros(f, open ? grams : f.defaultServingGrams);
              const fav = favorites.includes(f.id);
              const label = foodLabel({ name: f.name, foodId: f.id }, locale);
              return (
                <li key={f.id}>
                  <div className="flex items-center gap-1 py-2.5">
                    <IconButton label={tr(locale, `收藏 ${label}`, `Favourite ${label}`)} aria-pressed={fav} onClick={() => toggleFavorite(f.id)} className="-ml-2 text-ink-3 hover:bg-transparent hover:text-yolk-t">
                      <Star key={String(fav)} className={cn('h-4 w-4', fav && 'pop-in fill-yolk text-yolk')} />
                    </IconButton>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => {
                        setOpenId(open ? null : f.id);
                        setEditId(null);
                        setGrams(f.defaultServingGrams);
                      }}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <span className="block truncate text-sm font-medium text-ink">{label}</span>
                      <span className="mt-0.5 block truncate text-xs text-ink-2">
                        {open ? `${grams} g` : servingText({ grams: f.defaultServingGrams, servingLabel: f.defaultServingName }, locale)}
                        {tr(locale, `，蛋白质 ${m.protein} 克`, `, ${m.protein} g protein`)}
                      </span>
                    </button>
                    <span className="w-12 text-right text-sm tabular-nums text-ink">{m.calories}</span>
                    <button
                      type="button"
                      onClick={() => add(f, open ? grams : f.defaultServingGrams)}
                      aria-label={tr(locale, `记上 ${label}`, `Log ${label}`)}
                      className="lp-press -mr-1 ml-2 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/8 text-ink hover:bg-yolk hover:text-on-yolk"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <Collapse open={open}>
                    <div className="flex flex-wrap items-end justify-between gap-3 pb-3.5 pl-7">
                      <div className="flex items-end gap-2">
                        <NumberField className="w-28" label={tr(locale, '多少克', 'Grams')} suffix="g" min={1} max={3000} value={grams} onCommit={(v) => v && setGrams(Math.round(v))} />
                        {[0.5, 1, 2].map((x) => (
                          <button key={x} type="button" onClick={() => setGrams(Math.round(f.defaultServingGrams * x))} className="lp-press h-11 cursor-pointer rounded-xl bg-ink/8 px-3 text-xs text-ink hover:bg-ink/14">
                            {x === 0.5 ? tr(locale, '半份', 'Half') : x === 1 ? tr(locale, '一份', 'One') : tr(locale, '两份', 'Two')}
                          </button>
                        ))}
                      </div>
                      <div className="flex items-center gap-1">
                        {f.isCustom && (
                          <>
                            <IconButton label={tr(locale, `改 ${f.name}`, `Edit ${f.name}`)} aria-expanded={editing} onClick={() => setEditId(editing ? null : f.id)}>
                              <Pencil className="h-4 w-4" />
                            </IconButton>
                            <IconButton label={tr(locale, `删除 ${f.name}`, `Delete ${f.name}`)} onClick={() => deleteCustomFood(f.id)} className="text-ink-3 hover:bg-chili/14 hover:text-chili-t">
                              <Trash2 className="h-4 w-4" />
                            </IconButton>
                          </>
                        )}
                        <Button onClick={() => add(f, grams)}>{tr(locale, '记上', 'Log it')}</Button>
                      </div>
                    </div>
                    {f.isCustom && (
                      <Collapse open={editing}>
                        <div className="grid grid-cols-2 gap-3 pb-4 pl-7 sm:grid-cols-3">
                          <label className="block text-xs text-ink-2">
                            {tr(locale, '叫什么', 'Name')}
                            <input defaultValue={f.name} onBlur={(e) => e.target.value.trim() && updateCustomFood(f.id, { name: e.target.value.trim() })} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
                          </label>
                          <NumberField label={tr(locale, '一份多少', 'One serving')} suffix="g" min={1} max={3000} value={f.defaultServingGrams} onCommit={(v) => v && updateCustomFood(f.id, { defaultServingGrams: v, defaultServingName: `${v}g` })} />
                          <NumberField label={tr(locale, '每 100 克热量', 'kcal per 100 g')} suffix="kcal" min={0} max={950} value={f.caloriesPer100g} onCommit={(v) => v !== null && updateCustomFood(f.id, { caloriesPer100g: Math.round(v) })} />
                          <NumberField label={tr(locale, '每 100 克蛋白质', 'Protein per 100 g')} suffix="g" step={0.1} min={0} max={100} value={f.proteinPer100g} onCommit={(v) => v !== null && updateCustomFood(f.id, { proteinPer100g: v })} />
                          <NumberField label={tr(locale, '每 100 克碳水', 'Carbs per 100 g')} suffix="g" step={0.1} min={0} max={100} value={f.carbsPer100g} onCommit={(v) => v !== null && updateCustomFood(f.id, { carbsPer100g: v })} />
                          <NumberField label={tr(locale, '每 100 克脂肪', 'Fat per 100 g')} suffix="g" step={0.1} min={0} max={100} value={f.fatPer100g} onCommit={(v) => v !== null && updateCustomFood(f.id, { fatPer100g: v })} />
                        </div>
                      </Collapse>
                    )}
                  </Collapse>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function JustCalories({ date, slot, onDone }: { date: string; slot: MealSlot; onDone: () => void }) {
  const locale = useLocale();
  const commit = useHealthStore((s) => s.commitQuickLog);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [protein, setProtein] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {ROUGH.map(([zh, en, k, p]) => (
          <button
            key={zh}
            type="button"
            aria-pressed={kcal === k}
            onClick={() => {
              setKcal(k);
              setProtein(p);
            }}
            className={cn('lp-press cursor-pointer rounded-full px-4 py-2 text-sm', kcal === k ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink hover:bg-ink/14')}
          >
            {tr(locale, zh, en)} <span className="ml-1 text-xs opacity-70">{k}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="col-span-2 block text-xs text-ink-2 sm:col-span-1">
          {tr(locale, '吃的什么，可不填', 'What, optional')}
          <input value={name} onChange={(e) => setName(e.target.value)} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
        </label>
        <NumberField label={tr(locale, '热量', 'Calories')} suffix="kcal" min={1} max={6000} optional value={kcal} onCommit={setKcal} />
        <NumberField label={tr(locale, '蛋白质，可不填', 'Protein, optional')} suffix="g" min={0} max={300} optional value={protein} onCommit={setProtein} />
      </div>
      <div className="flex justify-end">
        <Button
          disabled={!kcal}
          onClick={() => {
            commit({
              foods: [{
                date, mealType: slot.meal, name: name.trim() || tr(locale, '估算的一餐', 'Estimated meal'), grams: 100,
                servingLabel: tr(locale, '自己估的', 'own estimate'), calories: Math.round(kcal!), protein: protein ?? 0, carbs: 0, fat: 0, fiber: 0,
                ...(slot.time !== null ? { eatenAt: toHhMm(slot.time) } : {}),
              }],
            });
            onDone();
          }}
        >
          {tr(locale, '记上', 'Log it')}
        </Button>
      </div>
    </div>
  );
}
