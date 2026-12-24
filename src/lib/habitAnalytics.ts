import { addDaysIso } from '@/lib/date';
import { tr } from '@/lib/i18n';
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

  return {
    weeklyTrend,
    avg8WeekPct,
    momentumDeltaPct,
    rankings,
    strongestHabit,
    weakestHabit,
  };
}

/** One line on what to do next, naming the habits the way the page does */
export function habitTip(
  a: HabitAdherenceSummary,
  locale: 'zh' | 'en',
  nameOf: (habit: HabitConsistencyRank) => string,
): string {
  const { avg8WeekPct, momentumDeltaPct, strongestHabit: top, weakestHabit: low } = a;
  if (avg8WeekPct === 0) {
    return tr(locale, '打几天卡，这里会告诉你哪个习惯最稳，哪个该减量。', 'Check in for a few days to see which habit holds and which needs to be smaller.');
  }
  if (top && low && low.adherencePct < 60) {
    return tr(
      locale,
      `“${nameOf(top)}”最稳，“${nameOf(low)}”只做到 ${low.adherencePct}%。试试把它排在“${nameOf(top)}”后面顺手做，或者先把目标减半。`,
      `"${nameOf(top)}" is the steadiest; "${nameOf(low)}" is at ${low.adherencePct}%. Try doing it right after "${nameOf(top)}", or halve the goal for now.`,
    );
  }
  if (momentumDeltaPct >= 5) {
    return tr(locale, `近两周比之前高了 ${momentumDeltaPct} 个百分点，照这样就好。`, `The last two weeks are up ${momentumDeltaPct} points. Keep it like this.`);
  }
  return tr(locale, `八周平均做到 ${avg8WeekPct}%，各项都比较均匀。加班聚餐的日子可以用休息券。`, `An eight-week average of ${avg8WeekPct}%, even across the board. Use a rest pass on hard days.`);
}
