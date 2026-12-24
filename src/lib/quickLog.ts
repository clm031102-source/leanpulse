import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { findAmounts, gramsOf, NUMBER, parseChineseNumber, typicalServing, usualUnit, type Amount } from '@/lib/amounts';
import { addDaysIso } from '@/lib/date';
import { guessMealType, MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { liftUnit, readLifts, type LiftGaps } from '@/lib/lifts';
import { isKnownName, isNote, isPlaceOnly, isShop, readFoods, shield, stripFiller } from '@/lib/foodMatch';
import { scaleFoodMacros } from '@/lib/nutrition';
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
  mealType: MealType;
  minutes: number | null;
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
  | { kind: 'exercise'; raw: string; preset: ExercisePreset; minutes: number; date: string }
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
}

// ---------------------------------------------------------------- portions

const CONTAINER = /^[瓶罐听盒袋包杯桶支壶]$/;

/** Grams for one food from everything said about its amount */
export function portionOf(food: FoodItem, amounts: Amount[], usual?: number): { grams: number; label: string; from: QuickFood['portion'] } {
  const weight = amounts.filter((a) => a.unit === 'g' || a.unit === 'ml').at(-1);
  const count = amounts.filter((a) => a !== weight).at(-1);
  const done = (grams: number, label: string | null, from: QuickFood['portion']) => {
    // Capsules weigh about a gram; everything else rounds to whole grams
    const g = grams < 5 ? Math.round(grams * 10) / 10 : Math.round(grams);
    const safe = Math.max(0.1, Math.min(5000, g));
    return { grams: safe, label: label === null ? `${safe}g` : `${label} (${safe}g)`, from };
  };
  if (weight) {
    // "两瓶500ml的可乐" is a litre, "两个鸡蛋120克" is 120 g
    const times = count && (weight.each || count.times || (CONTAINER.test(count.unit) && weight.n <= 1500)) ? count.n : 1;
    const grams = weight.n * times;
    return done(grams, times > 1 ? `${show(count!.n)}${count!.unit}` : null, 'said');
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

function show(n: number): string {
  return n === 0.5 ? '半' : String(Math.round(n * 100) / 100);
}

// ---------------------------------------------------------------- cutting a sentence into foods

const SEPARATOR = new RegExp(
  [
    '[+＋、&|]+|/(?!\\d)',
    '\\s*(?:还有|以及|加上|外加|然后|另外|接着|后来)\\s*',
    '(?:又|还|再)?(?:吃|喝|点|来|买)了',
    '(?:又|还|再)(?=[吃喝来加点])',
    '\\s+(?:and|with|plus|then)\\s+',
    '(?<=[一-龥\\ue000-\\uf8ffa-z)）\\d])(?:和|跟|加|配|与|及|夹|蘸|搭配?)(?=[一-龥\\ue000-\\uf8ffa-z\\d])',
  ].join('|'),
  'i',
);

interface Piece {
  name: string;
  amounts: Amount[];
  raw: string;
}

type Token = { start: number; end: number; text?: string; amount?: Amount; only?: boolean };

/** Pair up names and amounts, whichever comes first: "两个鸡蛋一杯豆浆", "鸡蛋两个 豆浆一杯" */
function pairUp(text: string, restore: (s: string) => string, catalog: FoodItem[]): Piece[] {
  const tokens: Token[] = [];
  const pushText = (from: number, to: number) => {
    // A space next to a Chinese character starts another food; inside English it does not
    const re = /[^\s]+(?:[ ](?=[\x21-\x7e])(?<=[\x20-\x7e]{2})[\x21-\x7e]+)*/g;
    for (const m of text.slice(from, to).matchAll(re)) {
      if (/[a-z一-龥\ue000-\uf8ff]/i.test(m[0])) tokens.push({ start: from + m.index, end: from + m.index + m[0].length, text: m[0] });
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
    if (!t.text || aside || isPlaceOnly(said) || !stripFiller(said) || (names.length > 1 && isShop(said))) tokens.splice(tokens.indexOf(t), 1);
  });
  if (!tokens.length) return [];

  const amountFirst = Boolean(tokens[0].amount);
  const isWeight = (a: Amount) => a.unit === 'g' || a.unit === 'ml';
  const takes = (p: Piece | undefined, a: Amount) => p !== undefined && (p.amounts.length === 0 || (p.amounts.length === 1 && isWeight(p.amounts[0]) !== isWeight(a)));
  const out: (Piece & { start: number; end: number })[] = [];
  let held: Token[] = [];
  tokens.forEach((t, i) => {
    if (t.text !== undefined) {
      const start = held[0]?.start ?? t.start;
      out.push({ name: t.text, amounts: held.map((h) => h.amount!), raw: '', start, end: t.end });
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
  return out.map((p) => ({ name: p.name, amounts: p.amounts, raw: text.slice(p.start, p.end) }));
}

/** What is left of a text once the amounts are taken out */
function cut(text: string, amounts: { at: number; end: number }[]): string {
  return amounts.reduceRight((s, a) => s.slice(0, a.at) + s.slice(a.end), text);
}

// ---------------------------------------------------------------- words with a fixed meaning

const EXERCISE_WORDS: [id: string, words: RegExp, minutesPerKm?: number][] = [
  ['jogging', /慢跑|跑步机(?!.*(?:走|爬坡))|跑步(?!机)|跑了|晨跑|夜跑|\bjog(?:ging|ged)?\b|\bran\b|\brun(?:ning)?\b/i, 6.5],
  ['strength-training', /力量训练|力量|无氧|撸铁|举铁|器械|健身房|健身(?!餐|饭|食)|卧推|深蹲|硬拉|推举|推肩|引体|划船|弯举|下拉|俯卧撑|仰卧起坐|卷腹|平板支撑|臀推|腿举|练了?.{0,8}?(?:胸|背|腿|肩|臀|手臂|胳膊|核心|腹)|私教课?|\b(?:(?:went to|hit|at) )?(?:the )?gym\b|\blift(?:ing|ed)?\b|\bweights\b|\bworked out\b|\bworkout\b|\b(?:leg|push|pull|chest|back|arm|shoulder|upper|lower)(?: body)? day\b|\bsquat(?:s|ted)?\b|\bdeadlifts?\b|\bbench(?: press)?\b/i],
  ['cycling', /动感单车|单车|骑车|骑行|骑了|\bcycling\b|\bbik(?:e|ed|ing)\b(?: rides?\b)?/i, 3.5],
  ['elliptical', /椭圆机|爬楼机|登山机|太空漫步机|(?<!无)有氧(?:运动|训练|器械|操)?|跳舞|跳操|广场舞|\belliptical\b|\bstair ?master\b|\bcardio\b|\bzumba\b|\bdanc(?:e|ed|ing)\b/i],
  ['swimming', /游泳|游了|\bsw(?:im|am|imming)\b/i, 25],
  ['hiit-home', /帕梅拉|燃脂操|健身操|周六野|\bhiit\b/i],
  ['jump-rope', /跳绳|\bjump(?:ed)? rope\b/i],
  ['badminton', /羽毛球|乒乓球|网球|篮球|足球|排球|打球|(?:\bplay(?:ed|ing)? )?\b(?:badminton|tennis|basketball|soccer)\b/i],
  ['pilates-yoga', /普拉提|瑜伽|拉伸|(?:\bdid )?\b(?:yoga|pilates|stretch(?:ing|ed)?)\b/i],
  ['brisk-walk', /快走|散步|散了?个?步|走路|爬坡|遛弯|遛狗|徒步|爬山|走了|(?:\btreadmill )?(?:\bincline )?\bwalk(?:ing|ed)?\b(?: (?:the|my) dog)?|\bhik(?:e|ed|ing)\b/i, 12],
];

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
const RAW = /生重|生的|未煮|煮前|下锅前|(?<![一-龥])生(?=[鸡牛猪羊鱼虾肉])|\braw\b/gi;
const RAW_MEAT = 0.87;

/** Things people type that are not a record of anything */
const CHATTER = /请客|^(?:什么|啥|多少|体重|体脂率?|步数|[腰臀胸臂]围|大?腿围?|睡眠|运动|weight|steps|sleep)$|^休息(?:日|了|一天)?$|^(?:高|低|无|断)?碳水?(?:日|饮食)?$|血糖|体重(?:降|掉|涨|升|没变|不变|稳)|心情|好累|好饿|好困|太饿|太困|不舒服|减肥|加油|下班|上班|开会|出差|生理期|姨妈|便秘|失眠|没胃口/;
const DID_NOT = /(?:没有?|不|未|忘了?)(?:怎么|想|打算|来得及|去|再|好好)?(?:吃|喝|练|健身|运动|训练|锻炼|跑|动)|\b(?:skipped|no) (?:breakfast|lunch|dinner)\b|\bdidn'?t (?:eat|have|drink)\b/i;

function readClock(text: string): { minutes: number; rest: string } | null {
  const m =
    /(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?::(\d{2})(?!\d)|点(半|一刻|三刻|(\d{1,2}|[一二三四五]?十[一二三四五六七八九]?)分?|钟|整)?(?!点|儿|心))/.exec(text)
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

const ACTIVITY = new RegExp(`${EXERCISE_WORDS.map(([, re]) => re.source).join('|')}|睡了?|\\bsle(?:pt|ep)\\b`, 'gi');
const SPELL = /分钟|小时|钟头|公里|千米|\d\s*(?:km|k|mins?|minutes?|h|hrs?|hours?|miles?)\b/i;

/** "快走40分钟睡了7小时" says how long for each. Cut so that every number stays beside its own activity. */
function oneSportEach(clause: string): string[] {
  const words = [...clause.matchAll(ACTIVITY)].map((m) => ({
    at: m.index, end: m.index + m[0].length, kind: EXERCISE_WORDS.find(([, re]) => re.test(m[0]))?.[0] ?? 'sleep',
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
  const md = /(\d{1,2})月(\d{1,2})[日号]?/.exec(text);
  if (md) {
    let when = Date.UTC(Number(today.slice(0, 4)), Number(md[1]) - 1, Number(md[2]));
    if (when > base) when = Date.UTC(Number(today.slice(0, 4)) - 1, Number(md[1]) - 1, Number(md[2]));
    if (back(when) >= -366) return { offset: back(when), night: false, rest: text.replace(md[0], ' ') };
  }
  const week = /(上)?(?:周|星期|礼拜)([一二三四五六日天])/.exec(text);
  if (week) {
    const dow = new Date(base).getUTCDay();
    const want = WEEKDAYS.indexOf(week[2] === '天' ? '日' : week[2]);
    // "上周三" is in the week before this one, which starts on Monday
    const offset = week[1] ? -(((dow + 6) % 7) + 7) + ((want + 6) % 7) : -((dow - want + 7) % 7);
    return { offset, night: false, rest: text.replace(week[0], ' ') };
  }
  return null;
}

/** Words around an amount that name nothing */
const AROUND_AMOUNT = /大概|大约|差不多|左右|一共|总共|[用耗]时|花了|[吃喝用]了|[约共就只才有了的吧啊]|\babout\b|\baround\b|\broughly\b/gi;
const NOT_A_THING = new RegExp([...MEAL_WORDS, ...DAY_PARTS].map(([, re]) => re.source).join('|'), 'gi');
const hasNumber = (s: string) => /\d/.test(s) || findAmounts(s).length > 0;
const isTime = (s: string) => /小时|钟头|分钟|\d\s*(?:mins?|minutes?|h|hrs?|hours?)\b/i.test(s);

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
    // "两个包子，豆沙的" says what kind. Sugar changes the numbers, so that one is read
    if (before !== undefined && /^[一-龥]{1,6}的$/.test(clause) && !/糖|冰/.test(clause)) continue;
    const named = before !== undefined && /[a-z一-龥]/i.test(before.replace(NOT_A_THING, ' ').replace(AROUND_AMOUNT, ' '));
    if (!isAmountOnly(clause)) {
      out.push(`${ahead}${clause}`);
      ahead = '';
    } else if (named && (!hasNumber(before) || (isTime(clause) && !isTime(before)))) out[out.length - 1] = `${before} ${clause}`;
    else if (!named) ahead = `${ahead}${clause} `;
    else out.push(clause);
  }
  if (ahead) out.push(ahead.trim());
  return out;
}

// ---------------------------------------------------------------- the sentence

export function parseQuickLog(input: string, ctx: QuickLogContext): QuickItem[] {
  const unit = ctx.weightUnit ?? 'kg';
  const text = input
    .normalize('NFKC')
    .replace(/⁄/g, '/')
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, '')
    .replace(/[()[\]{}【】「」『』<>《》]/g, ' ')
    // Brand names with a number in them would read as an amount
    .replace(/三只松鼠|五芳斋|(?<!\d)7-?11(?!\d)|7-eleven|一点点(?=[奶四波红绿乌抹珍])/gi, ' ')
    .replace(/(?<![\d.])0\s*(?:糖|卡糖?)/g, '无糖')
    // "火锅：肥牛200g 毛肚100g" lists what was in it
    .replace(/(?:火锅|烧烤|烤肉|麻辣烫|冒菜|麻辣香锅|沙拉|外卖|自助餐?):(?=\s*\S)/g, ' ')
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1')
    // "昨晚11点睡，早上7点起" is one night. A nap is not: it would replace the night in the diary
    .replace(/(点(?:半|\d{1,2}分?)?[^,;。]{0,3}(?:睡|上床)[^,;。]{0,3})[,;]\s*(?=[^,;。]{0,8}点(?:半|\d{1,2}分?)?[^,;。]{0,3}(?:起|醒))/g, '$1 ')
    .replace(new RegExp(`(?:中午|下午)?(?:睡了?个?)?(?:午睡|午觉|小睡|打了?个?盹)了?(?:大概|约|会儿?)?(?:\\s*${NUMBER}\\s*个?半?\\s*(?:小时|分钟|分))?`, 'g'), ' ')
    .replace(/\b(?:(?:took|had) )?(?:an? )?(?:\d+[ -]?(?:min(?:ute)?|h(?:ou)?r?)s? )?nap(?:ped)?(?: for \d+ (?:min(?:ute)?|h(?:ou)?r?)s?)?\b/gi, ' ')
    .replace(/([大中小])薯(?![条片饼泥塔角格])/g, '$1份薯条')
    .replace(/(?:跑(?:完|了)?个?)?(半|全)(?:程)?马(?:拉松)?(?=[\s,;。]|$)/g, (_, half: string) => `跑步${half === '半' ? 21 : 42}公里`)
    // How fast or how steep is not how far or how long
    .replace(/(?:速度|时速)?\s*\d+(?:\.\d+)?\s*(?:公里\/小时|公里每小时|km\/h|kph|mph)|(?:速度|时速|坡度)\s*\d+(?:\.\d+)?\s*%?/gi, ' ')
    // "打奶昔" is what they did with the things before it
    .replace(/(\S)\s*(?:一起|混合)?(?:打|榨|搅)(?:碎|匀)?成?了?(?:一?杯|个)?(?:奶昔|果汁|糊|汁)(?=[\s,;。]|$)/g, '$1 ')
    .replace(/(早餐|早点|早饭)(?:店|铺|摊子?|车)(?:里|上|那)?(?:买|吃|点)?的?/g, '$1 ')
    // "美式一杯，加奶": a splash of it, not a glass
    .replace(/((?:咖啡|美式|红茶)[^,;。]*)[,;]\s*(?=加(?:了|点|一点)*(?:牛|鲜)?奶(?:[,;。\s]|$))/g, '$1 ')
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
  const items: QuickItem[] = [];
  const near = (kg: number) => (ctx.lastWeightKg ? Math.abs(kg - ctx.lastWeightKg) / ctx.lastWeightKg < 0.12 : false);

  // Sets come out first: commas and spaces separate them, and would cut them up below
  const liftedOn = new Set<string>();
  const withoutLifts = text
    .split(/(?<=[;；。!\n])/)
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
    .split(/[,;；。!\n]+|\.(?=\s|$)|(?=早餐|早饭|午餐|午饭|中饭|晚餐|晚饭|加餐|夜宵|宵夜|下午茶|体重|喝水|步数)|(?<=\S)(?=(?:早上|中午|下午|晚上)(?:吃|喝|又|还|来))/)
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
    if (DID_NOT.test(rest)) continue;

    // --- Body and activity first: they carry their own keywords
    const fat = take(/体脂率?\s*(?:是|为|:)?\s*(\d{1,2}(?:\.\d+)?)\s*%?/) ?? take(/\b(\d{1,2}(?:\.\d+)?)\s*%?\s*body ?fat\b/i);
    const weigh =
      take(/(?:体重|称了?一?下?体?重?|上秤|空腹|\bweigh(?:t|ed)?(?: in)?(?: at)?)\s*(?:是|为|:|掉到|降到|到了?|变成|现在|今天)*\s*(\d{2,3}(?:\.\d+)?)\s*(kg|公斤|千克|斤|磅|lbs?|pounds?)?(?!\s*[克g个分小\d])/i) ??
      take(/^(?:早上|晚上|现在|目前|刚刚?|又|终于|已经|是|到|\s)*(\d{2,3}(?:\.\d+)?)\s*(kg|公斤|斤|磅|lbs?)?[了啦\s]*$/i);
    if (weigh) {
      const u = (weigh[2] ?? '').toLowerCase();
      const from: WeightUnit = /kg|公斤|千克/.test(u) ? 'kg' : u === '斤' ? 'jin' : /磅|lb|pound/.test(u) ? 'lbs' : unit;
      const read = (as: WeightUnit) => Number(fromDisplayWeight(Number(weigh[1]), as).toFixed(2));
      // "体重 151" from someone at 75 kg is in 斤, whatever the setting says
      const off = (as: WeightUnit) => Math.abs(read(as) - (ctx.lastWeightKg ?? 0));
      const closest = (['kg', 'jin', 'lbs'] as const).filter((as) => near(read(as))).sort((a, b) => off(a) - off(b))[0];
      const kg = read(u || near(read(from)) ? from : (closest ?? from));
      const named = /体重|称|秤|空腹|weigh/i.test(weigh[0]) || from !== unit || Boolean(u && u !== '斤') || Boolean(fat);
      if (kg >= 25 && kg <= 300 && (named || near(kg))) {
        items.push({ kind: 'weight', raw: weigh[0].trim(), kg, date, ...(fat ? { bodyFatPct: Number(fat[1]) } : {}) });
      }
    } else if (fat) {
      // "体重 75.5，体脂 21"
      const at = items.map((i) => i.kind).lastIndexOf('weight');
      const weight = items[at];
      if (weight?.kind === 'weight') items[at] = { ...weight, bodyFatPct: Number(fat[1]) };
      else items.push({ kind: 'unknown', raw: fat[0].trim(), said: fat[0].trim(), amounts: [], mealType, minutes, date });
    }

    for (let measure; (measure = take(/(腰围|臀围|胸围|臂围|大腿围?|腿围|\bwaist|\bhips?|\bchest|\barm|\bthigh)\s*(?:是|为|:)?\s*(\d{2,3}(?:\.\d+)?)\s*(cm|厘米|in(?:ch(?:es)?)?)?(?![\d个gk克])/i)); ) {
      const key = measure[1].toLowerCase();
      const field = ({ 腰: 'waistCm', 臀: 'hipCm', 胸: 'chestCm', 臂: 'armCm', w: 'waistCm', h: 'hipCm', c: 'chestCm', a: 'armCm' } as const)[key[0] as '腰'] ?? 'thighCm';
      const cm = Number(measure[2]) * (/^in/i.test(measure[3] ?? '') ? 2.54 : 1);
      items.push({ kind: 'measure', raw: measure[0].trim(), field, cm: Math.round(cm * 10) / 10, date });
    }

    const steps =
      take(/(\d+(?:\.\d+)?|[一二两三四五六七八九十])\s*(万|千)\s*([\d一二两三四五六七八九])?\s*(?:千|百)?多?步/) ??
      take(/(?:走了|步数)?\s*(\d+(?:\.\d+)?)\s*(k)?\s*[多来余]?\s*(?:步|steps?\b)/i) ??
      take(/步数\s*(?:是|:)?\s*(\d+(?:\.\d+)?)\s*(万|k|千)?/i);
    if (steps) {
      const scale = steps[2] === '万' ? 10_000 : steps[2] ? 1000 : 1;
      const n = (parseChineseNumber(steps[1]) ?? 0) * scale + (steps[3] ? (parseChineseNumber(steps[3]) ?? 0) * (scale / 10) : 0);
      if (n > 0 && n <= 120_000) items.push({ kind: 'steps', raw: steps[0].trim(), steps: Math.round(n), date });
    }

    if (/睡|\bsle(?:pt|ep)\b/i.test(rest)) {
      const from = /(\d{1,2}|[一二两三四五六七八九十]{1,3})点(半)?(?:多|钟)?\s*(?:才)?(?:睡|入睡|上床).*?(\d{1,2}|[一二两三四五六七八九十]{1,3})点(半)?(?:多|钟)?\s*(?:就|才|又|自然)?(?:起|醒)/.exec(rest);
      const fromTo = /\b(\d{1,2})(?::(\d{2}))?\s*(?:pm|am)?\s*(?:to|-|until|till)\s*(\d{1,2})(?::(\d{2}))?\s*(?:am|pm)?\b/i.exec(rest);
      const spell = takeMinutes(rest);
      const plain = /(?:睡了?|睡眠|睡觉)\s*(\d{1,2}(?:\.\d+)?)(?![\d:点]|\s*(?:分|个小?半))/.exec(rest);
      let hours = 0;
      if (from) {
        const clock = (h: string, half?: string) => (parseChineseNumber(h) ?? 0) + (half ? 0.5 : 0);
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
      rest = rest.replace(/睡得(?:不太?|很|挺|比较|特别|有点)?(?:好|差|香|浅|沉|晚|早|少|够|踏实)|睡眠|睡觉|睡了|入睡|睡|\bslept\b|\bsleep\b/gi, ' ');
      if (hours > 0 && hours <= 16) {
        // A night belongs to the morning it ends on, and says nothing about the next clause
        items.push({ kind: 'sleep', raw: clause, hours, date: day && day.offset < 0 ? addDaysIso(date, 1) : date });
        if (day) date = ctx.date;
      }
    }

    // "练完", "健身后": when they ate, not another session
    rest = rest
      .replace(/(?:平均|最大|最高)?心率\S*|配速\S*|消耗\S*|[用耗]时/g, ' ')
      .replace(/(?:健身|运动|训练|练|跑步?|游泳|锻炼)(?:完了?|后|前|结束)(?!.{0,6}(?:分钟|小时|公里))/g, ' ')
      .replace(/\b(?:before|after|pre|post)[- ]?(?:(?:the|my|a|an) )?(?:gym|work(?:ing)? ?outs?|training|run(?:ning)?|swim(?:ming)?|walk(?:ing)?|exercis(?:e|ing)|lifting)\b/gi, ' ');
    const sport = EXERCISE_WORDS.find(([, re]) => re.test(rest));
    if (sport) {
      const [id, words, perKm] = sport;
      const preset = EXERCISE_PRESETS.find((p) => p.id === id)!;
      const spell = takeMinutes(rest);
      if (spell) rest = spell.rest;
      const far = take(new RegExp(`(${NUMBER})\\s*(公里|千米|km|k(?![a-z])|英里|miles?|mi(?![a-z]))`, 'i'));
      const metres = !far && perKm ? take(/(\d{2,5})\s*(?:米|m(?![a-z]))/i) : null;
      const km = far ? (parseChineseNumber(far[1]) ?? 0) * (/英里|mi/i.test(far[2]) ? 1.61 : 1) : metres ? Number(metres[1]) / 1000 : 0;
      const jumps = id === 'jump-rope' ? take(/(\d{2,5})\s*(?:个|下|次)/) : null;
      const word = take(words);
      const mins = spell?.minutes ?? (km && perKm ? km * perKm : jumps ? Number(jumps[1]) / 110 : preset.defaultMinutes);
      // The walk in "走了8000步", "散步8000步" is already counted as steps
      // and "练胸" beside sets names the session those sets make up
      const counted = /^(?:走了|骑了|游了)$/.test(word?.[0] ?? '') || (id === 'brisk-walk' && Boolean(steps));
      const real = spell || km || jumps || !(counted || (id === 'strength-training' && liftedOn.has(date)));
      if (real && mins > 0 && mins <= 600) {
        items.push({ kind: 'exercise', raw: clause, preset, minutes: Math.max(1, Math.round(mins)), date });
      }
      for (const [, re] of EXERCISE_WORDS) rest = rest.replace(re, ' ');
    }

    // --- When
    const clock = readClock(rest);
    if (clock) {
      rest = clock.rest;
      minutes = clock.minutes;
      mealType = guessMealType(clock.minutes);
    }
    const meal = MEAL_WORDS.find(([, re]) => re.test(rest)) ?? (clock ? undefined : DAY_PARTS.find(([, re]) => re.test(rest)));
    if (meal) {
      mealType = meal[0];
      if (!clock) minutes = null;
    }
    for (const [, re] of [...MEAL_WORDS, ...DAY_PARTS]) rest = rest.replace(re, ' ');

    // --- What
    const before = items.length;
    const some = take(/(?:只|就)?[吃喝]了(?:大概|差不多)?(一半|大半|小半|[二三四五六八十]分之[一二三四五])|剩了?(一半)|\bate (half)\b/i);
    rest = rest
      .replace(/(?:和|跟)?(?:朋友|同事|家人|对象|老公|老婆|男朋友|女朋友|室友|同学)们?(?:一起)?/g, ' ')
      .replace(/[一两三四五六七八九十\d]+个?人/g, ' ')
      .replace(/[吃喝]得(?:比较|很|挺|有点|特别|非常|超|太|不)?(?:清淡|健康|简单|少|多|饱|油腻|油|咸|随便|开心|爽|好|差|晚|早)(?:了|就是|就|只有|只)?/g, ' ')
      .replace(/\b(with|and) (?:an )?((?:fried|boiled|poached) )?egg\b/gi, '$1 an $2egg')
      .replace(/(?:[吃喝]得?)?(?:很|好|太|有点|特别)?(?:撑|饱|过量|好吃|难吃|好喝)(?:了|死了)?|吃多了|喝多了|(?:加|兑|用|(?<!气)泡)(?:点|了)?(?:温|热|冷|冰|白开|凉)?水冲?/g, ' ')
      .replace(/(咖啡|美式|红茶)(.*?)(?:加了?|\+)(?:点|一点)?(?:牛|鲜)?奶/, '$2 咖啡加奶')
      .replace(/加(?=(?:煎|卤|荷包|鸡|茶叶|水煮|溏心)?蛋)/g, '加一个')
      .replace(/加[了点]*糖/g, '加白糖');
    const uncooked = RAW.test(rest);
    RAW.lastIndex = 0;
    rest = rest.replace(RAW, ' ');
    const hidden = shield(rest, ctx.catalog);
    // "喝了杯奶茶", "加个蛋": one of them
    const counted = hidden.text.replace(/((?<![\d十百几一两半])[吃喝来点加买要整炫啃嗦配尝](?:了|过)?|[炒做煮蒸煎烤炖拌弄热叫订泡冲拿]了|^\s*)(?=(?:大|小)?[个杯碗份盘块片根盒瓶包袋串条张只笼勺罐听颗粒口支桶](?![子面饭心装]))/g, '$1一');
    for (const part of counted.split(SEPARATOR)) {
      const late = part ? findAmounts(part) : [];
      const f = items.at(-1);
      if (late.length && f?.kind === 'food' && items.length > before && !f.amounts.length && !/[a-z一-龥\ue000-\uf8ff]/i.test(cut(part, late))) {
        // "红烧肉吃了三块": the amount came after the verb
        const p = portionOf(f.food, late, ctx.usual?.get(f.food.id));
        items[items.length - 1] = { ...f, amounts: late, grams: p.grams, servingLabel: p.label, macros: scaleFoodMacros(f.food, p.grams), portion: p.from };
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
            items[items.length - 1] = { ...last, food: again.food, said: again.said, grams: p.grams, servingLabel: p.label, macros: scaleFoodMacros(again.food, p.grams) };
          }
          continue;
        }
        if (WATER.test(said)) {
          const ml = Math.round(waterMl(piece.amounts));
          if (ml >= 20 && ml <= 6000) items.push({ kind: 'water', raw, ml, date });
          continue;
        }
        const base = { raw, said, amounts: piece.amounts, mealType, minutes, date };
        const found = readFoods(name, ctx.catalog, ctx.words);
        if (!found.length) {
          if ((said.length >= 2 || /[肉鸭鹅鱼蟹菜瓜果豆酒糕饼粥面饭汤茶奶枣梨桃饺串]/.test(said)) && !CHATTER.test(said)) items.push({ kind: 'unknown', ...base });
          continue;
        }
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
      }
    }
    // "两个鸡蛋，一杯": a cup of what?
    if (cutUp.length > 1 && items.length === sofar && isAmountOnly(clause)) items.push({ kind: 'unknown', raw: clause, said: clause, amounts: [], mealType, minutes, date });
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
  }
  // "肯德基，一个汉堡": the shop goes once there is food to show for it, wherever the comma is
  const ate = items.some((i) => i.kind === 'food');
  return ate ? items.filter((i) => i.kind !== 'unknown' || !isShop(i.said)) : items;
}

/** Where an item with no stated time should sit on the dial */
export function itemMinutes(item: { mealType: MealType; minutes: number | null }): number {
  return item.minutes ?? MEAL_DEFAULT_MINUTES[item.mealType];
}
