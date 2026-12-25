import { describe, expect, it } from 'vitest';
import { createDemoHealthState } from '@/data/demoSeed';
import { buildDayDial } from '@/lib/dayClock';
import { crossed, dayAt } from '../dayAt';

const TODAY = '2026-12-24';
const demo = createDemoHealthState(TODAY);
const model = buildDayDial({ date: TODAY, foodLogs: demo.foodLogs, waterLogs: demo.waterLogs, exerciseLogs: demo.exerciseLogs, weightLogs: demo.weightLogs, nowMinutes: 1040 });
const total = model.meals.reduce((s, m) => s + m.calories, 0);

describe('the day as it stood at one minute of it', () => {
  it('starts empty and ends with everything', () => {
    expect(dayAt(model, 0, 1040)).toMatchObject({ kcal: 0, protein: 0, last: null });
    expect(dayAt(model, 1040, 1040).kcal).toBe(total);
  });

  it('counts a meal from the minute it was eaten', () => {
    const [first, second] = model.meals;
    expect(dayAt(model, first.minutes - 1, 1040).kcal).toBe(0);
    expect(dayAt(model, first.minutes, 1040)).toMatchObject({ kcal: first.calories, last: first });
    expect(dayAt(model, second.minutes, 1040).kcal).toBe(first.calories + second.calories);
  });

  it('leaves nothing out once it has reached the present, even a meal written down ahead of time', () => {
    const early = model.meals[0].minutes - 30;
    expect(dayAt(model, early, early).kcal).toBe(total);
  });

  it('names what lies between two moments, each of it once', () => {
    const all = crossed(model, -1, 1040, 1040);
    expect(all.filter((e) => e.kind === 'meal')).toHaveLength(model.meals.length);
    expect(all.filter((e) => e.kind === 'water')).toHaveLength(model.water.length);
    let seen = 0;
    for (let m = -1; m < 1040; m += 13) seen += crossed(model, m, Math.min(1040, m + 13), 1040).length;
    expect(seen).toBe(all.length);
    expect(crossed(model, 500, 400, 1040)).toEqual([]);
  });
});
