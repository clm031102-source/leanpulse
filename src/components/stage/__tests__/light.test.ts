import { describe, expect, it } from 'vitest';
import { lightAt, mixHex } from '../light';

describe('the light comes from where the sun is on the dial', () => {
  it('rises on the left, stands over noon and sets on the right', () => {
    const [six, noon, six_pm, midnight] = [360, 720, 1080, 0].map(lightAt);
    expect([six.x, six.y].map((v) => Math.round(v) + 0)).toEqual([-1, 0]);
    expect([noon.x, noon.y].map((v) => Math.round(v) + 0)).toEqual([0, -1]);
    expect([six_pm.x, six_pm.y].map((v) => Math.round(v) + 0)).toEqual([1, 0]);
    expect([midnight.x, midnight.y].map((v) => Math.round(v) + 0)).toEqual([0, 1]);
  });

  it('throws the shortest shadow at noon', () => {
    const at = (h: number) => lightAt(h * 60).reach;
    expect(at(12)).toBeLessThan(at(9));
    expect(at(9)).toBeLessThan(at(7));
    expect(at(12)).toBeLessThan(at(15));
    expect(at(12)).toBeGreaterThan(5);
  });

  it('is the sun by day and the moon by night', () => {
    expect([2, 5, 21, 23].map((h) => lightAt(h * 60).night)).toEqual([true, true, true, true]);
    expect([7, 12, 17].map((h) => lightAt(h * 60).night)).toEqual([false, false, false]);
  });

  it('changes colour without a jump, midnight included', () => {
    const far = (a: number[], b: number[]) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
    for (let m = 0; m < 1440; m += 5) expect(far(lightAt(m).tint, lightAt((m + 5) % 1440).tint)).toBeLessThan(0.05);
    expect(lightAt(1440)).toEqual(lightAt(0));
  });

  it('mixes two colours', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toEqual([0, 0, 0]);
    expect(mixHex('#000000', '#ffffff', 1)).toEqual([1, 1, 1]);
    expect(mixHex('#ff0000', '#0000ff', 0.5)).toEqual([0.5, 0, 0.5]);
  });
});
