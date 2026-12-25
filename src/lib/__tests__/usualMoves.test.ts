import { describe, expect, it } from 'vitest';
import type { ExerciseLogEntry } from '@/types/health';
import { usualMoves } from '../usualMoves';

const TODAY = '2026-12-24';
let n = 0;
const did = (date: string, name: string, durationMin: number, lifts?: ExerciseLogEntry['lifts']): ExerciseLogEntry => ({
  id: `e${n++}`, date, name, category: 'cardio', durationMin, met: 4.3, caloriesBurned: 100, timestamp: 0, lifts,
});

describe('exercise that takes one tap', () => {
  it('is what they do most, for as long as they did last time', () => {
    const list = usualMoves([did('2026-12-20', '蛙泳', 45), did('2026-12-10', '快走', 30), did('2026-12-22', '快走', 40)], TODAY);
    expect(list.slice(0, 2).map((m) => [m.name, m.minutes])).toEqual([['快走', 40], ['蛙泳', 45]]);
  });
  it('fills up with the common ones, never the same one twice', () => {
    const list = usualMoves([did('2026-12-20', '快走', 25)], TODAY);
    expect(list).toHaveLength(4);
    expect(new Set(list.map((m) => m.name)).size).toBe(4);
    expect(list[0]).toMatchObject({ name: '快走', minutes: 25 });
  });
  it('leaves out what was done long ago, or is on record today', () => {
    const list = usualMoves([did('2026-06-01', '普拉提', 60), did(TODAY, '快走', 30), did('2026-12-23', '快走', 30)], TODAY);
    expect(list.map((m) => m.name)).not.toContain('普拉提');
    expect(list.map((m) => m.name)).not.toContain('快走');
  });
});
