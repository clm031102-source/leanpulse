import { describe, expect, it } from 'vitest';
import { readLaunch } from '@/lib/launch';
import { computeWeeklyCaloriePool } from '@/lib/nutrition';
import { createDefaultProfile } from '@/data/demoSeed';
import type { FoodLogEntry } from '@/types/health';

describe('opening the app at a task', () => {
  it('reads what the home-screen shortcuts ask for', () => {
    expect(readLaunch('?log')).toEqual({ kind: 'log', text: '' });
    expect(readLaunch('?weigh')).toEqual({ kind: 'weigh' });
    expect(readLaunch('?tab=ai')).toEqual({ kind: 'tab', tab: 'ai' });
  });
  it('takes shared or dictated text, up to a sensible length', () => {
    expect(readLaunch(`?log=${encodeURIComponent('两个鸡蛋 一杯豆浆')}`)).toEqual({ kind: 'log', text: '两个鸡蛋 一杯豆浆' });
    const long = readLaunch(`?log=${'a'.repeat(5000)}`);
    expect(long?.kind === 'log' && long.text.length).toBe(500);
  });
  it('ignores anything else', () => {
    expect(readLaunch('')).toBeNull();
    expect(readLaunch('?tab=settings&x=1')).toBeNull();
    expect(readLaunch('?utm_source=x')).toBeNull();
  });
});

describe('the week note on the first days', () => {
  const profile = createDefaultProfile('2026-12-24');
  const pool = (logs: FoodLogEntry[]) => computeWeeklyCaloriePool(profile, 76, logs, [], '2026-12-24', '2026-12-24');
  const ate = (date: string, calories: number) => ({ date, calories }) as FoodLogEntry;

  it('does not praise a week nobody logged', () => {
    const p = pool([]);
    expect(p.messageZh).not.toMatch(/很稳/);
    expect(p.messageZh).toMatch(/记/);
    expect(p.loggedDays).toBe(0);
  });
  it('does not count days before the first entry as forgotten', () => {
    // 2026-12-24 is a Thursday: Monday to Wednesday came before this person started
    expect(pool([ate('2026-12-24', 800)]).messageZh).not.toMatch(/没记/);
    expect(pool([ate('2026-12-21', 1900), ate('2026-12-23', 1900)]).messageZh).toMatch(/有 1 天没记/);
  });
});
