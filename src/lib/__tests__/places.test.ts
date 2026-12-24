import { describe, expect, it } from 'vitest';
import { posterFacts, posterMove } from '@/lib/posterExporter';
import { computeWeightTrendSeries } from '@/lib/nutrition';
import { places } from '@/lib/places';
import { lightness } from '@/lib/weightType';
import { labelGap, labelIndices } from '@/components/charts/scale';
import type { HealthDataState } from '@/types/health';
import type { WeightUnit } from '@/lib/units';
import { back, gaining, holding, newcomer, twoYears } from './fixtures/people';

const of = (who: HealthDataState, unit: WeightUnit = 'kg', bestStreak = 30) =>
  places({ ...who, series: computeWeightTrendSeries(who.weightLogs), unit, bestStreak });
const names = (who: HealthDataState, unit?: WeightUnit) => of(who, unit).map((p) => p.zh);
const reached = (who: HealthDataState, zh: string) => {
  const p = of(who).find((x) => x.zh === zh)!;
  return p.has >= p.need;
};
const heading = (who: HealthDataState, startWeightKg: number, targetWeightKg: number) => ({ ...who, profile: { ...who.profile, startWeightKg, targetWeightKg } });

describe('places they have been', () => {
  it('counts down for someone losing', () => {
    expect(names(back(0))).toEqual(expect.arrayContaining(['轻了 1 kg', '轻了 3 kg', '轻了 5 kg']));
    expect(reached(back(0), '轻了 5 kg')).toBe(true);
  });

  it('counts up for someone gaining', () => {
    const list = names(gaining());
    expect(list).toEqual(expect.arrayContaining(['重了 1 kg', '重了 3 kg', '重了 5 kg']));
    expect(list.join()).not.toContain('轻了');
    expect(reached(gaining(), '重了 1 kg')).toBe(true);
    expect(reached(gaining(), '重了 3 kg')).toBe(false);
  });

  it('never points past their own goal', () => {
    expect(names(heading(newcomer(10), 52, 50)).filter((n) => /[轻重]了/.test(n))).toEqual(['轻了 1 kg']);
  });

  it('says nothing of weight to someone who only wants to stay', () => {
    const list = names(heading(newcomer(10), 60, 60));
    expect(list.join()).not.toMatch(/[轻重]了/);
    expect(list).toHaveLength(8);
  });

  it('stays reached after some of it came back', () => {
    const who = twoYears();
    const regained = { ...who, weightLogs: who.weightLogs.map((w) => (w.date > '2026-10-01' ? { ...w, weightKg: 86 } : w)) };
    expect(reached(regained, '轻了 5 kg')).toBe(true);
  });

  it('uses whole pounds for people who weigh in pounds', () => {
    expect(names(back(0), 'lbs').filter((n) => n.startsWith('轻了'))).toEqual(['轻了 2 lbs', '轻了 5 lbs', '轻了 10 lbs']);
  });
});

describe('what a poster says', () => {
  const zh = (a: string) => a;
  const full = { streak: 12, avgKcal: 1650, avgProtein: 118, workouts: 4, weightNow: '75.6', unit: 'kg' };

  it('has four facts for a full week', () => {
    expect(posterFacts(full, false, zh).map(([v, k]) => `${v}${k}`)).toEqual(['12天连续记录', '1,650千卡，平均每天', '118克蛋白质，每天', '4次运动，近 7 天']);
    expect(posterFacts(full, true, zh).at(-1)).toEqual(['75.6', 'kg，现在']);
  });

  it('is no place for a zero', () => {
    expect(posterFacts({ ...full, streak: 0, avgKcal: 0, avgProtein: 0, workouts: 0 }, false, zh)).toEqual([]);
    expect(posterFacts({ ...full, streak: 0 }, false, zh)).toHaveLength(3);
  });

  it('names the change in the direction they want, and no other', () => {
    expect(posterMove({ startWeightKg: 81.2, targetWeightKg: 70 }, 75.6)).toEqual({ heavier: false, kg: expect.closeTo(5.6, 5) as number, progress: expect.closeTo(0.5, 5) as number });
    expect(posterMove({ startWeightKg: 66, targetWeightKg: 72 }, 68.4)).toMatchObject({ heavier: true, kg: expect.closeTo(2.4, 5) as number });
    expect(posterMove({ startWeightKg: 66, targetWeightKg: 72 }, 65)).toBeNull();
    expect(posterMove({ startWeightKg: 81.2, targetWeightKg: 70 }, 82)).toBeNull();
    expect(posterMove({ startWeightKg: 60, targetWeightKg: 60 }, 59)).toBeNull();
    const h = holding();
    expect(posterMove(h.profile, 72)).toMatchObject({ heavier: false, progress: 1 });
  });
});

describe('numbers set as heavy as the weight they stand for', () => {
  it('get lighter on the way down and heavier on the way up', () => {
    const down = { startWeightKg: 80, targetWeightKg: 70 };
    expect([80, 75, 70, 68, 82].map((kg) => lightness(down, kg))).toEqual([0, 0.5, 1, 1, 0]);
    const up = { startWeightKg: 66, targetWeightKg: 72 };
    expect([66, 69, 72, 74].map((kg) => lightness(up, kg))).toEqual([1, 0.5, 0, 0]);
    expect(lightness({ startWeightKg: 60, targetWeightKg: 60 }, 61)).toBe(0.5);
  });
});

describe('labels under a chart', () => {
  it('keep clear of the last one, which is set flush right', () => {
    for (const label of ['12/24', '2026/12']) {
      const w = label.length * 6.5;
      for (const width of [280, 330, 928]) {
        const at = labelIndices(735, width, labelGap(Array(735).fill(label))).map((i) => (i / 734) * width);
        expect(at.at(-1)! - w - (at.at(-2)! + w / 2), `${label} at ${width}`).toBeGreaterThan(3);
      }
    }
  });
});
