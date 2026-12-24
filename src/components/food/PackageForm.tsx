import { useMemo, useState } from 'react';
import { Button, Segmented } from '@/components/ui/Primitives';
import { useLocale } from '@/lib/useLocale';
import { NumberField } from '@/components/ui/NumberField';
import { analyzeChineseNutritionLabel } from '@/lib/labelAndSimulator';
import { tr } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';
import type { MealType } from '@/types/health';

/** Copy the table from the back of a packet. Chinese labels print kilojoules, so it converts. */
export function PackageForm({ date, meal, onDone }: { date: string; meal: MealType; onDone: () => void }) {
  const locale = useLocale();
  const addFoodLog = useHealthStore((s) => s.addFoodLog);
  const addCustomFood = useHealthStore((s) => s.addCustomFood);

  const [name, setName] = useState('');
  const [unit, setUnit] = useState<'kj' | 'kcal'>('kj');
  const [energy, setEnergy] = useState<number | null>(null);
  const [basis, setBasis] = useState<number | null>(100);
  const [protein, setProtein] = useState<number | null>(null);
  const [carbs, setCarbs] = useState<number | null>(null);
  const [fat, setFat] = useState<number | null>(null);
  const [sodium, setSodium] = useState<number | null>(null);
  const [eaten, setEaten] = useState<number | null>(null);
  const [keep, setKeep] = useState(true);

  const grams = eaten ?? basis ?? 100;
  const r = useMemo(
    () =>
      analyzeChineseNutritionLabel({
        energyValue: energy ?? 0, energyUnit: unit, basisGrams: basis ?? 100,
        proteinPerBasis: protein ?? 0, carbsPerBasis: carbs ?? 0, fatPerBasis: fat ?? 0,
        sodiumMgPerBasis: sodium ?? 0, eatenGrams: grams,
      }),
    [energy, unit, basis, protein, carbs, fat, sodium, grams],
  );
  // 4/4/9: a label that does not add up usually means a mistyped number or the wrong unit
  const fromMacros = r.proteinPer100g * 4 + r.carbsPer100g * 4 + r.fatPer100g * 9;
  const hasMacros = protein !== null && carbs !== null && fat !== null;
  const mismatch = energy !== null && hasMacros && Math.abs(fromMacros - r.kcalPer100g) > Math.max(60, r.kcalPer100g * 0.35);

  const save = () => {
    const clean = name.trim() || tr(locale, '包装食品', 'Packaged food');
    let foodId: string | undefined;
    if (keep) {
      foodId = addCustomFood({
        name: clean, category: 'custom', caloriesPer100g: r.kcalPer100g, proteinPer100g: r.proteinPer100g,
        carbsPer100g: r.carbsPer100g, fatPer100g: r.fatPer100g, fiberPer100g: 0,
        defaultServingName: `${grams}g`, defaultServingGrams: grams, tags: [],
      }).id;
    }
    addFoodLog({
      date, mealType: meal, foodId, name: clean, grams, servingLabel: `${grams}g`,
      calories: r.eatenCalories, protein: r.eatenProtein, carbs: r.eatenCarbs, fat: r.eatenFat, fiber: 0,
    });
    onDone();
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <label className="col-span-2 block text-xs text-ink-2">
          {tr(locale, '叫什么', 'Name')}
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={tr(locale, '包装上的名字', 'As on the packet')} className="lp-field mt-1 h-11 w-full rounded-xl px-3 text-base placeholder:text-ink-3" />
        </label>
        <NumberField className="col-span-2 sm:col-span-1" label={tr(locale, '你吃了多少', 'You ate')} suffix="g" min={1} max={3000} optional value={eaten} placeholder={String(basis ?? 100)} onCommit={setEaten} />
      </div>
      <div className="rounded-2xl border-2 border-ink p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-[6px] border-ink pb-3">
          <span className="text-sm font-semibold text-ink">{tr(locale, '营养成分表', 'Nutrition facts')}</span>
          <Segmented label={tr(locale, '能量单位', 'Energy unit')} value={unit} onChange={setUnit} options={[{ id: 'kj', label: tr(locale, '千焦', 'kJ') }, { id: 'kcal', label: tr(locale, '千卡', 'kcal') }]} />
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <NumberField label={tr(locale, '每多少克', 'Per')} suffix="g" min={1} max={1000} value={basis} onCommit={(v) => setBasis(v ?? 100)} />
          <NumberField live label={tr(locale, '能量', 'Energy')} suffix={unit === 'kj' ? 'kJ' : 'kcal'} min={0} max={9999} optional value={energy} onCommit={setEnergy} />
          <NumberField label={tr(locale, '蛋白质', 'Protein')} suffix="g" step={0.1} min={0} max={200} optional value={protein} onCommit={setProtein} />
          <NumberField label={tr(locale, '脂肪', 'Fat')} suffix="g" step={0.1} min={0} max={200} optional value={fat} onCommit={setFat} />
          <NumberField label={tr(locale, '碳水化合物', 'Carbs')} suffix="g" step={0.1} min={0} max={200} optional value={carbs} onCommit={setCarbs} />
          <NumberField label={tr(locale, '钠，可不填', 'Sodium, optional')} suffix="mg" min={0} max={9999} optional value={sodium} onCommit={setSodium} />
        </div>
      </div>

      {energy !== null && energy > 0 && (
        <div className="text-sm leading-relaxed text-ink-2">
          <p>
            <strong className="mr-1 text-3xl font-bold text-ink">{r.eatenCalories.toLocaleString()}</strong>
            {tr(locale, `千卡，蛋白质 ${r.eatenProtein} 克`, `kcal, ${r.eatenProtein} g protein`)}
          </p>
          {mismatch ? (
            <p className="mt-1 text-brine-t">
              {tr(
                locale,
                `按蛋白质、脂肪和碳水算，每 100 克该有 ${Math.round(fromMacros)} 千卡，和能量对不上。看看单位是不是选错了，或者抄错了一个数。`,
                `The protein, fat and carbs add up to ${Math.round(fromMacros)} kcal per 100 g, which does not match. Check the unit or a mistyped number.`,
              )}
            </p>
          ) : r.grade === 'green' ? (
            <p className="mt-1">{tr(locale, `热量里有 ${r.proteinCaloriePct}% 来自蛋白质，挺顶饱。`, `${r.proteinCaloriePct}% of it comes from protein, so it fills you up.`)}</p>
          ) : r.grade === 'coral' ? (
            <p className="mt-1">{tr(locale, `每 100 克 ${r.kcalPer100g} 千卡，蛋白质不多。先倒一小份出来，别抱着袋子吃。`, `${r.kcalPer100g} kcal per 100 g and little protein. Pour out a portion first.`)}</p>
          ) : null}
          {r.highSodiumAlert && (
            <p className="mt-1">{tr(locale, `这份有 ${r.eatenSodiumMg} 毫克钠，偏咸。明早体重高一点是水分。`, `${r.eatenSodiumMg} mg of sodium is salty. A bump on the scale tomorrow is water.`)}</p>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-ink-2">
          <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          {tr(locale, '存下来，下次直接点', 'Keep it for next time')}
        </label>
        <Button onClick={save} disabled={!energy}>
          {tr(locale, '记上', 'Log it')}
        </Button>
      </div>
    </div>
  );
}
