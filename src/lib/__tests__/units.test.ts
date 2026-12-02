import { describe, expect, it } from 'vitest';
import {
  formatWeight,
  formatWeightDelta,
  fromDisplayWeight,
  toDisplayWeight,
} from '@/lib/units';

describe('units conversion (kg / jin / lbs)', () => {
  it('converts kg to jin (斤) and lbs accurately and round-trips back to kg', () => {
    expect(toDisplayWeight(75, 'jin')).toBe(150);
    expect(Number(toDisplayWeight(75, 'lbs').toFixed(1))).toBe(165.3);

    expect(fromDisplayWeight(150, 'jin')).toBe(75);
    expect(Number(fromDisplayWeight(165.3467, 'lbs').toFixed(1))).toBe(75.0);
  });

  it('formats absolute weights and signed deltas cleanly across all units', () => {
    expect(formatWeight(75.4, 'kg')).toBe('75.4 kg');
    expect(formatWeight(75.4, 'jin')).toBe('150.8 斤');
    expect(formatWeight(75.4, 'lbs')).toBe('166.2 lbs');

    expect(formatWeightDelta(-0.5, 'kg')).toBe('-0.50 kg');
    expect(formatWeightDelta(-0.5, 'jin')).toBe('-1.00 斤');
    expect(formatWeightDelta(0.35, 'kg')).toBe('+0.35 kg');
  });
});
