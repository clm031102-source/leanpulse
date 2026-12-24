import { describe, expect, it } from 'vitest';
import { LIFTS } from '@/data/lifts';
import {
  bestOneRepMax, findLift, lastSets, mergeLifts, oneRepMax, setsText, strengthReport, trainingLine, workoutMinutes,
} from '@/lib/lifts';
import { readLifts } from '@/lib/readLifts';
import type { ExerciseLogEntry, LiftEntry, WeightLogEntry } from '@/types/health';

const show = (text: string, unit: 'kg' | 'lbs' = 'kg') =>
  readLifts(text, unit).lifts.map((l) => `${l.id} ${l.sets.map((s) => `${Math.round(s.kg * 10) / 10}x${s.reps}`).join(' ')}`);

describe('numbers that belong to something else', () => {
  const read = (text: string) => {
    const { lifts, rest } = readLifts(text, 'kg');
    return [lifts.map((l) => `${l.id} ${l.sets.map((x) => `${x.kg}x${x.reps}`).join(' ')}`), rest.replace(/^[\s,，]+|[\s,，]+$/g, '')];
  };

  it.each([
    ['30 push-ups, 20 squats', ['push-up 0x30', 'squat 0x20'], ''],
    ['30 push-ups 20 squats 10 burpees', ['push-up 0x30', 'squat 0x20', 'burpee 0x10'], ''],
    ['俯卧撑30个，20个波比跳', ['push-up 0x30', 'burpee 0x20'], ''],
    ['卧推60kg 5x5，20kg哑铃飞鸟 3x12', ['bench-press 60x5 60x5 60x5 60x5 60x5', 'chest-fly 20x12 20x12 20x12'], ''],
    ['卧推60kg 8个 深蹲80kg 5个', ['bench-press 60x8', 'squat 80x5'], ''],
    ['卧推60kg 8个，6个 深蹲80kg 5个', ['bench-press 60x8 60x6', 'squat 80x5'], ''],
  ])('%s', (text, lifts, rest) => {
    expect(read(text)).toEqual([lifts, rest]);
  });

  it.each([
    ['深蹲100个，2个鸡蛋', ['squat 0x100'], '2个鸡蛋'],
    ['卧推60kg 8个，3个包子', ['bench-press 60x8'], '3个包子'],
    ['卧推60kg 5x5 2斤苹果', ['bench-press 60x5 60x5 60x5 60x5 60x5'], '2斤苹果'],
    ['平板支撑3分钟，20分钟跑步', ['plank 0x180'], '20分钟跑步'],
    ['引体向上10个 一个香蕉', ['pull-up 0x10'], '一个香蕉'],
  ])('leaves the food and the run in "%s"', (text, lifts, rest) => {
    expect(read(text)).toEqual([lifts, rest]);
  });

  it.each([
    ['卧推60kg 8个很轻松', ['bench-press 60x8']],
    ['卧推60kg，8个一组，做了3组', ['bench-press 60x8 60x8 60x8']],
    ['卧推60kg热身，80kg 5个', ['bench-press 80x5']],
    ['引体向上做了三组，8个，6个，5个', ['pull-up 0x8 0x6 0x5']],
    ['squatted 100kg for 3 sets of 5', ['squat 100x5 100x5 100x5']],
    ['benched 60kg 3x8', ['bench-press 60x8 60x8 60x8']],
  ])('still reads "%s"', (text, lifts) => {
    expect(read(text)[0]).toEqual(lifts);
  });
});

describe('reading sets from a sentence', () => {
  it.each([
    ['卧推60kg 5组8个', 'bench-press 60x8 60x8 60x8 60x8 60x8'],
    ['卧推 60公斤 8个 5组', 'bench-press 60x8 60x8 60x8 60x8 60x8'],
    ['卧推60kg 五组 每组八次', 'bench-press 60x8 60x8 60x8 60x8 60x8'],
    ['深蹲100kg 5x5', 'squat 100x5 100x5 100x5 100x5 100x5'],
    ['深蹲 5x5 100kg', 'squat 100x5 100x5 100x5 100x5 100x5'],
    ['卧推 60x8 60x8 55x10', 'bench-press 60x8 60x8 55x10'],
    ['硬拉120kg*5*3', 'deadlift 120x5 120x5 120x5'],
    ['卧推60kg 10 8 8 6', 'bench-press 60x10 60x8 60x8 60x6'],
    ['卧推60kg 10/8/6', 'bench-press 60x10 60x8 60x6'],
    ['卧推 40kg 10个 50kg 8个 60kg 6个', 'bench-press 40x10 50x8 60x6'],
    ['引体向上 4组10个', 'pull-up 0x10 0x10 0x10 0x10'],
    ['引体向上 10 8 6', 'pull-up 0x10 0x8 0x6'],
    ['俯卧撑50个', 'push-up 0x50'],
    ['负重引体向上10kg 3x5', 'pull-up 10x5 10x5 10x5'],
    ['卧推60kg 8个', 'bench-press 60x8'],
    ['哑铃卧推 25kg 12个 4组', 'db-bench-press 25x12 25x12 25x12 25x12'],
    ['深蹲一百公斤五组五个', 'squat 100x5 100x5 100x5 100x5 100x5'],
  ])('%s', (text, want) => expect(show(text)).toEqual([want]));

  it('reads English gym notation', () => {
    expect(show('bench press 135lbs 3x8')).toEqual(['bench-press 61.2x8 61.2x8 61.2x8']);
    expect(show('squat 225x5x3', 'lbs')).toEqual(['squat 102.1x5 102.1x5 102.1x5']);
    expect(show('3 sets of 8 bench at 60kg')).toEqual(['bench-press 60x8 60x8 60x8']);
  });

  it('separates several lifts in one go', () => {
    expect(show('卧推60kg 5x8 上斜哑铃卧推20kg 4x10 引体向上3组8个')).toEqual([
      'bench-press 60x8 60x8 60x8 60x8 60x8', 'incline-db-press 20x10 20x10 20x10 20x10', 'pull-up 0x8 0x8 0x8',
    ]);
  });

  it('keeps a lift it has no name for when the sets are clear', () => {
    expect(readLifts('蝴蝶机后束 30kg 4组12个', 'kg').lifts).toMatchObject([{ id: 'own:蝴蝶机后束', name: '蝴蝶机后束', sets: [{ kg: 30, reps: 12 }, {}, {}, {}] }]);
  });

  it('does not see sets in food or in a plain session', () => {
    for (const s of ['牛奶250ml', '鸡蛋2个', '练胸一小时', '卧推', '牛排200g 2块', '鸡胸肉 60g x 3', '两组照片']) expect(show(s), s).toEqual([]);
  });

  it('notes what was left out, so last time can fill it in', () => {
    const gaps = (s: string) => [...readLifts(s, 'kg').missing.values()][0];
    expect(gaps('卧推两组')).toEqual({ kg: true, reps: true });
    expect(gaps('卧推60kg 5组')).toEqual({ reps: true });
    expect(gaps('卧推 5x8')).toEqual({ kg: true });
    expect(gaps('引体向上 3组8个')).toEqual({});
  });

  it('leaves the rest of the sentence for others to read', () => {
    expect(readLifts('练胸一小时 卧推60kg 5x8 喝了蛋白粉', 'kg').rest.replace(/\s+/g, ' ').trim()).toBe('练胸一小时 喝了蛋白粉');
  });
});

describe('lift names', () => {
  it('finds a lift by any of its names, longest first', () => {
    expect(findLift('上斜哑铃卧推')?.id).toBe('incline-db-press');
    expect(findLift('RDL')?.id).toBe('romanian-deadlift');
    expect(findLift('bench')?.id).toBe('bench-press');
  });
  it('gives every name to one lift only', () => {
    const names = LIFTS.flatMap((l) => [l.zh, l.en, ...l.aka].map((n) => n.toLowerCase()));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });
});

describe('sets', () => {
  it('writes equal sets short and mixed ones in full', () => {
    const at = (kg: number, reps: number) => ({ kg, reps });
    expect(setsText([at(60, 8), at(60, 8), at(60, 8)], 'kg', 'zh')).toBe('60 公斤 8 次，3 组');
    expect(setsText([at(60, 8), at(60, 8), at(55, 10)], 'kg', 'zh')).toBe('60×8 60×8 55×10');
    expect(setsText([at(0, 10), at(0, 8)], 'kg', 'zh')).toBe('10、8 次');
    expect(setsText([at(61.23, 8)], 'lbs', 'en')).toBe('135 lb × 8, 1 set');
  });

  it('estimates one-rep max, and does not trust long sets', () => {
    expect(oneRepMax({ kg: 100, reps: 1 })).toBe(100);
    expect(Math.round(oneRepMax({ kg: 60, reps: 8 })!)).toBe(76);
    expect(oneRepMax({ kg: 30, reps: 25 })).toBeNull();
  });

  it('counts body weight for pull-ups', () => {
    const pull: LiftEntry = { id: 'pull-up', sets: [{ kg: 0, reps: 8 }] };
    expect(Math.round(bestOneRepMax(pull, 75)!)).toBe(95);
    expect(bestOneRepMax({ id: 'crunch', sets: [{ kg: 0, reps: 10 }] }, 75)).toBeNull();
  });
});

const session = (date: string, lifts: LiftEntry[], over: Partial<ExerciseLogEntry> = {}): ExerciseLogEntry => ({
  id: `ex-${date}`, date, name: '器械抗阻 / 力量训练', category: 'strength', durationMin: 45, met: 5, caloriesBurned: 240, timestamp: Date.parse(date), lifts, ...over,
});
const sets = (kg: number, reps: number, n = 3) => Array.from({ length: n }, () => ({ kg, reps }));

describe('sets and reps said in the usual English order', () => {
  it.each([
    ['squat 2 sets of 5', 'squat 0x5 0x5'],
    ['squat 3 sets of 10 reps', 'squat 0x10 0x10 0x10'],
    ['bench 3 sets of 8 at 60kg', 'bench-press 60x8 60x8 60x8'],
    ['bench press 60kg 3 sets of 8', 'bench-press 60x8 60x8 60x8'],
    ['bench 60 kg, three sets of ten', 'bench-press 60x10 60x10 60x10'],
    ['pull ups 4 sets of 10', 'pull-up 0x10 0x10 0x10 0x10'],
    ['leg press 200kg 4 sets of 12', 'leg-press 200x12 200x12 200x12 200x12'],
    ['overhead press 40kg 3 sets of 8-10', 'overhead-press 40x9 40x9 40x9'],
    ['squat 80kg 3 sets x 5', 'squat 80x5 80x5 80x5'],
    ['deadlift 120kg 5 sets 5', 'deadlift 120x5 120x5 120x5 120x5 120x5'],
  ])('%s', (text, want) => expect(show(text)).toEqual([want]));

  it.each([
    ['卧推60kg 3组10', 'bench-press 60x10 60x10 60x10'],
    ['卧推60kg 3组x10', 'bench-press 60x10 60x10 60x10'],
    ['卧推60kg 3组 10 8 6', 'bench-press 60x10 60x8 60x6'],
    ['卧推60kg 3组8-12', 'bench-press 60x10 60x10 60x10'],
    ['卧推 3组 60', 'bench-press 60x8 60x8 60x8'],
  ])('%s', (text, want) => expect(show(text)).toEqual([want]));

  it('leaves the weight to last time instead of taking the reps for it', () => {
    expect(readLifts('squat 2 sets of 5', 'kg').missing.get('squat')).toEqual({ kg: true });
    expect(readLifts('squat 2 sets of 5, a banana', 'kg').rest.replace(/[\s,]+/g, ' ').trim()).toBe('a banana');
    expect(readLifts('overhead press 40kg 3 sets of 8-10, a banana', 'kg').rest.replace(/[\s,]+/g, ' ').trim()).toBe('a banana');
  });
});

describe('a session', () => {
  it('adds sets to a lift already done that day instead of listing it twice', () => {
    const merged = mergeLifts([{ id: 'squat', sets: sets(80, 5, 2) }], [{ id: 'squat', sets: sets(90, 3, 1) }, { id: 'bench-press', sets: sets(60, 8) }]);
    expect(merged.map((l) => [l.id, l.sets.length])).toEqual([['squat', 3], ['bench-press', 3]]);
  });

  it('takes about three minutes a set when nobody timed it', () => {
    expect(workoutMinutes([{ id: 'squat', sets: sets(80, 5, 5) }, { id: 'bench-press', sets: sets(60, 8, 4) }])).toBe(27);
    expect(workoutMinutes([{ id: 'push-up', sets: sets(0, 20, 1) }])).toBe(5);
  });

  it('remembers what was done last time, not today', () => {
    const logs = [session('2026-12-20', [{ id: 'squat', sets: sets(80, 5) }]), session('2026-12-24', [{ id: 'squat', sets: sets(85, 5) }])];
    expect(lastSets(logs, 'squat', '2026-12-24')).toMatchObject({ date: '2026-12-20', sets: sets(80, 5) });
    expect(lastSets(logs, 'deadlift', '2026-12-24')).toBeNull();
  });
});

describe('did strength hold', () => {
  const weights = (from: number, to: number): WeightLogEntry[] =>
    Array.from({ length: 9 }, (_, i) => ({ id: `w${i}`, date: `2026-1${i < 4 ? 1 : 2}-${String(i < 4 ? 2 + i * 7 : (i - 4) * 5 + 1).padStart(2, '0')}`, weightKg: from + ((to - from) * i) / 8, createdAt: i, mood: 'calm' }) as WeightLogEntry);
  const dates = ['2026-11-02', '2026-11-06', '2026-11-20', '2026-12-04', '2026-12-18', '2026-12-22'];
  const run = (kg: number[], w = weights(80, 76)) =>
    strengthReport(dates.map((d, i) => session(d, [{ id: 'bench-press', sets: sets(kg[i], 5) }])), w, '2026-12-24');

  it('says it held when weight fell and the bar did not', () => {
    const r = run([80, 80, 80, 80, 80, 80]);
    expect(r.verdict).toBe('held');
    expect(r.lifts[0]).toMatchObject({ id: 'bench-press', changePct: 0 });
    expect(r.weightChangeKg).toBeLessThan(-1);
  });
  it('says it rose, or fell', () => {
    expect(run([70, 70, 74, 78, 80, 82]).verdict).toBe('up');
    expect(run([80, 80, 78, 74, 70, 68]).verdict).toBe('down');
  });
  it('does not call one bad day a loss', () => {
    expect(run([80, 80, 80, 80, 80, 70]).verdict).toBe('held');
  });
  it('waits until there is something to compare', () => {
    expect(strengthReport([session('2026-12-20', [{ id: 'squat', sets: sets(80, 5) }])], weights(80, 76), '2026-12-24').verdict).toBe('early');
    expect(strengthReport([], [], '2026-12-24').lifts).toEqual([]);
  });
  it('counts pull-ups at the body weight of the day', () => {
    // Same reps at 4 kg lighter is a little less strength, not the same
    const r = strengthReport(dates.map((d) => session(d, [{ id: 'pull-up', sets: [{ kg: 0, reps: 8 }] }])), weights(80, 76), '2026-12-24');
    expect(r.lifts[0].changePct).toBeLessThan(-2);
    expect(r.verdict).toBe('held');
  });
});

describe('what the coach is told about training', () => {
  const day = (date: string, kg: number) => session(date, [{ id: 'bench-press', sets: sets(kg, 5) }]);
  it('names the last session, and the trend once there is one', () => {
    expect(trainingLine([day('2026-12-20', 60)], [], '2026-12-24')).toBe('最近一次 2026-12-20：卧推 60 公斤 5 次，3 组');
    const logs = ['2026-11-02', '2026-11-06', '2026-12-18', '2026-12-22'].map((d, i) => day(d, i < 2 ? 60 : 66));
    expect(trainingLine(logs, [], '2026-12-24')).toMatch(/^最近一次 2026-12-22：卧推.*近 8 周主要动作力量变化 \+10%$/);
  });
  it('says nothing about old or later sessions, or workouts without sets', () => {
    expect(trainingLine([day('2026-12-01', 60)], [], '2026-12-24')).toBeUndefined();
    expect(trainingLine([day('2026-12-24', 60)], [], '2026-12-20')).toBeUndefined();
    expect(trainingLine([session('2026-12-20', [])], [], '2026-12-24')).toBeUndefined();
  });
});

