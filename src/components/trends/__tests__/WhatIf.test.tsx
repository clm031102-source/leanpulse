import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WhatIf } from '@/components/trends/WhatIf';

const text = (weightKg: number, targetKg: number, weeklyRateKg: number, startKg = weeklyRateKg > 0 ? targetKg - 6 : targetKg + 8) =>
  render(<WhatIf startKg={startKg} weightKg={weightKg} targetKg={targetKg} weeklyRateKg={weeklyRateKg} date="2026-12-24" unit="kg" />).container.textContent!;

describe('what if', () => {
  it('compares with now when now is getting somewhere', () => {
    expect(text(75.5, 70, -0.45)).toMatch(/这样能早 \d+ 天到目标.*照现在是 2027-03-20/);
  });
  it('does not call a standstill a pace', () => {
    const t = text(75.5, 70, 0);
    expect(t).not.toContain('照现在是');
    expect(t).toContain('照现在的样子，体重基本不往下走');
  });
  it('is not for someone who is gaining on purpose', () => {
    expect(text(60, 65, 0.2)).toContain('你在增重');
    expect(text(60, 65, 0.2)).not.toContain('已经到目标了');
    expect(text(70, 70, 0)).toContain('已经到目标了');
  });
  it('does not tell someone who went past their goal that they are gaining', () => {
    expect(text(69.5, 70, -0.45)).toContain('已经到目标了');
    expect(text(69.5, 70, -0.45)).not.toContain('你在增重');
    expect(text(65.2, 65, 0.2)).toContain('已经到目标了');
    expect(text(59.7, 60, 0, 60)).not.toContain('你在增重');
  });
});
