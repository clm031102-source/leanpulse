import { goalReached as reachedGoal } from '@/lib/goal';

export interface WeightMilestoneNode {
  index: number;
  labelZh: string;
  labelEn: string;
  weightKg: number;
  reached: boolean;
  isCurrentNext: boolean;
  isFinalGoal: boolean;
}

export interface WeightMilestonePlan {
  applicable: boolean;
  goalReached: boolean;
  stepKg: number;
  totalKg: number;
  movedKg: number;
  remainingToGoalKg: number;
  overallPct: number;
  completedMilestones: number;
  totalMilestones: number;
  nextMilestoneKg: number | null;
  kgToNextMilestone: number;
  daysToNextMilestone: number | null;
  nodes: WeightMilestoneNode[];
}

/**
 * Splits the way to a goal weight, down or up, into winnable stops: every 2 kg as a rule, and
 * further apart on a long way so that no more than 6 are drawn.
 */
export function buildWeightMilestonePlan(params: {
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  weeklyRateKg: number;
}): WeightMilestonePlan {
  const { startWeightKg, currentWeightKg, targetWeightKg, weeklyRateKg } = params;
  const way = targetWeightKg > startWeightKg ? 1 : -1;
  const totalKg = Number(Math.abs(targetWeightKg - startWeightKg).toFixed(2));

  if (totalKg < 0.8) {
    return {
      applicable: false,
      goalReached: false,
      stepKg: 2,
      totalKg: 0,
      movedKg: 0,
      remainingToGoalKg: 0,
      overallPct: 0,
      completedMilestones: 0,
      totalMilestones: 0,
      nextMilestoneKg: null,
      kgToNextMilestone: 0,
      daysToNextMilestone: null,
      nodes: [],
    };
  }

  // Pick a clean step size so total checkpoints stay between 2 and 6
  const stepKg =
    totalKg <= 4 ? 1 : totalKg <= 12 ? 2 : totalKg <= 24 ? 4 : 5;

  const checkpointWeights: number[] = [];
  let gone = stepKg;
  while (gone < totalKg - stepKg * 0.45 && checkpointWeights.length < 5) {
    checkpointWeights.push(Number((startWeightKg + gone * way).toFixed(1)));
    gone += stepKg;
  }
  checkpointWeights.push(Number(targetWeightKg.toFixed(1)));

  const movedKg = Number(Math.max(0, (currentWeightKg - startWeightKg) * way).toFixed(2));
  const remainingToGoalKg = Number(Math.max(0, (targetWeightKg - currentWeightKg) * way).toFixed(2));
  const goalReached = reachedGoal({ startWeightKg, targetWeightKg }, currentWeightKg);
  const overallPct = Math.min(100, Math.max(0, Math.round((movedKg / totalKg) * 100)));

  let foundNext = false;
  const nodes: WeightMilestoneNode[] = checkpointWeights.map((w, idx) => {
    const isFinalGoal = idx === checkpointWeights.length - 1;
    const reached = (currentWeightKg - w) * way >= -0.05;
    const isCurrentNext = !reached && !foundNext;
    if (isCurrentNext) foundNext = true;
    return {
      index: idx + 1,
      labelZh: isFinalGoal ? '终极目标' : `第 ${idx + 1} 站`,
      labelEn: isFinalGoal ? 'Goal' : `Stage ${idx + 1}`,
      weightKg: w,
      reached,
      isCurrentNext,
      isFinalGoal,
    };
  });

  const completedMilestones = nodes.filter((n) => n.reached).length;
  const nextNode = nodes.find((n) => n.isCurrentNext) ?? null;
  const nextMilestoneKg = nextNode ? nextNode.weightKg : null;
  const kgToNextMilestone = nextNode
    ? Number(Math.max(0, (nextNode.weightKg - currentWeightKg) * way).toFixed(2))
    : 0;

  const weeklyKg = weeklyRateKg * way > 0.05 ? Math.abs(weeklyRateKg) : 0.45;
  const daysToNextMilestone =
    nextNode && kgToNextMilestone > 0
      ? Math.max(1, Math.round((kgToNextMilestone / weeklyKg) * 7))
      : null;

  return {
    applicable: true,
    goalReached,
    stepKg,
    totalKg,
    movedKg,
    remainingToGoalKg,
    overallPct,
    completedMilestones,
    totalMilestones: nodes.length,
    nextMilestoneKg,
    kgToNextMilestone,
    daysToNextMilestone,
    nodes,
  };
}
