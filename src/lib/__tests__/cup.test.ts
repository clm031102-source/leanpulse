import { describe, expect, it } from 'vitest';
import { usualCup } from '../cup';

const TODAY = '2026-12-24';
const sip = (date: string, amountMl: number) => ({ id: `${date}-${amountMl}-${Math.random()}`, date, amountMl, timestamp: 0 });

describe('one glass is the glass they use', () => {
  it('is 250 ml until the log says otherwise', () => {
    expect(usualCup([], TODAY)).toBe(250);
    expect(usualCup([sip('2026-12-23', 400), sip('2026-12-23', 400)], TODAY)).toBe(250);
  });
  it('is the amount they log most', () => {
    expect(usualCup([350, 350, 500, 350, 200].map((ml, i) => sip(`2026-12-2${i}`, ml)), TODAY)).toBe(350);
  });
  it('forgets glasses from long ago, and leaves out bottles and sips', () => {
    expect(usualCup([350, 350, 350].map((ml) => sip('2026-10-01', ml)), TODAY)).toBe(250);
    expect(usualCup([1500, 1500, 1500, 30, 30, 30, 30].map((ml) => sip('2026-12-20', ml)), TODAY)).toBe(250);
  });
});
