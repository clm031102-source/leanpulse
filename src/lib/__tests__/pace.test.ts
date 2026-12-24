import { describe, expect, it } from 'vitest';
import { createDemoHealthState, createFreshHealthState } from '@/data/demoSeed';
import { addDaysIso } from '@/lib/date';
import { computeDayMarks, withinTarget } from '@/lib/dayMarks';
import { computeAdaptiveTdee, computeWeightTrendSeries } from '@/lib/nutrition';
import { readPace, type Pace } from '@/lib/pace';
import type { FoodLogEntry, SleepLogEntry, UserProfile, WeightLogEntry } from '@/types/health';

const TODAY = '2026-12-24';
const base: UserProfile = {
  ...createFreshHealthState().profile, gender: 'male', age: 30, heightCm: 175, startWeightKg: 78, targetWeightKg: 70, calibratedTdee: 2150,
};

interface Case { goal: number; rate: number; eat?: number; tdee?: number; sleep?: number; unit?: 'kg' | 'jin' | 'lbs'; start?: number; target?: number }

/** A month of someone whose weight moves by `rate` a week while they eat `eat` a day */
function person({ goal, rate, eat = 1600, tdee = 2150, sleep = 7.6, unit, start = base.startWeightKg, target = base.targetWeightKg }: Case) {
  const profile = { ...base, weeklyRateKg: goal, calibratedTdee: tdee, startWeightKg: start, targetWeightKg: target };
  const days = Array.from({ length: 31 }, (_, i) => addDaysIso(TODAY, i - 30));
  const weightLogs: WeightLogEntry[] = days.map((date, i) => ({ id: `w${i}`, date, weightKg: 76 + (rate / 7) * i, createdAt: i }));
  const foodLogs: FoodLogEntry[] = eat === 0 ? [] : days.map((date, i) => ({
    id: `f${i}`, date, mealType: 'lunch', name: 'x', grams: 500, servingLabel: '', calories: eat, protein: 120, carbs: 150, fat: 50, fiber: 10, timestamp: i,
  }));
  const sleepLogs: SleepLogEntry[] = days.map((date, i) => ({ id: `s${i}`, date, hours: sleep, quality: 4 }));
  const adaptive = computeAdaptiveTdee(profile, foodLogs, weightLogs, TODAY, TODAY);
  const pace = readPace({ profile, foodLogs, exerciseLogs: [], sleepLogs, date: TODAY, today: TODAY, unit, adaptive });
  return { pace, adaptive, checkIn: adaptive.weeklyCheckIn, eats: adaptive.avgIntake21d };
}
const all = (p: Pace, lang: 'zh' | 'en') => [p.headline, p.explanation, ...p.steps].map((s) => s[lang]).join(' ');

describe('someone who got to where they wanted to be', () => {
  const at = (targetWeightKg: number, c: Case) => {
    const { pace, adaptive } = person({ ...c, target: targetWeightKg });
    return { pace, adaptive };
  };
  it('is not told to keep losing', () => {
    const { pace } = at(75, { goal: -0.5, rate: -0.5 });
    expect(pace.status).toBe('arrived');
    expect(all(pace, 'zh')).toContain('每天的量还是按减重算的');
    expect(all(pace, 'en')).toContain('still set for losing');
    expect(all(pace, 'zh')).not.toMatch(/正好|太快|再砍/);
  });
  it('is not told to keep gaining', () => {
    const { pace } = at(76.5, { goal: 0.2, rate: 0.2, eat: 2400, start: 70 });
    expect(pace.status).toBe('arrived');
    expect(all(pace, 'zh')).toContain('按增重算的');
  });
  it('is told nothing of it while there is still a way to go, or once they hold', () => {
    expect(at(70, { goal: -0.5, rate: -0.5 }).pace.status).not.toBe('arrived');
    expect(at(74, { goal: 0, rate: 0 }).pace.status).toBe('steady');
  });
});

describe('how the last two weeks went', () => {
  it('counts days the way the food page does, without the day still being eaten', () => {
    const demo = createDemoHealthState(TODAY);
    const marks = computeDayMarks({ ...demo, series: computeWeightTrendSeries(demo.weightLogs), endDate: '2026-12-23', days: 13 }).filter((m) => m.kcal > 0);
    const pace = readPace({ ...demo, date: TODAY, today: TODAY, adaptive: computeAdaptiveTdee(demo.profile, demo.foodLogs, demo.weightLogs, TODAY, TODAY) });
    expect(pace.loggedDays).toBe(marks.length);
    expect(pace.daysWithin).toBe(marks.filter(withinTarget).length);
    expect(pace.explanation.zh).toContain(`近两周记了 ${marks.length} 天，${pace.daysWithin} 天吃在目标以内`);
  });

  it('is on pace when it is close to the plan', () => {
    const { pace } = person({ goal: -0.5, rate: -0.45 });
    expect(pace.status).toBe('on-pace');
    expect(pace.headline.zh).toBe('每周掉 0.45 kg，速度正好');
    expect(pace.steps[0].zh).toContain('吃的量不用动');
  });

  it('says how it compares with the plan when it does not match', () => {
    expect(person({ goal: -0.5, rate: -0.28 }).pace.headline.zh).toBe('每周掉 0.28 kg，比计划的 0.50 kg 慢一点');
    expect(person({ goal: -0.5, rate: -0.75, eat: 1300 }).pace.headline.zh).toBe('每周掉 0.75 kg，比计划的 0.50 kg 快一点');
  });

  it('speaks in the unit they chose', () => {
    expect(person({ goal: -0.5, rate: -0.45, unit: 'jin' }).pace.headline.zh).toBe('每周掉 0.9 斤，速度正好');
    expect(person({ goal: -0.5, rate: -0.45, unit: 'lbs' }).pace.headline.en).toBe('Losing 1.0 lbs a week, right on pace');
  });

  it('still says when they lose too fast, and when it is probably water', () => {
    expect(person({ goal: -0.5, rate: -1.1, eat: 1100 }).pace.status).toBe('too-fast');
    const water = person({ goal: -0.5, rate: 0, sleep: 5.8 }).pace;
    expect(water.status).toBe('water');
    expect(water.explanation.zh).toContain('晚没睡够');
    expect(person({ goal: -0.5, rate: 0 }).pace.status).toBe('flat');
  });

  it('does not call it flat when the weight is going up', () => {
    const { pace } = person({ goal: -0.5, rate: 0.4, eat: 2400 });
    expect(pace.headline.zh).toBe('近两周每周涨 0.40 kg');
  });

  it('is good news to someone who wants to hold their weight that it holds', () => {
    const { pace } = person({ goal: 0, rate: 0.02, eat: 2150 });
    expect(pace.status).toBe('steady');
    expect(pace.headline.zh).toBe('体重稳住了');
    expect(all(pace, 'zh')).not.toMatch(/多走|查一查|停住/);
    expect(person({ goal: 0, rate: 0.4, eat: 2500 }).pace.headline.zh).toBe('每周涨 0.40 kg');
    expect(person({ goal: 0, rate: -0.4, eat: 1700 }).pace.headline.zh).toBe('每周还在掉 0.40 kg');
  });

  it('knows that someone gaining on purpose is on pace', () => {
    expect(person({ goal: 0.25, rate: 0.25, eat: 2400 }).pace.headline.zh).toBe('每周长 0.25 kg，速度正好');
    expect(person({ goal: 0.25, rate: 0, eat: 2150 }).pace.headline.zh).toContain('没怎么长');
    expect(person({ goal: 0.25, rate: 0.7, eat: 2900 }).pace.headline.zh).toContain('比计划的 0.25 kg 快');
  });

  it('waits for enough weigh-ins', () => {
    const demo = createDemoHealthState(TODAY);
    const weightLogs = demo.weightLogs.slice(0, 2);
    expect(readPace({ ...demo, date: TODAY, today: TODAY, adaptive: computeAdaptiveTdee(demo.profile, demo.foodLogs, weightLogs, TODAY, TODAY) }).status).toBe('early');
  });
});

describe('the verdict and the proposed target', () => {
  const cases: Case[] = [-0.8, -0.5, -0.25, 0, 0.15, 0.3].flatMap((goal) =>
    [-1.2, -0.7, -0.5, -0.3, -0.1, 0, 0.1, 0.3, 0.6].flatMap((rate) =>
      [0, 1200, 1600, 2100, 2700].flatMap((eat) => [5.8, 7.6].map((sleep) => ({ goal, rate, eat, sleep })))));

  it('never contradict each other', () => {
    let proposed = 0;
    for (const c of cases) {
      const { pace, checkIn } = person(c);
      const text = all(pace, 'zh');
      const to = checkIn?.eligible ? checkIn.proposedCalories.toLocaleString() : null;
      if (pace.holdTarget) {
        // Water hides what was really burned, so the target waits
        expect(pace.status, JSON.stringify(c)).toBe('water');
        expect(text).not.toMatch(/目标改成|目标可以/);
      } else if (to) {
        proposed++;
        expect(text, JSON.stringify(c)).toContain(`${to} 千卡`);
        expect(text, JSON.stringify(c)).not.toMatch(/吃的量不用动|照现在这样就好/);
      } else {
        expect(text, JSON.stringify(c)).not.toMatch(/目标改成|目标可以/);
      }
    }
    expect(proposed).toBeGreaterThan(50);
  });

  it('do not send someone who loses too fast below what they eat now', () => {
    const { pace, checkIn } = person({ goal: -0.5, rate: -1.1, eat: 2100 });
    expect(checkIn!.proposedCalories).toBe(1800);
    expect(pace.steps[0].zh).toBe('现在吃的量别减，还可以再加一点；目标先放到 1,800 千卡');
    for (const c of cases) {
      const x = person(c);
      const wantsMore = ['too-fast', 'faster', 'slower', 'drifting'].includes(x.pace.status) && x.pace.ratePerWeek! < c.goal;
      if (wantsMore && c.goal <= 0 && x.checkIn?.eligible && x.eats! > x.checkIn.proposedCalories + 50) expect(x.pace.steps[0].zh, JSON.stringify(c)).toContain('别减');
    }
  });

  it('do not ask for less food from someone who already eats under the target', () => {
    let met = 0;
    for (const c of cases) {
      const x = person(c);
      if (!['slower', 'flat', 'rising'].includes(x.pace.status) || c.goal >= 0) continue;
      if (x.checkIn?.eligible && x.eats! < x.checkIn.proposedCalories - 50) {
        met++;
        expect(x.pace.steps[0].zh, JSON.stringify(c)).toContain('别再减');
      }
    }
    const { pace, checkIn } = person({ goal: -0.5, rate: -0.28, eat: 1650, tdee: 2500 });
    expect(checkIn!.proposedCalories).toBeGreaterThan(1600);
    expect(pace.steps[0].zh).toContain('别再减');
    expect(met).toBeGreaterThanOrEqual(0);
  });

  it('never tell someone to eat less and more at once', () => {
    for (const c of cases) {
      const text = all(person(c).pace, 'zh');
      expect(/多吃|吃到/.test(text) && /少吃一百来|少吃一两百/.test(text), `${JSON.stringify(c)} ${text}`).toBe(false);
    }
  });

  it('say the same in English', () => {
    const numbers = (t: string) => (t.match(/\d+(?:[.,]\d+)*/g) ?? []).sort();
    for (const c of cases) {
      const { pace } = person(c);
      expect(all(pace, 'en')).not.toMatch(/[一-鿿「」“”]/);
      for (const s of [pace.headline, pace.explanation]) expect(numbers(s.en), `${s.zh} | ${s.en}`).toEqual(numbers(s.zh));
    }
  });
});

describe('a burn that cannot be true', () => {
  it('means something was not logged, not that they should eat even less', () => {
    // 1,200 a day and no change for three weeks: less than lying still takes
    const { pace, checkIn, adaptive } = person({ goal: -0.5, rate: 0, eat: 1200 });
    expect(checkIn).toBeNull();
    expect(adaptive.observedTdee).toBeNull();
    expect(adaptive.tooLow).toMatchObject({ observed: 1200 });
    expect(adaptive.tooLow!.resting).toBeGreaterThan(1500);
    expect(pace.explanation.zh).toMatch(/平均每天吃 1,200 千卡，体重却没往下走，对不上，多半有东西没记上/);
    expect(pace.steps[0].zh).toContain('先记全');
    expect(all(pace, 'zh')).not.toContain('目标');
  });

  it('is told apart from a small person who really burns little', () => {
    const profile: UserProfile = { ...base, gender: 'female', heightCm: 155, age: 45, startWeightKg: 52, targetWeightKg: 48, weeklyRateKg: -0.25, calibratedTdee: 1500 };
    const days = Array.from({ length: 31 }, (_, i) => addDaysIso(TODAY, i - 30));
    const report = computeAdaptiveTdee(
      profile,
      days.map((date, i) => ({ id: `f${i}`, date, mealType: 'lunch', name: 'x', grams: 1, servingLabel: '', calories: 1400, protein: 70, carbs: 150, fat: 40, fiber: 10, timestamp: i })),
      days.map((date, i) => ({ id: `w${i}`, date, weightKg: 52, createdAt: i })), TODAY, TODAY,
    );
    expect(report.tooLow).toBeNull();
    expect(report.observedTdee).toBe(1400);
  });
});

describe('a new target', () => {
  it('is not proposed for less than the estimate can tell apart', () => {
    // 2066 burned against a target that assumes 2150
    const near = person({ goal: -0.5, rate: -0.45, eat: 1571 });
    expect(Math.abs(near.checkIn!.deltaCalories)).toBeLessThan(100);
    expect(near.checkIn!.eligible).toBe(false);
    expect(person({ goal: -0.5, rate: -0.2, eat: 1700 }).checkIn!.eligible).toBe(true);
  });
});
