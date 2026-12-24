import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';

/** Alcohol carries 7 kcal per gram, and these list it nowhere in the macros */
const ALCOHOL = new Set(['beer', 'red-wine', 'white-wine', 'baijiu', 'spirits', 'cocktail', 'rice-wine']);

describe('food list', () => {
  it('has one entry per id, and no two foods answer to the same name', () => {
    const owner = new Map<string, string>();
    const clashes: string[] = [];
    for (const f of BUILTIN_FOODS) {
      expect(BUILTIN_FOODS.filter((x) => x.id === f.id)).toHaveLength(1);
      for (const name of new Set([f.name, f.enName ?? '', ...(f.aka ?? [])].filter(Boolean).map((n) => n.toLowerCase()))) {
        if (owner.has(name)) clashes.push(`${name}: ${owner.get(name)} and ${f.id}`);
        owner.set(name, f.id);
      }
    }
    expect(clashes).toEqual([]);
  });

  it('lists energy that its own macros can account for', () => {
    const off = BUILTIN_FOODS.filter((f) => !ALCOHOL.has(f.id)).flatMap((f) => {
      const fiber = f.fiberPer100g ?? 0;
      const kcal = f.proteinPer100g * 4 + (f.carbsPer100g - fiber) * 4 + fiber * 2 + f.fatPer100g * 9;
      return Math.abs(kcal - f.caloriesPer100g) > Math.max(20, f.caloriesPer100g * 0.12)
        ? [`${f.id}: says ${f.caloriesPer100g}, macros give ${Math.round(kcal)}`]
        : [];
    });
    expect(off).toEqual([]);
  });

  it('never has more than 100 g of nutrients in 100 g', () => {
    for (const f of BUILTIN_FOODS) expect(f.proteinPer100g + f.carbsPer100g + f.fatPer100g, f.id).toBeLessThanOrEqual(101);
  });

  it('gives every unit a weight that a person could eat', () => {
    for (const f of BUILTIN_FOODS) {
      for (const [unit, grams] of Object.entries(f.units ?? {})) {
        expect(grams, `${f.id} ${unit}`).toBeGreaterThan(0);
        // A whole watermelon or duck is the most anyone will type
        expect(grams, `${f.id} ${unit}`).toBeLessThanOrEqual(3000);
      }
    }
  });

  it('writes every serving the same way: how much, then its weight', () => {
    for (const f of BUILTIN_FOODS) {
      const said = /^[^,，]+\((\d+(?:\.\d+)?)(?:g|ml)\)$/.exec(f.defaultServingName);
      expect(said, `${f.id}: ${f.defaultServingName}`).not.toBeNull();
      expect(Number(said![1]), f.id).toBe(f.defaultServingGrams);
    }
  });

  it('weighs one piece, not the whole default serving', () => {
    const piece = (id: string) => BUILTIN_FOODS.find((f) => f.id === id)!.units?.['个'];
    expect(piece('sushi-salmon-set')).toBe(35);
    expect(piece('shrimp-cooked')).toBe(10);
    expect(piece('boiled-egg')).toBe(55);
  });
});
