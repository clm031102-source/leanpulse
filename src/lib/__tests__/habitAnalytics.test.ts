import { describe, expect, it } from 'vitest';
import { autoCheckIns, withAuto } from '@/lib/autoHabits';
import { analyzeHabitAdherence } from '@/lib/habitAnalytics';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { toLocalIsoDate } from '@/lib/date';

describe('analyzeHabitAdherence', () => {
  it('computes 8-week adherence curve and sorted 30-day habit leaderboard on demo data', () => {
    const demo = createDemoHealthState();
    const res = analyzeHabitAdherence(demo.habits, withAuto(demo.habitCheckIns, autoCheckIns(demo)), toLocalIsoDate(), 8);

    expect(res.weeklyTrend).toHaveLength(8);
    expect(res.weeklyTrend[7].weekLabel).toBe('本周');
    expect(res.avg8WeekPct).toBeGreaterThan(50);
    expect(res.rankings.length).toBeGreaterThan(0);
    // Verify descending sort order
    for (let i = 1; i < res.rankings.length; i++) {
      expect(res.rankings[i - 1].adherencePct).toBeGreaterThanOrEqual(res.rankings[i].adherencePct);
    }
  });

  it('handles brand-new empty check-ins cleanly without NaN', () => {
    const fresh = createFreshHealthState();
    const res = analyzeHabitAdherence(fresh.habits, fresh.habitCheckIns, toLocalIsoDate(), 8);

    // Weeks before the first day are not weeks they missed
    expect(res.weeklyTrend).toHaveLength(1);
    expect(res.avg8WeekPct).toBe(0);
    expect(res.momentumDeltaPct).toBe(0);
    expect(res.rankings.every((r) => r.adherencePct === 0)).toBe(true);
  });
});
