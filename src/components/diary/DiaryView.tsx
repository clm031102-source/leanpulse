import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { minutesOfDay } from '@/lib/clock';
import { guessMealType } from '@/lib/dayClock';
import { tr } from '@/lib/i18n';
import { estimateExerciseBurn, scaleFoodMacros } from '@/lib/nutrition';
import { useDayData } from '@/lib/useDayData';
import type { ExercisePreset, MealType } from '@/types/health';
import { useHealthStore } from '@/store/useHealthStore';
import { cn } from '@/lib/cn';
import { Button, Card, PanelTitle, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { Slider } from '@/components/ui/Slider';
import { DayTimeline } from '@/components/today/DayTimeline';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { WeekStrip } from '@/components/today/WeekStrip';
import { MyFoods } from './MyFoods';
import { DiningOutGuideModal } from './DiningOutGuideModal';
import { FastingPanel } from './FastingPanel';
import { GroceryPlannerModal } from './GroceryPlannerModal';
import { foodLabel, mealSetLabel } from '@/lib/foodNames';

type Section = 'day' | 'foods' | 'fasting';

export function DiaryView() {
  const locale = useLocale();
  const [section, setSection] = useState<Section>('day');
  const data = useDayData();
  return (
    <div className="space-y-7">
      <Segmented<Section>
        label={tr(locale, '饮食和运动', 'Food and movement')}
        value={section}
        onChange={setSection}
        options={[
          { id: 'day', label: tr(locale, '这一天', 'The day') },
          { id: 'foods', label: tr(locale, '我的食物', 'My foods') },
          { id: 'fasting', label: tr(locale, '断食', 'Fasting') },
        ]}
      />
      <div key={section} className="fade-in">
        {section === 'day' && <DaySection data={data} />}
        {section === 'foods' && <FoodsSection data={data} />}
        {section === 'fasting' && <FastingPanel />}
      </div>
    </div>
  );
}

function DaySection({ data }: { data: ReturnType<typeof useDayData> }) {
  const [active, setActive] = useState<string | null>(null);
  return (
    <div className="space-y-9">
      <WeekStrip today={data.today} />
      <div className="grid gap-x-12 gap-y-10 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <DayTimeline data={data} activeKey={active} onActive={setActive} saveTemplates />
        </div>
        <div className="lg:col-span-5">
          <ExerciseForm data={data} />
        </div>
      </div>
    </div>
  );
}

function ExerciseForm({ data }: { data: ReturnType<typeof useDayData> }) {
  const locale = useLocale();
  const addExerciseLog = useHealthStore((s) => s.addExerciseLog);
  const ratio = data.profile.exerciseEatBackRatio;
  const [preset, setPreset] = useState<ExercisePreset>(EXERCISE_PRESETS[0]);
  const [minutes, setMinutes] = useState(EXERCISE_PRESETS[0].defaultMinutes);
  const [note, setNote] = useState('');
  const kcal = estimateExerciseBurn(preset.met, data.weightKg, minutes);

  return (
    <section>
      <PanelTitle zh="记运动" en="Log exercise" />
      <div className="mt-3 flex flex-wrap gap-2">
        {EXERCISE_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            aria-pressed={p.id === preset.id}
            onClick={() => {
              setPreset(p);
              setMinutes(p.defaultMinutes);
            }}
            className={cn('cursor-pointer rounded-full px-4 py-2 text-sm transition', p.id === preset.id ? 'bg-ink text-canvas' : 'bg-ink/8 text-ink-2 hover:bg-ink/14 hover:text-ink')}
          >
            {tr(locale, p.name.split(/[/(（]/)[0].trim(), p.enName)}
          </button>
        ))}
      </div>
      <div className="mt-6 flex items-baseline justify-between">
        <span className="text-ink">
          <strong className="text-4xl font-bold leading-none">{minutes}</strong>
          <span className="ml-1.5 text-sm text-ink-2">{tr(locale, '分钟', 'min')}</span>
        </span>
        <span className="text-sm text-ink-2">{tr(locale, `约消耗 ${kcal} 千卡`, `about ${kcal} kcal`)}</span>
      </div>
      <Slider min={5} max={150} step={5} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} aria-label={tr(locale, '运动分钟数', 'Minutes')} className="mt-3 w-full" />
      <div className="mt-4 flex gap-2">
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder={tr(locale, '备注，可不填', 'Note, optional')} className="lp-field h-10 min-w-0 flex-1 rounded-full px-4 text-sm" />
        <Button
          onClick={() => {
            addExerciseLog({
              date: data.date, name: preset.name, category: preset.category, durationMin: minutes,
              met: preset.met, caloriesBurned: kcal, notes: note.trim() || undefined,
            });
            setNote('');
          }}
        >
          {tr(locale, '记下来', 'Save')}
        </Button>
      </div>
      <p className="mt-3 text-xs leading-relaxed text-ink-3">
        {tr(
          locale,
          `运动消耗容易估高，所以只把其中 ${Math.round(ratio * 100)}% 加到今天能吃的量里。可以在“方案和数据”里改。`,
          `Exercise burn is easy to overestimate, so only ${Math.round(ratio * 100)}% is added to today's food. Change it under Plan & data.`,
        )}
      </p>
    </section>
  );
}

function FoodsSection({ data }: { data: ReturnType<typeof useDayData> }) {
  const locale = useLocale();
  const customFoods = useHealthStore((s) => s.customFoods);
  const favoriteIds = useHealthStore((s) => s.favoriteFoodIds);
  const templates = useHealthStore((s) => s.mealTemplates);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const applyTemplate = useHealthStore((s) => s.applyMealTemplate);
  const deleteTemplate = useHealthStore((s) => s.deleteMealTemplate);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const [meal, setMeal] = useState<MealType>(() => guessMealType(minutesOfDay(data.now)));
  const [grocery, setGrocery] = useState(false);
  const [dining, setDining] = useState(false);

  const favorites = useMemo(
    () => [...customFoods, ...BUILTIN_FOODS].filter((f) => favoriteIds.includes(f.id)).slice(0, 16),
    [customFoods, favoriteIds],
  );

  return (
    <div className="space-y-9">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-ink-2">{tr(locale, '点一下就记到', 'Tap to log as')}</span>
        <Segmented
          label={tr(locale, '记到哪一餐', 'Which meal')}
          value={meal}
          onChange={setMeal}
          options={(['breakfast', 'lunch', 'dinner', 'snack'] as const).map((m) => ({ id: m, label: tr(locale, MEAL_LABEL[m].zh, MEAL_LABEL[m].en) }))}
        />
      </div>

      <section>
        <div className="flex items-baseline justify-between">
          <PanelTitle zh="收藏" en="Favourites" />
          <Button size="sm" variant="ghost" className="-mr-3.5" onClick={() => setQuickFoodMeal(meal)}>{tr(locale, '翻食物库', 'Browse all')}</Button>
        </div>
        {favorites.length === 0 ? (
          <p className="mt-2 text-sm text-ink-2">{tr(locale, '在食物库里点星星，常吃的就会出现在这里。', 'Star a food in the list and it shows up here.')}</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {favorites.map((f) => {
              const m = scaleFoodMacros(f, f.defaultServingGrams);
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => addFoodLog({ date: data.date, mealType: meal, foodId: f.id, name: f.name, grams: f.defaultServingGrams, servingLabel: f.defaultServingName, ...m })}
                  className="cursor-pointer rounded-full bg-ink/8 py-2 pl-4 pr-3.5 text-sm text-ink transition hover:bg-yolk hover:text-on-yolk"
                >
                  {foodLabel({ name: f.name, foodId: f.id }, locale, true)}
                  <span className="ml-2 text-xs opacity-65">{m.calories}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        <Card className="lg:col-span-5">
          <PanelTitle zh="常吃的套餐" en="Saved meals" />
          <p className="mt-1.5 text-sm text-ink-2">{tr(locale, '在“这一天”里，每一餐都能存成套餐。', 'Any meal under The day can be saved here.')}</p>
          <ul className="mt-3 divide-y divide-line">
            {templates.map((t) => (
              <li key={t.id} className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">{mealSetLabel(t, locale)}</div>
                  <div className="mt-0.5 truncate text-xs text-ink-3">{t.items.map((i) => foodLabel(i, locale, true)).join(tr(locale, '、', ', '))}</div>
                  <div className="mt-0.5 text-xs text-ink-2">
                    {tr(
                      locale,
                      `${t.items.reduce((s, i) => s + i.calories, 0)} 千卡，蛋白质 ${Math.round(t.items.reduce((s, i) => s + i.protein, 0))} 克`,
                      `${t.items.reduce((s, i) => s + i.calories, 0)} kcal, ${Math.round(t.items.reduce((s, i) => s + i.protein, 0))} g protein`,
                    )}
                  </div>
                </div>
                <Button size="sm" variant="subtle" onClick={() => applyTemplate(t.id, data.date, meal)}>{tr(locale, '记上', 'Log')}</Button>
                <button type="button" onClick={() => deleteTemplate(t.id)} aria-label={tr(locale, `删除 ${t.name}`, `Delete ${t.name}`)} className="cursor-pointer rounded-full p-2 text-ink-3 hover:bg-chili/14 hover:text-chili-t">
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-5 lg:col-span-7">
          <MyFoods date={data.date} meal={meal} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[
              { zh: '采购清单', en: 'Shopping list', noteZh: '按套餐算出几天要买多少', noteEn: 'What to buy for a few days of meals', run: () => setGrocery(true) },
              { zh: '外食怎么点', en: 'Eating out', noteZh: '火锅、烧烤、奶茶，点什么更合适', noteEn: 'Better orders for hotpot, barbecue and more', run: () => setDining(true) },
            ].map((x) => (
              <button key={x.zh} type="button" onClick={x.run} className="cursor-pointer rounded-[20px] bg-panel p-5 text-left transition hover:bg-panel-2">
                <PanelTitle as="h3" zh={x.zh} en={x.en} />
                <span className="mt-1 block text-sm text-ink-2">{tr(locale, x.noteZh, x.noteEn)}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <GroceryPlannerModal open={grocery} onClose={() => setGrocery(false)} />
      <DiningOutGuideModal open={dining} onClose={() => setDining(false)} />
    </div>
  );
}
