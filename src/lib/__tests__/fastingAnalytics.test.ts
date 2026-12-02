import { describe, expect, it } from 'vitest';
import { analyzeFastingHistory } from '@/lib/fastingAnalytics';
import type { FastingSession } from '@/types/health';

describe('analyzeFastingHistory', () => {
  it('returns zeroed metrics cleanly when no completed fasts exist', () => {
    const res = analyzeFastingHistory([
      { id: 'active-1', startAt: Date.now() - 3_600_000, targetHours: 16, endAt: null },
    ]);
    expect(res.completedTotal).toBe(0);
    expect(res.avgDurationHours).toBe(0);
    expect(res.goalHitRatePct).toBe(0);
    expect(res.recentSessions).toHaveLength(0);
  });

  it('computes 14-day count, average/longest duration, and target hit rate accurately', () => {
    const now = new Date('2026-12-02T12:00:00Z').getTime();
    const sessions: FastingSession[] = [
      { id: 'f1', startAt: now - 16.5 * 3_600_000, endAt: now, targetHours: 16 },
      { id: 'f2', startAt: now - 40 * 3_600_000, endAt: now - 26 * 3_600_000, targetHours: 16 }, // 14h
      { id: 'f3', startAt: now - 20 * 86_400_000 - 18 * 3_600_000, endAt: now - 20 * 86_400_000, targetHours: 16 }, // 18h, >14d ago
    ];

    const res = analyzeFastingHistory(sessions, now);
    expect(res.completedTotal).toBe(3);
    expect(res.completed14d).toBe(2);
    expect(res.longestDurationHours).toBe(18);
    expect(res.avgDurationHours).toBe(16.2);
    expect(res.goalHitRatePct).toBe(67);
    expect(res.recentSessions[0].id).toBe('f1');
    expect(res.recentSessions[0].hitTarget).toBe(true);
  });
});
