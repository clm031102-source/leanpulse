import { computeDayMarks, withinTarget } from '@/lib/dayMarks';
import { justArrived, lowestHealthyKg, roomToGoOn, tooLight } from '@/lib/goal';
import { calculateBmr, type AdaptiveTdeeReport } from '@/lib/nutrition';
import { formatWeight, type WeightUnit } from '@/lib/units';
import { likelyWater, losingFrom, readTwoWeeks } from '@/lib/waterWeight';
import type { ExerciseLogEntry, FoodLogEntry, SleepLogEntry, UserProfile } from '@/types/health';

export type PaceStatus =
  | 'early'
  /** At the goal while the plan still aims past it */
  | 'arrived'
  /** Losing though underweight for their height */
  | 'light'
  | 'on-pace' | 'slower' | 'faster' | 'too-fast'
  | 'water' | 'flat' | 'rising'
  /** For someone holding their weight */
  | 'steady' | 'drifting';

export interface Said {
  zh: string;
  en: string;
}

export interface Pace {
  status: PaceStatus;
  headline: Said;
  explanation: Said;
  steps: Said[];
  /** Trend over two weeks, kg per week */
  ratePerWeek: number | null;
  /** Finished days with food logged in the last two weeks, and those within the target of the day */
  loggedDays: number;
  daysWithin: number;
  shortNights: number;
  /** Water is hiding what was really burned: a new target worked out now would be too low */
  holdTarget: boolean;
}

const say = (zh: string, en: string): Said => ({ zh, en });

const WAIST = say('两周量一次腰围，有时候腰先瘦，体重后掉', 'Measure your waist every two weeks; it often moves first');
const SLEEP = say('尽量睡够 7 个半小时，睡不够第二天体重会虚高', 'Sleep about 7.5 hours; after a short night the scale reads heavy');
const LIFT = say('每周练 3 次力量，长的才更多是肌肉', 'Lift 3 times a week, so more of what you gain is muscle');

/**
 * How the last two weeks went against the plan, and what to do about it.
 *
 * It sits next to the proposed target on the same page, so it speaks about the same number:
 * when a new target is proposed the first step says so, and when none is, nothing here asks for one.
 */
export function readPace({ profile, foodLogs, exerciseLogs, sleepLogs, date, today, unit = 'kg', adaptive }: {
  profile: UserProfile;
  foodLogs: FoodLogEntry[];
  exerciseLogs: ExerciseLogEntry[];
  sleepLogs: SleepLogEntry[];
  date: string;
  today: string;
  unit?: WeightUnit;
  adaptive: Pick<AdaptiveTdeeReport, 'weightSeries' | 'weeklyCheckIn' | 'avgIntake21d' | 'tooLow'>;
}): Pace {
  const series = adaptive.weightSeries;
  const two = readTwoWeeks(series, sleepLogs, date);
  const { weights, shortNights } = two;
  const finished = computeDayMarks({ profile, foodLogs, exerciseLogs, series, endDate: date, days: 14 })
    .filter((m) => m.kcal > 0 && m.date < today);
  const loggedDays = finished.length;
  const daysWithin = finished.filter(withinTarget).length;
  const facts = { loggedDays, daysWithin, shortNights, holdTarget: false };

  const LIFT_ON = say('力量训练和蛋白质别停，肌肉才留得住', 'Keep up the lifting and the protein to hold on to muscle');
  const rate = two.ratePerWeek;
  const now = series.filter((p) => p.date <= date).at(-1)?.trendKg;
  // Comes before everything else, however few the readings
  if (profile.weeklyRateKg < 0 && now !== undefined && tooLight(profile, now)) {
    const lowest = formatWeight(lowestHealthyKg(profile.heightCm), unit, 1);
    return {
      ...facts,
      status: 'light',
      ratePerWeek: rate,
      headline: say('体重已经够轻了', 'You are light enough'),
      explanation: say(
        `按你的身高，低于 ${lowest} 就偏瘦了。每天的量还是按减重算的，照这样吃会继续往下掉。`,
        `For your height, anything under ${lowest} is underweight. Your daily target is still set for losing, so eating to it takes you further down.`,
      ),
      steps: [
        say('改成保持体重，先把量加回来', 'Switch to holding and bring your food back up'),
        say('最近要是总觉得累、怕冷、头晕，去看看医生', 'If you often feel tired, cold or dizzy, see a doctor'),
        LIFT_ON,
      ],
    };
  }
  if (rate === null) {
    return {
      ...facts,
      status: 'early',
      ratePerWeek: null,
      headline: say('再称几次就能判断了', 'A few more weigh-ins first'),
      explanation: say('近两周称重不到 4 次，还分不清是水分波动还是真的瘦了。', 'Fewer than 4 readings in two weeks, so water and fat cannot be told apart yet.'),
      steps: [
        say('每周称 3 到 4 次，早上空腹称', 'Weigh 3 or 4 mornings a week, before breakfast'),
        say('一天差半公斤多半是水分，看趋势线就好', 'Half a kilo between days is mostly water; follow the trend line'),
        say('先把蛋白质吃够，不急着少吃', 'Get enough protein before eating less'),
      ],
    };
  }

  const goal = profile.weeklyRateKg;
  const kg = weights[weights.length - 1].trendKg;
  const digits = unit === 'kg' ? 2 : 1;
  const w = formatWeight(Math.abs(rate), unit, digits);
  const signed = `${rate > 0 ? '+' : rate < 0 ? '-' : ''}${w}`;
  const plan = formatWeight(Math.abs(goal), unit, digits);
  const flat = rate === 0 ? say('近两周基本没动', 'About flat for two weeks') : say(`近两周基本没动，每周 ${signed}`, `About flat for two weeks, ${signed} a week`);
  /** How far from the plan still counts as on it */
  const room = Math.max(0.1, Math.abs(goal) * 0.25);

  const checkIn = adaptive.weeklyCheckIn;
  const proposed = checkIn?.eligible ? checkIn : null;
  const to = proposed ? proposed.proposedCalories.toLocaleString() : '';
  const eats = adaptive.avgIntake21d;
  const average = eats?.toLocaleString() ?? '';
  const eatsUnder = eats !== null && proposed !== null && eats < proposed.proposedCalories - 50;
  const eatsOver = eats !== null && proposed !== null && eats > proposed.proposedCalories + 50;
  const share = loggedDays > 0 ? daysWithin / loggedDays : null;
  const ate = share === null
    ? say('近两周没记吃的。', 'No food logged in the last two weeks.')
    : say(`近两周记了 ${loggedDays} 天，${daysWithin} 天吃在目标以内。`, `${loggedDays} days logged in two weeks, ${daysWithin} of them within target.`);
  const join = (a: Said, b: Said) => say(a.zh + b.zh, `${a.en} ${b.en}`);
  const result = (status: PaceStatus, headline: Said, explanation: Said, steps: Said[], holdTarget = false): Pace =>
    ({ ...facts, holdTarget, status, ratePerWeek: rate, headline, explanation, steps });

  const setTarget = say(`把每天的目标改成 ${to} 千卡`, `Set the daily target to ${to} kcal`);
  /** They should eat more. A new target moves 200 kcal at a time, so it can sit below what they eat already */
  const eatMore = (otherwise: Said): Said => {
    if (eatsUnder) return say(`平均每天只吃了 ${average} 千卡。目标改成 ${to} 千卡，照着吃满就好`, `You average ${average} kcal a day. Set the target to ${to} kcal and eat up to it`);
    if (eatsOver) return say(`现在吃的量别减，还可以再加一点；目标先放到 ${to} 千卡`, `Do not eat less than you do now, a little more is fine; move the target to ${to} kcal for now`);
    if (proposed) return setTarget;
    if (eats !== null && checkIn && eats < checkIn.currentCalories - 100) {
      return say(`平均每天只吃了 ${average} 千卡，照目标的 ${checkIn.currentCalories.toLocaleString()} 千卡吃满就好`, `You average ${average} kcal a day. Eat up to your target of ${checkIn.currentCalories.toLocaleString()} kcal`);
    }
    return otherwise;
  };
  /** They should eat less, unless they are under the target already: then moving more is the way */
  const eatLess = (otherwise: Said, change = setTarget): Said => {
    if (!proposed) return otherwise;
    if (eatsUnder) return say(`吃的已经比目标少了，别再减，每天多走 2,000 步更好坚持；目标改成 ${to} 千卡更贴合`, `You already eat under the target, so do not cut more. Walk 2,000 more steps a day; ${to} kcal fits better as the target`);
    if (proposed.deltaCalories > 0) return say(`平时吃得比目标多。目标可以放到 ${to} 千卡，先稳稳吃在里面`, `You tend to eat over the target. Raise it to ${to} kcal and stay within it first`);
    return change;
  };
  /** On pace while the target says something else: what they eat is right, the target is not */
  const keepEating = say(`照现在的量吃就好，目标改成 ${to} 千卡更贴合`, `Keep eating as you do; ${to} kcal fits better as the target`);
  const onPace = proposed ? ate : join(ate, say('照现在这样就好。', 'Keep going as you are.'));

  // ---- Where they wanted to be, with a plan that goes on
  if (justArrived(profile, kg)) {
    const losing = goal < 0;
    const moving = losing ? rate <= -0.1 : rate >= 0.1;
    return result(
      'arrived',
      moving
        ? say(`到目标了，每周还在${losing ? '掉' : '长'} ${w}`, `At your goal, still ${losing ? 'losing' : 'gaining'} ${w} a week`)
        : say('到目标了', 'You are at your goal'),
      losing
        ? say('每天的量还是按减重算的，照这样吃会继续往下掉。', 'Your daily target is still set for losing, so eating to it takes you further down.')
        : say('每天的量还是按增重算的，照这样吃会继续往上长。', 'Your daily target is still set for gaining, so eating to it takes you further up.'),
      [
        say('想停在这里，就改成保持体重', 'To stay here, switch to holding'),
        ...(roomToGoOn(profile, kg) ? [say(`还想再${losing ? '瘦' : '长'}一点，去“方案和数据”定个新目标`, 'To go on, set a new goal under Plan & data')] : []),
        LIFT_ON,
      ],
    );
  }

  // ---- Holding this weight
  if (goal === 0) {
    const after = [
      say('先看看最近是不是吃咸了、没睡够，那样多出来的是水', 'Salty food or short nights show up as water first'),
      say('过一周再看趋势线', 'Look at the trend again in a week'),
    ];
    if (Math.abs(rate) <= 0.2) {
      return result(
        'steady',
        say('体重稳住了', 'Holding steady'),
        rate === 0
          ? say('近两周几乎没变。', 'Hardly any change in two weeks.')
          : say(`近两周平均每周 ${signed}，是正常的波动。`, `${signed} a week on average, within the normal ups and downs.`),
        [
          proposed ? keepEating : say('照现在这样吃就行', 'Keep eating as you do'),
          say('一周称两三次，够看出变化了', 'Two or three weigh-ins a week are enough to notice a change'),
          say('力量训练和蛋白质别停，肌肉才留得住', 'Keep up the lifting and the protein to hold on to muscle'),
        ],
      );
    }
    if (rate > 0) {
      return result(
        'drifting',
        say(`每周涨 ${w}`, `Up ${w} a week`),
        say('想稳住的话，吃的比消耗的多了一点。', 'For holding steady, that is a little more food than you burn.'),
        [
          eatLess(say('每天少吃一百来千卡，或者多走 2,000 步', 'Eat about 100 kcal less a day, or walk 2,000 more steps')),
          ...after,
        ],
      );
    }
    return result(
      'drifting',
      say(`每周还在掉 ${w}`, `Still losing ${w} a week`),
      say('想稳住的话，可以多吃一点。', 'For holding steady, you can eat a little more.'),
      [
        eatMore(say('每天多吃一两百千卡，先从主食加', 'Eat 100 to 200 kcal more a day, starting with carbs')),
        say('力量训练和蛋白质别停，肌肉才留得住', 'Keep up the lifting and the protein to hold on to muscle'),
        after[1],
      ],
    );
  }

  // ---- Gaining on purpose
  if (goal > 0) {
    if (rate > goal + room) {
      return result(
        'faster',
        say(`每周长 ${w}，比计划的 ${plan} 快`, `Gaining ${w} a week, faster than the planned ${plan}`),
        say('长得太快，多出来的多半是脂肪。', 'Gained that fast, most of it is fat.'),
        [
          eatLess(say('每天少吃一两百千卡', 'Eat 100 to 200 kcal less a day')),
          LIFT,
          say('两周量一次腰围，腰长得太快就再收一点', 'Measure your waist every two weeks and ease off if it grows fast'),
        ],
      );
    }
    if (rate >= goal - room && rate > 0.04) {
      return result(
        'on-pace',
        say(`每周长 ${w}，速度正好`, `Gaining ${w} a week, right on pace`),
        onPace,
        [proposed ? keepEating : say('吃的量不用动', 'No need to change what you eat'), LIFT, say('两周量一次腰围，腰长得太快就收一点', 'Measure your waist every two weeks and ease off if it grows fast')],
      );
    }
    return result(
      'slower',
      rate > 0.1 ? say(`每周长 ${w}，比计划的 ${plan} 慢一点`, `Gaining ${w} a week, a little under the planned ${plan}`)
        : rate >= -0.1 ? say(`体重没怎么长，每周 ${signed}`, `Hardly gaining, ${signed} a week`)
          : say(`体重在掉，每周 ${signed}`, `Losing instead, ${signed} a week`),
      say('想长的话，吃的还不够。', 'To gain, you need to eat more.'),
      [
        eatMore(say('每天多吃两三百千卡，加在主食和奶上', 'Eat 200 to 300 kcal more a day, from carbs and milk')),
        LIFT,
        say('一周称三四次，看趋势线', 'Weigh 3 or 4 times a week and follow the trend'),
      ],
    );
  }

  // ---- Losing
  if (rate < -Math.max(0.85, kg * 0.01)) {
    return result(
      'too-fast',
      say(`每周掉 ${w}，比建议的快`, `Losing ${w} a week, faster than advised`),
      say('一周掉超过体重的 1%，容易连肌肉一起掉，也更容易饿。可以多吃一点。', 'More than 1% of body weight a week costs muscle and brings hunger. You can eat a little more.'),
      [
        eatMore(say('每天多吃 120 千卡左右，会没那么饿、没那么累', 'Add about 120 kcal a day')),
        say('蛋白质吃到每公斤体重 1.8 到 2 克，每周练 3 次力量', 'Aim for 1.8 to 2 g of protein per kg and lift 3 times a week'),
        say('周末可以有一天吃到不增不减的量，主食多一点', 'Take one day a week at maintenance, with more carbs'),
      ],
    );
  }

  if (rate <= -losingFrom(goal)) {
    if (rate > goal + room) {
      return result(
        'slower',
        say(`每周掉 ${w}，比计划的 ${plan} 慢一点`, `Losing ${w} a week, a little under the planned ${plan}`),
        ate,
        [
          eatLess(
            share !== null && share < 0.7
              ? say('先把每天吃的稳在目标以内，再看两周', 'Keep within the daily target first, then look again in two weeks')
              : say('离计划差得不多，再走两周看看', 'It is close to the plan. Give it two more weeks'),
            say(`想照计划来，把每天的目标改成 ${to} 千卡；不急的话，现在这样也很好`, `To keep to the plan, set the daily target to ${to} kcal. In no hurry? This is fine too`),
          ),
          WAIST,
          SLEEP,
        ],
      );
    }
    if (rate < goal - room) {
      return result(
        'faster',
        say(`每周掉 ${w}，比计划的 ${plan} 快一点`, `Losing ${w} a week, a little over the planned ${plan}`),
        ate,
        [
          eatMore(say('不饿也不累就照这样；饿得难受，每天多吃一百来千卡', 'Fine if you are neither hungry nor tired; if you are, eat about 100 kcal more a day')),
          WAIST,
          SLEEP,
        ],
      );
    }
    return result(
      'on-pace',
      say(`每周掉 ${w}，速度正好`, `Losing ${w} a week, right on pace`),
      onPace,
      [proposed ? keepEating : say('吃的量不用动，别因为着急再砍 300 千卡', 'No need to change what you eat, or to cut another 300 kcal'), WAIST, SLEEP],
    );
  }

  if (likelyWater(two, goal, share)) {
    return result(
      'water',
      say('吃得没问题，体重不动多半是水分', 'Eating is on track. This is probably water'),
      join(ate, shortNights >= 3
        ? say(`不过有 ${shortNights} 晚没睡够，也可能吃咸了。脂肪可能在减，只是被多存的水盖住了。`, `But ${shortNights} nights were short, or the food was salty. Fat may be going while water hides it.`)
        : say('不过最近几次称都觉得肿或没睡好。脂肪可能在减，只是被多存的水盖住了。', 'But you felt puffy or tired at several weigh-ins. Fat may be going while water hides it.')),
      [
        say('先别少吃，目标也先不动。连着三天睡够、吃淡一点、正常喝水', 'Do not eat less yet, and leave the target alone. Sleep well, go easy on salt and drink normally for three days'),
        say('量一下腰围，腰小了就说明在瘦', 'Measure your waist; if it is smaller, you are losing'),
        adaptive.tooLow
          ? say('过四五天还不动，就查查有没有漏记：油、酱汁、饮料、坚果', 'Still flat in four or five days? Then look for what was not logged: oil, sauces, drinks, nuts')
          : say('过四五天再看趋势线', 'Look at the trend again in four or five days'),
      ],
      true,
    );
  }

  // What was logged would not keep a body going lying still, yet the weight does not come down
  const resting = Math.round(calculateBmr(profile, kg).bmr);
  const logged = loggedDays > 0 ? Math.round(finished.reduce((sum, m) => sum + m.kcal, 0) / loggedDays) : null;
  if (logged !== null && loggedDays >= 5 && (adaptive.tooLow || (checkIn === null && logged < resting))) {
    return result(
      rate > 0.2 ? 'rising' : 'flat',
      rate > 0.2 ? say(`近两周每周涨 ${w}`, `Up ${w} a week over two weeks`) : flat,
      say(
        `记录里平均每天吃 ${logged.toLocaleString()} 千卡，体重却没往下走，对不上，多半有东西没记上。`,
        `The log averages ${logged.toLocaleString()} kcal a day, yet the weight is not coming down. That does not add up, so some food is probably missing.`,
      ),
      [
        say('先记全三五天：每一顿都记，还有油、酱汁、饮料、坚果和随手尝的那几口', 'Log everything for a few days first: every meal, and the oil, sauces, drinks, nuts and bites in between'),
        say(`先别再少吃，光是躺着，你一天也要 ${resting.toLocaleString()} 千卡`, `Do not eat any less for now: lying still alone takes you ${resting.toLocaleString()} kcal a day`),
        WAIST,
      ],
    );
  }

  const walk = say('每天多走 1,500 步，约多消耗 60 到 70 千卡，不会更饿', 'Walk 1,500 more steps a day, about 60 to 70 kcal, without getting hungrier');
  const check = say('查一查沙拉酱、坚果、炒菜油和带奶的饮料', 'Check dressings, nuts, cooking oil and milky drinks');
  const first = proposed
    ? eatLess(walk, say(`把每天的目标改成 ${to} 千卡，这是按你最近的实际消耗算的`, `Set the daily target to ${to} kcal, worked out from what you really burn`))
    : null;
  return result(
    rate > 0.2 ? 'rising' : 'flat',
    rate > 0.2 ? say(`近两周每周涨 ${w}`, `Up ${w} a week over two weeks`) : flat,
    share === null
      ? join(ate, say('先记几天，才看得出是吃多了还是动少了。', 'Log a few days to see whether it is the food or the moving.'))
      : share < 0.7
        ? join(ate, say('最容易漏记的是外卖酱汁、咖啡里的奶和周末聚餐。', 'Sauces, milk in coffee and weekend meals are the usual gaps.'))
        : join(ate, rate > 0.2
          ? say('涨的可能是水，也可能有几样没记上。', 'It may be water, or a few things that were not logged.')
          : say('人瘦了，消耗也会跟着降，平时动得也可能变少。', 'A lighter body burns less, and people often move less too.')),
    [...(first ? [first] : []), walk, check, ...(first ? [] : [say('已经连着减了 8 周以上的话，可以先按不增不减的量吃一两周再继续', 'After 8 weeks of dieting, a week or two at maintenance helps')])],
  );
}
