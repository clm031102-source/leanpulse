import { describe, expect, it } from 'vitest';
import { buildWeightMilestonePlan } from '@/lib/milestones';

describe('buildWeightMilestonePlan', () => {
  it('breaks an 11.2kg fat-loss journey into winnable 2kg milestones with next ETA', () => {
    const plan = buildWeightMilestonePlan({
      startWeightKg: 81.2,
      currentWeightKg: 76.0,
      targetWeightKg: 70.0,
      weeklyRateKg: -0.5,
    });

    expect(plan.applicable).toBe(true);
    expect(plan.goalReached).toBe(false);
    expect(plan.stepKg).toBe(2);
    expect(plan.nodes.length).toBeGreaterThanOrEqual(4);
    expect(plan.nodes.length).toBeLessThanOrEqual(6);
    expect(plan.completedMilestones).toBe(2); // 79.2 & 77.2 reached
    expect(plan.nextMilestoneKg).toBe(75.2);
    expect(plan.kgToNextMilestone).toBe(0.8);
    expect(plan.daysToNextMilestone).toBe(11);
    expect(plan.nodes[plan.nodes.length - 1].isFinalGoal).toBe(true);
  });

  it('celebrates cleanly when target weight has been achieved', () => {
    const plan = buildWeightMilestonePlan({
      startWeightKg: 75,
      currentWeightKg: 69.9,
      targetWeightKg: 70,
      weeklyRateKg: -0.5,
    });

    expect(plan.applicable).toBe(true);
    expect(plan.goalReached).toBe(true);
    expect(plan.overallPct).toBe(100);
    expect(plan.nextMilestoneKg).toBeNull();
    expect(plan.completedMilestones).toBe(plan.totalMilestones);
  });

  it('has nothing to draw for someone who starts where they want to stay', () => {
    const plan = buildWeightMilestonePlan({ startWeightKg: 68, currentWeightKg: 68.4, targetWeightKg: 68, weeklyRateKg: 0 });
    expect(plan.applicable).toBe(false);
    expect(plan.nodes).toHaveLength(0);
  });

  it('goes up for someone gaining', () => {
    const plan = buildWeightMilestonePlan({ startWeightKg: 66, currentWeightKg: 68.4, targetWeightKg: 72, weeklyRateKg: 0.2 });
    expect(plan.nodes.map((n) => [n.weightKg, n.reached])).toEqual([[68, true], [70, false], [72, false]]);
    expect(plan).toMatchObject({ applicable: true, goalReached: false, nextMilestoneKg: 70, kgToNextMilestone: 1.6, overallPct: 40, daysToNextMilestone: 56 });
    expect(buildWeightMilestonePlan({ startWeightKg: 66, currentWeightKg: 72.1, targetWeightKg: 72, weeklyRateKg: 0.2 })).toMatchObject({ goalReached: true, overallPct: 100, nextMilestoneKg: null });
    expect(buildWeightMilestonePlan({ startWeightKg: 66, currentWeightKg: 65, targetWeightKg: 72, weeklyRateKg: 0.2 })).toMatchObject({ goalReached: false, overallPct: 0, nextMilestoneKg: 68 });
  });

  it('scales step size dynamically for larger journeys (>24kg) without exceeding 6 nodes', () => {
    const plan = buildWeightMilestonePlan({
      startWeightKg: 105,
      currentWeightKg: 98,
      targetWeightKg: 75,
      weeklyRateKg: -0.6,
    });
    expect(plan.applicable).toBe(true);
    expect(plan.stepKg).toBe(5);
    expect(plan.nodes.length).toBeLessThanOrEqual(6);
  });
});
