export type WeightUnit = 'kg' | 'jin' | 'lbs';

const LBS_PER_KG = 2.20462262;
const JIN_PER_KG = 2;

export function toDisplayWeight(kg: number, unit: WeightUnit): number {
  if (unit === 'jin') return kg * JIN_PER_KG;
  if (unit === 'lbs') return kg * LBS_PER_KG;
  return kg;
}

export function fromDisplayWeight(value: number, unit: WeightUnit): number {
  if (unit === 'jin') return value / JIN_PER_KG;
  if (unit === 'lbs') return value / LBS_PER_KG;
  return value;
}

export function weightUnitLabel(unit: WeightUnit): string {
  if (unit === 'jin') return '斤';
  if (unit === 'lbs') return 'lbs';
  return 'kg';
}

export function formatWeight(kg: number, unit: WeightUnit, decimals = 1): string {
  const val = toDisplayWeight(kg, unit);
  return `${val.toFixed(decimals)} ${weightUnitLabel(unit)}`;
}

export function formatWeightNumber(kg: number, unit: WeightUnit, decimals = 1): string {
  return toDisplayWeight(kg, unit).toFixed(decimals);
}

export function formatWeightDelta(deltaKg: number, unit: WeightUnit, decimals = 2): string {
  const text = Math.abs(toDisplayWeight(deltaKg, unit)).toFixed(decimals);
  // -0.02 shown to one decimal is nothing, not minus nothing
  const sign = Number(text) === 0 ? '' : deltaKg > 0 ? '+' : '-';
  return `${sign}${text} ${weightUnitLabel(unit)}`;
}
