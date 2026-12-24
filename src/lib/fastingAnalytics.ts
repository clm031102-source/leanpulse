import type { FastingSession } from '@/types/health';
import { addDaysIso, beijingDateTimeMs, formatBeijingTime, formatMonthDay, toLocalIsoDate } from '@/lib/date';

export interface CompletedFastRecord {
  id: string;
  endDateLabel: string;
  durationHours: number;
  durationLabel: string;
  endedByFood: boolean;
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
  return `${formatMonthDay(toLocalIsoDate(new Date(ms)))} ${formatBeijingTime(ms)}`;
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.floor(ms / 60_000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (!hours) return minutes ? `${minutes}m` : '<1m';
  return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
}

export function analyzeFastingHistory(
  sessions: FastingSession[],
  nowMs = Date.now(),
): FastingHistorySummary {
  const completed = sessions
    .filter((s): s is FastingSession & { endAt: number } =>
      Number.isFinite(s.startAt) && typeof s.endAt === 'number' && s.endAt > s.startAt && s.endAt <= nowMs,
    )
    .sort((a, b) => b.endAt - a.endAt);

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

  const cutoff14d = beijingDateTimeMs(addDaysIso(toLocalIsoDate(new Date(nowMs)), -13), '00:00');
  let sumHours = 0;
  let longest = 0;
  let hitCount = 0;
  let count14d = 0;

  const records: CompletedFastRecord[] = [];
  for (const s of completed) {
    const elapsedMs = s.endAt - s.startAt;
    const durationHours = elapsedMs / 3_600_000;
    const hitTarget = elapsedMs >= s.targetHours * 3_600_000;
    sumHours += durationHours;
    if (durationHours > longest) longest = durationHours;
    if (hitTarget) hitCount += 1;
    if (s.endAt >= cutoff14d) count14d += 1;

    if (records.length < 6) {
      records.push({
        id: s.id,
        endDateLabel: formatEndDateLabel(s.endAt),
        durationHours: Number(durationHours.toFixed(1)),
        durationLabel: formatDuration(elapsedMs),
        endedByFood: Boolean(s.endedByFoodId),
        targetHours: s.targetHours,
        hitTarget,
      });
    }
  }

  return {
    completedTotal: completed.length,
    completed14d: count14d,
    avgDurationHours: Number((sumHours / completed.length).toFixed(1)),
    longestDurationHours: Number(longest.toFixed(1)),
    goalHitRatePct: Math.round((hitCount / completed.length) * 100),
    recentSessions: records,
  };
}
