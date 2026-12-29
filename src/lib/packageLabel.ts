const KJ_PER_KCAL = 4.184;

export interface PackageLabelInput {
  energyValue: number;
  energyUnit: 'kj' | 'kcal';
  /** What the table is printed per: 100 g, 100 ml or one serving */
  basisGrams: number;
  proteinPerBasis: number;
  carbsPerBasis: number;
  fatPerBasis: number;
  sodiumMgPerBasis?: number;
  eatenGrams: number;
}

export interface PackageLabelResult {
  kcalPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  eatenCalories: number;
  eatenProtein: number;
  eatenCarbs: number;
  eatenFat: number;
  eatenSodiumMg: number;
  highSodium: boolean;
  proteinCaloriePct: number;
  /** filling: protein-rich or light. dense: many calories, little protein. */
  grade: 'filling' | 'plain' | 'dense';
}

const r1 = (n: number) => Number(n.toFixed(1));
const positive = (n: number | undefined) => Math.max(0, n || 0);

/** Reads the table on the back of a packet. Chinese labels print kilojoules, so it converts. */
export function readPackageLabel(input: PackageLabelInput): PackageLabelResult {
  const basis = Math.max(1, input.basisGrams || 100);
  const eaten = Math.max(1, input.eatenGrams || basis);
  const energy = positive(input.energyValue);
  const kcalPerBasis = input.energyUnit === 'kj' ? energy / KJ_PER_KCAL : energy;
  const to100 = 100 / basis;
  const toEaten = eaten / basis;

  const kcalPer100g = Math.round(kcalPerBasis * to100);
  const eatenCalories = Math.round(kcalPerBasis * toEaten);
  const eatenProtein = r1(positive(input.proteinPerBasis) * toEaten);
  const eatenFat = r1(positive(input.fatPerBasis) * toEaten);
  const eatenSodiumMg = Math.round(positive(input.sodiumMgPerBasis) * toEaten);
  const proteinCaloriePct = eatenCalories > 0 ? Math.min(100, Math.round(((eatenProtein * 4) / eatenCalories) * 100)) : 0;
  const fatCaloriePct = eatenCalories > 0 ? Math.min(100, Math.round(((eatenFat * 9) / eatenCalories) * 100)) : 0;

  return {
    kcalPer100g,
    proteinPer100g: r1(positive(input.proteinPerBasis) * to100),
    carbsPer100g: r1(positive(input.carbsPerBasis) * to100),
    fatPer100g: r1(positive(input.fatPerBasis) * to100),
    eatenCalories,
    eatenProtein,
    eatenCarbs: r1(positive(input.carbsPerBasis) * toEaten),
    eatenFat,
    eatenSodiumMg,
    highSodium: eatenSodiumMg >= 450 || positive(input.sodiumMgPerBasis) * to100 >= 600,
    proteinCaloriePct,
    grade:
      proteinCaloriePct >= 24 || (kcalPer100g <= 120 && fatCaloriePct <= 30)
        ? 'filling'
        : kcalPer100g >= 380 && proteinCaloriePct < 12
          ? 'dense'
          : 'plain',
  };
}
