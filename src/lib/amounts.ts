import type { FoodItem } from '@/types/health';

/** Reading "两个", "150g", "一瓶500ml", "half a cup" and turning them into grams. */
export interface Amount {
  n: number;
  /** g or ml for a weight, a counting word for a count, empty for a bare number */
  unit: string;
  size?: string;
  /** "每个 50 克" goes times the count beside it */
  each?: boolean;
  /** "一点", "很多": a share of the usual portion */
  vague?: boolean;
  /** "x2" goes times whatever weight is beside it */
  times?: boolean;
}

export interface FoundAmount extends Amount {
  at: number;
  end: number;
}

const DIGIT: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 俩: 2, 三: 3, 仨: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 几: 3,
};

export function parseChineseNumber(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const ratio = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(t);
  if (ratio) return Number(ratio[2]) ? Number(ratio[1]) / Number(ratio[2]) : null;
  const range = /^(\d+(?:\.\d+)?)\s*[-~到至]\s*(\d+(?:\.\d+)?)$/.exec(t);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const parts = /^(.+)分之(.+)$/.exec(t);
  if (parts) {
    const [whole, some] = [parseChineseNumber(parts[1]), parseChineseNumber(parts[2])];
    return whole && some ? some / whole : null;
  }
  if (t === '半') return 0.5;
  const half = t.endsWith('半') && t.length > 1 ? 0.5 : 0;
  const body = half ? t.slice(0, -1) : t;
  let total = 0;
  let cur: number | null = null;
  for (const ch of body) {
    if (ch === '百' || ch === '十') {
      total += (cur ?? 1) * (ch === '百' ? 100 : 10);
      cur = null;
    } else if (ch in DIGIT) {
      // "两三个" is somewhere in between
      cur = cur === null ? DIGIT[ch] : (cur + DIGIT[ch]) / 2;
    } else return null;
  }
  const value = total + (cur ?? 0) + half;
  return value > 0 ? value : null;
}

const DEC = '\\d+(?:\\.\\d+)?';
const CN = '[零一二两俩三仨四五六七八九十百半几]+';
export const NUMBER = `(?:${DEC}\\s*[-~到至]\\s*${DEC}|${DEC}\\s*/\\s*${DEC}|${DEC}|${CN}分之${CN}|${CN})`;
const COUNT = '个|颗|粒|只|枚|片|块|碗|杯|份|勺|匙|袋|根|支|盒|罐|听|盘|碟|把|串|条|瓶|包|张|笼|屉|贯|瓣|牙|朵|段|套|桶|盆|锅|顿|口(?!气)|角|球|扎|板|格|例|客|打|对|截|卷|壶|斤|两';
const SIZE = '超大|特大|大|中|小|迷你|整|满';
export const COUNT_WORDS = COUNT.replace('(?!气)', '').split('|');

const EN_NUMBER: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  half: 0.5, 'half a': 0.5, 'half an': 0.5, 'a half': 0.5, couple: 2, 'a couple': 2, few: 3, 'a few': 3, several: 4, dozen: 12, 'a dozen': 12, some: 1,
};
const EN_UNIT: [RegExp, string][] = [
  [/^(?:tbsps?|tablespoons?)$/, '大勺'], [/^(?:tsps?|teaspoons?)$/, '小勺'], [/^scoops?$/, '勺'],
  [/^cups?$/, 'cup'], [/^(?:mugs?|glass(?:es)?)$/, '杯'], [/^bowls?$/, '碗'], [/^plates?$/, '盘'],
  [/^slices?$/, '片'], [/^(?:pieces?|pcs?)$/, '块'], [/^cans?$/, '罐'], [/^bottles?$/, '瓶'],
  [/^handfuls?$/, '把'], [/^servings?$/, '份'], [/^(?:packs?|packets?|bags?)$/, '包'], [/^sticks?$/, '根'],
  [/^strips?$/, '条'], [/^box(?:es)?$/, '盒'],
];
const EN_UNITS = 'tbsps?|tablespoons?|tsps?|teaspoons?|scoops?|cups?|mugs?|glass(?:es)?|bowls?|plates?|slices?|pieces?|pcs?|cans?|bottles?|handfuls?|servings?|packs?|packets?|bags?|sticks?|strips?|box(?:es)?';
const EN_WORDS = '(?:half\\s+an?|a\\s+half|a\\s+couple|a\\s+few|a\\s+dozen|half|couple|few|several|dozen|some|an?|one|two|three|four|five|six|seven|eight|nine|ten|twelve)';
const WEIGHT = 'kg|公斤|千克|克|毫升|升|盎司|磅|fl\\.?\\s*oz|ounces?|oz|pounds?|lbs?|grams?|ml|cc|g|l|liters?';

const PATTERN = new RegExp(
  [
    `(?<each>每(?:个|块|份|碗|杯|瓶|片|只|包|袋|盒)?\\s*)?(?<wn>${NUMBER})\\s*(?<weight>${WEIGHT})(?![a-z])(?:\\s+of\\b)?`,
    `(?<vague>一丢丢|一点点|一点儿?|少许|少量|一些|好几[个块片]|很多|好多|不少|大量|一大堆)`,
    `(?<part>大半|小半|多半)(?<partUnit>${COUNT})`,
    `(?<cn>${NUMBER})\\s*(?:来|多)?(?<size>${SIZE})?(?<count>${COUNT})(?<half>半(?![熟糖]))?`,
    `(?<only>超大|特大|大|中|小)(?<onlyUnit>杯|份|碗|盘|包|盒|瓶|桶|把|袋)`,
    `(?<pair>[俩仨])(?=[^个])`,
    `(?<![a-z])(?<en>${DEC}\\s+\\d/\\d|${DEC}\\s*/\\s*${DEC}|${DEC}|${EN_WORDS}(?![a-z]))(?:\\s+of(?=\\s))?\\s*(?<enSize>large|big|medium|small)?\\s*(?<enUnit>${EN_UNITS})(?![a-z])(?:\\s+of\\b)?`,
    `(?<![a-z])(?<loose>${EN_UNITS})\\s+of\\b`,
    `(?<![a-z])(?<cafe>tall|grande|venti)(?![a-z])`,
    `(?<![a-z])(?<word>${EN_WORDS})(?:\\s+of)?(?=\\s+[a-z])`,
    `[x×*✕]\\s*(?<times>${DEC})(?![\\d.])`,
    `(?<timesBefore>${DEC})\\s*[x×✕](?=\\s*[a-z一-龥\\ue000-\\uf8ff])`,
    `(?<![\\d.a-z])(?<bare>${DEC})(?![\\d.%a-z])`,
  ].join('|'),
  'gi',
);

const GRAMS: [RegExp, number, 'g' | 'ml'][] = [
  [/^(?:kg|公斤|千克)$/, 1000, 'g'], [/^(?:克|g|grams?)$/, 1, 'g'], [/^(?:毫升|ml|cc)$/, 1, 'ml'],
  [/^(?:升|l|liters?)$/, 1000, 'ml'], [/^fl/, 29.6, 'ml'], [/^(?:盎司|oz|ounces?)$/, 28.35, 'g'], [/^(?:磅|lbs?|pounds?)$/, 453.6, 'g'],
];

function enNumber(raw: string): number | null {
  const t = raw.toLowerCase().replace(/\s+/g, ' ').trim();
  if (t in EN_NUMBER) return EN_NUMBER[t];
  const mixed = /^(\d+) (\d)\/(\d)$/.exec(t);
  return mixed ? Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]) : parseChineseNumber(t);
}

export function findAmounts(text: string): FoundAmount[] {
  const out: FoundAmount[] = [];
  for (const m of text.matchAll(PATTERN)) {
    const g = m.groups!;
    const span = { at: m.index, end: m.index + m[0].length };
    const add = (a: Amount) => out.push({ ...span, ...a });
    if (g.weight) {
      const n = parseChineseNumber(g.wn);
      const unit = GRAMS.find(([re]) => re.test(g.weight.toLowerCase()));
      if (n && unit) add({ n: n * unit[1], unit: unit[2], each: Boolean(g.each) });
    } else if (g.vague) {
      add({ n: /多|量|堆/.test(g.vague) && g.vague !== '少量' ? 1.5 : /些|好几/.test(g.vague) ? 1 : 0.5, unit: '', vague: true });
    } else if (g.part) {
      add({ n: g.part === '小半' ? 0.4 : 0.7, unit: g.partUnit });
    } else if (g.count) {
      const n = parseChineseNumber(g.cn);
      if (n) add({ n: n + (g.half ? 0.5 : 0), unit: g.count, size: g.size });
    } else if (g.only) add({ n: 1, unit: g.onlyUnit, size: g.only });
    else if (g.pair) add({ n: g.pair === '俩' ? 2 : 3, unit: '个' });
    else if (g.enUnit || g.loose) {
      const word = (g.enUnit ?? g.loose).toLowerCase();
      const n = g.enUnit ? enNumber(g.en) : 1;
      const unit = EN_UNIT.find(([re]) => re.test(word));
      const size = g.enSize && (/large|big/i.test(g.enSize) ? '大' : /small/i.test(g.enSize) ? '小' : '中');
      if (n && unit) add({ n, unit: unit[1], size: size || undefined });
    } else if (g.cafe) add({ n: { tall: 354, grande: 473, venti: 591 }[g.cafe.toLowerCase()] ?? 473, unit: 'ml' });
    else if (g.word) add({ n: enNumber(g.word) ?? 1, unit: '', vague: /some/i.test(g.word) });
    else if (g.times ?? g.timesBefore) add({ n: Number(g.times ?? g.timesBefore), unit: '个', times: true });
    else if (g.bare) add({ n: Number(g.bare), unit: '' });
  }
  return out;
}

/** Counting words that mean the same thing when a food lists only one of them */
const ALIKE = ['个只颗粒枚', '碗份盘盆例客碟', '块片', '根条支', '包袋', '罐听瓶', '盒份', '笼屉', '勺匙'];
/** What a unit weighs when the food itself does not say */
const COMMON: Record<string, number> = { 勺: 15, 匙: 15, 大勺: 15, 小勺: 5, 把: 30, 口: 15, 碟: 80, 斤: 500, 两: 50 };
/** One US cup of something solid */
const CUP: Partial<Record<FoodItem['category'], number>> = {
  staple: 160, fruit: 150, veggie: 100, snack: 100, dairy: 240, drink: 240, protein: 140, takeout: 240, supplement: 32, custom: 200,
};
const SIZE_FACTOR: Record<string, number> = { 超大: 1.6, 特大: 1.6, 大: 1.3, 小: 0.75, 迷你: 0.5 };

function unitWeight(food: FoodItem, unit: string): number | null {
  const own = food.units?.[unit];
  if (own) return own;
  const def = /^(\d+(?:\.\d+)?|半)?\s*(小|中|大)?([^\d\s(（人])/.exec(food.defaultServingName);
  const each = def ? food.defaultServingGrams / (def[1] ? (parseChineseNumber(def[1]) ?? 1) : 1) : null;
  if (def && each && def[3] === unit) return each;
  for (const group of ALIKE) {
    if (!group.includes(unit)) continue;
    for (const other of group) if (food.units?.[other]) return food.units[other];
    if (def && each && group.includes(def[3])) return each;
  }
  return null;
}

/** The counting word a food is normally served in, for labelling a bare "2" */
export function usualUnit(food: FoodItem): string {
  const word = /^[\d.半]*\s*(?:小|中|大)?([^\d\s(（人])/.exec(food.defaultServingName)?.[1];
  // Two scrambled eggs are eggs, not plates
  if (!word || !COUNT_WORDS.includes(word) || (food.units?.个 && /[份盘碗]/.test(word))) return '个';
  return word;
}

/** With no amount given: a plate of dumplings, not one */
export function typicalServing(food: FoodItem): { grams: number; label: string } {
  const single = /^1(?:个|只|块|条|根|串|颗)/.test(food.defaultServingName) && food.defaultServingGrams <= 50;
  const unit = single && (['份', '笼', '盘', '碗'] as const).find((u) => food.units?.[u]);
  return unit ? { grams: food.units![unit], label: `1${unit} (${food.units![unit]}g)` } : { grams: food.defaultServingGrams, label: food.defaultServingName };
}

export function gramsOf(food: FoodItem, amount: Amount): { grams: number; known: boolean } {
  const { n, unit, size = '' } = amount;
  if (amount.vague) return { grams: typicalServing(food).grams * n, known: false };
  if (unit === 'g' || unit === 'ml') return { grams: n, known: true };
  if (unit === 'cup') return { grams: n * (food.units?.杯 ?? CUP[food.category] ?? 240), known: true };
  const sized = food.units?.[size + unit];
  if (sized) return { grams: n * sized, known: true };
  const factor = SIZE_FACTOR[size] ?? 1;
  // "二两牛肉面" counts the dry noodles; two is an ordinary bowl
  if (unit === '两' && !food.units?.两 && /面|粉|米线|抄手/.test(food.name) && /碗/.test(food.defaultServingName)) {
    return { grams: (n * food.defaultServingGrams) / 2, known: true };
  }
  const own = unitWeight(food, unit || '个');
  if (own) return { grams: n * own * factor, known: true };
  if (unit === '打') return { grams: n * 12 * (unitWeight(food, '个') ?? food.defaultServingGrams), known: true };
  if (unit === '对') return { grams: n * 2 * (unitWeight(food, '个') ?? food.defaultServingGrams), known: true };
  // A plate of something small is not one of it
  if (/[碗份盘笼屉盒碟]/.test(unit) && food.defaultServingGrams <= 30) return { grams: n * food.defaultServingGrams * 8, known: false };
  const common = COMMON[unit];
  if (common) return { grams: n * (unit === '口' && food.category === 'drink' ? 25 : common), known: true };
  return { grams: n * food.defaultServingGrams * factor, known: false };
}
