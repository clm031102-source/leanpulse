import type { FastingSession } from '@/types/health';

export interface CompletedFastRecord {
  id: string;
  endDateLabel: string;
  durationHours: number;
  targetHours: number;
  hitTarget: boolean;
}

export interface FastingHistorySummary {
  completedTotal: number;
  completed14d: number;
  avgDurationHours: number;
  longestDurationHours: number;
  goalHitRatePct: number;
  recentSessions: CompletedFastRecord[];
}

function formatEndDateLabel(ms: number): string {
  const d = new Date(ms);
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

export function analyzeFastingHistory(
  sessions: FastingSession[],
  nowMs = Date.now(),
): FastingHistorySummary {
  const completed = sessions
    .filter((s) => typeof s.endAt === 'number' && s.endAt > s.startAt)
    .sort((a, b) => (b.endAt ?? 0) - (a.endAt ?? 0));

  if (completed.length === 0) {
    return {
      completedTotal: 0,
      completed14d: 0,
      avgDurationHours: 0,
      longestDurationHours: 0,
      goalHitRatePct: 0,
      recentSessions: [],
    };
  }

  const cutoff14d = nowMs - 14 * 86_400_000;
  let sumHours = 0;
  let longest = 0;
  let hitCount = 0;
  let count14d = 0;

  const records: CompletedFastRecord[] = completed.map((s) => {
    const endAt = s.endAt as number;
    const durationHours = Number(((endAt - s.startAt) / 3_600_000).toFixed(1));
    const hitTarget = durationHours >= s.targetHours - 0.1;
    sumHours += durationHours;
    if (durationHours > longest) longest = durationHours;
    if (hitTarget) hitCount += 1;
    if (endAt >= cutoff14d) count14d += 1;

    return {
      id: s.id,
      endDateLabel: formatEndDateLabel(endAt),
      durationHours,
      targetHours: s.targetHours,
      hitTarget,
    };
  });

  return {
    completedTotal: completed.length,
    completed14d: count14d,
    avgDurationHours: Number((sumHours / completed.length).toFixed(1)),
    longestDurationHours: Number(longest.toFixed(1)),
    goalHitRatePct: Math.round((hitCount / completed.length) * 100),
    recentSessions: records.slice(0, 6),
  };
}
