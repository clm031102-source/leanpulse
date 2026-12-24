import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { liftLabel } from '@/lib/lifts';
import { parseQuickLog, type QuickItem } from '@/lib/quickLog';
import { HELD_OUT, SENTENCES, type Case, type Want } from './fixtures/sentences';

const TODAY = '2026-12-22';
const context = { catalog: BUILTIN_FOODS, date: TODAY, nowMinutes: 750, weightUnit: 'kg' as const, lastWeightKg: 75.5 };

/** Right thing with a sensible number, right thing with a wrong number, or something else */
function fits(want: Want, item: QuickItem): 'ok' | 'wrong' | 'no' {
  const within = (n: number, lo: number, hi = lo) => (n >= lo - 0.06 && n <= hi + 0.06 ? 'ok' : 'wrong');
  switch (want[0]) {
    case 'food':
      return item.kind === 'food' && want[1].test(`${item.food.name} ${item.food.enName ?? ''}`) ? within(item.macros.calories, want[2], want[3]) : 'no';
    case 'water': return item.kind === 'water' ? within(item.ml, want[1]) : 'no';
    case 'weight': return item.kind === 'weight' ? within(item.kg, want[1]) : 'no';
    case 'steps': return item.kind === 'steps' ? within(item.steps, want[1]) : 'no';
    case 'sleep': return item.kind === 'sleep' ? within(item.hours, want[1]) : 'no';
    case 'measure': return item.kind === 'measure' ? within(item.cm, want[1]) : 'no';
    case 'exercise': return item.kind === 'exercise' && want[1].test(item.preset.name) ? within(item.minutes, want[2], want[3]) : 'no';
    case 'lift':
      return item.kind === 'lift' && want[1].test(liftLabel(item.lift, 'zh'))
        ? item.lift.sets.map((s) => `${Number(s.kg.toFixed(1))}x${s.reps}`).join(' ') === want[2] ? 'ok' : 'wrong'
        : 'no';
  }
}

function judge([text, wants, extra]: Case): 'right' | 'wrong' | 'missed' {
  const left = parseQuickLog(text, context);
  let verdict: 'right' | 'wrong' | 'missed' = 'right';
  const take = (want: Want, as: 'ok' | 'wrong') => {
    const at = left.findIndex((i) => fits(want, i) === as);
    return at < 0 ? undefined : left.splice(at, 1)[0];
  };
  for (const want of wants) {
    const hit = take(want, 'ok');
    if (!hit) {
      if (take(want, 'wrong')) verdict = 'wrong';
      else if (verdict === 'right') verdict = 'missed';
      continue;
    }
    if (extra?.meal && 'mealType' in hit && hit.mealType !== extra.meal) verdict = 'wrong';
    if (extra?.date !== undefined && (Date.parse(hit.date) - Date.parse(TODAY)) / 86_400_000 !== extra.date) verdict = 'wrong';
  }
  if (left.some((i) => i.kind !== 'unknown')) return 'wrong';
  return left.length && verdict === 'right' ? 'missed' : verdict;
}

describe('everyday sentences', () => {
  it.each(SENTENCES.map((c) => [c[0], c] as const))('%s', (_, c) => {
    expect(judge(c)).toBe('right');
  });

  // Written before the parser was changed and never tuned against, so this is what a new
  // person can expect. Version 3.0 got 20 of these 95 right and 10 wrong.
  it('understands most sentences it has never seen, and rarely logs a wrong number', () => {
    const results = HELD_OUT.map(judge);
    expect(results.filter((r) => r === 'right').length).toBeGreaterThanOrEqual(85);
    expect(results.filter((r) => r === 'wrong').length).toBeLessThanOrEqual(2);
  });
});
