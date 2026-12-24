import { describe, expect, it } from 'vitest';
import { createDefaultProfile, createDemoHealthState, sampleDay, sampleForToday } from '@/data/demoSeed';
import { addDaysIso } from '@/lib/date';
import { strengthReport } from '@/lib/lifts';
import type { HealthDataState } from '@/types/health';

describe('the sample journey', () => {
  const days = Array.from({ length: 7 }, (_, i) => addDaysIso('2026-12-21', i));

  it.each(days)('shows a newcomer what the strength chart is for, opened on %s', (today) => {
    const sample = createDemoHealthState(today);
    const report = strengthReport(sample.exerciseLogs, sample.weightLogs, today);
    expect(report.lifts.filter((l) => l.changePct !== null && l.points.length >= 4)).toHaveLength(4);
    expect(report.verdict).toBe('held');
    expect(report.weightChangeKg).toBeLessThan(-2);
  });

  it('only lifts what can be loaded on a bar or a machine', () => {
    const sets = createDemoHealthState('2026-12-24').exerciseLogs.flatMap((e) => e.lifts ?? []).flatMap((l) => l.sets);
    expect(sets.length).toBeGreaterThan(100);
    expect(sets.filter((s) => s.kg % 2.5 !== 0 || s.reps < 4 || s.reps > 12)).toEqual([]);
  });
});

describe('the sample on a later day', () => {
  const MADE = '2026-12-24';
  const LATER = '2026-12-27';
  /** As it comes back from the disk */
  const saved = (patch: Partial<HealthDataState> = {}): HealthDataState =>
    JSON.parse(JSON.stringify({ ...createDemoHealthState(MADE), updatedAt: 0, ...patch })) as HealthDataState;
  const lastDay = (s: HealthDataState) => s.foodLogs.map((f) => f.date).sort().at(-1);

  it('is made again for that day when nobody has changed anything in it', () => {
    const now = sampleForToday(saved(), LATER)!;
    expect(lastDay(now)).toBe(LATER);
    expect(sampleDay(now)).toBe(LATER);
    expect(now.updatedAt).toBe(0);
  });

  it('keeps the look, the language and the clock they chose', () => {
    const sample = saved();
    const now = sampleForToday(
      { ...sample, preferences: { ...sample.preferences, theme: 'light', locale: 'en', weightUnit: 'lbs' }, profile: { ...sample.profile, clock: 'device' } }, LATER,
    )!;
    expect(now.preferences).toMatchObject({ theme: 'light', locale: 'en', weightUnit: 'lbs', showDemoBanner: true });
    expect(now.profile.clock).toBe('device');
  });

  it('stays exactly as it is once anything in it is theirs', () => {
    expect(sampleForToday(saved({ updatedAt: 1_798_000_000_000 }), LATER)).toBeNull();
  });

  it('is left alone on its own day', () => {
    expect(sampleForToday(saved(), MADE)).toBeNull();
  });

  it('never touches real records', () => {
    const real = saved();
    expect(sampleForToday({ ...real, preferences: { ...real.preferences, showDemoBanner: false } }, LATER)).toBeNull();
  });

  it('leaves a 2.x sample alone, because 2.x did not note every change', () => {
    expect(sampleForToday(saved({ profile: createDefaultProfile(MADE) }), LATER)).toBeNull();
  });
});
