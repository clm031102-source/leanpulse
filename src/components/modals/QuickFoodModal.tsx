import { useMemo, useState } from 'react';
import { Plus, Search, Star } from 'lucide-react';
import { BUILTIN_FOODS, FOOD_CATEGORIES } from '@/data/foodCatalog';
import { scaleFoodMacros } from '@/lib/nutrition';
import { searchFoods } from '@/lib/foodMatch';
import { foodLabel, mealSetLabel, servingText } from '@/lib/foodNames';
import { formatDisplayDateLocalized } from '@/lib/i18n';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodItem, MealType } from '@/types/health';
import { Button, Modal, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { NumberField } from '@/components/ui/NumberField';
import { PackageForm } from '@/components/food/PackageForm';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { addDaysIso, toLocalIsoDate } from '@/lib/date';

type Section = 'foods' | 'package' | 'sets' | 'kcal';

export function QuickFoodModal() {
  const locale = useLocale();
  const meal = useHealthStore((s) => s.quickFoodMeal) ?? 'lunch';
  const setMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const date = useHealthStore((s) => s.selectedDate);
  const [section, setSection] = useState<Section>('foods');
  const [added, setAdded] = useState<{ n: number; kcal: number }>({ n: 0, kcal: 0 });
  const close = () => setMeal(null);

  return (
    <Modal open onClose={close} title={tr(locale, '食物库', 'Food list')} subtitle={formatDisplayDateLocalized(date, toLocalIsoDate(), locale)} maxWidth="max-w-xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented
          label={tr(locale, '记到哪一餐', 'Which meal')}
          value={meal}
          onChange={(m) => setMeal(m)}
          options={(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => ({ id: m, label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en) }))}
        />
      </div>
      <div className="mt-4 flex gap-5 overflow-x-auto border-b border-line text-sm">
        {(
          [
            ['foods', '挑食物', 'Foods'],
            ['package', '抄包装', 'Copy a label'],
            ['sets', '套餐', 'Saved meals'],
            ['kcal', '只记热量', 'Just calories'],
          ] as const
        ).map(([id, zh, en]) => (
          <button
            key={id}
            type="button"
            aria-pressed={section === id}
            onClick={() => setSection(id)}
            className={cn('-mb-px shrink-0 cursor-pointer border-b-2 pb-2.5 transition-colors', section === id ? 'border-yolk font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink')}
          >
            {tr(locale, zh, en)}
          </button>
        ))}
      </div>
      <div className="mt-4">
        {section === 'foods' && <Foods meal={meal} date={date} onAdd={(kcal) => setAdded((a) => ({ n: a.n + 1, kcal: a.kcal + kcal }))} />}
        {section === 'package' && <PackageForm date={date} meal={meal} onDone={close} />}
        {section === 'sets' && <Sets meal={meal} date={date} onDone={close} />}
        {section === 'kcal' && <JustCalories meal={meal} date={date} onDone={close} />}
      </div>
      {section === 'foods' && added.n > 0 && (
        <div className="sticky -bottom-5 z-10 -mx-5 mt-2 flex items-center justify-between gap-3 border-t border-line bg-panel px-5 py-3 text-sm text-ink-2">
          {tr(locale, `加了 ${added.n} 样，${added.kcal} 千卡`, `${added.n} added, ${added.kcal} kcal`)}
          <Button size="sm" onClick={close}>{tr(locale, '好了', 'Done')}</Button>
        </div>
      )}
    </Modal>
  );
}

/** Rows drawn at a time. The list has several hundred foods, and a phone feels it. */
const PAGE = 60;

function Foods({ meal, date, onAdd }: { meal: MealType; date: string; onAdd: (kcal: number) => void }) {
  const locale = useLocale();
  const customFoods = useHealthStore((s) => s.customFoods);
  const favorites = useHealthStore((s) => s.favoriteFoodIds);
  const toggleFavorite = useHealthStore((s) => s.toggleFavoriteFood);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const foodLogs = useHealthStore((s) => s.foodLogs);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [limit, setLimit] = useState(PAGE);
  const [openId, setOpenId] = useState<string | null>(null);
  const [grams, setGrams] = useState(100);

  // Counted once when the list opens, so logging something does not shuffle it under the finger
  const [often] = useState(() => {
    const since = addDaysIso(toLocalIsoDate(), -60);
    const counts = new Map<string, number>();
    for (const f of foodLogs) if (f.foodId && f.date >= since) counts.set(f.foodId, (counts.get(f.foodId) ?? 0) + 1);
    return counts;
  });
  const list = useMemo(
    () =>
      searchFoods(query, [...customFoods, ...BUILTIN_FOODS], often).filter(
        ({ food }) => query.trim() || category === 'all' || (category === 'favorites' ? favorites.includes(food.id) : food.category === category),
      ),
    [customFoods, query, category, favorites, often],
  );

  const add = (food: FoodItem, g: number, name = food.name) => {
    const macros = scaleFoodMacros(food, g);
    addFoodLog({
      date, mealType: meal, foodId: food.id, name, grams: g,
      servingLabel: g === food.defaultServingGrams ? food.defaultServingName : `${g}g`, ...macros,
    });
    onAdd(macros.calories);
    setOpenId(null);
  };

  return (
    <div>
      <label className="flex h-11 items-center gap-2.5 rounded-full bg-ink/8 px-4 focus-within:bg-ink/12">
        <Search className="h-4 w-4 shrink-0 text-ink-3" />
        <input value={query} onChange={(e) => { setQuery(e.target.value); setLimit(PAGE); }} aria-label={tr(locale, '找食物', 'Search foods')} placeholder={tr(locale, '鸡胸、拿铁、饺子', 'Chicken, latte, dumplings')} className="lp-inline w-full bg-transparent text-base text-ink outline-none placeholder:text-ink-3" />
      </label>
      {!query && (
        <div className="no-scrollbar -mx-5 mt-3 flex gap-1.5 overflow-x-auto px-5">
          {FOOD_CATEGORIES.map((c) => (
            <button key={c.id} type="button" aria-pressed={category === c.id} onClick={() => { setCategory(c.id); setLimit(PAGE); }} className={cn('shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs transition', category === c.id ? 'bg-ink font-medium text-canvas' : 'bg-ink/8 text-ink-2 hover:text-ink')}>
              {tr(locale, c.labelZh, c.labelEn)}
            </button>
          ))}
        </div>
      )}
      {list.length === 0 ? (
        <p className="py-10 text-center text-sm text-ink-2">
          {tr(locale, '没找到。可以去“抄包装”照着背面填，或者“只记热量”。', 'Nothing found. Try “Copy a label” or “Just calories”.')}
        </p>
      ) : (
        <ul className="mt-2 min-h-[42vh] divide-y divide-line">
          {list.slice(0, limit).map(({ food: f, as }) => {
            const open = openId === f.id;
            const m = scaleFoodMacros(f, open ? grams : f.defaultServingGrams);
            const fav = favorites.includes(f.id);
            const label = as ?? foodLabel({ name: f.name, foodId: f.id }, locale);
            return (
              <li key={f.id} className={cn(open && '-mx-5 bg-ink/6 px-5')}>
                <div className="flex items-center gap-1 py-2.5">
                  <button type="button" onClick={() => toggleFavorite(f.id)} aria-pressed={fav} aria-label={tr(locale, `收藏 ${label}`, `Favourite ${label}`)} className="-ml-2 cursor-pointer rounded-full p-2 text-ink-3 hover:text-yolk-t">
                    <Star className={cn('h-4 w-4', fav && 'fill-yolk text-yolk')} />
                  </button>
                  <button
                    type="button"
                    aria-expanded={open}
                    onClick={() => {
                      setOpenId(open ? null : f.id);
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
                  <button type="button" onClick={() => add(f, open ? grams : f.defaultServingGrams, as)} aria-label={tr(locale, `记上 ${label}`, `Log ${label}`)} className="-mr-1 ml-2 flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-ink/8 text-ink transition hover:bg-yolk hover:text-on-yolk">
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {open && (
                  <div className="fade-in flex flex-wrap items-end justify-between gap-3 pb-3.5 pl-7">
                    <div className="flex items-end gap-2">
                      <NumberField className="w-28" label={tr(locale, '多少克', 'Grams')} suffix="g" min={1} max={3000} value={grams} onCommit={(v) => v && setGrams(Math.round(v))} />
                      {[0.5, 1, 2].map((x) => (
                        <button key={x} type="button" onClick={() => setGrams(Math.round(f.defaultServingGrams * x))} className="h-11 cursor-pointer rounded-xl bg-ink/8 px-3 text-xs text-ink hover:bg-ink/14">
                          {x === 0.5 ? tr(locale, '半份', 'Half') : x === 1 ? tr(locale, '一份', 'One') : tr(locale, '两份', 'Two')}
                        </button>
                      ))}
                    </div>
                    <Button onClick={() => add(f, grams, as)}>{tr(locale, '记上', 'Log it')}</Button>
                  </div>
                )}
              </li>
            );
          })}
          {list.length > limit && (
            <li className="py-3 text-center">
              <Button variant="ghost" size="sm" onClick={() => setLimit((n) => n + PAGE)}>
                {tr(locale, `还有 ${list.length - limit} 样，接着看`, `Show more of ${list.length - limit} left`)}
              </Button>
            </li>
          )}
        </ul>
      )}
    </div>
  );
}

function Sets({ meal, date, onDone }: { meal: MealType; date: string; onDone: () => void }) {
  const locale = useLocale();
  const sets = useHealthStore((s) => s.mealTemplates);
  const apply = useHealthStore((s) => s.applyMealTemplate);
  if (sets.length === 0) {
    return <p className="py-10 text-center text-sm text-ink-2">{tr(locale, '还没有套餐。在“饮食和运动”里，每一餐都能存成套餐。', 'No saved meals yet. Any meal under Food can be saved.')}</p>;
  }
  return (
    <ul className="divide-y divide-line">
      {sets.map((t) => (
        <li key={t.id} className="flex items-center gap-3 py-3">
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium text-ink">{mealSetLabel(t, locale)}</div>
            <div className="mt-0.5 text-xs text-ink-2">{t.items.map((i) => foodLabel(i, locale, true)).join(tr(locale, '、', ', '))}</div>
          </div>
          <span className="text-sm tabular-nums text-ink">{t.items.reduce((s, i) => s + i.calories, 0)}</span>
          <Button size="sm" variant="subtle" onClick={() => { apply(t.id, date, meal); onDone(); }}>{tr(locale, '记上', 'Log')}</Button>
        </li>
      ))}
    </ul>
  );
}

function JustCalories({ meal, date, onDone }: { meal: MealType; date: string; onDone: () => void }) {
  const locale = useLocale();
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const [name, setName] = useState('');
  const [kcal, setKcal] = useState<number | null>(null);
  const [protein, setProtein] = useState<number | null>(null);
  return (
    <div className="space-y-4">
      <p className="text-sm leading-relaxed text-ink-2">{tr(locale, '聚餐、食堂，说不清吃了多少的时候，估个大概就行。', 'For meals you cannot weigh, a rough guess is fine.')}</p>
      <div className="flex flex-wrap gap-2">
        {([['小份', 'Light', 350, 15], ['正常一顿', 'Regular', 600, 25], ['吃得挺饱', 'Big', 900, 35], ['大餐', 'Feast', 1300, 50]] as const).map(([zh, en, k, p]) => (
          <button key={zh} type="button" aria-pressed={kcal === k} onClick={() => { setKcal(k); setProtein(p); }} className={cn('cursor-pointer rounded-full px-4 py-2 text-sm transition', kcal === k ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink hover:bg-ink/14')}>
            {tr(locale, zh, en)} <span className="ml-1 text-xs opacity-70">{k}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="col-span-2 block text-xs text-ink-2 sm:col-span-1">
          {tr(locale, '吃的什么，可不填', 'What, optional')}
          <input value={name} onChange={(e) => setName(e.target.value)} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base" />
        </label>
        <NumberField live label={tr(locale, '热量', 'Calories')} suffix="kcal" min={1} max={6000} optional value={kcal} onCommit={setKcal} />
        <NumberField label={tr(locale, '蛋白质，可不填', 'Protein, optional')} suffix="g" min={0} max={300} optional value={protein} onCommit={setProtein} />
      </div>
      <div className="flex justify-end">
        <Button
          disabled={!kcal}
          onClick={() => {
            addFoodLog({
              date, mealType: meal, name: name.trim() || tr(locale, '估算的一餐', 'Estimated meal'), grams: 100,
              servingLabel: tr(locale, '自己估的', 'own estimate'), calories: Math.round(kcal!), protein: protein ?? 0, carbs: 0, fat: 0, fiber: 0,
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
