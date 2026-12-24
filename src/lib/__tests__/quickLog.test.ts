import { describe, expect, it } from 'vitest';
import { BUILTIN_FOODS } from '@/data/foodCatalog';
import { parseChineseNumber, spokenDecimals } from '@/lib/amounts';
import { parseQuickLog, type QuickItem } from '@/lib/quickLog';

const at = (nowMinutes: number) => ({ catalog: BUILTIN_FOODS, date: '2026-12-24', nowMinutes });
const parse = (s: string, now = 12 * 60) => parseQuickLog(s, at(now));
const foods = (items: QuickItem[]) =>
  items.flatMap((i) => (i.kind === 'food' ? [`${i.food.id}:${i.grams}`] : i.kind === 'unknown' ? [`?${i.raw}`] : []));

describe('quick log sentence parser', () => {
  it('reads Chinese numbers', () => {
    expect([...'半一两十'].map(parseChineseNumber)).toEqual([0.5, 1, 2, 10]);
    expect(parseChineseNumber('十二')).toBe(12);
    expect(parseChineseNumber('一百五十')).toBe(150);
    expect(parseChineseNumber('一半')).toBe(1.5);
    expect(['一百零五', '一百五', '两百五十', '一千五百', '一千二', '一万二千', '一万二', '两三百', '十五'].map(parseChineseNumber)).toEqual([
      105, 150, 250, 1500, 1200, 12_000, 12_000, 250, 15,
    ]);
  });

  it('tells a decimal said aloud from a time of day', () => {
    expect(['一点五升水', '零点五公斤', '跑了十点二公里', '两点五碗饭', '体重七十一点三', '六十九点八'].map(spokenDecimals)).toEqual([
      '1.5升水', '0.5公斤', '跑了10.2公里', '2.5碗饭', '体重71.3', '69.8',
    ]);
    for (const time of ['八点五十睡', '下午三点五个饺子', '七点五分起床', '早上八点三个鸡蛋', '九点一杯咖啡', '十二点二十吃饭', '吃了一点米饭']) {
      expect(spokenDecimals(time)).toBe(time);
    }
  });

  it('splits foods written without separators, amount first or last', () => {
    expect(foods(parse('两个鸡蛋一杯豆浆'))).toEqual(['boiled-egg:110', 'unsweetened-soy-milk:300']);
    expect(foods(parse('鸡蛋两个 豆浆一杯'))).toEqual(['boiled-egg:110', 'unsweetened-soy-milk:300']);
    expect(foods(parse('180g鸡胸肉 半碗糙米饭'))).toEqual(['chicken-breast-cooked:180', 'brown-quinoa-rice:100']);
    expect(foods(parse('米饭 青菜 虾'))).toEqual(['white-rice-cooked:150', 'leafy-greens-stirfry:200', 'shrimp-cooked:100']);
  });

  it('does not turn an unknown dish into the ingredient inside its name', () => {
    expect(foods(parse('一块蛋糕'))).toEqual(['cake-cream:100']);
    expect(foods(parse('番茄炒蛋'))).toEqual(['tomato-egg-stirfry:220']);
    expect(foods(parse('一份佛跳墙'))).toEqual(['?一份佛跳墙']);
    expect(foods(parse('牛奶巧克力两小块'))).toEqual(['milk-chocolate:20']);
    expect(foods(parse('蛋炒饭一盘'))).toEqual(['fried-rice-egg:350']);
  });

  it('keeps water apart from boiled eggs, fruit and dumplings', () => {
    expect(parse('喝水500').map((i) => i.kind === 'water' && i.ml)).toEqual([500]);
    expect(parse('刚才喝了500水').map((i) => i.kind === 'water' && i.ml)).toEqual([500]);
    expect(parse('喝了两杯水').map((i) => i.kind === 'water' && i.ml)).toEqual([500]);
    expect(foods(parse('2个水煮蛋'))).toEqual(['boiled-egg:110']);
    expect(foods(parse('水饺10个'))).toEqual(['pork-dumplings:200']);
  });

  it('assigns meals, times and dates from the sentence', () => {
    const items = parse('早上8点半两个鸡蛋，午餐一碗牛肉面，昨晚一杯红酒', 20 * 60);
    expect(items.map((i) => (i.kind === 'food' ? [i.mealType, i.minutes, i.date] : null))).toEqual([
      ['breakfast', 510, '2026-12-24'],
      ['lunch', null, '2026-12-24'],
      ['dinner', null, '2026-12-23'],
    ]);
  });

  it('logs weight, steps, exercise and sleep in one go', () => {
    const items = parse('体重152.4斤 体脂22.5，走了1.2万步，跑步半小时，睡了七个半小时');
    expect(items).toMatchObject([
      { kind: 'weight', kg: 76.2, bodyFatPct: 22.5 },
      { kind: 'steps', steps: 12000 },
      { kind: 'exercise', minutes: 30, preset: { id: 'jogging' } },
      { kind: 'sleep', hours: 7.5 },
    ]);
  });

  it('puts body fat said after a comma with the weight, and does not drop it when there is none', () => {
    expect(parse('体重 75.5，体脂 21')).toMatchObject([{ kind: 'weight', kg: 75.5, bodyFatPct: 21 }]);
    expect(parse('体脂 21')).toMatchObject([{ kind: 'unknown' }]);
  });

  it('shows an amount it has no home for instead of dropping it', () => {
    expect(parse('两个鸡蛋，一杯')).toMatchObject([{ kind: 'food' }, { kind: 'unknown', raw: '一杯' }]);
  });

  it('does not take a nap for the night, which it would replace', () => {
    expect(parse('午睡半小时').filter((i) => i.kind === 'sleep')).toEqual([]);
    expect(parse('昨晚睡了7小时，中午小睡20分钟')).toMatchObject([{ kind: 'sleep', hours: 7 }]);
    expect(parse('took a 20 min nap').filter((i) => i.kind !== 'unknown')).toEqual([]);
  });

  it('uses the chosen unit when a weight has none', () => {
    const [w] = parseQuickLog('体重152', { ...at(480), weightUnit: 'jin' });
    expect(w).toMatchObject({ kind: 'weight', kg: 76 });
  });

  it('understands simple English', () => {
    expect(foods(parse('2 boiled egg, 150g chicken breast'))).toEqual(['boiled-egg:110', 'chicken-breast-cooked:150']);
    expect(parse('ran 30 min, water 500')).toMatchObject([
      { kind: 'exercise', minutes: 30 },
      { kind: 'water', ml: 500 },
    ]);
  });

  it('weighs one piece when a food is normally served as several', () => {
    expect(foods(parse('寿司8个，虾仁十个，两个蛋清'))).toEqual(['sushi-salmon-set:280', 'shrimp-cooked:100', 'egg-white:70']);
    // No amount at all: a plate, not one dumpling
    expect(foods(parse('饺子'))).toEqual(['pork-dumplings:240']);
    expect(foods(parse('二两牛肉面'))).toEqual(['lanzhou-beef-noodle:300']);
  });

  it('reads weights in every unit people use', () => {
    expect(foods(parse('steak 8oz'))).toEqual(['sliced-beef-sirloin:227']);
    expect(foods(parse('半斤草莓，3两牛肉，鸡胸200'))).toEqual(['strawberries:240', 'lean-beef-cooked:150', 'chicken-breast-cooked:200']);
    expect(foods(parse('两瓶500ml的可乐，牛奶250ml*2，一瓶500ml的可乐'))).toEqual(['cola:1000', 'whole-milk:500', 'cola:500']);
    expect(foods(parse('两个鸡蛋120克'))).toEqual(['boiled-egg:120']);
    expect(foods(parse('1/2个牛油果，一碗半米饭，两三块红烧肉'))).toEqual(['avocado:70', 'white-rice-cooked:300', 'braised-pork:75']);
    expect(foods(parse('starbucks grande latte'))).toEqual(['latte:473']);
  });

  it('turns a raw weight into what was eaten', () => {
    expect(parse('鸡胸肉150g生重')).toMatchObject([{ food: { id: 'chicken-breast-cooked' }, grams: 131, servingLabel: '生重150g' }]);
    expect(foods(parse('大米50g'))).toEqual(['raw-rice:50']);
  });

  it('separates foods run together, but not the filling from a sandwich', () => {
    expect(foods(parse('米饭青菜鸡腿')).map((f) => f.split(':')[0])).toEqual(['white-rice-cooked', 'leafy-greens-stirfry', 'chicken-thigh-skinless']);
    expect(foods(parse('鸡胸肉三明治'))).toEqual(['sandwich:170']);
    expect(foods(parse('四季豆炒肉'))).toEqual(['chili-pork:220']);
    expect(foods(parse('花生酱吐司')).map((f) => f.split(':')[0])).toEqual(['peanut-butter', 'whole-wheat-bread']);
  });

  it('splits a rice bowl into the dish and the rice', () => {
    expect(foods(parse('番茄炒蛋盖饭'))).toEqual(['tomato-egg-stirfry:200', 'white-rice-cooked:200']);
    expect(foods(parse('巨无霸套餐')).map((f) => f.split(':')[0])).toEqual(['big-mac', 'french-fries', 'cola']);
  });

  it('keeps the number in a name out of the amount', () => {
    expect(foods(parse('三个包子一个三明治'))).toEqual(['baozi-meat:300', 'sandwich:170']);
    expect(foods(parse('三两五花肉，八宝粥一罐，三杯鸡'))).toEqual(['pork-belly:150', 'eight-treasure-congee:360', 'braised-chicken:200']);
    expect(foods(parse('711三明治，三只松鼠每日坚果'))).toEqual(['sandwich:170', 'trail-mix:25']);
  });

  it('listens to how sweet the drink was', () => {
    const ids = (s: string) => foods(parse(s)).map((f) => f.split(':')[0]);
    expect(ids('一杯奶茶少糖去冰')).toEqual(['bubble-tea-half']);
    expect(ids('奶茶 三分糖')).toEqual(['bubble-tea-zero']);
    expect(ids('喝了一杯奶茶，半糖')).toEqual(['bubble-tea-half']);
    expect(ids('可乐无糖，无糖冰红茶，豆浆不加糖')).toEqual(['zero-cola', 'plain-tea', 'unsweetened-soy-milk']);
  });

  it('does not log what someone says they skipped', () => {
    expect(parse('没吃早餐，今天没运动，不喝奶茶了')).toEqual([]);
    expect(foods(parse('没吃早饭，中午两碗米饭'))).toEqual(['white-rice-cooked:400']);
  });

  it('halves what was only half eaten', () => {
    expect(foods(parse('一份沙拉吃了一半'))).toEqual(['light-salad-chicken:210']);
    expect(foods(parse('红烧肉吃了三块'))).toEqual(['braised-pork:90']);
  });

  it('puts last night on yesterday and the morning after on today', () => {
    const when = (s: string) => parse(s).map((i) => [i.kind, i.date]);
    expect(when('昨晚火锅，早上一杯美式')).toEqual([['food', '2026-12-23'], ['food', '2026-12-24']]);
    // A night's sleep belongs to the day it ends on
    expect(when('昨晚睡了6小时，两个鸡蛋')).toEqual([['sleep', '2026-12-24'], ['food', '2026-12-24']]);
    expect(when('周一吃了火锅')).toEqual([['food', '2026-12-21']]);
    expect(when('上周五吃了火锅')).toEqual([['food', '2026-12-18']]);
    expect(when('12月20日体重76.5')).toEqual([['weight', '2026-12-20']]);
    expect(parse('昨晚11点睡7点起')).toMatchObject([{ kind: 'sleep', hours: 8 }]);
  });

  it('knows a weight from a number by the last weigh-in', () => {
    const near = { ...at(480), lastWeightKg: 75.5 };
    const kg = (s: string, ctx: Parameters<typeof parseQuickLog>[1] = near) => parseQuickLog(s, ctx).map((i) => i.kind === 'weight' && Math.round(i.kg * 10) / 10);
    expect(kg('75.6')).toEqual([75.6]);
    expect(kg('152.3斤')).toEqual([76.2]);
    expect(kg('体重 151')).toEqual([75.5]);
    expect(kg('weight 166.2')).toEqual([75.4]);
    expect(kg('200')).toEqual([]);
    expect(kg('75.6', at(480))).toEqual([]);
  });

  it('turns distance into minutes when no time was given', () => {
    const mins = (s: string) => parse(s).map((i) => i.kind === 'exercise' && `${i.preset.id} ${i.minutes}`);
    expect(mins('跑了5公里')).toEqual(['jogging 33']);
    expect(mins('ran 5k in 28 minutes')).toEqual(['jogging 28']);
    expect(mins('快走40分钟 力量30分钟')).toEqual(['brisk-walk 40', 'strength-training 30']);
    expect(mins('健身完喝了一勺蛋白粉')).toEqual([false]);
  });

  it('says so when it does not know, with the words as typed', () => {
    expect(foods(parse('一份佛跳墙，米饭和肉'))).toEqual(['?一份佛跳墙', 'white-rice-cooked:150', '?肉']);
    expect(parse('麦当劳')).toMatchObject([{ kind: 'unknown', said: '麦当劳' }]);
    expect(parse('今天吃了什么')).toEqual([]);
  });

  it('marks a close match as a guess', () => {
    expect(parse('番茄牛尾汤')).toMatchObject([{ food: { id: 'house-soup' }, guess: true }]);
    expect(parse('玉米饼')).toMatchObject([{ food: { id: 'pumpkin-cake' }, guess: false }]);
    expect(parse('一个苹果')).toMatchObject([{ guess: false, portion: 'said' }]);
    expect(parse('苹果')).toMatchObject([{ guess: false, portion: 'typical' }]);
  });

  it('takes a number after a meal for its calories', () => {
    const items = parse('早餐320 午餐650 晚餐480');
    expect(items.map((i) => (i.kind === 'unknown' ? [i.said, i.kcal, i.mealType] : i.kind))).toEqual([
      ['早餐', 320, 'breakfast'], ['午餐', 650, 'lunch'], ['晚餐', 480, 'dinner'],
    ]);
    // Next to a food it is that food's weight
    expect(foods(parse('午餐 150 米饭'))).toEqual(['white-rice-cooked:150']);
  });

  it('keeps the label figures of a dish it does not know', () => {
    expect(parse('佛跳墙 800大卡，蛋白质40克')).toMatchObject([{ kind: 'unknown', said: '佛跳墙', kcal: 800, stated: { protein: 40 } }]);
    expect(parse('午餐800大卡，蛋白质40g')).toMatchObject([{ kind: 'unknown', said: '午餐', kcal: 800, stated: { protein: 40 } }]);
  });

  it('counts an activity it does not know as light exercise, and says so', () => {
    expect(parse('站桩20分钟')).toMatchObject([{ kind: 'exercise', minutes: 20, guess: true, preset: { name: '站桩', met: 4 } }]);
  });

  it('counts back from now for "半小时前"', () => {
    expect(parse('半小时前喝了杯美式', 15 * 60)).toMatchObject([{ kind: 'food', minutes: 14 * 60 + 30, mealType: 'snack' }]);
    expect(parse('练完30分钟后吃了两个鸡蛋', 15 * 60)).toMatchObject([{ kind: 'food', grams: 110 }]);
  });

  it('labels a drink in millilitres when that is how it was given', () => {
    const labels = parse('牛奶250ml，鸡胸肉150g，两瓶500ml的可乐').map((i) => (i.kind === 'food' ? i.servingLabel : ''));
    expect(labels).toEqual(['250ml', '150g', '2瓶 (1000ml)']);
  });
});
