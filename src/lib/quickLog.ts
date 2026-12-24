import { EXERCISE_PRESETS, MORE_SPORTS } from '@/data/exercisePresets';
import { ENERGY, findAmounts, gramsOf, NUMBER, parseChineseNumber, spokenDecimals, typicalServing, usualUnit, type Amount } from '@/lib/amounts';
import { addDaysIso } from '@/lib/date';
import { findDates } from '@/lib/findDates';
import { defaultEatenAt, guessMealType, MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { liftUnit } from '@/lib/lifts';
import { readLifts, type LiftGaps } from '@/lib/readLifts';
import { isKnownName, isNote, isPlaceOnly, isShop, readFoods, shield, stripFiller } from '@/lib/foodMatch';
import { scaleFoodMacros } from '@/lib/nutrition';
import { MEAL_LABEL } from '@/lib/mealLabels';
import { fromDisplayWeight, type WeightUnit } from '@/lib/units';
import type { ExercisePreset, FoodItem, LiftEntry, MacroValues, MealType } from '@/types/health';

/**
 * One sentence in, structured records out:
 *   "早上8点两个鸡蛋一杯豆浆，喝水500，体重76.2，快走40分钟"
 *
 * Runs on the device with no AI. When it is not sure what a food is it says so
 * (`unknown`) rather than logging something close.
 */
interface FoodPiece {
  /** The words as typed, amount included */
  raw: string;
  /** Just the name, for learning what this person means by it */
  said: string;
  amounts: Amount[];
  /** The energy they gave themselves, which beats the list */
  kcal?: number;
  /** Grams read off a label */
  stated?: Partial<Pick<MacroValues, 'protein' | 'carbs' | 'fat'>>;
  mealType: MealType;
  minutes: number | null;
  /** The sentence says when it was, so the buttons do not decide it */
  placed?: true;
  date: string;
}

export interface QuickFood extends FoodPiece {
  kind: 'food';
  food: FoodItem;
  grams: number;
  servingLabel: string;
  macros: MacroValues;
  /** Only the main part of the name was recognised */
  guess: boolean;
  /** Where the amount came from */
  portion: 'said' | 'usual' | 'typical';
}

export interface QuickUnknown extends FoodPiece {
  kind: 'unknown';
}

export type QuickItem =
  | QuickFood
  | QuickUnknown
  | { kind: 'water'; raw: string; ml: number; date: string }
  | { kind: 'weight'; raw: string; kg: number; bodyFatPct?: number; date: string }
  | { kind: 'steps'; raw: string; steps: number; date: string }
  | { kind: 'exercise'; raw: string; preset: ExercisePreset; minutes: number; kcal?: number; /** Not a sport the app knows */ guess?: true; date: string }
  | { kind: 'lift'; raw: string; lift: LiftEntry; missing: LiftGaps; date: string }
  | { kind: 'sleep'; raw: string; hours: number; date: string }
  | { kind: 'measure'; raw: string; field: 'waistCm' | 'hipCm' | 'chestCm' | 'armCm' | 'thighCm'; cm: number; date: string };

export interface QuickLogContext {
  catalog: FoodItem[];
  date: string;
  /** Minute of the day "now", used to guess the meal */
  nowMinutes: number;
  weightUnit?: WeightUnit;
  mealType?: MealType;
  minutes?: number;
  /** Their latest weight, to tell "75.6" on its own from any other number */
  lastWeightKg?: number;
  /** What this person meant by a word last time */
  words?: Map<string, FoodItem>;
  /** How much of a food they usually have, by food id */
  usual?: Map<string, number>;
  /** Filled with the words that were passed over, for a caller that must understand all of it */
  leftOver?: string[];
}

// ---------------------------------------------------------------- portions

const CONTAINER = /^[瓶罐听盒袋包杯桶支壶]$/;

/** Grams for one food from everything said about its amount */
export function portionOf(food: FoodItem, amounts: Amount[], usual?: number): { grams: number; label: string; from: QuickFood['portion'] } {
  const weight = amounts.filter((a) => a.unit === 'g' || a.unit === 'ml').at(-1);
  const count = amounts.filter((a) => a !== weight).at(-1);
  const done = (grams: number, label: string | null, from: QuickFood['portion'], unit = 'g') => {
    // Capsules weigh about a gram; everything else rounds to whole grams
    const g = grams < 5 ? Math.round(grams * 10) / 10 : Math.round(grams);
    const safe = Math.max(0.1, Math.min(5000, g));
    return { grams: safe, label: label === null ? `${safe}${unit}` : `${label} (${safe}${unit})`, from };
  };
  if (weight) {
    // "两瓶500ml的可乐" is a litre, "两个鸡蛋120克" is 120 g
    const times = count && (weight.each || count.times || (CONTAINER.test(count.unit) && weight.n <= 1500)) ? count.n : 1;
    const grams = weight.n * times;
    return done(grams, times > 1 ? `${show(count!.n)}${count!.unit}` : null, 'said', weight.unit);
  }
  if (count) {
    // "鸡胸200" with no unit is a weight; "鸡蛋 2" is a count
    if (count.unit === '' && !count.vague && count.n > 20) return done(count.n, null, 'said');
    const { grams, known } = gramsOf(food, count);
    if (count.vague) return done(grams, null, 'typical');
    const unit = count.unit === 'cup' ? '杯' : !count.unit || count.times ? usualUnit(food) : count.unit;
    return done(grams, `${show(count.n)}${count.size ?? ''}${unit}`, known ? 'said' : 'typical');
  }
  if (usual) return done(usual, null, 'usual');
  return { ...typicalServing(food), from: 'typical' };
}

/** A 12-inch pizza weighs almost twice as much as a 9-inch one, and so does each of its slices */
function bySize(food: FoodItem, inches: number): FoodItem {
  const whole = { pizza: 6 * inches ** 2, 'cake-cream': 14 * inches ** 2, 'subway-turkey-6inch': 40 * inches }[food.id];
  if (!whole) return food;
  const slice = food.id === 'subway-turkey-6inch' ? whole : whole / 8;
  return { ...food, units: { ...food.units, 个: whole, 张: whole, 根: whole, 片: slice, 块: slice, 角: slice } };
}

function show(n: number): string {
  return n === 0.5 ? '半' : String(Math.round(n * 100) / 100);
}

const LABEL: [keyof NonNullable<FoodPiece['stated']>, RegExp][] = ([
  ['protein', '蛋白质?(?![粉棒饮奶])', 'protein(?!\\s*(?:bar|powder|shake|drink|cookie|chip))'],
  ['carbs', '碳水(?:化合物)?', 'carbs?'],
  ['fat', '脂肪', 'fat'],
] as const).map(([key, zh, en]) => [
  key,
  new RegExp(`(?:含|有)?(?:${zh}|\\b${en}\\b)\\s*(?:约|大约|大概|有|是|:)?\\s*(\\d{1,3}(?:\\.\\d+)?)\\s*(?:g|克)(?![a-z])|(\\d{1,3}(?:\\.\\d+)?)\\s*(?:g|克)\\s*(?:的|of)?\\s*(?:${zh}|\\b${en}\\b)`, 'i'),
]);

/** Their figure for the energy, with protein, carbs and fat in the proportions of the food */
export function withEnergy(macros: MacroValues, kcal: number): MacroValues {
  const k = macros.calories > 0 ? kcal / macros.calories : 0;
  const part = (n: number) => (k ? Number((n * k).toFixed(1)) : n);
  return { calories: Math.round(kcal), protein: part(macros.protein), carbs: part(macros.carbs), fat: part(macros.fat), fiber: part(macros.fiber) };
}

/** What a row comes to at some weight: the list's numbers, with what they stated themselves on top */
export function macrosFor(food: FoodItem, grams: number, said: Pick<QuickFood, 'kcal' | 'stated'>, saidGrams = grams): MacroValues {
  const share = saidGrams > 0 ? grams / saidGrams : 1;
  const listed = scaleFoodMacros(food, grams);
  const macros = said.kcal === undefined ? listed : withEnergy(listed, said.kcal * share);
  const label = Object.fromEntries(Object.entries(said.stated ?? {}).map(([key, n]) => [key, Number((n * share).toFixed(1))]));
  return { ...macros, ...label };
}

function statedEnergy(item: QuickFood, kcal: number): QuickFood {
  // With no amount given, more energy means more of it
  const guessed = item.portion !== 'said' && item.macros.calories > 0;
  const grams = guessed ? Math.max(1, Math.min(5000, Math.round((item.grams * kcal) / item.macros.calories))) : item.grams;
  return {
    ...item, kcal, grams, portion: 'said', servingLabel: guessed ? `${grams}g` : item.servingLabel,
    macros: macrosFor(item.food, grams, { kcal, stated: item.stated }),
  };
}

/** One figure for several things: "米饭和麻辣香锅，一共900大卡" */
function shareEnergy(items: QuickItem[], at: number[], kcal: number): boolean {
  const eaten = at.filter((i) => items[i].kind === 'food' || items[i].kind === 'unknown');
  const strange = eaten.filter((i) => items[i].kind === 'unknown');
  const sum = eaten.reduce((n, i) => n + (items[i].kind === 'food' ? (items[i] as QuickFood).macros.calories : 0), 0);
  if (!eaten.length || strange.length > 1 || (strange.length === 1 ? kcal <= sum : sum <= 0)) return false;
  if (strange.length === 1) {
    items[strange[0]] = { ...(items[strange[0]] as QuickUnknown), kcal: Math.round(kcal - sum) };
    return true;
  }
  let left = Math.round(kcal);
  eaten.forEach((i, n) => {
    const food = items[i] as QuickFood;
    const share = n === eaten.length - 1 ? left : Math.round((food.macros.calories * kcal) / sum);
    left -= share;
    items[i] = statedEnergy(food, share);
  });
  return true;
}

// ---------------------------------------------------------------- cutting a sentence into foods

const SEPARATOR = new RegExp(
  [
    '[+＋、&|]+|/(?!\\d)',
    '\\s*(?:还有|以及|加上|外加|然后|另外|接着|后来)\\s*',
    '(?:又|还|再)?(?:吃|喝|点|来|买)了',
    '(?:又|还|再)(?=[吃喝来加点])',
    '\\s+(?:and|with|plus|then|on|over|topped with)\\s+',
    '\\s+(?:和|跟|加|配|与|及|搭配?)\\s+',
  ].join('|'),
  'i',
);

/** "鸡蛋和牛奶", "牛排配芦笋": a joining word with something on both sides */
const JOINED = /([一-龥\ue000-\uf8ffa-z)）\d])(?:和|跟|加|配|与|及|夹|蘸|搭配?)(?=[一-龥\ue000-\uf8ffa-z\d])/gi;

interface Piece {
  name: string;
  amounts: Amount[];
  kcal?: number;
  raw: string;
}

type Token = { start: number; end: number; text?: string; amount?: Amount; kcal?: number };

/** Pair up names and amounts, whichever comes first: "两个鸡蛋一杯豆浆", "鸡蛋两个 豆浆一杯" */
function pairUp(text: string, restore: (s: string) => string, catalog: FoodItem[]): Piece[] {
  const tokens: Token[] = [];
  const pushText = (from: number, to: number) => {
    const words: { start: number; end: number }[] = [];
    for (const m of text.slice(from, to).matchAll(/\S+/g)) {
      const start = from + m.index;
      const last = words.at(-1);
      // A space next to a Chinese character starts another food; inside English it does not
      if (last && /^[\x21-\x7e] [\x21-\x7e]$/.test(text.slice(last.end - 1, start + 1))) last.end = start + m[0].length;
      else words.push({ start, end: start + m[0].length });
    }
    for (const w of words) {
      const word = text.slice(w.start, w.end);
      if (/[a-z一-龥\ue000-\uf8ff]/i.test(word)) tokens.push({ ...w, text: word });
    }
  };
  let at = 0;
  for (const a of findAmounts(text)) {
    pushText(at, a.at);
    const { at: start, end, ...amount } = a;
    const last = tokens.at(-1);
    // "一个大杯拿铁" is one large cup
    if (last?.amount && amount.size && amount.n === 1 && last.end === start && last.amount.unit === '个') last.amount = { ...amount, n: last.amount.n };
    else tokens.push({ start, end, amount });
    at = a.end;
  }
  pushText(at, text.length);
  const names = tokens.filter((t) => t.text !== undefined);
  names.forEach((t, i) => {
    const said = restore(t.text!);
    // "奶茶 半糖 去冰": notes go with the drink before them
    const drink = names[i - 1] ?? names[i + 1];
    if (drink && isNote(said, catalog)) {
      drink.text = `${drink.text} ${t.text}`;
      t.text = '';
    }
    // "星巴克大杯拿铁": the shop is not what they had, unless it is all they said
    // "冰箱里剩的半个披萨", "同事给的一块蛋糕": where it came from, so the amount is for what follows
    const aside = /的$/.test(said) && names[i + 1] !== undefined && !isKnownName(said, catalog);
    // "意大利面一盘 肉酱的": what kind it was
    const kind = i > 0 && names[i + 1] === undefined && /^[一-龥]{1,5}的$/.test(said) && tokens.at(-1) === t && !isKnownName(said, catalog);
    if (!t.text || aside || kind || isPlaceOnly(said) || !stripFiller(said) || (names.length > 1 && isShop(said))) tokens.splice(tokens.indexOf(t), 1);
  });
  // "三明治350大卡", "350大卡的三明治": energy goes to the name before it, or after when that one has some
  const energy = tokens.filter((t) => t.amount?.unit === 'kcal');
  for (const e of energy) {
    const free = (t: Token) => t.text !== undefined && t.kcal === undefined;
    const before = tokens.slice(0, tokens.indexOf(e)).reverse().find((t) => t.text !== undefined);
    const owner = before && free(before) ? before : tokens.slice(tokens.indexOf(e)).find(free);
    if (owner) owner.kcal = e.amount!.n;
    tokens.splice(tokens.indexOf(e), 1);
  }
  if (!tokens.length) return [];

  const amountFirst = Boolean(tokens[0].amount);
  const isWeight = (a: Amount) => a.unit === 'g' || a.unit === 'ml';
  const takes = (p: Piece | undefined, a: Amount) => p !== undefined && (p.amounts.length === 0 || (p.amounts.length === 1 && isWeight(p.amounts[0]) !== isWeight(a)));
  const out: (Piece & { start: number; end: number })[] = [];
  let held: Token[] = [];
  tokens.forEach((t, i) => {
    if (t.text !== undefined) {
      const start = held[0]?.start ?? t.start;
      out.push({ name: t.text, amounts: held.map((h) => h.amount!), kcal: t.kcal, raw: '', start, end: t.end });
      held = [];
      return;
    }
    const prev = out.at(-1);
    const next = tokens.slice(i + 1).find((x) => x.text !== undefined);
    const nearPrev = prev !== undefined && prev.end === t.start;
    const nearNext = next !== undefined && tokens[i + 1] === next && next.start === t.end;
    const toPrev = takes(prev, t.amount!) && !held.length && (next === undefined || (nearPrev !== nearNext ? nearPrev : !amountFirst));
    if (toPrev) {
      prev!.amounts.push(t.amount!);
      prev!.end = t.end;
    } else held.push(t);
  });
  if (held.length && out.length) {
    const last = out.at(-1)!;
    for (const h of held) {
      if (takes(last, h.amount!)) last.amounts.push(h.amount!);
      last.end = h.end;
    }
  }
  return out.map((p) => ({ name: p.name, amounts: p.amounts, kcal: p.kcal, raw: text.slice(p.start, p.end) }));
}

/** What is left of a text once the amounts are taken out */
function cut(text: string, amounts: { at: number; end: number }[]): string {
  return amounts.reduceRight((s, a) => s.slice(0, a.at) + s.slice(a.end), text);
}

// ---------------------------------------------------------------- words with a fixed meaning

const EXERCISE_WORDS: [id: string, words: RegExp, minutesPerKm?: number][] = [
  ['jogging', /慢跑|跑步机(?!.*(?:走|爬坡))|跑步(?!机)|跑[了完]|跑(?=\s*\d)|户外跑|晨跑|夜跑|\bjog(?:ging|ged)?\b|\bran\b|\brun(?:ning)?\b/i, 6.5],
  ['strength-training', /力量训练|力量|无氧|(?:上肢|下肢|全身)(?:训练|日)|撸铁|举铁|器械|健身房|健身(?!餐|饭|食)|卧推|深蹲|硬拉|推举|推肩|引体|划船|弯举|下拉|俯卧撑|仰卧起坐|卷腹|平板支撑|臀推|腿举|练了?.{0,8}?(?:胸|背|腿|肩|臀|手臂|胳膊|核心|腹)|私教课?|\b(?:(?:went to|hit|at) )?(?:the )?gym\b|\blift(?:ing|ed)?\b|\bweights\b|\bworked out\b|\bworkout\b|\b(?:leg|push|pull|chest|back|arm|shoulder|upper|lower)(?: body)? day\b|\bsquat(?:s|ted)?\b|\bdeadlifts?\b|\bbench(?: press)?\b/i],
  ['cycling', /动感单车|共享单车|单车|自行车|骑车|骑行|骑[了完]|\bcycling\b|\bbik(?:e|ed|ing)\b(?: rides?\b)?/i, 3.5],
  ['elliptical', /椭圆机|爬楼梯?机|登山机|太空漫步机|有氧(?:运动|训练|器械|操)?|跳操|\belliptical\b|\bstair ?master\b|\bcardio\b/i],
  ['swimming', /游泳|游[了完]|\bsw(?:im|am|imming)\b/i, 25],
  ['hiit-home', /帕梅拉|燃脂操|健身操|周六野|\bhiit\b/i],
  ['jump-rope', /跳绳|\bjump(?:ed)? rope\b/i],
  ['badminton', /羽毛球|\b(?:play(?:ed|ing)? )?badminton\b/i],
  ['pilates-yoga', /普拉提|(?:\bdid )?\bpilates\b/i],
  ['brisk-walk', /快走|走路|(?:爬坡|坡度)走?|走[了完]|(?:\btreadmill )?(?:\bincline )?\bwalk(?:ing|ed)?\b/i, 12],
];
/** A named sport comes first: "划船机" is not the lift, and a game of basketball is not "打球" */
const SPORTS: [id: string, words: RegExp, minutesPerKm?: number][] = [
  ...MORE_SPORTS.map((s): [string, RegExp, number?] => [s.id, s.words, { hiking: 15, strolling: 14 }[s.id]]),
  ...EXERCISE_WORDS,
];
const SPORT_BY_ID = new Map<string, ExercisePreset>([...EXERCISE_PRESETS, ...MORE_SPORTS].map((p) => [p.id, p]));

const MEAL_WORDS: [MealType, RegExp][] = [
  ['breakfast', /早餐|早饭|早点|\bbreakfast\b/i],
  ['lunch', /午餐|午饭|中饭|中餐|\blunch\b/i],
  ['dinner', /晚餐|晚饭|\bdinner\b|\bsupper\b/i],
  ['snack', /加餐|夜宵|宵夜|下午茶|零食|\bsnacks?\b/i],
];
const DAY_PARTS: [MealType, RegExp][] = [
  ['breakfast', /早上|早晨|清晨|上午|一早|\bmorning\b/i],
  ['lunch', /中午|\bnoon\b/i],
  ['snack', /下午|半夜|夜里|凌晨|睡前|\bafternoon\b/i],
  ['dinner', /傍晚|晚上|\bevening\b|\btonight\b/i],
];

/** Two parts of one day, each with a count of its own */
const PART_OF_DAY = /(?:早上|上午|中午).*(?:中午|下午|傍晚|晚上)|\bmorning\b.*\b(?:afternoon|evening|night)\b/s;

const WATER = /^(?:白开|凉白开|温开|开|白|温|热|冰|凉|矿泉|纯净|饮用|苏打|气泡|柠檬片)?水$|^凉白开$|^农夫山泉$|^怡宝$|^百岁山$|^(?:plain |sparkling |ice )?water$/i;
const WATER_ML: Record<string, number> = { 杯: 250, 大杯: 400, 小杯: 200, 瓶: 500, 大瓶: 1500, 小瓶: 330, 壶: 1000, 罐: 330, 听: 330, 口: 30, cup: 240, 碗: 300, 桶: 1500 };

function waterMl(amounts: Amount[]): number {
  const weight = amounts.find((a) => a.unit === 'ml' || a.unit === 'g');
  const count = amounts.find((a) => a !== weight);
  if (weight) return weight.n * (count && CONTAINER.test(count.unit) ? count.n : 1);
  if (!count || count.vague) return 250 * (count?.n ?? 1);
  if (!count.unit) return count.n <= 10 ? count.n * 250 : count.n;
  return count.n * (WATER_ML[(count.size ?? '') + count.unit] ?? WATER_ML[count.unit] ?? 250);
}

/** Weighed before cooking. Meat loses water; its energy per 100 g goes up by about this much */
const RAW = /生重|生的|未煮|煮前|下锅前|(^|[^一-龥])生(?=[鸡牛猪羊鱼虾肉])|\braw\b/gi;
const RAW_MEAT = 0.87;

const COMPANY = '(?:男朋友|女朋友|朋友|同事|家人|对象|老公|老婆|室友|同学|闺蜜|孩子|客户|领导|老板|亲戚|爸妈|父母|妈妈|爸爸|兄弟)';

/** Things people type that are not a record of anything */
const CHATTER = /请客|^(?:什么|啥|多少|体重|体脂率?|步数|[腰臀胸臂]围|大?腿围?|睡眠|运动|weight|steps|sleep)$|^休息(?:日|了|一天)?$|^(?:高|低|无|断)?碳水?(?:日|饮食)?$|血糖|状态|体重(?:降|掉|涨|升|没变|不变|稳)|心情|好累|好饿|好困|太饿|太困|不舒服|减肥|加油|醒了?|上床|下班|上班|开会|出差|生理期|姨妈|便秘|失眠|没胃口|断食|禁食|\bfast(?:ed|ing)\b|\btoo much\b|\bstuffed\b|\b(?:rest|cheat) day\b|\bday off\b/i;
const DID_NOT = /(?:没有?|不|未|忘(?:了|记)?)(?:怎么|想|打算|来得及|去|再|好好)?(?:吃|喝|练|健身|运动|训练|锻炼|跑|动)|(?:想|馋)(?:吃|喝)|差点(?:儿|就)?(?:吃|喝)|拒绝|戒[了掉]|(?:^|[^没能])忍住|\b(?:skipped|missed|no|didn'?t|did not|haven'?t|don'?t)\s+(?:(?:the|my|any|a|go to|do|get)\s+)*(?:breakfast|lunch|dinner|snacks?|alcohol|work(?:ing)? ?outs?|exercis(?:e|ing)|gym|run(?:ning)?|training|walk(?:ing)?|eat(?:ing)?|have|drink(?:ing)?)\b/i;
const DID = /(?:吃|喝|来|点|炫|啃|练|跑|走|骑|游)了|\b(?:had|ate|drank|ran|walked|just)\b/i;

/** The part of a clause that did happen: "没吃米饭喝了杯牛奶" is a glass of milk */
function whatHappened(text: string): string | null {
  const no = DID_NOT.exec(text);
  if (!no) return text;
  const before = text.slice(0, no.index);
  const after = text.slice(no.index + no[0].length);
  const yes = DID.exec(after);
  const kept = `${DID.test(before) ? before : ' '} ${yes ? after.slice(yes.index) : ''}`;
  return kept.trim() ? ` ${kept} ` : null;
}

function readClock(text: string): { minutes: number; rest: string } | null {
  // The 2 in "8点2个鸡蛋" counts the eggs
  const m =
    /(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?::(\d{2})(?!\d)|点(半|一刻|三刻|(\d{1,2}(?![\d.]|\s*(?:[个颗粒只片块碗杯份勺袋根盒罐盘把瓶包克串条斤两]|毫升|公里|ml|g|km))|[一二三四五]?十[一二三四五六七八九]?)分?|钟|整)?(?!点|儿|心))/.exec(text)
    ?? /()(\d{1,2})(?::(\d{2}))?\s*([ap]m)\b/i.exec(text);
  if (!m) return null;
  const part = m[1] ?? '';
  // "吃了一点米饭" is an amount, not one o'clock
  if (m[2] === '一' && !m[3] && !m[4] && !/凌晨|中午|下午/.test(part)) return null;
  let h = parseChineseNumber(m[2]);
  if (h === null || h > 24) return null;
  const ampm = /^[ap]m$/i.test(m[4] ?? '') ? m[4].toLowerCase() : '';
  const min = m[3] ? Number(m[3]) : m[4] === '半' ? 30 : m[4] === '一刻' ? 15 : m[4] === '三刻' ? 45 : m[5] ? (parseChineseNumber(m[5]) ?? 0) : 0;
  if (min > 59) return null;
  if ((/下午|傍晚|晚上|夜里/.test(part) || ampm === 'pm') && h < 12) h += 12;
  if (part === '中午' && h < 11) h += 12;
  if ((part === '凌晨' || ampm === 'am') && h === 12) h = 0;
  return { minutes: (h % 24) * 60 + min, rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`.trim() };
}

/** Minutes in "40分钟", "一个半小时", "1小时20分" */
const DURATION = new RegExp(
  `(?:(${NUMBER})\\s*个?(半)?\\s*(?:小时|钟头|hours?|hrs?|h)(?![a-z])\\s*)?(?:(${NUMBER})\\s*(?:分钟|分|minutes?|mins?|min)(?![a-z]))?`,
  'gi',
);
function takeMinutes(text: string): { minutes: number; rest: string } | null {
  for (const m of text.matchAll(DURATION)) {
    if (!m[0]) continue;
    const hours = m[1] ? (parseChineseNumber(m[1]) ?? 0) + (m[2] ? 0.5 : 0) : 0;
    const minutes = Math.round(hours * 60 + (m[3] ? (parseChineseNumber(m[3]) ?? 0) : 0));
    if (minutes > 0) return { minutes, rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}` };
  }
  return null;
}

const ACTIVITY = new RegExp(`${SPORTS.map(([, re]) => re.source).join('|')}|睡了?|\\bsle(?:pt|ep)\\b`, 'gi');
const SPELL = /分钟|小时|钟头|公里|千米|\d\s*(?:km|k|mins?|minutes?|h|hrs?|hours?|miles?)\b/i;

/** "快走40分钟睡了7小时" says how long for each. Cut so that every number stays beside its own activity. */
function oneSportEach(clause: string): string[] {
  const words = [...clause.matchAll(ACTIVITY)].map((m) => ({
    at: m.index, end: m.index + m[0].length, kind: SPORTS.find(([, re]) => re.test(m[0]))?.[0] ?? 'sleep',
  }));
  if (!SPELL.test(clause) || new Set(words.map((w) => w.kind)).size < 2) return [clause];
  // "40分钟快走 30分钟力量" has the numbers first
  const cuts = SPELL.test(clause.slice(0, words[0].at)) ? words.map((w) => w.end) : words.map((w) => w.at);
  const pieces = [0, ...cuts].map((from, i) => clause.slice(from, cuts[i] ?? clause.length));
  const out: string[] = [];
  let ahead = '';
  for (const piece of pieces) {
    // "健身房跑步40分钟": a word without a number goes with the next one
    if (SPELL.test(piece)) {
      out.push(ahead + piece);
      ahead = '';
    } else ahead += piece;
  }
  if (/睡|\bsle(?:pt|ep)\b/i.test(ahead)) out.push(ahead);
  else out[out.length - 1] += ahead;
  return out;
}

const HOUR = '(\\d{1,2}|[一二两三四五六七八九十]{1,3})[点:](半|一刻|三刻|\\d{1,2}|[一二三四五]?十[一二三四五六七八九]?)?分?(?:多|钟|左右)?\\s*';
/** "11点半睡，7点45起" */
const BED_TO_WAKE = new RegExp(`${HOUR}(?:才|就)?(?:睡|入睡|上床).*?${HOUR}(?:就|才|又|自然)?(?:起|醒)`);

/** What takes time without being exercise */
const IDLE = /^(?:开了?会|开车|坐车|上班|加班|下班|通勤|排队|工作|学习|休息|按摩|桑拿|看(?:电影|电视|书|剧)|玩(?:手机|游戏))/;
const NOT_ACTIVE = /[吃喝等煮炖烤蒸炒焖煎泡腌睡躺坐看玩排洗热晒放剩过后前]|开会|开车|上班|加班|下班|通勤|工作|学习|休息|按摩|桑拿|微波/;
/** A character that names a way of moving: 站桩, 蹦床课, 呼啦圈, 战绳 */
const ACTIVE = /[课操舞拳功桩球练跑跳走游骑滑爬蹦摇圈绳踢]/;
/** Steady movement of no particular kind, a little below a brisk walk */
const OTHER_MET = 4;

const WEEKDAYS = '日一二三四五六';
/** The day a clause names, as an offset from "today", or null when it names none */
function readDay(text: string, today: string): { offset: number; night: boolean; rest: string } | null {
  const words: [RegExp, number, boolean][] = [
    [/大前天/, -3, false], [/前晚|前天晚上/, -2, true], [/前天/, -2, false],
    [/昨晚上?|昨夜|昨天晚上|\blast night\b/i, -1, true], [/昨天|昨日|昨早|\byesterday\b/i, -1, false],
    [/今天|今日|今早|今晚|\btoday\b|\bthis (?:morning|afternoon|evening)\b|\btonight\b/i, 0, false],
  ];
  for (const [re, offset, night] of words) {
    const m = re.exec(text);
    if (!m) continue;
    // Keep the time of day: 昨晚 is still dinner, 今早 is still morning
    const keep = /晚|夜|night|evening/i.test(m[0]) ? ' 晚上 ' : /早|morning/i.test(m[0]) ? ' 早上 ' : ' ';
    return { offset, night, rest: text.replace(re, keep) };
  }
  const base = Date.parse(`${today}T00:00:00Z`);
  const back = (ms: number) => Math.round((ms - base) / 86_400_000);
  const [found] = findDates(text);
  if (found) {
    const { year = Number(today.slice(0, 4)), month, day, at, end } = found;
    let when = Date.UTC(year, month - 1, day);
    if (when > base && !found.year) when = Date.UTC(year - 1, month - 1, day);
    if (when <= base) return { offset: back(when), night: false, rest: `${text.slice(0, at)} ${text.slice(end)}` };
  }
  const week = /(上)?(?:周|星期|礼拜)([一二三四五六日天])/.exec(text);
  if (week) {
    const dow = new Date(base).getUTCDay();
    const want = WEEKDAYS.indexOf(week[2] === '天' ? '日' : week[2]);
    // "上周三" is in the week before this one, which starts on Monday
    const offset = week[1] ? -(((dow + 6) % 7) + 7) + ((want + 6) % 7) : -((dow - want + 7) % 7);
    return { offset, night: false, rest: text.replace(week[0], ' ') };
  }
  if (/周末/.test(text)) {
    const dow = new Date(base).getUTCDay();
    return { offset: dow === 6 ? 0 : -dow, night: false, rest: text.replace(/上?周末/, ' ') };
  }
  return null;
}

/** Words around an amount that name nothing */
const AROUND_AMOUNT = /不大|不小|挺大|很大|不多|大概|大约|差不多|左右|一共|总共|估计|应该|可能|[用耗]时|花了|[吃喝用]了|[约共就只才有了的吧啊]|\babout\b|\baround\b|\broughly\b/gi;
const TOTAL = /一共|总共|合计|共计|加起来|全部|总热量|[吃喝]了|摄入|\btotal\b|\baltogether\b/i;
const AROUND_ENERGY = /合计|共计|加起来|全部|总热量|热量|摄入|消耗|燃烧|\btotal\b|\baltogether\b|\bburn(?:ed|t)?\b/gi;
const NOT_A_THING = new RegExp([...MEAL_WORDS, ...DAY_PARTS].map(([, re]) => re.source).join('|'), 'gi');
const INCHES = /(\d{1,2})\s*-?\s*(?:英?寸|inch(?:es)?)的?/i;
const hasNumber = (s: string) => {
  const rest = s.replace(INCHES, ' ');
  return /\d/.test(rest) || findAmounts(rest).length > 0;
};
const isTime = (s: string) => /小时|钟头|分钟|\d\s*(?:mins?|minutes?|h|hrs?|hours?)\b/i.test(s);

/** "鸡胸一块，约180g": the weight of what was just counted */
const isWeighed = (s: string) => findAmounts(s).length === 1 && /^(?:g|ml)$/.test(findAmounts(s)[0].unit);
const counts = (s: string) => {
  const all = findAmounts(s);
  return all.every((a) => a.unit !== 'g' && a.unit !== 'ml' && a.unit !== 'kcal') ? all.length : 0;
};

const DISTANCE_ONLY = new RegExp(`^(?:距离|总?共|一共|大?约|\\s)*${NUMBER}\\s*(?:公里|千米|km|米|miles?)(?:左右|多|\\s)*$`, 'i');

const energyIn = (s: string) => findAmounts(s).find((a) => a.unit === 'kcal');
/** "估计吃了1500大卡", "中午800大卡" */
const isEnergyOnly = (s: string) =>
  energyIn(s) !== undefined && !/[a-z一-龥]/i.test(cut(s, findAmounts(s)).replace(AROUND_ENERGY, ' ').replace(NOT_A_THING, ' ').replace(AROUND_AMOUNT, ' '));

function isAmountOnly(clause: string): boolean {
  const plain = clause
    // DURATION can match nothing at all
    .replace(DURATION, (m) => (m ? ' ' : ''))
    .replace(new RegExp(`${NUMBER}\\s*(?:公里|千米|km|k|米|m|万?步|steps?|miles?)(?![a-z])`, 'gi'), ' ');
  return hasNumber(clause) && !/[a-z一-龥]/i.test(cut(plain, findAmounts(plain)).replace(AROUND_AMOUNT, ' '));
}

/**
 * Dictation puts commas where people breathe: "米饭，半碗", "跑步，40分钟". A clause that is only
 * an amount goes back to the thing before it, or to the one after it when nothing came before.
 */
function rejoinAmounts(clauses: string[]): string[] {
  const out: string[] = [];
  let ahead = '';
  for (const clause of clauses) {
    const before = out.at(-1);
    // "不大，200克左右"
    if (!/[a-z一-龥\d]/i.test(clause.replace(AROUND_AMOUNT, ' '))) continue;
    // "两个包子，豆沙的" says what kind. Sugar changes the numbers, so that one is read
    if (before !== undefined && /^[一-龥]{1,6}的$/.test(clause) && !/糖|冰/.test(clause)) continue;
    const named = before !== undefined && /[a-z一-龥]/i.test(before.replace(NOT_A_THING, ' ').replace(AROUND_AMOUNT, ' '));
    if (!isAmountOnly(clause) || isEnergyOnly(clause)) {
      out.push(`${ahead}${clause}`);
      ahead = '';
    } else if (named && (!hasNumber(before) || (isTime(clause) && !isTime(before)) || (isWeighed(clause) && counts(before) === 1))) out[out.length - 1] = `${before} ${clause}`;
    else if (!named) ahead = `${ahead}${clause} `;
    else out.push(clause);
  }
  if (ahead) out.push(ahead.trim());
  return out;
}

// ---------------------------------------------------------------- the sentence

/** "1. 鸡蛋 2个", "① 鸡蛋两个": the number of a line in a list is not an amount */
export function withoutNumbering(input: string): string {
  const oneLine = /(?:^|\s)1\s*[.、)）．]\s*[^\d\s][\s\S]*\s2\s*[.、)）．]\s*[^\d\s]/.test(input);
  return input
    .replace(/[①-⑳]\s*/g, '\n')
    .replace(/(^|[\n;；])[ \t]*[(（]?(?:[12]?\d|30)\s*[.、)）．][ \t]*(?=[^\d\s])/g, '$1')
    .replace(oneLine ? /(?:^|\s)(?:[12]?\d|30)\s*[.、)）．]\s*(?=[^\d\s])/g : /(?!)/, '\n')
    .replace(/第[一二三四五六七八\d]+[餐顿]\s*[:：]?/g, ' ');
}

/** "12/20 晚饭" as "12月20日 晚饭", so that nothing below takes the day for an amount */
const spellDates = (text: string) =>
  findDates(text).reduceRight((s, d) => `${s.slice(0, d.at)} ${d.year ? `${d.year}年` : ''}${d.month}月${d.day}日 ${s.slice(d.end)}`, text);

const inDigits = (_: string, before: string, n: string) => `${before}${parseChineseNumber(n) ?? n}`;

/** Meals named after how they were cooked, when the list says what was in them: counting both is counting twice */
const MADE_OF: Record<string, RegExp> = {
  'bbq-skewers': /串|烤|板筋|脆骨|腰子|生蚝|韭菜|鸡胗|鸡翅|鸡爪|茄子/,
  'korean-bbq': /五花|牛舌|牛肋|肥牛|牛小排|梅花肉|猪颈|烤/,
  'spicy-hotpot': /毛肚|百叶|肥牛|肥羊|牛肉|羊肉|虾滑|丸|黄喉|鸭血|鸭肠|午餐肉|冻豆腐|豆皮|宽粉|金针菇|藕|肉卷/,
  'hotpot-beef-clear': /毛肚|百叶|肥牛|肥羊|牛肉|羊肉|虾滑|丸|黄喉|鸭血|午餐肉|冻豆腐|豆皮|宽粉|金针菇|藕|肉卷/,
};

/** A heading that says when, or that is a figure itself */
const HAS_MEANING = new RegExp([...MEAL_WORDS, ...DAY_PARTS, ...SPORTS].map(([, re]) => re.source).join('|') + '|体重|体脂|睡|步|水|围', 'i');

export function parseQuickLog(input: string, ctx: QuickLogContext): QuickItem[] {
  const unit = ctx.weightUnit ?? 'kg';
  const text = spellDates(spokenDecimals(withoutNumbering(input).normalize('NFKC')))
    .replace(/⁄/g, '/')
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '')
    .replace(/[()[\]{}【】「」『』<>《》]/g, ' ')
    // Brand names with a number in them would read as an amount
    .replace(/三只松鼠|五芳斋|7-eleven|一点点(?=[奶四波红绿乌抹珍])/gi, ' ')
    .replace(/(^|\D)7-?11(?!\d)/g, '$1 ')
    .replace(/(^|[^\d.])0\s*(?:糖|卡糖?)/g, '$1无糖')
    // "火锅：肥牛200g 毛肚100g", "三明治：两片吐司、一个鸡蛋" list what was in it. "汉堡：1个" does not
    .replace(/(^|[^一-龥])[一-龥]{0,3}?(?:火锅|烧烤|烤肉|麻辣烫|冒菜|麻辣香锅|沙拉|三明治|三文治|汉堡|卷饼|能量碗|轻食|健身餐|减脂餐|增肌餐|工作餐|便当|盒饭|奶昔|外卖|自助餐?|sandwich|salad|smoothie|bowl):\s*(?=([^,、;。\n]*))/gi,
      (all: string, before: string, first: string) => (/[a-z一-龥]/i.test(cut(first, findAmounts(first))) ? `${before} ` : all))
    // "喝了800"
    .replace(/喝了?\s*(?:大概|约|差不多)?\s*(\d{3,4})(?=\s*(?:$|[,;。\n]))/g, '喝水$1')
    // "和客户吃饭" is having a meal, not having rice
    .replace(/(没有?|不|未|想|别|怎么)?(?:出去)?吃饭(?=$|[\s,;。了的时])/g, (all: string, no?: string) => (no ? all : ' '))
    // "体重又涨了，72.3"
    .replace(/(体重)(?:又|还|再|终于|已经)*(?:涨|降|掉|升|跌|轻|重|瘦|胖)了一?点?[,\s]+(?=\d{2,3}(?:\.\d+)?(?:\s|$|[,;。k公斤]))/g, '$1')
    // "体重74.3 比昨天降了0.3" is about today
    .replace(/比(?:昨[天日晚]|前天|上周|上个?星期|上次|上个?月|之前|早上|去年)[^,;。\n]*/g, ' ')
    // "健身餐：牛肉150g 土豆200g": what the rest is called
    .replace(/(^|[\s,;。])([一-龥]{2,8}):\s*(?=([^,、;。\n]*))/g, (all: string, before: string, name: string, first: string) => {
      const says = /[a-z一-龥]/i.test(cut(first, findAmounts(first))) && !isNote(first.trim(), ctx.catalog);
      const matters = isKnownName(name, ctx.catalog) || readDay(` ${name} `, ctx.date) !== null || HAS_MEANING.test(name);
      return says && !matters ? `${before} ` : all;
    })
    // "核心：卷腹3组"
    .replace(/(^|[\s,;。+、&和])(?:核心|胸|背|腿|肩|手臂|臀|三头|二头|腹|有氧|力量|热身|练后餐|练前餐):(?=\s*[^\d\s])/g, '$1')
    // "喝水 300 + 500 + 250"
    .replace(/(^|[^\d.])(\d{3,4}(?:\s*\+\s*\d{3,4})+)(?![\d.])/g, (_, before: string, sum: string) => `${before}${sum.split('+').reduce((n, x) => n + Number(x), 0)}`)
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    // "一万两千三百步", "体重一百四十二斤"
    .replace(/()([一二两三四五六七八九十][零一二两三四五六七八九十百千万]+)(?=多?\s*步)/g, inDigits)
    .replace(/((?:体重|净重|称了?|上秤|空腹)[是为到了:\s]*)([一二三四五六七八九十百零两]{2,})/g, inDigits)
    .replace(/()([一二三四五六七八九][零一二两三四五六七八九十百]{2,})(?=\s*(?:斤|公斤|千克|kg))/gi, inDigits)
    .replace(/(?:都|全)?(?:做到|练到|直到|到|至)?力竭/g, ' ')
    .replace(/(?:[一二两三四五\d]+|几)?顿(?:饭|正餐|大餐)/g, ' ')
    // "体重70点8", with digits around the word
    .replace(/(\d{2,3})点(\d{1,2})(?![\d分点])/g, (all: string, whole: string, part: string) => (Number(whole) > 24 ? `${whole}.${part}` : all))
    // "早餐320 午餐650"
    .replace(/(早餐|早饭|午餐|午饭|晚餐|晚饭|加餐|夜宵|\b(?:breakfast|lunch|dinner|snacks?))\s*:?\s*(\d{2,4})(?=\s*(?:$|[,;。\n]|早|午|晚|加餐|夜宵|breakfast|lunch|dinner|snack))/gi, '$1 $2大卡')
    // "热量350", and "米饭和麻辣香锅一共900大卡"
    .replace(new RegExp(`热量\\s*(?:大概|大约|约|是|有|:)?\\s*(\\d{2,4})(?![\\d.]|\\s*(?:${ENERGY}))`, 'gi'), '$1大卡')
    .replace(new RegExp(`([^\\s,;。!])\\s*(?=(?:一共|总共|合计|共计|加起来|总热量)[^,;。\\d]{0,6}\\d+\\s*(?:${ENERGY}))`, 'gi'), '$1,')
    // "昨晚11点睡，早上7点起" is one night. A nap is not: it would replace the night in the diary
    .replace(/([点:](?:半|\d{1,2}分?)?[^,;。]{0,3}(?:睡|上床)[^,;。]{0,3})[,;]\s*(?=[^,;。]{0,8}[点:](?:半|\d{1,2}分?)?[^,;。]{0,3}(?:起|醒))/g, '$1 ')
    .replace(new RegExp(`(?:(?:中午|下午)?(?:睡了?个?)?(?:午睡|午觉|午休|小睡|打了?个?盹)(?:睡|休息)?|(?:中午|下午)(?:睡|眯)(?=了?\\D{0,3}\\s*(?:${NUMBER})\\s*个?半?\\s*(?:小时|分钟|分)))了?(?:大概|约|会儿?)?(?:\\s*${NUMBER}\\s*个?半?\\s*(?:小时|分钟|分))?`, 'g'), ' ')
    // "早上七点半起床，昨晚十一点半睡的"
    .replace(new RegExp(`([^,;。\\n]{0,4}?${HOUR}(?:就|才|又|自然)?(?:起床?|醒)了?)[,;\\s]+([^,;。\\n]{0,4}?${HOUR}(?:才|就)?(?:睡|上床)[的着了]*)`), (_: string, up: string, _h: string, _m: string, bed: string) => `${bed} ${up}`)
    .replace(/\b(?:(?:took|had) )?(?:an? )?(?:\d+[ -]?(?:min(?:ute)?|h(?:ou)?r?)s? )?nap(?:ped)?(?: for \d+ (?:min(?:ute)?|h(?:ou)?r?)s?)?\b/gi, ' ')
    .replace(/([大中小])薯(?![条片饼泥塔角格])/g, '$1份薯条')
    .replace(/(?:跑(?:完|了)?个?)?(半|全)(?:程)?马(?:拉松)?(?=[\s,;。]|$)/g, (_, half: string) => `跑步${half === '半' ? 21 : 42}公里`)
    // Scales and watches tell more than the diary holds
    .replace(/(?:肌肉[量率]?|骨骼肌[量率]?|内脏脂肪(?:等级)?|基础代谢|水分率?|骨量|\bbmi\b|身体年龄|蛋白率)\s*(?:是|为|:)?\s*\d+(?:\.\d+)?\s*(?:kg|公斤|斤|%|千卡|大卡|岁|级)?/gi, ' ')
    .replace(/(?:均速|平均速度|平均配速|步频|爬升)\s*\d+(?:[.:'′]\d+)?\s*(?:km\/h|米|m)?/gi, ' ')
    // "腰围减了1cm，现在78"
    .replace(/([腰臀胸臂腿]围)(?:又|也)?(?:减|瘦|小|降|涨|粗|细|少|大)了?\s*(?:\d+(?:\.\d+)?\s*(?:cm|厘米|公分)?)?[,\s]*(?:现在|目前|到了?|变成|是)\s*(?=\d{2,3})/g, '$1')
    .replace(/空杆/g, '20kg ')
    // How fast or how steep is not how far or how long
    .replace(/(?:速度|时速)?\s*\d+(?:\.\d+)?\s*(?:公里\/小时|公里每小时|km\/h|kph|mph)|(?:速度|时速|坡度)\s*\d+(?:\.\d+)?\s*%?/gi, ' ')
    // "打奶昔" is what they did with the things before it
    .replace(/(\S)\s*(?:一起|混合)?(?:打|榨|搅)(?:碎|匀)?成?了?(?:一?杯|个)?(?:奶昔|果汁|糊|汁)(?=[\s,;。]|$)/g, '$1 ')
    .replace(/(早餐|早点|早饭)(?:店|铺|摊子?|车)(?:里|上|那)?(?:买|吃|点)?的?/g, '$1 ')
    // "美式一杯，加奶": a splash of it, not a glass
    .replace(/((?:咖啡|美式|红茶)[^,;。]*)[,;]\s*(?=加(?:了|点|一点)*(?:牛|鲜)?奶(?:[,;。\s]|$))/g, '$1 ')
    .replace(/\b(half )?(?:an? |one )?(?=(?:gallons?|quarts?|pints?)\b)/gi, (all: string, half?: string) => (half ? '0.5 ' : all ? '1 ' : ''))
    .replace(/\bhalf an hour\b/gi, '30 min')
    .replace(/\b(\d+)\s*h(?:rs?)?\s*(\d{1,2})\s*m\b/gi, '$1 h $2 min')
    .replace(/\b(?:an|one) hour and a half\b/gi, '90 min')
    .replace(/\b(?:an|one) hour\b/gi, '60 min')
    .replace(/\b(?:chick-fil-a|in-n-out)(?:'s)?\b(?=\s+[a-z])/gi, ' ')
    .replace(/\b(latte|cappuccino) with (?:oat|almond|skim|nonfat|soy) ?milk\b/gi, 'oat milk latte')
    .replace(/\b(?:half|less) sugar\b/gi, '半糖')
    .replace(/\b(?:no|zero) sugar\b|\bsugar[- ]free\b|(?:不另外?|不|没有?|不用|别)[加放]糖/gi, '无糖')
    .replace(/(?:不要?|没有?|别)[加放要][一-龥]{1,3}/g, ' ');

  let date = ctx.date;
  let lastNight = false;
  let mealType: MealType = ctx.mealType ?? guessMealType(ctx.minutes ?? ctx.nowMinutes);
  let minutes: number | null = ctx.minutes ?? null;
  let placed: { placed?: true } = {};
  const items: QuickItem[] = [];
  /** Where the foods of the latest clause that had any begin */
  let lastEaten = 0;
  /** Sports given with no time or distance */
  const untimed = new Set<QuickItem>();
  const near = (kg: number) => (ctx.lastWeightKg ? Math.abs(kg - ctx.lastWeightKg) / ctx.lastWeightKg < 0.12 : false);

  // Sets come out first: commas and spaces separate them, and would cut them up below
  const liftedOn = new Set<string>();
  const withoutLifts = (text.match(/[^;；。!\n]*[;；。!\n]|[^;；。!\n]+$/g) ?? [])
    .map((line) => {
      const { lifts, missing, rest } = readLifts(line, liftUnit(unit));
      const day = lifts.length ? readDay(` ${line} `, ctx.date) : null;
      const on = day ? addDaysIso(ctx.date, day.offset) : ctx.date;
      for (const lift of lifts) items.push({ kind: 'lift', raw: line.trim(), lift, missing: missing.get(lift.id) ?? {}, date: on });
      if (lifts.length) liftedOn.add(on);
      return rest;
    })
    .join('');

  // Cut before each meal word so "早餐鸡蛋午餐牛肉面" becomes two clauses
  const cutUp = withoutLifts
    .replace(/(没有?|不|未|忘[了记]?|怎么|想)?(早餐|早饭|午餐|午饭|中饭|晚餐|晚饭|加餐|夜宵|宵夜|下午茶|体重|喝水|步数)/g, (all: string, no: string | undefined, word: string) => (no ? all : `\n${word}`))
    .replace(/(\S\s*)(早上|中午|下午|晚上)(?=吃|喝|又|还|来|\s*\d{2,3}(?:\.\d+)?\s*(?:kg|公斤|斤)(?!\s*[一-龥]))/g, '$1\n$2')
    .split(/[,;；。!\n]+|\.(?=\s|$)/)
    .map((c) => c.trim())
    .filter(Boolean);

  for (const clause of rejoinAmounts(cutUp).flatMap(oneSportEach)) {
    let rest = ` ${clause} `;
    const sofar = items.length;
    const take = (re: RegExp): RegExpExecArray | null => {
      const m = re.exec(rest);
      if (m) rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`;
      return m;
    };

    const day = readDay(rest, ctx.date);
    if (day) {
      rest = day.rest;
      date = addDaysIso(ctx.date, day.offset);
      lastNight = day.night;
    } else if (lastNight && /早上|早晨|上午|中午|下午|早餐|早饭|午餐|午饭|\bmorning\b|\bbreakfast\b|\blunch\b/i.test(rest)) {
      // "昨晚火锅，早上一杯美式": the morning after
      date = ctx.date;
      lastNight = false;
    }
    const did = whatHappened(rest);
    if (did !== rest) ctx.leftOver?.push(clause);
    if (did === null) continue;
    rest = did;

    // "跑步机40分钟，距离6公里": the same run, already counted by its time
    if (items.at(-1)?.kind === 'exercise' && DISTANCE_ONLY.test(clause)) continue;

    const figure = isEnergyOnly(clause) ? energyIn(clause)!.n : null;
    if (figure !== null) {
      const latest = items.at(-1);
      if (latest?.kind === 'exercise') {
        items[items.length - 1] = { ...latest, kcal: figure };
        continue;
      }
      // For the thing just said, or for the whole meal: whichever the figure fits better
      const eaten = items.flatMap((x, i) => ((x.kind === 'food' || x.kind === 'unknown') && x.kcal === undefined ? [i] : []));
      const newest = eaten.length ? (items[eaten.at(-1)!] as QuickFood) : undefined;
      const meal = eaten.filter((i) => (items[i] as QuickFood).mealType === newest!.mealType && (items[i] as QuickFood).date === newest!.date);
      const last = eaten.filter((i) => i >= lastEaten);
      const sum = (at: number[]) => at.reduce((n, i) => n + (items[i].kind === 'food' ? (items[i] as QuickFood).macros.calories : NaN), 0);
      const off = (at: number[]) => Math.abs(Math.log(figure / sum(at)));
      const whole = TOTAL.test(clause) || off(meal) < off(last);
      if (shareEnergy(items, whole ? meal : last, figure)) continue;
    }

    // --- Body and activity first: they carry their own keywords
    const fat = take(/体脂率?\s*(?:是|为|:)?\s*(\d{1,2}(?:\.\d+)?)\s*%?/) ?? take(/\b(\d{1,2}(?:\.\d+)?)\s*%?\s*body ?fat\b/i);
    const weigh =
      take(/(?:体重|净重|称了?一?下?体?重?|上秤|秤上|空腹|\bweigh(?:t|ed)?(?: in)?(?: at)?)\s*(?:是|为|:|掉到|降到|涨到|升到|回到|到了?|变成|现在|今天|早上|早晨|上午|中午|下午|晚上|\s)*(\d{2,3}(?:\.\d+)?)\s*(kg|公斤|千克|斤|磅|lbs?|pounds?)?(?!\s*[克g个分小\d])/i) ??
      take(/^(?:早上|晚上|现在|目前|刚刚?|又|终于|已经|是|到|\s)*(\d{2,3}(?:\.\d+)?)\s*(kg|公斤|斤|磅|lbs?)?(?:[了啦整多]|左右|\s)*$/i);
    if (weigh) {
      const u = (weigh[2] ?? '').toLowerCase();
      const from: WeightUnit = /kg|公斤|千克/.test(u) ? 'kg' : u === '斤' ? 'jin' : /磅|lb|pound/.test(u) ? 'lbs' : unit;
      const read = (as: WeightUnit) => Number(fromDisplayWeight(Number(weigh[1]), as).toFixed(2));
      // "体重 151" from someone at 75 kg is in 斤, whatever the setting says
      const off = (as: WeightUnit) => Math.abs(read(as) - (ctx.lastWeightKg ?? 0));
      const closest = (['kg', 'jin', 'lbs'] as const).filter((as) => near(read(as))).sort((a, b) => off(a) - off(b))[0];
      const kg = read(u || near(read(from)) ? from : (closest ?? from));
      const named = /体重|净重|称|秤|空腹|weigh/i.test(weigh[0]) || from !== unit || Boolean(u && u !== '斤') || Boolean(fat);
      if (kg >= 25 && kg <= 300 && (named || near(kg))) {
        items.push({ kind: 'weight', raw: weigh[0].trim(), kg, date, ...(fat ? { bodyFatPct: Number(fat[1]) } : {}) });
      }
    } else if (fat) {
      // "体重 75.5，体脂 21"
      const at = items.map((i) => i.kind).lastIndexOf('weight');
      const weight = items[at];
      if (weight?.kind === 'weight') items[at] = { ...weight, bodyFatPct: Number(fat[1]) };
      else items.push({ kind: 'unknown', raw: fat[0].trim(), said: fat[0].trim(), amounts: [], mealType, minutes, ...placed, date });
    }

    for (let measure; (measure = take(/(?:左|右|\bleft |\bright )?(腰围|臀围|胸围|臂围?|(?:手|大|上)臂围?|大腿围?|腿围|\bwaist|\bhips?|\bchest|\barm|\bthigh)\s*(?:是|为|:)?\s*(\d{2,3}(?:\.\d+)?)\s*(cm|厘米|in(?:ch(?:es)?)?)?(?![\d个gk克])/i)); ) {
      const key = measure[1].toLowerCase().replace(/^[手大上](?=臂)/, '');
      const field = ({ 腰: 'waistCm', 臀: 'hipCm', 胸: 'chestCm', 臂: 'armCm', w: 'waistCm', h: 'hipCm', c: 'chestCm', a: 'armCm' } as const)[key[0] as '腰'] ?? 'thighCm';
      const cm = Number(measure[2]) * (/^in/i.test(measure[3] ?? '') ? 2.54 : 1);
      const twin = items.findIndex((x) => x.kind === 'measure' && x.field === field && x.date === date);
      const other = items[twin];
      // "左臂35 右臂36": one figure for both
      if (other?.kind === 'measure') items[twin] = { ...other, raw: `${other.raw} ${measure[0].trim()}`, cm: Math.round((other.cm + cm) * 5) / 10 };
      else items.push({ kind: 'measure', raw: measure[0].trim(), field, cm: Math.round(cm * 10) / 10, date });
    }

    let steps: RegExpExecArray | null = null;
    for (let more; (more =
      take(/(\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*(万|千)\s*([\d一二两三四五六七八九])?\s*(?:千|百)?多?步/) ??
      take(/(?:走了|步数)?\s*(\d+(?:\.\d+)?)\s*(k)?\s*[多来余]?\s*(?:步|steps?\b)/i) ??
      take(/步数\s*(?:是|:)?\s*(\d+(?:\.\d+)?)\s*(万|k|千)?/i)); ) {
      steps = more;
      const scale = more[2] === '万' ? 10_000 : more[2] ? 1000 : 1;
      const n = Math.round((parseChineseNumber(more[1]) ?? 0) * scale + (more[3] ? (parseChineseNumber(more[3]) ?? 0) * (scale / 10) : 0));
      // "9000步 6.2公里": the same walk
      take(/\d+(?:\.\d+)?\s*(?:公里|千米|km)(?![a-z])/i);
      if (n <= 0 || n > 120_000) continue;
      const at = items.findIndex((x) => x.kind === 'steps' && x.date === date);
      const same = items[at];
      // "上午3000步，下午5000步" adds up; "3000步，现在5000步" is a newer count
      if (same?.kind === 'steps') items[at] = { ...same, raw: `${same.raw} ${more[0].trim()}`, steps: PART_OF_DAY.test(text) ? same.steps + n : n };
      else items.push({ kind: 'steps', raw: more[0].trim(), steps: n, date });
    }

    rest = rest.replace(new RegExp(`(?:深度?|浅度?|快速眼动|\\brem\\b)(?:睡眠?)?(?:了|有|:|\\s)*${NUMBER}\\s*个?半?\\s*(?:小时|分钟|h)(?:\\s*${NUMBER}\\s*分钟?)?`, 'gi'), ' ');
    if (/睡|上床|\bsle(?:pt|ep)\b/i.test(rest)) {
      const from = BED_TO_WAKE.exec(rest);
      const fromTo = /\b(\d{1,2})(?::(\d{2}))?\s*(?:pm|am)?\s*(?:to|-|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(?:am|pm)?\b/i.exec(rest);
      const spell = takeMinutes(rest);
      const plain = /(?:睡了?|睡眠|睡觉)\s*(\d{1,2}(?:\.\d+)?)(?![\d:点]|\s*(?:分|个小?半))/.exec(rest);
      let hours = 0;
      if (from) {
        const clock = (h: string, m?: string) =>
          (parseChineseNumber(h) ?? 0) + (m === '半' ? 30 : m === '一刻' ? 15 : m === '三刻' ? 45 : m ? (parseChineseNumber(m) ?? 0) : 0) / 60;
        const gap = clock(from[3], from[4]) - clock(from[1], from[2]);
        hours = (gap + 24) % 12 || 12;
        rest = rest.replace(from[0], ' ');
      } else if (spell) {
        hours = Math.round((spell.minutes / 60) * 100) / 100;
        rest = spell.rest;
      } else if (fromTo) {
        hours = (Number(fromTo[3]) + Number(fromTo[4] ?? 0) / 60 - Number(fromTo[1]) - Number(fromTo[2] ?? 0) / 60 + 24) % 12 || 12;
        rest = rest.replace(fromTo[0], ' ').replace(/\bfrom\b/i, ' ');
      } else if (plain) {
        hours = Number(plain[1]);
        rest = rest.replace(plain[0], ' ');
      }
      rest = rest.replace(/睡得(?:不太?|很|挺|比较|特别|有点)?(?:好|差|香|浅|沉|晚|早|少|够|踏实)|(?:睡眠|睡觉)(?:时间|时长)?|睡了|入睡|睡|\bslept\b|\bsleep\b/gi, ' ');
      if (hours > 0 && hours <= 16) {
        // A night belongs to the morning it ends on, and says nothing about the next clause
        const night = day ? day.offset < 0 : lastNight;
        items.push({ kind: 'sleep', raw: clause, hours: Math.round(hours * 100) / 100, date: night ? addDaysIso(date, 1) : date });
        if (night) lastNight = false;
        if (day || night) date = ctx.date;
      }
    }

    // "练完", "健身后": when they ate, not another session
    const burn = take(new RegExp(`(?:总|共|约)?(?:消耗|燃烧|燃脂|烧了|\\bburn(?:ed|t)?)(?:了|约|大约|大概|差不多|:|\\s)*(${NUMBER})\\s*(?:${ENERGY})?(?![a-z])`, 'i'));
    rest = rest
      .replace(new RegExp(`(?:健身|运动|训练|练|跑步?|游泳|锻炼)(?:完了?|结束)?\\s*${NUMBER}\\s*个?(?:小时|分钟)(?:之|以)?[后内]`, 'g'), ' ')
      .replace(/(?:平均|最大|最高)?心率\S*|配速\S*|消耗\S*|[用耗]时/g, ' ')
      .replace(/(?:健身|运动|训练|练|跑步?|游泳|锻炼)(?:完了?|后|前|结束)(?!.{0,6}(?:分钟|小时|公里))/g, ' ')
      .replace(/\b(?:before|after|pre|post)[- ]?(?:(?:the|my|a|an) )?(?:gym|work(?:ing)? ?outs?|training|run(?:ning)?|swim(?:ming)?|walk(?:ing)?|exercis(?:e|ing)|lifting)\b/gi, ' ');
    const sport = SPORTS.find(([, re]) => re.test(rest));
    if (sport) {
      const [id, words, perKm] = sport;
      const preset = SPORT_BY_ID.get(id)!;
      const spell = takeMinutes(rest);
      if (spell) rest = spell.rest;
      const far = take(new RegExp(`(${NUMBER})\\s*(公里|千米|km|k(?![a-z])|英里|miles?|mi(?![a-z]))(半)?`, 'i'));
      const metres = !far && perKm ? take(/(\d{2,5})\s*(?:米|m(?![a-z]))/i) : null;
      const km = far ? ((parseChineseNumber(far[1]) ?? 0) + (far[3] ? 0.5 : 0)) * (/英里|mi/i.test(far[2]) ? 1.61 : 1) : metres ? Number(metres[1]) / 1000 : 0;
      const jumps = id === 'jump-rope' ? take(/(\d{2,5})\s*(?:个|下|次)/) : null;
      // "一节瑜伽课" is about an hour, "两场篮球" two games
      const times = take(new RegExp(`(${NUMBER})?\\s*([节堂场])`));
      const each = times?.[2] === '场' ? preset.defaultMinutes : 60;
      const spent = energyIn(rest);
      if (spent) rest = cut(rest, [spent]);
      const kcal = burn ? (parseChineseNumber(burn[1]) ?? undefined) : spent?.n;
      const word = take(words);
      const mins = spell?.minutes ?? (km && perKm ? km * perKm : jumps ? Number(jumps[1]) / 110 : times ? each * (parseChineseNumber(times[1] ?? '一') ?? 1) : preset.defaultMinutes);
      // The walk in "走了8000步", "散步8000步" is already counted as steps
      // and "练胸" beside sets names the session those sets make up
      const counted = /^[走骑游][了完]$/.test(word?.[0] ?? '') || (/^(?:brisk-walk|strolling)$/.test(id) && Boolean(steps));
      const real = spell || km || jumps || !(counted || (id === 'strength-training' && liftedOn.has(date)));
      if (real && mins > 0 && mins <= 600) {
        const done: QuickItem = { kind: 'exercise', raw: clause, preset, minutes: Math.max(1, Math.round(mins)), date, ...(kcal && kcal >= 5 && kcal <= 5000 ? { kcal } : {}) };
        items.push(done);
        if (!spell && !km && !jumps && !times) untimed.add(done);
      }
      for (const [, re] of SPORTS) rest = rest.replace(re, ' ');
      rest = rest.replace(/课程?|户外|室内|(?:上|练|做|打|踢|去|参加)了?(?=\s)/g, ' ');
    } else {
      // "站桩20分钟": something done for a while that is no food and no sport on the list
      const spell = takeMinutes(rest);
      const what = spell ? stripFiller(spell.rest.replace(NOT_A_THING, ' ').trim()).replace(/课$/, '') : '';
      // "开会2小时"
      if (spell && IDLE.test(what) && !/[吃喝]/.test(rest)) continue;
      if (spell && spell.minutes <= 600 && /^[一-龥]{2,6}$/.test(what) && ACTIVE.test(rest) && !NOT_ACTIVE.test(rest) && !CHATTER.test(what) && !isKnownName(what, ctx.catalog)) {
        const preset: ExercisePreset = { id: 'other', name: what, enName: what, category: 'cardio', met: OTHER_MET, defaultMinutes: 30, tip: '' };
        items.push({ kind: 'exercise', raw: clause, preset, minutes: spell.minutes, guess: true, date });
        continue;
      }
    }

    // --- When
    const ago = take(new RegExp(`(${NUMBER})\\s*个?\\s*(小时|分钟)(?:之|以)?前`));
    if (ago) {
      // "半小时前喝了杯咖啡"
      minutes = Math.max(0, Math.round(ctx.nowMinutes - (parseChineseNumber(ago[1]) ?? 0) * (ago[2] === '小时' ? 60 : 1)));
      mealType = guessMealType(minutes);
      placed = { placed: true };
    }
    rest = rest.replace(new RegExp(`${NUMBER}\\s*个?\\s*(?:小时|分钟)(?:之|以)?(?:后|内)`, 'g'), ' ');
    const clock = readClock(rest);
    if (clock) {
      rest = clock.rest;
      minutes = clock.minutes;
      mealType = guessMealType(clock.minutes);
      placed = { placed: true };
    }
    const meal = MEAL_WORDS.find(([, re]) => re.test(rest)) ?? (clock || ago ? undefined : DAY_PARTS.find(([, re]) => re.test(rest)));
    if (meal) {
      mealType = meal[0];
      if (!clock && !ago) minutes = null;
      placed = { placed: true };
    }
    for (const [, re] of [...MEAL_WORDS, ...DAY_PARTS]) rest = rest.replace(re, ' ');

    // --- What
    const before = items.length;
    const stated: FoodPiece['stated'] = {};
    // "30g protein" on its own is a scoop of powder; beside an energy figure it is off a label
    if (/蛋白质|碳水|脂肪/.test(rest) || energyIn(text)) {
      for (const [key, re] of LABEL) {
        const m = take(re);
        if (m) stated[key] = Number(m[1] ?? m[2]);
      }
    }
    // "和老婆分了一个披萨": half of it each
    const shared = take(new RegExp(`(?:和|跟|与)\\s*${COMPANY}们?(?:一起)?(?:平分|分着?|分享)(?:了|吃|着)*`)) ?? take(/\b(?:split|shared)\b(?=.*\bwith\b)/i);
    const some = take(/(?:只|就)?[吃喝]了(?:大概|差不多)?(一半|大半|小半|[二三四五六八十]分之[一二三四五])|剩了?(一半)|的(一半|大半|小半|[二三四五六八十]分之[一二三四五])(?=\s|$)|\bate (half)\b/i);
    rest = rest
      .replace(new RegExp(`(?:和|跟)?${COMPANY}们?(?:一起)?`, 'g'), ' ')
      .replace(/\bwith (?:my |a |some |the )?(?:wife|husband|girlfriend|boyfriend|partner|friends?|kids?|son|daughter|mom|dad|coworkers?|colleagues?|roommates?|family)\b/gi, ' ')
      .replace(/(?:别人|老板|客户|领导|朋友|同事|室友)请(?:我|我们)?(?:客)?(?=[吃喝\s])/g, ' ')
      .replace(/[一两三四五六七八九十\d]+个?人/g, ' ')
      .replace(/[吃喝]得(?:比较|很|挺|有点|特别|非常|超|太|不)?(?:清淡|健康|简单|少|多|饱|油腻|油|咸|随便|开心|爽|好|差|晚|早)(?:了|就是|就|只有|只)?/g, ' ')
      .replace(/\b(with|and) (?:an )?((?:fried|boiled|poached) )?egg\b/gi, '$1 an $2egg')
      .replace(/(?:[吃喝]得?)?(?:很|好|太|有点|特别)?(?:撑|饱|过量|好吃|难吃|好喝)(?:了|死了)?|吃多了|喝多了|(?:加|兑|用)(?:点|了)?(?:温|热|冷|冰|白开|凉)?水冲?/g, ' ')
      .replace(/(^|[^气])泡(?:点|了)?(?:温|热|冷|冰|白开|凉)?水冲?/g, '$1 ')
      .replace(/(咖啡|美式|红茶)(.*?)(?:加了?|\+)(?:点|一点)?(?:牛|鲜)?奶/, '$2 咖啡加奶')
      .replace(/加(?=(?:煎|卤|荷包|鸡|茶叶|水煮|溏心)?蛋)/g, '加一个')
      .replace(/加[了点]*糖/g, '加白糖');
    const inches = take(INCHES);
    const uncooked = RAW.test(rest);
    RAW.lastIndex = 0;
    rest = rest.replace(RAW, (_, before: string = '') => `${before} `);
    const hidden = shield(rest, ctx.catalog);
    // "喝了杯奶茶", "加个蛋": one of them
    const counted = hidden.text.replace(/((?:^|[^\d十百几一两半])[吃喝来点加买要整炫啃嗦配尝](?:了|过)?|[炒做煮蒸煎烤炖拌弄热叫订泡冲拿]了|^\s*)(?=(?:大|小)?[个杯碗份盘块片根盒瓶包袋串条张只笼勺罐听颗粒口支桶](?![子面饭心装]))/g, '$1一');
    for (const [n, written] of counted.replace(JOINED, '$1+').split(SEPARATOR).entries()) {
      let part = written ?? '';
      const ahead = n > 0 ? findAmounts(part)[0] : undefined;
      const eaten = items.at(-1);
      if (ahead && ahead.unit !== 'kcal' && eaten?.kind === 'food' && items.length > before && !eaten.amounts.length && /^\s*$/.test(part.slice(0, ahead.at)) && /^\s/.test(part.slice(ahead.end)) && findAmounts(part.slice(ahead.end)).length) {
        // "红烧肉吃了三块 米饭一碗": three of the first, one of the second
        const p = portionOf(eaten.food, [ahead], ctx.usual?.get(eaten.food.id));
        items[items.length - 1] = { ...eaten, amounts: [ahead], grams: p.grams, servingLabel: p.label, macros: macrosFor(eaten.food, p.grams, eaten), portion: p.from };
        part = part.slice(ahead.end);
      }
      const said = part ? findAmounts(part) : [];
      const late = said.filter((a) => a.unit !== 'kcal');
      const f = items.at(-1);
      if (late.length && f?.kind === 'water' && items.length > before && !/[a-z一-龥\ue000-\uf8ff]/i.test(cut(part, said).replace(AROUND_AMOUNT, ' '))) {
        // "500毫升的水喝了3瓶"
        const [amount] = late;
        items[items.length - 1] = { ...f, ml: amount.unit === 'ml' || amount.unit === 'g' ? amount.n : CONTAINER.test(amount.unit) ? Math.round(f.ml * amount.n) : f.ml };
        continue;
      }
      if (said.length && f?.kind === 'food' && items.length > before && !/[a-z一-龥\ue000-\uf8ff]/i.test(cut(part, said).replace(AROUND_AMOUNT, ' '))) {
        // "红烧肉吃了三块", "火锅吃了大概1500大卡": the amount came after the verb
        const p = late.length ? portionOf(f.food, late, ctx.usual?.get(f.food.id)) : { grams: f.grams, label: f.servingLabel, from: f.portion };
        const next: QuickFood = { ...f, amounts: late.length ? late : f.amounts, grams: p.grams, servingLabel: p.label, macros: scaleFoodMacros(f.food, p.grams), portion: p.from };
        const own = said.find((a) => a.unit === 'kcal');
        items[items.length - 1] = own ? statedEnergy(next, own.n) : next;
        continue;
      }
      for (const piece of pairUp(part?.trim() ?? '', hidden.restore, ctx.catalog)) {
        const name = hidden.restore(piece.name);
        const said = stripFiller(name);
        if (!said || !/[a-z一-龥]/i.test(said)) continue;
        const raw = hidden.restore(piece.raw).trim();
        const last = items.at(-1);
        if (isNote(name, ctx.catalog)) {
          // "一杯奶茶，半糖": about the drink they just said
          const [again] = last?.kind === 'food' ? readFoods(`${last.said} ${name}`, ctx.catalog, ctx.words) : [];
          if (last?.kind === 'food' && again) {
            const p = portionOf(again.food, last.amounts, ctx.usual?.get(again.food.id));
            const next: QuickFood = { ...last, food: again.food, said: again.said, grams: p.grams, servingLabel: p.label, macros: scaleFoodMacros(again.food, p.grams), portion: p.from };
            items[items.length - 1] = last.kcal === undefined ? next : statedEnergy(next, last.kcal);
          }
          continue;
        }
        if (WATER.test(said)) {
          const ml = Math.round(waterMl(piece.amounts));
          if (ml >= 20 && ml <= 6000) items.push({ kind: 'water', raw, ml, date });
          continue;
        }
        const base = { raw, said, amounts: piece.amounts, mealType, minutes, ...placed, date };
        const found = readFoods(name, ctx.catalog, ctx.words).map((hit) => (inches ? { ...hit, food: bySize(hit.food, Number(inches[1])) } : hit));
        if (!found.length) {
          if ((said.length >= 2 || /[肉鸭鹅鱼蟹菜瓜果豆酒糕饼粥面饭汤茶奶枣梨桃饺串]/.test(said)) && !CHATTER.test(said)) items.push({ kind: 'unknown', ...base, ...(piece.kcal ? { kcal: piece.kcal } : {}) });
          else ctx.leftOver?.push(said);
          continue;
        }
        const first = items.length;
        // An amount beside several names belongs to the nearest one
        const amountAt = piece.amounts.length && raw.startsWith(name) ? found.length - 1 : 0;
        found.forEach((hit, i) => {
          const amounts = i === amountAt ? piece.amounts : [];
          const p = !amounts.length && hit.grams
            ? { grams: hit.grams, label: `${hit.grams}g`, from: 'typical' as const }
            : portionOf(hit.food, amounts, ctx.usual?.get(hit.food.id));
          const weighedRaw = uncooked && hit.food.category === 'protein' && amounts.some((a) => a.unit === 'g');
          const grams = weighedRaw ? Math.round(p.grams * RAW_MEAT) : p.grams;
          items.push({
            kind: 'food', ...base, said: found.length > 1 ? hit.said : said, amounts,
            food: hit.food, grams, servingLabel: weighedRaw ? `生重${p.label}` : p.label, macros: scaleFoodMacros(hit.food, grams),
            guess: !hit.exact, portion: p.from,
          });
        });
        if (piece.kcal) shareEnergy(items, found.map((_, i) => first + i), piece.kcal);
      }
    }
    if (Object.keys(stated).length) {
      const at = items.map((x) => x.kind === 'food' || x.kind === 'unknown').lastIndexOf(true);
      const eaten = items[at];
      if (eaten?.kind === 'food') items[at] = { ...eaten, stated: { ...eaten.stated, ...stated }, macros: { ...eaten.macros, ...stated } };
      else if (eaten?.kind === 'unknown') items[at] = { ...eaten, stated: { ...eaten.stated, ...stated } };
      else items.push({ kind: 'unknown', raw: clause, said: clause, amounts: [], stated, mealType, minutes, ...placed, date });
    }
    if (figure !== null && items.length === sofar) {
      // "中午800大卡", with nothing about what it was
      const label = MEAL_LABEL[mealType][/[一-龥]/.test(clause) ? 'zh' : 'en'];
      items.push({ kind: 'unknown', raw: clause, said: label, amounts: [], kcal: figure, mealType, minutes, ...placed, date });
    }
    // "两个鸡蛋，一杯": a cup of what?
    if (cutUp.length > 1 && items.length === sofar && isAmountOnly(clause)) items.push({ kind: 'unknown', raw: clause, said: clause, amounts: [], mealType, minutes, ...placed, date });
    const share = some?.slice(1).find(Boolean);
    if (share) {
      const part = share === '大半' ? 0.7 : share === '小半' ? 0.4 : (parseChineseNumber(share) ?? 0.5);
      const at = items.map((i) => i.kind).lastIndexOf('food');
      const f = items[at];
      if (f?.kind === 'food' && (at >= before || items.length === before)) {
        // "披萨吃了三分之一" means of the whole thing, not of a slice
        const whole = f.amounts.length ? f.grams : Math.max(f.grams, f.food.units?.个 ?? 0);
        const grams = Math.max(1, Math.round(whole * (part > 1 ? 0.5 : part)));
        items[at] = { ...f, grams, servingLabel: `${grams}g`, macros: scaleFoodMacros(f.food, grams), portion: 'said' };
      }
    }
    if (shared) {
      for (let i = before; i < items.length; i += 1) {
        const f = items[i];
        if (f.kind !== 'food') continue;
        const grams = Math.max(1, Math.round(f.grams / 2));
        items[i] = { ...f, grams, servingLabel: `${grams}g`, macros: macrosFor(f.food, grams, f, f.grams), portion: 'said' };
      }
    }
    if (items.slice(sofar).some((x) => x.kind === 'food' || x.kind === 'unknown')) lastEaten = sofar;
  }
  // "肯德基，一个汉堡": the shop goes once there is food to show for it, wherever the comma is
  const ate = items.some((i) => i.kind === 'food');
  const listed = (whole: QuickFood, at: number) => {
    const parts = MADE_OF[whole.food.id];
    return parts !== undefined && !whole.amounts.length && whole.kcal === undefined && items.some((x, i) =>
      i > at && (x.kind === 'food' || x.kind === 'unknown') && x.mealType === whole.mealType && x.date === whole.date && parts.test(x.said));
  };
  // "今天有氧，跑步机40分钟": the second says what the first was
  const saidAgain = (one: QuickItem) =>
    one.kind === 'exercise' && untimed.has(one) &&
    items.some((x) => x.kind === 'exercise' && !untimed.has(x) && x.date === one.date && (x.preset.id === one.preset.id || (/有氧|运动|cardio/i.test(one.raw) && x.preset.category !== 'strength')));
  return items.filter((i, at) => !saidAgain(i) && !(ate && ((i.kind === 'unknown' && isShop(i.said)) || (i.kind === 'food' && listed(i, at)))));
}

/** When a meal will be put down as eaten: the hour they said, else now if that fits the meal, else its usual hour */
export function itemMinutes(item: { mealType: MealType; minutes: number | null; date: string }, now: Date): number {
  return item.minutes ?? defaultEatenAt(item.mealType, item.date, now) ?? MEAL_DEFAULT_MINUTES[item.mealType];
}
