import { useMemo, useState } from 'react';
import { Layers, Plus, ScanLine, Search, Sparkles, Star, Trash2, Wand2, Zap } from 'lucide-react';
import { BUILTIN_FOODS, FOOD_CATEGORIES } from '@/data/foodCatalog';
import { scaleFoodMacros } from '@/lib/nutrition';
import { parseNaturalMealText } from '@/lib/smartMealParser';
import { analyzeChineseNutritionLabel } from '@/lib/labelAndSimulator';
import { useHealthStore } from '@/store/useHealthStore';
import type { FoodItem, MealType } from '@/types/health';
import { Badge, Button, Modal } from '@/components/ui/Primitives';

const MEAL_OPTIONS: { id: MealType; label: string }[] = [
  { id: 'breakfast', label: '早餐' },
  { id: 'lunch', label: '午餐' },
  { id: 'dinner', label: '晚餐' },
  { id: 'snack', label: '加餐' },
];

export function QuickFoodModal() {
  const quickFoodMeal = useHealthStore((s) => s.quickFoodMeal);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const customFoods = useHealthStore((s) => s.customFoods);
  const favoriteFoodIds = useHealthStore((s) => s.favoriteFoodIds);
  const mealTemplates = useHealthStore((s) => s.mealTemplates);
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const applyMealTemplate = useHealthStore((s) => s.applyMealTemplate);
  const toggleFavoriteFood = useHealthStore((s) => s.toggleFavoriteFood);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);

  const [mode, setMode] = useState<'catalog' | 'nlp' | 'label' | 'templates' | 'quick' | 'create'>('catalog');
  const [nlpText, setNlpText] = useState('');
  const [nlpGramOverrides, setNlpGramOverrides] = useState<Record<number, number>>({});
  const [nlpRemovedIdx, setNlpRemovedIdx] = useState<number[]>([]);
  const [mealType, setMealType] = useState<MealType>(quickFoodMeal ?? 'lunch');

  // Chinese kJ nutrition label converter state
  const [lblName, setLblName] = useState('便利店即食鸡胸肉');
  const [lblEnergy, setLblEnergy] = useState('540');
  const [lblUnit, setLblUnit] = useState<'kj' | 'kcal'>('kj');
  const [lblBasisG, setLblBasisG] = useState('100');
  const [lblEatenG, setLblEatenG] = useState('100');
  const [lblProtein, setLblProtein] = useState('23.5');
  const [lblCarbs, setLblCarbs] = useState('2.1');
  const [lblFat, setLblFat] = useState('2.8');
  const [lblSodium, setLblSodium] = useState('460');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string>('all');
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null);
  const [grams, setGrams] = useState<number>(150);

  // Quick calories state
  const [quickName, setQuickName] = useState('外食/聚餐快速估算');
  const [quickKcal, setQuickKcal] = useState('450');
  const [quickP, setQuickP] = useState('25');
  const [quickC, setQuickC] = useState('45');
  const [quickF, setQuickF] = useState('16');

  // Create custom food state
  const [newName, setNewName] = useState('');
  const [newServingName, setNewServingName] = useState('1份 (100g)');
  const [newServingGrams, setNewServingGrams] = useState('100');
  const [newKcal100, setNewKcal100] = useState('150');
  const [newP100, setNewP100] = useState('15');
  const [newC100, setNewC100] = useState('12');
  const [newF100, setNewF100] = useState('4');

  const activeMeal = quickFoodMeal ?? mealType;

  const allFoods = useMemo(() => [...customFoods, ...BUILTIN_FOODS], [customFoods]);

  const parsedNlpLines = useMemo(() => {
    if (!nlpText.trim()) return [];
    const base = parseNaturalMealText(nlpText, allFoods);
    return base
      .map((line, originalIdx) => {
        if (nlpRemovedIdx.includes(originalIdx)) return null;
        const customG = nlpGramOverrides[originalIdx];
        const grams = customG !== undefined ? customG : line.grams;
        return {
          ...line,
          originalIdx,
          grams,
          servingLabel: customG !== undefined ? `${grams}g` : line.servingLabel,
          macros: customG !== undefined ? scaleFoodMacros(line.food, grams) : line.macros,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [nlpText, allFoods, nlpGramOverrides, nlpRemovedIdx]);

  const handleSetNlpText = (val: string) => {
    setNlpText(val);
    setNlpGramOverrides({});
    setNlpRemovedIdx([]);
  };

  const labelAnalysis = useMemo(
    () =>
      analyzeChineseNutritionLabel({
        energyValue: Number(lblEnergy) || 0,
        energyUnit: lblUnit,
        basisGrams: Number(lblBasisG) || 100,
        proteinPerBasis: Number(lblProtein) || 0,
        carbsPerBasis: Number(lblCarbs) || 0,
        fatPerBasis: Number(lblFat) || 0,
        sodiumMgPerBasis: Number(lblSodium) || 0,
        eatenGrams: Number(lblEatenG) || 100,
      }),
    [lblEnergy, lblUnit, lblBasisG, lblProtein, lblCarbs, lblFat, lblSodium, lblEatenG],
  );

  const handleLogLabelResult = (saveToCatalog: boolean) => {
    const cleanName = lblName.trim() || '包装食品记录';
    const eaten = Math.max(1, Number(lblEatenG) || 100);
    if (saveToCatalog) {
      addCustomFood({
        name: cleanName,
        category: 'custom',
        caloriesPer100g: labelAnalysis.kcalPer100g,
        proteinPer100g: labelAnalysis.proteinPer100g,
        carbsPer100g: labelAnalysis.carbsPer100g,
        fatPer100g: labelAnalysis.fatPer100g,
        fiberPer100g: 1,
        defaultServingName: `1份 (${eaten}g)`,
        defaultServingGrams: eaten,
        tags: ['包装换算', labelAnalysis.grade === 'green' ? '减脂优选' : '自定义'],
      });
    }
    addFoodLog({
      date: selectedDate,
      mealType: activeMeal,
      name: cleanName,
      grams: eaten,
      servingLabel: `${eaten}g`,
      calories: labelAnalysis.eatenCalories,
      protein: labelAnalysis.eatenProtein,
      carbs: labelAnalysis.eatenCarbs,
      fat: labelAnalysis.eatenFat,
      fiber: 1,
    });
    setQuickFoodMeal(null);
  };

  const handleBatchAddNlp = () => {
    if (parsedNlpLines.length === 0) return;
    for (const line of parsedNlpLines) {
      addFoodLog({
        date: selectedDate,
        mealType: activeMeal,
        foodId: line.food.id,
        name: line.food.name,
        grams: line.grams,
        servingLabel: line.servingLabel,
        ...line.macros,
      });
    }
    handleSetNlpText('');
    setQuickFoodMeal(null);
  };

  const filteredFoods = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allFoods.filter((f) => {
      if (category === 'favorites' && !favoriteFoodIds.includes(f.id)) return false;
      if (category !== 'all' && category !== 'favorites' && f.category !== category) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        (f.enName?.toLowerCase().includes(q) ?? false) ||
        f.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allFoods, category, favoriteFoodIds, query]);

  const handleSelectFood = (food: FoodItem) => {
    setSelectedFood(food);
    setGrams(food.defaultServingGrams);
  };

  const handleConfirmSelected = () => {
    if (!selectedFood) return;
    const macros = scaleFoodMacros(selectedFood, grams);
    const label =
      grams === selectedFood.defaultServingGrams
        ? selectedFood.defaultServingName
        : `${grams}g`;
    addFoodLog({
      date: selectedDate,
      mealType: activeMeal,
      foodId: selectedFood.id,
      name: selectedFood.name,
      grams,
      servingLabel: label,
      ...macros,
    });
    setSelectedFood(null);
  };

  const handleOneTapAdd = (food: FoodItem) => {
    const macros = scaleFoodMacros(food, food.defaultServingGrams);
    addFoodLog({
      date: selectedDate,
      mealType: activeMeal,
      foodId: food.id,
      name: food.name,
      grams: food.defaultServingGrams,
      servingLabel: food.defaultServingName,
      ...macros,
    });
  };

  const handleQuickAdd = () => {
    const kcal = Math.max(0, Math.round(Number(quickKcal) || 0));
    if (kcal <= 0) return;
    addFoodLog({
      date: selectedDate,
      mealType: activeMeal,
      name: quickName.trim() || '快速估算餐食',
      grams: 100,
      servingLabel: '1份估算',
      calories: kcal,
      protein: Math.max(0, Number(quickP) || 0),
      carbs: Math.max(0, Number(quickC) || 0),
      fat: Math.max(0, Number(quickF) || 0),
      fiber: 2,
    });
    setQuickFoodMeal(null);
  };

  const handleCreateCustomFood = () => {
    if (!newName.trim()) return;
    const created = addCustomFood({
      name: newName.trim(),
      category: 'custom',
      caloriesPer100g: Math.max(0, Number(newKcal100) || 0),
      proteinPer100g: Math.max(0, Number(newP100) || 0),
      carbsPer100g: Math.max(0, Number(newC100) || 0),
      fatPer100g: Math.max(0, Number(newF100) || 0),
      fiberPer100g: 1,
      defaultServingName: newServingName.trim() || '1份',
      defaultServingGrams: Math.max(1, Number(newServingGrams) || 100),
      tags: ['自定义'],
    });
    handleOneTapAdd(created);
    setNewName('');
    setMode('catalog');
  };

  return (
    <Modal
      open={quickFoodMeal !== null}
      onClose={() => {
        setSelectedFood(null);
        setQuickFoodMeal(null);
      }}
      title="快速记录饮食"
      subtitle={`记录到 ${selectedDate} · 点右侧 + 号可按默认份量 1 秒入账`}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Meal type selector + Mode tabs */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-xl bg-slate-500/10 p-1">
            {MEAL_OPTIONS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMealType(m.id);
                  setQuickFoodMeal(m.id);
                }}
                className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  activeMeal === m.id
                    ? 'bg-emerald-500 text-slate-950 shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-1 rounded-xl border border-[var(--border-subtle)] p-1 text-xs">
            {[
              { id: 'catalog', label: '食物库', icon: Search },
              { id: 'nlp', label: '一句话速记', icon: Wand2 },
              { id: 'label', label: '包装kJ换算', icon: ScanLine },
              { id: 'templates', label: '常吃套餐', icon: Layers },
              { id: 'quick', label: '极速直录', icon: Zap },
              { id: 'create', label: '新建', icon: Plus },
            ].map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMode(t.id as typeof mode)}
                  className={`inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 font-medium transition ${
                    mode === t.id
                      ? 'bg-[var(--bg-surface-2)] text-emerald-500'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Mode 1: Food Catalog */}
        {mode === 'catalog' && (
          <div className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索常见中餐、轻食、咖啡、蛋白粉... 如：鸡胸、拿铁、牛肉、麻辣烫"
                className="lp-surface-2 w-full rounded-xl py-2.5 pr-4 pl-10 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Category pills */}
            <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-0.5">
              {FOOD_CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setCategory(c.id)}
                  className={`shrink-0 cursor-pointer rounded-full px-3 py-1 text-xs font-medium transition ${
                    category === c.id
                      ? 'bg-emerald-500/18 text-emerald-600 dark:text-emerald-300 ring-1 ring-emerald-500/35'
                      : 'bg-slate-500/10 text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {c.labelZh}
                </button>
              ))}
            </div>

            {/* Selected portion editor */}
            {selectedFood && (
              <div className="rounded-2xl border border-emerald-500/35 bg-emerald-500/8 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-[var(--text-primary)]">
                      {selectedFood.name}
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">
                      标准份：{selectedFood.defaultServingName}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {[0.5, 1, 1.5, 2].map((mult) => (
                      <button
                        key={mult}
                        type="button"
                        onClick={() => setGrams(Math.round(selectedFood.defaultServingGrams * mult))}
                        className="cursor-pointer rounded-lg border border-emerald-500/30 bg-[var(--bg-surface)] px-2 py-1 text-xs font-medium text-[var(--text-primary)] hover:bg-emerald-500/15"
                      >
                        {mult}×
                      </button>
                    ))}
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min={1}
                      max={3000}
                      value={grams}
                      onChange={(e) => setGrams(Math.max(1, Number(e.target.value) || 0))}
                      className="lp-surface-2 w-24 rounded-xl px-3 py-1.5 text-sm font-semibold tabular-nums text-[var(--text-primary)]"
                    />
                    <span className="text-xs text-[var(--text-muted)]">克 / ml</span>
                  </div>
                  {(() => {
                    const m = scaleFoodMacros(selectedFood, grams);
                    return (
                      <div className="flex items-center gap-3 text-xs tabular-nums">
                        <span className="font-bold text-emerald-500">{m.calories} kcal</span>
                        <span className="text-cyan-500">蛋 {m.protein}g</span>
                        <span className="text-amber-500">碳 {m.carbs}g</span>
                        <span className="text-violet-400">脂 {m.fat}g</span>
                      </div>
                    );
                  })()}
                  <Button size="sm" onClick={handleConfirmSelected}>
                    确认添加
                  </Button>
                </div>
              </div>
            )}

            {/* Food list */}
            <div className="max-h-72 space-y-1.5 overflow-y-auto pr-1">
              {filteredFoods.map((food) => {
                const isFav = favoriteFoodIds.includes(food.id);
                const def = scaleFoodMacros(food, food.defaultServingGrams);
                return (
                  <div
                    key={food.id}
                    className="lp-surface-2 flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition hover:border-emerald-500/35"
                  >
                    <button
                      type="button"
                      onClick={() => toggleFavoriteFood(food.id)}
                      aria-label="收藏食物"
                      className="cursor-pointer p-1 text-[var(--text-muted)] hover:text-amber-400"
                    >
                      <Star
                        className={`h-4 w-4 ${isFav ? 'fill-amber-400 text-amber-400' : ''}`}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectFood(food)}
                      className="min-w-0 flex-1 cursor-pointer text-left"
                    >
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                          {food.name}
                        </span>
                        {food.tags.slice(0, 2).map((tag) => (
                          <span
                            key={tag}
                            className="rounded bg-slate-500/10 px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs tabular-nums text-[var(--text-secondary)]">
                        <span>{food.defaultServingName}</span>
                        <span>·</span>
                        <span className="font-semibold text-[var(--text-primary)]">
                          {def.calories} kcal
                        </span>
                        <span className="text-cyan-500">P {def.protein}g</span>
                        <span className="text-amber-500">C {def.carbs}g</span>
                        <span className="text-violet-400">F {def.fat}g</span>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOneTapAdd(food)}
                      title="按默认份量一键添加"
                      className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500 transition hover:bg-emerald-500 hover:text-slate-950"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Mode 1.5: Natural Language One-Sentence Smart Parser */}
        {mode === 'nlp' && (
          <div className="space-y-3.5">
            <p className="text-xs text-[var(--text-secondary)]">
              直接用自然语言输入这一餐吃了什么，系统本地秒级拆解克重、热量与三大营养素，无需联网：
            </p>
            <textarea
              rows={2}
              value={nlpText}
              onChange={(e) => handleSetNlpText(e.target.value)}
              placeholder="例如：2个水煮蛋 2片全麦吐司 1杯脱脂拿铁"
              className="lp-surface-2 w-full rounded-xl p-3 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-emerald-500 focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5 text-[11px]">
              <span className="py-1 text-[var(--text-muted)]">试试示例：</span>
              {[
                '2个水煮蛋 2片全麦吐司 1杯脱脂拿铁',
                '180g鸡胸肉 1碗糙米饭 1盘西兰花',
                '1个麦当劳板烧鸡腿堡 1杯冰美式',
              ].map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => handleSetNlpText(sample)}
                  className="lp-surface-2 cursor-pointer rounded-full px-2.5 py-1 text-[var(--text-secondary)] hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                >
                  {sample}
                </button>
              ))}
            </div>

            {parsedNlpLines.length > 0 ? (
              <div className="space-y-2 rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-emerald-500">
                    已识别 {parsedNlpLines.length} 项食物（可直接微调克重）
                  </span>
                  <span className="font-bold tabular-nums text-[var(--text-primary)]">
                    合计 {parsedNlpLines.reduce((s, l) => s + l.macros.calories, 0)} kcal · 蛋白{' '}
                    {parsedNlpLines.reduce((s, l) => s + l.macros.protein, 0).toFixed(1)}g
                  </span>
                </div>
                <div className="space-y-1.5">
                  {parsedNlpLines.map((line) => (
                    <div
                      key={line.originalIdx}
                      className="flex flex-col gap-2 rounded-xl bg-[var(--bg-surface)] px-3 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center justify-between gap-2 sm:min-w-0 sm:flex-1">
                        <span className="truncate font-medium text-[var(--text-primary)]">
                          {line.food.name}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setNlpRemovedIdx((prev) => [...prev, line.originalIdx])
                          }
                          aria-label={`移除 ${line.food.name}`}
                          className="cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-orange-500/15 hover:text-orange-400 sm:hidden"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between gap-2 tabular-nums sm:justify-end">
                        <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] px-2 py-1">
                          <input
                            type="number"
                            min={5}
                            max={2000}
                            step={10}
                            aria-label={`${line.food.name} 克重`}
                            value={line.grams}
                            onChange={(e) =>
                              setNlpGramOverrides((prev) => ({
                                ...prev,
                                [line.originalIdx]: Math.max(5, Number(e.target.value) || 0),
                              }))
                            }
                            className="no-spinner w-12 bg-transparent text-right text-xs font-semibold text-[var(--text-primary)] focus:outline-none"
                          />
                          <span className="text-[10px] text-[var(--text-muted)]">g</span>
                        </div>
                        <span className="whitespace-nowrap text-cyan-500 sm:w-14 sm:text-right">
                          P {line.macros.protein}g
                        </span>
                        <span className="whitespace-nowrap font-bold text-[var(--text-primary)] sm:w-16 sm:text-right">
                          {line.macros.calories} kcal
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setNlpRemovedIdx((prev) => [...prev, line.originalIdx])
                          }
                          aria-label={`移除 ${line.food.name}`}
                          className="hidden cursor-pointer rounded p-1 text-[var(--text-muted)] hover:bg-orange-500/15 hover:text-orange-400 sm:inline-flex"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex justify-end pt-1">
                  <Button size="sm" onClick={handleBatchAddNlp}>
                    <Sparkles className="h-3.5 w-3.5" />
                    一键批量记入本餐
                  </Button>
                </div>
              </div>
            ) : nlpText.trim() ? (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] py-4 text-center text-xs text-[var(--text-muted)]">
                暂未识别到食物关键词，可试试“鸡胸肉 / 鸡蛋 / 拿铁 / 米饭 / 沙拉”等词
              </div>
            ) : null}
          </div>
        )}

        {/* Mode 1.8: Chinese Packaging kJ-to-kcal Nutrition Label Analyzer */}
        {mode === 'label' && (
          <div className="space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-[var(--text-secondary)]">
                照抄国内食品包装背面的营养成分表（自动把 <strong>千焦 kJ ÷ 4.184</strong> 换算为大卡）
              </span>
              <div className="flex gap-1.5 text-[11px]">
                {[
                  {
                    label: '鸡胸肉',
                    name: '便利店即食鸡胸肉',
                    kj: '540',
                    p: '23.5',
                    c: '2.1',
                    f: '2.8',
                    na: '460',
                    g: '100',
                  },
                  {
                    label: '薯片',
                    name: '原味马铃薯片',
                    kj: '2210',
                    p: '6.2',
                    c: '54.5',
                    f: '31.5',
                    na: '680',
                    g: '70',
                  },
                  {
                    label: '全麦欧包',
                    name: '无糖全麦欧包',
                    kj: '1060',
                    p: '10.8',
                    c: '44.0',
                    f: '2.9',
                    na: '310',
                    g: '90',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setLblName(preset.name);
                      setLblUnit('kj');
                      setLblEnergy(preset.kj);
                      setLblBasisG('100');
                      setLblEatenG(preset.g);
                      setLblProtein(preset.p);
                      setLblCarbs(preset.c);
                      setLblFat(preset.f);
                      setLblSodium(preset.na);
                    }}
                    className="lp-surface-2 cursor-pointer rounded-full px-2.5 py-0.5 text-[var(--text-secondary)] hover:border-emerald-500/40 hover:text-[var(--text-primary)]"
                  >
                    示例:{preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">食品名称</label>
                <input
                  value={lblName}
                  onChange={(e) => setLblName(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-xs text-[var(--text-primary)]"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-secondary)]">实际食用克重 (g/ml)</label>
                <input
                  type="number"
                  value={lblEatenG}
                  onChange={(e) => setLblEatenG(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-3 py-2 text-xs font-semibold tabular-nums text-[var(--text-primary)]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
              <div className="col-span-2">
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-emerald-500">包装标注能量</span>
                  <div className="flex gap-1">
                    {(['kj', 'kcal'] as const).map((u) => (
                      <button
                        key={u}
                        type="button"
                        onClick={() => setLblUnit(u)}
                        className={`cursor-pointer rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          lblUnit === u
                            ? 'bg-emerald-500 text-slate-950'
                            : 'bg-slate-500/15 text-[var(--text-secondary)]'
                        }`}
                      >
                        {u === 'kj' ? 'kJ 千焦' : 'kcal'}
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  value={lblEnergy}
                  onChange={(e) => setLblEnergy(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-3 py-2 text-xs font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">标注基准(g)</label>
                <input
                  type="number"
                  value={lblBasisG}
                  onChange={(e) => setLblBasisG(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-cyan-500">蛋白 (g)</label>
                <input
                  type="number"
                  step="0.1"
                  value={lblProtein}
                  onChange={(e) => setLblProtein(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-amber-500">碳水 (g)</label>
                <input
                  type="number"
                  step="0.1"
                  value={lblCarbs}
                  onChange={(e) => setLblCarbs(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] text-violet-400">脂肪 (g)</label>
                <input
                  type="number"
                  step="0.1"
                  value={lblFat}
                  onChange={(e) => setLblFat(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-2.5 py-2 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[11px] text-[var(--text-muted)]">钠含量 (mg，选填)</label>
                <input
                  type="number"
                  value={lblSodium}
                  onChange={(e) => setLblSodium(e.target.value)}
                  className="lp-surface-2 no-spinner w-full rounded-xl px-3 py-2 text-xs tabular-nums"
                />
              </div>
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/8 p-3 sm:col-span-8">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      tone={
                        labelAnalysis.grade === 'green'
                          ? 'emerald'
                          : labelAnalysis.grade === 'coral'
                            ? 'rose'
                            : 'amber'
                      }
                    >
                      {labelAnalysis.gradeLabel}
                    </Badge>
                    {labelAnalysis.highSodiumAlert && (
                      <Badge tone="amber">高钠预警 · 易储水</Badge>
                    )}
                  </div>
                  <span className="text-sm font-extrabold tabular-nums text-[var(--text-primary)]">
                    实吃 {labelAnalysis.eatenCalories} kcal
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] tabular-nums text-[var(--text-secondary)]">
                  <span className="text-cyan-500">蛋白 {labelAnalysis.eatenProtein}g</span>
                  <span className="text-amber-500">碳水 {labelAnalysis.eatenCarbs}g</span>
                  <span className="text-violet-400">脂肪 {labelAnalysis.eatenFat}g</span>
                  <span>每100g ≈ {labelAnalysis.kcalPer100g} kcal</span>
                </div>
                <ul className="mt-2 space-y-0.5 text-[11px] text-[var(--text-muted)]">
                  {labelAnalysis.insights.map((tip, idx) => (
                    <li key={idx}>• {tip}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="sticky bottom-0 z-10 -mx-5 -mb-4 flex flex-wrap justify-end gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 shadow-[0_-8px_20px_-10px_rgba(0,0,0,0.45)]">
              <Button size="sm" variant="subtle" onClick={() => handleLogLabelResult(false)}>
                仅记入本餐
              </Button>
              <Button size="sm" onClick={() => handleLogLabelResult(true)}>
                <Sparkles className="h-3.5 w-3.5" />
                保存到食物库并记入
              </Button>
            </div>
          </div>
        )}

        {/* Mode 2: Meal Templates */}
        {mode === 'templates' && (
          <div className="space-y-2.5">
            {mealTemplates.map((tpl) => {
              const totalKcal = tpl.items.reduce((s, i) => s + i.calories, 0);
              const totalP = tpl.items.reduce((s, i) => s + i.protein, 0);
              return (
                <div
                  key={tpl.id}
                  className="lp-surface-2 flex flex-col justify-between gap-3 rounded-2xl p-4 sm:flex-row sm:items-center"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {tpl.name}
                      </span>
                      <Badge tone="emerald">{totalKcal} kcal</Badge>
                      <Badge tone="cyan">蛋白 {totalP.toFixed(0)}g</Badge>
                    </div>
                    {tpl.description && (
                      <p className="mt-1 text-xs text-[var(--text-secondary)]">{tpl.description}</p>
                    )}
                    <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                      包含：{tpl.items.map((i) => i.name).join(' + ')}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      applyMealTemplate(tpl.id, selectedDate, activeMeal);
                      setQuickFoodMeal(null);
                    }}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    一键记入
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {/* Mode 3: Quick Calories */}
        {mode === 'quick' && (
          <div className="space-y-4">
            <p className="text-xs text-[var(--text-secondary)]">
              外出聚餐或吃食堂不方便精确称重？3 秒估算录入总热量，不中断记录习惯才是长期减脂秘诀。
            </p>
            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">餐食描述</label>
              <input
                value={quickName}
                onChange={(e) => setQuickName(e.target.value)}
                className="lp-surface-2 w-full rounded-xl px-3.5 py-2.5 text-sm text-[var(--text-primary)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-emerald-500">热量 (kcal)</label>
                <input
                  type="number"
                  value={quickKcal}
                  onChange={(e) => setQuickKcal(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm font-semibold tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-cyan-500">蛋白质 (g)</label>
                <input
                  type="number"
                  value={quickP}
                  onChange={(e) => setQuickP(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-500">碳水 (g)</label>
                <input
                  type="number"
                  value={quickC}
                  onChange={(e) => setQuickC(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-violet-400">脂肪 (g)</label>
                <input
                  type="number"
                  value={quickF}
                  onChange={(e) => setQuickF(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button onClick={handleQuickAdd}>立即记录</Button>
            </div>
          </div>
        )}

        {/* Mode 4: Create Custom Food */}
        {mode === 'create' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">食物名称</label>
                <input
                  placeholder="如：自制燕麦蛋白松饼"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">默认份量说明</label>
                <input
                  value={newServingName}
                  onChange={(e) => setNewServingName(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">默认克重(g)</label>
                <input
                  type="number"
                  value={newServingGrams}
                  onChange={(e) => setNewServingGrams(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-emerald-500">每100g热量</label>
                <input
                  type="number"
                  value={newKcal100}
                  onChange={(e) => setNewKcal100(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-cyan-500">蛋白/100g</label>
                <input
                  type="number"
                  value={newP100}
                  onChange={(e) => setNewP100(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-amber-500">碳水/100g</label>
                <input
                  type="number"
                  value={newC100}
                  onChange={(e) => setNewC100(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-violet-400">脂肪/100g</label>
                <input
                  type="number"
                  value={newF100}
                  onChange={(e) => setNewF100(e.target.value)}
                  className="lp-surface-2 w-full rounded-xl px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="flex justify-end pt-1">
              <Button onClick={handleCreateCustomFood} disabled={!newName.trim()}>
                保存到食物库并记入本餐
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
