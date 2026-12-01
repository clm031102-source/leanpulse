import { describe, expect, it } from 'vitest';
import { createDemoHealthState } from '@/data/demoSeed';
import { diagnoseFatLossPlateau } from '@/lib/plateauEngine';

describe('diagnoseFatLossPlateau', () => {
  const today = '2026-12-01';

  it('identifies optimal golden fat-loss pace on the healthy 84-day demo journey', () => {
    const demo = createDemoHealthState(today);
    const diag = diagnoseFatLossPlateau({
      profile: demo.profile,
      weightLogs: demo.weightLogs,
      foodLogs: demo.foodLogs,
      sleepLogs: demo.sleepLogs,
      referenceDateIso: today,
    });
    expect(diag.status).toBe('optimal');
    expect(diag.rate14dKgPerWeek).toBeLessThan(-0.2);
    expect(diag.actionSteps).toHaveLength(3);
  });

  it('detects water-retention mask when adherence is high but sleep is poor and scale is flat', () => {
    const demo = createDemoHealthState(today);
    // Flatten last 14 days weight logs at 77.2 kg (no drop vs prior EMA) and mark poor sleep
    const flatWeights = demo.weightLogs.map((w) =>
      w.date >= '2026-11-18' ? { ...w, weightKg: 77.2, mood: 'bloated' as const } : w,
    );
    const poorSleep = demo.sleepLogs.map((s) =>
      s.date >= '2026-11-18' ? { ...s, hours: 5.8 } : s,
    );
    const diag = diagnoseFatLossPlateau({
      profile: demo.profile,
      weightLogs: flatWeights,
      foodLogs: demo.foodLogs,
      sleepLogs: poorSleep,
      referenceDateIso: today,
    });
    expect(diag.status).toBe('water-mask');
    expect(diag.poorSleepNights14d).toBeGreaterThanOrEqual(3);
  });

  it('returns calibrating when fewer than 4 recent weigh-ins exist', () => {
    const demo = createDemoHealthState(today);
    const diag = diagnoseFatLossPlateau({
      profile: demo.profile,
      weightLogs: demo.weightLogs.slice(0, 2),
      foodLogs: demo.foodLogs,
      sleepLogs: demo.sleepLogs,
      referenceDateIso: today,
    });
    expect(diag.status).toBe('calibrating');
  });
});
