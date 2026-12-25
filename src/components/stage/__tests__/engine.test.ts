import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDemoHealthState } from '@/data/demoSeed';
import { buildDayDial } from '@/lib/dayClock';
import { sumMacros } from '@/lib/nutrition';
import { StageEngine, type StageDay } from '../engine';

const TODAY = '2026-12-24';
const demo = createDemoHealthState(TODAY);
const dayOf = (date: string, over: Partial<StageDay> = {}): StageDay => {
  const foods = demo.foodLogs.filter((f) => f.date === date);
  const end = date === TODAY ? 1040 : 1440;
  const model = buildDayDial({ date, foodLogs: foods, waterLogs: demo.waterLogs, exerciseLogs: demo.exerciseLogs, weightLogs: demo.weightLogs, nowMinutes: end });
  const { calories: kcal, protein } = sumMacros(foods);
  return { date, when: date === TODAY ? 'today' : 'past', model, end, kcal, protein, targetKcal: 1600, targetProtein: 126, ghost: null, dark: true, en: false, ...over };
};

let svg: SVGSVGElement;
const at = (sel: string) => svg.querySelector(sel)!;
const figure = () => Number(at('[data-figure]').textContent!.replace(',', ''));
const label = () => at('[data-label]').textContent;
const shown = () => svg.querySelectorAll('[data-at][data-in]').length;
const engineFor = (day: StageDay) => {
  svg.innerHTML = `<text data-figure></text><text data-label></text><g data-sun></g><path data-level></path><circle data-protein></circle><circle data-from="0" data-to="1440"></circle>${day.model.meals.map((m) => `<g data-at="${m.minutes}"></g>`).join('')}`;
  return new StageEngine({ canvas: null, svg });
};
const run = (e: StageEngine, seconds: number) => {
  let more = true;
  for (let i = 0; i < seconds * 60 && more; i++) more = e.step(1 / 60);
  return more;
};

describe('the stage', () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', () => 1);
    vi.stubGlobal('cancelAnimationFrame', () => {});
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  });
  afterEach(() => vi.unstubAllGlobals());

  it('opens with the day so far, played back', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, true);
    e.step(1 / 60);
    expect(shown()).toBe(0);
    expect(figure()).toBe(1600);
    expect(label()).toMatch(/^\d\d:\d\d 还能吃$/);
    run(e, 0.9);
    expect(shown()).toBeGreaterThan(0);
    expect(shown()).toBeLessThan(day.model.meals.length);
    expect(figure()).toBeGreaterThan(1600 - day.kcal);
    run(e, 2.6);
    expect(shown()).toBe(day.model.meals.length);
    expect(figure()).toBe(1600 - day.kcal);
    expect(label()).toBe('还能吃');
  });

  it('comes to rest, so nothing runs while nothing happens', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, true);
    expect(run(e, 20)).toBe(false);
    expect(e.sim.busy).toBe(false);
  });

  it('hardly stirs when only a minute has gone by', () => {
    const e = engineFor(dayOf(TODAY));
    e.update(dayOf(TODAY), false);
    run(e, 20);
    e.update(dayOf(TODAY, { end: 1041 }), false);
    expect(run(e, 1)).toBe(false);
    // Something new to eat is another matter
    e.update(dayOf(TODAY, { end: 1041, kcal: 1300 }), false);
    expect(run(e, 1)).toBe(true);
  });

  it('shows the day as it stands when it has been seen already', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, false);
    e.step(1 / 60);
    expect(shown()).toBe(day.model.meals.length);
    expect(figure()).toBe(1600 - day.kcal);
  });

  it('counts food in the air at once, and lets the yolk rise when it lands', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, false);
    run(e, 1);
    const level = e.sim.level;
    e.launch(160, 20);
    e.update({ ...day, kcal: day.kcal + 160, protein: day.protein + 20 }, false);
    run(e, 0.5);
    expect(e.sim.level).toBeCloseTo(level, 3);
    expect(label()).toBe('吃完还能吃');
    e.arrive(160, 20);
    run(e, 3);
    expect(e.sim.level).toBeCloseTo((day.kcal + 160) / 1600, 2);
    expect(label()).toBe('还能吃');
    expect(figure()).toBe(1600 - day.kcal - 160);
  });

  it('ends on the record even when food is taken back while it is still in the air', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, false);
    e.launch(500, 20);
    e.update({ ...day, kcal: day.kcal + 500, protein: day.protein + 20 }, false);
    run(e, 0.2);
    e.update(day, false);
    e.arrive(500, 20);
    run(e, 4);
    expect(figure()).toBe(1600 - day.kcal);
  });

  it('says what would be left while something is typed', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, false);
    e.update({ ...day, ghost: { kcal: 700, protein: 10 } }, false);
    run(e, 2);
    expect(label()).toBe('吃完会多');
    expect(figure()).toBe(day.kcal + 700 - 1600);
  });

  it('goes back with the sun and returns when it is let go', () => {
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, false);
    const [first, second] = day.model.meals;
    e.hold(second.minutes - 10);
    run(e, 2);
    expect(shown()).toBe(1);
    expect(figure()).toBe(1600 - first.calories);
    e.hold(null);
    run(e, 3);
    expect(shown()).toBe(day.model.meals.length);
    expect(figure()).toBe(1600 - day.kcal);
  });

  it('plays another day when the day changes, even in the middle of the last one', () => {
    const day = dayOf(TODAY);
    const before = dayOf('2026-12-20');
    const e = engineFor(before);
    e.update(day, true);
    run(e, 0.4);
    e.update(before, false);
    e.step(1 / 60);
    expect(shown()).toBe(0);
    run(e, 4);
    expect(shown()).toBe(before.model.meals.length);
    expect(figure()).toBe(Math.abs(1600 - before.kcal));
    expect(label()).toMatch(/^比目标[多少]$/);
  });

  it('can play the day again, and ends where it was', () => {
    const e = engineFor(dayOf(TODAY));
    e.update(dayOf(TODAY), false);
    run(e, 3);
    const was = { kcal: figure(), shown: shown() };
    e.replay();
    run(e, 0.1);
    expect(shown()).toBeLessThan(was.shown);
    run(e, 6);
    expect({ kcal: figure(), shown: shown() }).toEqual(was);
  });

  it('shows something else than the day while an egg is being made, then empties for the first day', () => {
    const making = (level: number, kcal: number | null) => dayOf(TODAY, { date: 'making', when: 'ahead', model: { date: '', meals: [], fasts: [], water: [], exercise: [], weighInMinutes: null }, end: 1440, kcal: level, protein: 0, targetKcal: 1, targetProtein: 1, say: { zh: '每天吃', en: 'Eat', kcal } });
    const e = engineFor(dayOf(TODAY));
    e.update(making(0.2, null), false);
    run(e, 3);
    expect(at('[data-figure]').textContent).toBe('?');
    e.update(making(1, 1380), false);
    run(e, 6);
    expect(label()).toBe('每天吃');
    expect(figure()).toBe(1380);
    expect(e.sim.level).toBeCloseTo(1, 2);
    e.update(dayOf(TODAY, { model: making(0, 0).model, kcal: 0, protein: 0 }), true);
    run(e, 6);
    expect(label()).toBe('还能吃');
    expect(e.sim.level).toBeCloseTo(0, 2);
  });

  it('keeps still for people who ask for that', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const day = dayOf(TODAY);
    const e = engineFor(day);
    e.update(day, true);
    expect(shown()).toBe(day.model.meals.length);
    expect(figure()).toBe(1600 - day.kcal);
    expect(e.step(1 / 60)).toBe(false);
  });
});
