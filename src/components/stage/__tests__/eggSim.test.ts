import { describe, expect, it } from 'vitest';
import { EggSim } from '../eggSim';

const run = (sim: EggSim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 60; i++) {
    sim.step(1 / 60);
    each?.();
  }
};

describe('the liquid in the yolk', () => {
  it('rises to what has been eaten and comes to rest there', () => {
    const sim = new EggSim(0.2);
    sim.to(0.7);
    expect(sim.busy).toBe(true);
    run(sim, 6);
    expect(sim.level).toBeCloseTo(0.7, 3);
    expect(sim.busy).toBe(false);
  });

  it('starts at rest', () => {
    const sim = new EggSim(0.5);
    expect(sim.busy).toBe(false);
    expect(sim.level).toBe(0.5);
  });

  it('is pushed down where something lands, throws drops up, and calms down again', () => {
    const sim = new EggSim(0.5);
    sim.hit(0, 1);
    sim.step(1 / 60);
    sim.step(1 / 60);
    const middle = sim.h[24];
    expect(middle).toBeGreaterThan(1);
    expect(sim.drops.length).toBeGreaterThan(2);
    let highest = 0;
    run(sim, 0.4, () => { highest = Math.min(highest, sim.h[24]); });
    expect(highest).toBeLessThan(-1);
    run(sim, 8);
    expect(sim.busy).toBe(false);
    expect(sim.drops).toHaveLength(0);
    expect(Math.max(...sim.h.map(Math.abs))).toBeLessThan(0.05);
  });

  it('neither gains nor loses liquid in a splash', () => {
    const sim = new EggSim(0.5);
    sim.hit(0.4, 1);
    run(sim, 1, () => expect(Math.abs(sim.h.reduce((s, v) => s + v, 0) / sim.h.length)).toBeLessThan(1e-3));
  });

  it('moves the white most on the side that was hit', () => {
    const sim = new EggSim(0.5);
    sim.hit(0, 1, [1, 0]);
    run(sim, 0.05);
    const out = (a: number) => sim.modes.reduce((s, m, i) => s + m.x * Math.cos((i + 1) * a) + m.y * Math.sin((i + 1) * a), 0);
    expect(Math.abs(out(0))).toBeGreaterThan(Math.abs(out(Math.PI / 2)));
  });

  it('survives whatever is thrown at it', () => {
    const sim = new EggSim(0.9);
    for (let i = 0; i < 200; i++) {
      sim.hit(Math.sin(i), 2, [Math.cos(i), Math.sin(i)]);
      sim.tip(Math.sin(i * 3) * 4);
      sim.step(i % 7 ? 1 / 60 : 3);
    }
    expect([...sim.h, sim.level, sim.tilt, sim.squash].every(Number.isFinite)).toBe(true);
    expect(sim.drops.length).toBeLessThanOrEqual(10);
    expect(Math.max(...sim.h.map(Math.abs))).toBeLessThan(90);
    run(sim, 20);
    expect(sim.busy).toBe(false);
  });

  it('can be put in place at once, for people who want no motion', () => {
    const sim = new EggSim(0.1);
    sim.hit(0, 1);
    sim.settle(0.8);
    expect(sim.level).toBe(0.8);
    expect(sim.busy).toBe(false);
  });

  it('tells where the surface is, never outside the yolk', () => {
    const at = (v: number) => new EggSim(v).surface;
    expect(at(0)).toBe(112);
    expect(at(1)).toBe(-112);
    expect(at(1.6)).toBe(-112);
    expect(at(0.5)).toBe(0);
  });
});
