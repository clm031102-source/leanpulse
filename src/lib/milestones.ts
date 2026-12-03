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
  totalToLoseKg: number;
  lostSoFarKg: number;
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
 * Splits a fat-loss journey into motivating, winnable mini-milestones (typically every 2kg,
 * or dynamically scaled when total journey > 12kg so at most 6 visual nodes are rendered).
 */
export function buildWeightMilestonePlan(params: {
  startWeightKg: number;
  currentWeightKg: number;
  targetWeightKg: number;
  weeklyRateKg: number;
}): WeightMilestonePlan {
  const { startWeightKg, currentWeightKg, targetWeightKg, weeklyRateKg } = params;
  const totalToLoseKg = Number((startWeightKg - targetWeightKg).toFixed(2));

  if (totalToLoseKg < 0.8) {
    return {
      applicable: false,
      goalReached: false,
      stepKg: 2,
      totalToLoseKg: 0,
      lostSoFarKg: 0,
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
    totalToLoseKg <= 4 ? 1 : totalToLoseKg <= 12 ? 2 : totalToLoseKg <= 24 ? 4 : 5;

  const checkpointWeights: number[] = [];
  let cursor = startWeightKg - stepKg;
  while (cursor > targetWeightKg + stepKg * 0.45 && checkpointWeights.length < 5) {
    checkpointWeights.push(Number(cursor.toFixed(1)));
    cursor -= stepKg;
  }
  checkpointWeights.push(Number(targetWeightKg.toFixed(1)));

  const lostSoFarKg = Number(Math.max(0, startWeightKg - currentWeightKg).toFixed(2));
  const remainingToGoalKg = Number(Math.max(0, currentWeightKg - targetWeightKg).toFixed(2));
  const goalReached = currentWeightKg <= targetWeightKg + 0.05;
  const overallPct = Math.min(100, Math.max(0, Math.round((lostSoFarKg / totalToLoseKg) * 100)));

  let foundNext = false;
  const nodes: WeightMilestoneNode[] = checkpointWeights.map((w, idx) => {
    const isFinalGoal = idx === checkpointWeights.length - 1;
    const reached = currentWeightKg <= w + 0.05;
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
    ? Number(Math.max(0, currentWeightKg - nextNode.weightKg).toFixed(2))
    : 0;

  const effectiveWeeklyDrop =
    weeklyRateKg < -0.05 ? Math.abs(weeklyRateKg) : 0.45;
  const daysToNextMilestone =
    nextNode && kgToNextMilestone > 0
      ? Math.max(1, Math.round((kgToNextMilestone / effectiveWeeklyDrop) * 7))
      : null;

  return {
    applicable: true,
    goalReached,
    stepKg,
    totalToLoseKg,
    lostSoFarKg,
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
