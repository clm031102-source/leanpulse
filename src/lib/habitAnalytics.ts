import { addDaysIso } from '@/lib/date';
import type { HabitDefinition } from '@/types/health';

export interface WeeklyAdherencePoint {
  weekLabel: string;
  startIso: string;
  endIso: string;
  completedChecks: number;
  possibleChecks: number;
  adherencePct: number;
}

export interface HabitConsistencyRank {
  habitId: string;
  name: string;
  color: string;
  targetPerWeek: number;
  done30d: number;
  expected30d: number;
  adherencePct: number;
  status: 'strong' | 'steady' | 'needs-simplify';
}

export interface HabitAdherenceSummary {
  weeklyTrend: WeeklyAdherencePoint[];
  avg8WeekPct: number;
  momentumDeltaPct: number;
  rankings: HabitConsistencyRank[];
  strongestHabit: HabitConsistencyRank | null;
  weakestHabit: HabitConsistencyRank | null;
  coachingTipZh: string;
}

/**
 * Analyze 8-week habit completion momentum and per-habit 30-day consistency leaderboard.
 */
export function analyzeHabitAdherence(
  habits: HabitDefinition[],
  habitCheckIns: Record<string, string[]>,
  referenceDateIso: string,
  weeks = 8,
): HabitAdherenceSummary {
  const activeHabits = habits.filter((h) => !h.archived);
  const activeIds = new Set(activeHabits.map((h) => h.id));

  // Build 8 weekly buckets ending on referenceDateIso
  const weeklyTrend: WeeklyAdherencePoint[] = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const endIso = addDaysIso(referenceDateIso, -w * 7);
    const startIso = addDaysIso(endIso, -6);
    let completedChecks = 0;

    for (let d = 0; d < 7; d++) {
      const iso = addDaysIso(startIso, d);
      const checked = habitCheckIns[iso] ?? [];
      completedChecks += checked.filter((id) => activeIds.has(id)).length;
    }

    const possibleChecks = activeHabits.reduce(
      (sum, h) => sum + Math.max(1, Math.min(7, h.targetPerWeek || 7)),
      0,
    );
    const adherencePct =
      possibleChecks > 0
        ? Math.min(100, Math.round((completedChecks / possibleChecks) * 100))
        : 0;

    weeklyTrend.push({
      weekLabel: w === 0 ? '本周' : w === 1 ? '上周' : `前${w}周`,
      startIso,
      endIso,
      completedChecks,
      possibleChecks,
      adherencePct,
    });
  }

  const avg8WeekPct =
    weeklyTrend.length > 0
      ? Math.round(
          weeklyTrend.reduce((sum, w) => sum + w.adherencePct, 0) / weeklyTrend.length,
        )
      : 0;

  const recent2 = weeklyTrend.slice(-2);
  const prev2 = weeklyTrend.slice(-4, -2);
  const recentAvg =
    recent2.length > 0
      ? recent2.reduce((s, w) => s + w.adherencePct, 0) / recent2.length
      : 0;
  const prevAvg =
    prev2.length > 0 ? prev2.reduce((s, w) => s + w.adherencePct, 0) / prev2.length : recentAvg;
  const momentumDeltaPct = Math.round(recentAvg - prevAvg);

  // Per-habit 30-day leaderboard
  const rankings: HabitConsistencyRank[] = activeHabits
    .map((h) => {
      let done30d = 0;
      for (let i = 0; i < 30; i++) {
        const iso = addDaysIso(referenceDateIso, -i);
        if ((habitCheckIns[iso] ?? []).includes(h.id)) {
          done30d += 1;
        }
      }
      const expected30d = Math.max(1, Math.round((Math.min(7, h.targetPerWeek || 7) / 7) * 30));
      const adherencePct = Math.min(100, Math.round((done30d / expected30d) * 100));
      const status: HabitConsistencyRank['status'] =
        adherencePct >= 80 ? 'strong' : adherencePct >= 55 ? 'steady' : 'needs-simplify';

      return {
        habitId: h.id,
        name: h.name,
        color: h.color,
        targetPerWeek: h.targetPerWeek,
        done30d,
        expected30d,
        adherencePct,
        status,
      };
    })
    .sort((a, b) => b.adherencePct - a.adherencePct);

  const strongestHabit = rankings[0] ?? null;
  const weakestHabit = rankings.length > 1 ? rankings[rankings.length - 1] : null;

  let coachingTipZh = '开启每日微习惯打卡后，系统会自动识别你最稳固的锚点习惯与需要减阻的薄弱项。';
  if (activeHabits.length > 0 && avg8WeekPct > 0) {
    if (weakestHabit && weakestHabit.adherencePct < 60 && strongestHabit) {
      coachingTipZh = `「${strongestHabit.name}」执行率高达 ${strongestHabit.adherencePct}%，非常稳固！而「${weakestHabit.name}」目前为 ${weakestHabit.adherencePct}%，建议把它绑定在「${strongestHabit.name}」之后顺手完成，或把目标先减半降低摩擦。`;
    } else if (momentumDeltaPct >= 5) {
      coachingTipZh = `近两周习惯执行率较此前提升 +${momentumDeltaPct}%，正处于极佳的正反馈爬坡期，继续守住节奏即可！`;
    } else {
      coachingTipZh = `近 8 周平均习惯达成率 ${avg8WeekPct}%，各项习惯均衡稳定；遇到加班聚餐日可善用「豁免盾」不断连。`;
    }
  }

  return {
    weeklyTrend,
    avg8WeekPct,
    momentumDeltaPct,
    rankings,
    strongestHabit,
    weakestHabit,
    coachingTipZh,
  };
}
