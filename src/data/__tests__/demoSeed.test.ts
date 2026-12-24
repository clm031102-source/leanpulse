import { describe, expect, it } from 'vitest';
import { createDemoHealthState } from '@/data/demoSeed';
import { addDaysIso } from '@/lib/date';
import { strengthReport } from '@/lib/lifts';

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
