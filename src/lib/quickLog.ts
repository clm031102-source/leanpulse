import { EXERCISE_PRESETS } from '@/data/exercisePresets';
import { addDaysIso } from '@/lib/date';
import { guessMealType, MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { scaleFoodMacros } from '@/lib/nutrition';
import { SYNONYM_MAP } from '@/lib/smartMealParser';
import { fromDisplayWeight, type WeightUnit } from '@/lib/units';
import type { ExercisePreset, FoodItem, MacroValues, MealType } from '@/types/health';

/**
 * One sentence in, structured records out:
 *   "早上8点两个鸡蛋一杯豆浆，喝水500，体重76.2，快走40分钟"
 *
 * Runs on the device with no AI. When it is not sure what a food is it says so
 * (`unknown`) rather than logging something close: a cake is not a boiled egg.
 */
export interface QuickFood {
  kind: 'food';
  raw: string;
  food: FoodItem;
  grams: number;
  servingLabel: string;
  macros: MacroValues;
  mealType: MealType;
  minutes: number | null;
  date: string;
  /** Matched on part of the name, or the amount was not given */
  approximate: boolean;
}

export type QuickItem =
  | QuickFood
  | { kind: 'unknown'; raw: string; mealType: MealType; minutes: number | null; date: string }
  | { kind: 'water'; raw: string; ml: number; date: string }
  | { kind: 'weight'; raw: string; kg: number; bodyFatPct?: number; date: string }
  | { kind: 'steps'; raw: string; steps: number; date: string }
  | { kind: 'exercise'; raw: string; preset: ExercisePreset; minutes: number; date: string }
  | { kind: 'sleep'; raw: string; hours: number; date: string }
  | { kind: 'measure'; raw: string; field: 'waistCm' | 'hipCm' | 'chestCm' | 'armCm' | 'thighCm'; cm: number; date: string };

const DIGIT: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 俩: 2, 三: 3, 仨: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9,
};

const NUM = '(?:\\d+(?:\\.\\d+)?|[零一二两俩三仨四五六七八九十百半]+)';
const UNIT = '(?:个|颗|粒|只|片|块|碗|杯|份|勺|袋|根|盒|罐|盘|把|串|条|瓶|包|张|笼|碟|小碗|大碗|大杯|小杯|小把|小块|大块)';

export function parseChineseNumber(raw: string): number | null {
  const t = raw.trim();
  if (!t) return null;
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  if (t === '半') return 0.5;
  const half = t.endsWith('半') && t.length > 1 ? 0.5 : 0;
  const body = half ? t.slice(0, -1) : t;
  let total = 0;
  let cur = 0;
  for (const ch of body) {
    if (ch === '百') {
      total += (cur || 1) * 100;
      cur = 0;
    } else if (ch === '十') {
      total += (cur || 1) * 10;
      cur = 0;
    } else if (ch in DIGIT) {
      cur = DIGIT[ch];
    } else return null;
  }
  const value = total + cur + half;
  return value > 0 ? value : null;
}

const EXERCISE_WORDS: [string, RegExp][] = [
  ['jogging', /慢跑|跑步|跑了|晨跑|夜跑|\bjog(?:ging|ged)?\b|\bran\b|\brun(?:ning)?\b/i],
  ['strength-training', /力量训练|力量|撸铁|举铁|器械|卧推|深蹲|硬拉|练胸|练背|练腿|练肩|\bgym\b|\blift(?:ing)?\b/i],
  ['cycling', /动感单车|单车|骑车|骑行|\bcycling\b|\bbike\b/i],
  ['swimming', /游泳|\bswim(?:ming)?\b/i],
  ['hiit-home', /帕梅拉|燃脂操|健身操|\bhiit\b/i],
  ['jump-rope', /跳绳|\bjump rope\b/i],
  ['badminton', /羽毛球|乒乓球|网球|篮球|足球|\bbadminton\b|\btennis\b|\bbasketball\b/i],
  ['pilates-yoga', /普拉提|瑜伽|拉伸|\byoga\b|\bpilates\b/i],
  ['brisk-walk', /快走|散步|走路|爬坡|遛弯|徒步|\bwalk(?:ing)?\b/i],
];

const MEAL_WORDS: [MealType, RegExp][] = [
  ['breakfast', /早餐|早饭|早点|\bbreakfast\b/i],
  ['lunch', /午餐|午饭|中饭|中餐|\blunch\b/i],
  ['dinner', /晚餐|晚饭|\bdinner\b/i],
  ['snack', /加餐|夜宵|宵夜|下午茶|零食|\bsnack\b/i],
];

/** Words that say how a food was cooked, not what it is */
const PREP = /^(?:香煎|水煮|白灼|清炒|清蒸|红烧|凉拌|蒜蓉|油炸|炭烤|烤|煮|蒸|煎|卤|炒|原味|即食|无糖|脱脂|低脂|全脂|纯|鲜|新鲜|熟|冰|热|温|大|小|中|白|瘦|去皮|无骨|小份|大份|一点|少许)+/;
const FILLER = /^(?:我|今天|刚刚|刚才|刚|吃了|吃|喝了|喝|来了|来|了|的|又|还有|还|和|跟|加上|加|配|再|外加|以及|然后|有|、|,|，|。|\s|:|：|-)+|(?:了|的|吧|啊|呢|。|\s|:|：|-)+$/g;

/** Everyday names for catalogue items whose full name is longer */
const NICKNAMES: Record<string, string[]> = {
  'cake-cream': ['蛋糕', '生日蛋糕', 'cake'],
  'pork-dumplings': ['水饺', '饺子', '煎饺', '蒸饺', 'dumpling', 'dumplings'],
  'wonton-soup': ['云吞', '抄手', '小馄饨'],
  'rice-porridge': ['粥', '稀饭', '大米粥'],
  'noodles-cooked': ['面', '汤面', '挂面', '面食', 'noodles'],
  'rice-noodles': ['米线', '河粉', '桂林米粉'],
  'instant-noodles': ['泡面', '方便面'],
  'potato-boiled': ['马铃薯', '洋芋', 'potato'],
  'fried-rice-egg': ['炒饭', '扬州炒饭'],
  'boiled-fish': ['水煮鱼'],
  'fried-chicken': ['炸鸡腿', '炸鸡块', '鸡米花', '鸡排'],
  'burrito-bowl': ['墨西哥碗', '卷饼碗', 'burrito', 'burrito bowl', 'mexican bowl'],
  hamburger: ['汉堡', '汉堡包', '芝士汉堡', 'burger', 'cheeseburger'],
  'french-fries': ['炸薯条', 'fries'],
  sandwich: ['三明治', '三文治', 'sandwich'],
  pizza: ['比萨', '匹萨', 'pizza'],
  'ham-sausage': ['香肠', '烤肠', '热狗', 'sausage'],
  orange: ['橙', '脐橙', 'orange'],
  mandarin: ['桔子', '砂糖橘'],
  kiwi: ['奇异果', 'kiwi'],
  grapes: ['提子', '葡萄', 'grapes'],
  cola: ['可口可乐', '百事可乐', '雪碧', '汽水', 'coke', 'cola'],
  'zero-cola': ['零度可乐', '零度', '健怡可乐', 'diet coke', 'coke zero'],
  beer: ['扎啤', 'beer'],
  'red-wine': ['葡萄酒', '干红', 'wine'],
  'bubble-tea': ['奶茶', '波霸奶茶', '黑糖珍珠奶茶', 'bubble tea', 'boba'],
  cookies: ['饼干', '曲奇', 'cookie', 'cookies'],
  'potato-chips': ['乐事', 'chips'],
  'ice-cream': ['雪糕', '冰激凌', '甜筒', 'ice cream'],
  'protein-bar': ['能量棒', 'protein bar'],
  'whey-protein-scoop': ['蛋白粉', '乳清蛋白', '乳清蛋白粉', '蛋白饮', '蛋白奶昔', 'protein shake', 'protein powder', 'whey'],
  'baozi-meat': ['包子', '肉包', '肉包子', '大肉包'],
  xiaolongbao: ['小笼', '小笼包子', '汤包'],
  'chicken-thigh-skinless': ['鸡腿', '卤鸡腿', '烤鸡腿', 'chicken thigh'],
  'pork-tenderloin': ['猪肉', '瘦肉', '里脊', '里脊肉', '猪里脊', 'pork'],
  'tuna-water': ['金枪鱼', '吞拿鱼', 'tuna'],
  'mushrooms-mix': ['蘑菇', '香菇', '金针菇', '菌菇', '口蘑', 'mushroom', 'mushrooms'],
  edamame: ['毛豆', 'edamame'],
  'konjac-snack': ['魔芋', '魔芋爽', '魔芋丝'],
  'hotpot-beef-clear': ['火锅', '牛肉火锅', '涮肉', 'hotpot'],
  'jianbing-light': ['煎饼', '煎饼果子', '杂粮煎饼'],
  'sushi-salmon-set': ['寿司', 'sushi'],
  'light-salad-chicken': ['沙拉', '鸡胸沙拉', '鸡肉沙拉', 'salad', 'chicken salad'],
  'iced-americano': ['咖啡', '黑咖啡', 'coffee', 'black coffee'],
  'boiled-egg': ['煮鸡蛋', '煮蛋', '卤蛋', 'boiled egg', 'egg', 'eggs'],
  'chicken-breast-cooked': ['chicken breast', 'chicken'],
  'white-rice-cooked': ['米饭', '白饭', 'rice', 'white rice'],
  'rolled-oats': ['燕麦粥', '燕麦片', 'oatmeal', 'oats'],
  'greek-yogurt-unsweetened': ['酸奶', 'yogurt', 'greek yogurt'],
  'whole-wheat-bread': ['吐司', '面包', 'toast', 'bread'],
  'tomato-egg-stirfry': ['番茄炒蛋', '西红柿炒蛋', '番茄炒鸡蛋', '西红柿炒鸡蛋', '番茄鸡蛋'],
  'sliced-beef-sirloin': ['牛排', '西冷', '菲力', '西冷牛排', '菲力牛排', 'steak'],
  'leafy-greens-stirfry': ['炒青菜', '小白菜', '大白菜', '白菜', '空心菜', '娃娃菜', '小青菜', 'greens'],
};

/** Names too general to keep on their original item */
const MOVED = new Set(['subway-turkey-6inch:三明治', 'light-milk-tea:奶茶', 'lean-beef-cooked:牛排']);

interface Alias {
  text: string;
  food: FoodItem;
}

let aliasCache: { key: FoodItem[]; aliases: Alias[] } | null = null;

function buildAliases(catalog: FoodItem[]): Alias[] {
  if (aliasCache?.key === catalog) return aliasCache.aliases;
  const out: Alias[] = [];
  for (const food of catalog) {
    const names = new Set<string>();
    names.add(food.name.toLowerCase());
    const plain = food.name.replace(/\s*[（(].*?[）)]\s*/g, '').trim();
    for (const part of plain.split('/')) {
      const p = part.trim().toLowerCase();
      if (p.length >= 1) names.add(p);
      const bare = p.replace(PREP, '');
      if (bare.length >= 2) names.add(bare);
    }
    if (food.enName) names.add(food.enName.replace(/\s*\(.*?\)\s*/g, '').toLowerCase());
    for (const a of SYNONYM_MAP[food.id] ?? []) {
      if (!MOVED.has(`${food.id}:${a}`)) names.add(a.trim().toLowerCase());
    }
    for (const a of NICKNAMES[food.id] ?? []) names.add(a.toLowerCase());
    for (const text of names) if (text) out.push({ text, food });
  }
  out.sort((a, b) => b.text.length - a.text.length);
  aliasCache = { key: catalog, aliases: out };
  return out;
}

export function matchFood(rawName: string, catalog: FoodItem[]): { food: FoodItem; exact: boolean } | null {
  const name = rawName.replace(FILLER, '').trim().toLowerCase();
  if (!name) return null;
  const bare = name.replace(PREP, '') || name;
  const aliases = buildAliases(catalog);

  for (const candidate of [name, bare]) {
    const hit = aliases.find((a) => a.text === candidate);
    if (hit) return { food: hit.food, exact: true };
  }
  if (/^[a-z0-9 '-]+$/.test(bare)) {
    const hit = aliases.find(
      (a) => a.text.length >= 3 && /^[a-z][a-z ]+$/.test(a.text) && new RegExp(`\\b${a.text}s?\\b`).test(bare),
    );
    return hit ? { food: hit.food, exact: hit.text.length / bare.length > 0.7 } : null;
  }
  // Partial match: the known part has to be most of the word, and Chinese dish names put
  // the head noun last, so "牛奶巧克力" is chocolate and "番茄炒蛋" is not a tomato.
  let best: { a: Alias; share: number } | null = null;
  for (const a of aliases) {
    if (a.text.length < 2) continue;
    const at = bare.lastIndexOf(a.text);
    if (at < 0) continue;
    const share = a.text.length / bare.length + (at + a.text.length === bare.length ? 0.15 : 0);
    if (!best || share > best.share) best = { a, share };
  }
  if (!best || best.share < 0.68) return null;
  return { food: best.a.food, exact: false };
}

function servingFromCount(food: FoodItem, qty: number, unit: string): { grams: number; label: string } {
  const def = food.defaultServingName.match(/^(\d+(?:\.\d+)?)\s*(个|片|只|颗|勺|包|块|根)/);
  let perUnit = food.defaultServingGrams;
  if (def && Number(def[1]) > 1 && (def[2] === unit || (unit === '粒' && def[2] === '颗'))) {
    perUnit = food.defaultServingGrams / Number(def[1]);
  }
  if (unit === '笼') perUnit = food.id === 'xiaolongbao' ? 200 : food.defaultServingGrams;
  if (/^(?:盘|份|碗|大碗)$/.test(unit) && food.defaultServingGrams <= 30) {
    // A plate of dumplings is not one dumpling
    perUnit = food.defaultServingGrams * (food.id === 'pork-dumplings' ? 12 : 8);
  }
  if (unit === '大碗' || unit === '大杯') perUnit *= 1.3;
  if (unit === '小碗' || unit === '小杯') perUnit *= 0.75;
  const grams = Math.max(1, Math.min(3000, Math.round(perUnit * qty)));
  const shown = Number.isInteger(qty) ? String(qty) : qty === 0.5 ? '半' : String(qty);
  return { grams, label: `${shown}${unit} (${grams}g)` };
}

interface Quantity {
  qty: number;
  unit: string;
  grams?: number;
}

function readQuantity(text: string): Quantity | null {
  const w = new RegExp(`(${NUM})\\s*(kg|公斤|千克|g|克|ml|毫升|l|升|斤|两)(?![a-z])`, 'i').exec(text);
  if (w) {
    const n = parseChineseNumber(w[1]);
    const u = w[2].toLowerCase();
    if (n) {
      const factor = /^(kg|公斤|千克|l|升)$/.test(u) ? 1000 : u === '斤' ? 500 : u === '两' ? 50 : 1;
      return { qty: n, unit: /ml|毫升|l|升/.test(u) ? 'ml' : 'g', grams: n * factor };
    }
  }
  const c = new RegExp(`(${NUM})\\s*(${UNIT})(半)?`).exec(text);
  if (c) {
    const n = parseChineseNumber(c[1]);
    if (n) return { qty: n + (c[3] ? 0.5 : 0), unit: c[2] };
  }
  const bare = /(?:^|\s)(\d+(?:\.\d+)?)(?=\s*[a-z一-龥])/i.exec(text);
  if (bare && Number(bare[1]) <= 20) return { qty: Number(bare[1]), unit: '个' };
  return null;
}

const QTY_RE = new RegExp(
  `${NUM}\\s*(?:kg|公斤|千克|g|克|ml|毫升|升|斤|两|${UNIT.slice(3, -1)})(?:半)?`,
  'gi',
);

/** Split "两个鸡蛋一杯豆浆" and "鸡蛋两个 豆浆一杯" into one piece per food */
function splitFoods(text: string): string[] {
  const parts = text
    .split(/[+＋,，、;；。\n]+|\s*(?:还有|以及|加上|外加|然后)\s*|\s+(?:and|with)\s+|(?<=[一-龥a-z)）])(?:和|跟|加|配)(?=[一-龥\d])/i)
    .map((p) => p.trim())
    .filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const marks = [...part.matchAll(QTY_RE)].map((m) => ({ at: m.index, end: m.index + m[0].length }));
    if (marks.length <= 1) {
      // Several foods with spaces and no amounts: "米饭 青菜 虾"
      if (marks.length === 0 && /\s/.test(part) && /[一-龥]/.test(part)) out.push(...part.split(/\s+/));
      else out.push(part);
      continue;
    }
    const leading = part.slice(0, marks[0].at).replace(FILLER, '').trim();
    if (!leading) {
      // amount first
      marks.forEach((m, i) => out.push(part.slice(m.at, marks[i + 1]?.at ?? part.length).trim()));
    } else {
      // amount last
      let from = 0;
      for (const m of marks) {
        out.push(part.slice(from, m.end).trim());
        from = m.end;
      }
      if (part.slice(from).trim()) out.push(part.slice(from).trim());
    }
  }
  return out.filter(Boolean);
}

function readClock(text: string): { minutes: number; rest: string } | null {
  const m =
    /(凌晨|早上|早晨|上午|中午|下午|傍晚|晚上|夜里)?\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*(?:[:：](\d{2})|点(半|一刻|三刻|(\d{1,2})分?)?)/.exec(text);
  if (!m) return null;
  let h = parseChineseNumber(m[2]);
  if (h === null || h > 24) return null;
  const min = m[3] ? Number(m[3]) : m[4] === '半' ? 30 : m[4] === '一刻' ? 15 : m[4] === '三刻' ? 45 : m[5] ? Number(m[5]) : 0;
  if (min > 59) return null;
  const part = m[1] ?? '';
  if (/下午|傍晚|晚上|夜里/.test(part) && h < 12) h += 12;
  if (part === '中午' && h < 11) h += 12;
  if (part === '凌晨' && h === 12) h = 0;
  return { minutes: (h % 24) * 60 + min, rest: (text.slice(0, m.index) + ' ' + text.slice(m.index + m[0].length)).trim() };
}

export interface QuickLogContext {
  catalog: FoodItem[];
  date: string;
  /** Minute of the day "now", used to guess the meal */
  nowMinutes: number;
  weightUnit?: WeightUnit;
  mealType?: MealType;
  minutes?: number;
}

export function parseQuickLog(input: string, ctx: QuickLogContext): QuickItem[] {
  const unit = ctx.weightUnit ?? 'kg';
  const text = input
    .replace(/[０-９．％]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/\u3000/g, ' ');

  let date = ctx.date;
  let mealType: MealType = ctx.mealType ?? guessMealType(ctx.minutes ?? ctx.nowMinutes);
  let minutes: number | null = ctx.minutes ?? null;
  const items: QuickItem[] = [];

  // Cut before each meal word so "早餐鸡蛋午餐牛肉面" becomes two clauses
  const clauses = text
    .split(/[,，;；。\n]+|(?=早餐|早饭|午餐|午饭|中饭|晚餐|晚饭|加餐|夜宵|宵夜|下午茶|体重|喝水|步数)/)
    .map((c) => c.trim())
    .filter(Boolean);

  for (const clause of clauses) {
    let rest = clause;

    if (/前天/.test(rest)) date = addDaysIso(ctx.date, -2);
    else if (/昨天|昨晚|昨日/.test(rest)) date = addDaysIso(ctx.date, -1);
    else if (/今天|今早|今晚/.test(rest)) date = ctx.date;
    if (/昨晚|今晚/.test(rest) && !/点|:/.test(rest)) {
      mealType = 'dinner';
      minutes = null;
    }
    rest = rest.replace(/前天|昨天|昨日|昨晚|今天|今早|今晚/g, ' ').trim();

    const take = (re: RegExp): RegExpExecArray | null => {
      const m = re.exec(rest);
      if (m) rest = (rest.slice(0, m.index) + ' ' + rest.slice(m.index + m[0].length)).trim();
      return m;
    };

    // --- Body and activity first: they carry their own keywords
    const fat = take(/体脂率?\s*(?:是|为|:|：)?\s*(\d{1,2}(?:\.\d+)?)\s*%?/);
    const weigh =
      take(/体重\s*(?:是|为|:|：)?\s*(\d{2,3}(?:\.\d+)?)\s*(kg|公斤|千克|斤|磅|lbs?)?/i) ??
      take(/^(\d{2,3}(?:\.\d+)?)\s*(kg|公斤)$/i);
    if (weigh) {
      const u = (weigh[2] ?? '').toLowerCase();
      const from: WeightUnit = /kg|公斤|千克/.test(u) ? 'kg' : u === '斤' ? 'jin' : /磅|lb/.test(u) ? 'lbs' : unit;
      const kg = Number(fromDisplayWeight(Number(weigh[1]), from).toFixed(2));
      if (kg >= 25 && kg <= 300) {
        items.push({ kind: 'weight', raw: weigh[0], kg, date, ...(fat ? { bodyFatPct: Number(fat[1]) } : {}) });
      }
    }

    const measure = take(/(腰围|臀围|胸围|臂围|大腿围?|腿围)\s*(?:是|为|:|：)?\s*(\d{2,3}(?:\.\d+)?)\s*(?:cm|厘米)?/i);
    if (measure) {
      const field = ({ 腰: 'waistCm', 臀: 'hipCm', 胸: 'chestCm', 臂: 'armCm' } as const)[measure[1][0] as '腰'] ?? 'thighCm';
      items.push({ kind: 'measure', raw: measure[0], field, cm: Number(measure[2]), date });
    }

    const steps = take(/(?:走了|步数)?\s*(\d[\d,]*(?:\.\d+)?)\s*(万|k|千)?\s*(?:步|steps?)/i) ?? take(/步数\s*(?:是|:|：)?\s*(\d[\d,]*(?:\.\d+)?)\s*(万|k|千)?/i);
    if (steps) {
      const n = Number(steps[1].replace(/,/g, '')) * (steps[2] === '万' ? 10_000 : steps[2] ? 1000 : 1);
      if (n > 0 && n <= 120_000) items.push({ kind: 'steps', raw: steps[0].trim(), steps: Math.round(n), date });
    }

    const sleep = take(new RegExp(`(?:睡了?|睡眠|睡觉|slept?)\\s*(${NUM})\\s*个?(半)?\\s*(?:小时|钟头|h|hours?)`, 'i'));
    if (sleep) {
      const h = (parseChineseNumber(sleep[1]) ?? 0) + (sleep[2] ? 0.5 : 0);
      if (h > 0 && h <= 16) items.push({ kind: 'sleep', raw: sleep[0].trim(), hours: h, date });
    }

    const sport = EXERCISE_WORDS.find(([, re]) => re.test(rest));
    if (sport) {
      const preset = EXERCISE_PRESETS.find((p) => p.id === sport[0]);
      const dur = take(new RegExp(`(${NUM})\\s*个?(半)?\\s*(分钟|分|min(?:ute)?s?|小时|钟头|h(?:ours?)?)(?![a-z])`, 'i'));
      let mins = preset?.defaultMinutes ?? 30;
      if (dur) {
        const n = (parseChineseNumber(dur[1]) ?? 0) + (dur[2] ? 0.5 : 0);
        mins = Math.round(/小时|钟头|^h/i.test(dur[3]) ? n * 60 : n);
      }
      const word = take(sport[1]);
      if (preset && mins > 0 && mins <= 600) {
        items.push({ kind: 'exercise', raw: `${word?.[0] ?? ''} ${mins}min`, preset, minutes: mins, date });
        rest = rest.replace(/公里|\d+(?:\.\d+)?\s*(?:km|公里)/gi, ' ');
      }
    }

    // --- Water: "喝水500", "两杯水", "水 300ml". Not 水煮蛋 / 水果 / 水饺
    const waterAmount =
      take(new RegExp(`(?:喝了?)?\\s*(?:白开|温|热|冰|矿泉|纯净|苏打|气泡)?水(?![煮果饺蜜晶产])\\s*(${NUM})\\s*(毫升|ml|升|l|杯|瓶)?(?![\\d个])`, 'i')) ??
      take(new RegExp(`(?:喝了?)?\\s*(${NUM})\\s*(毫升|ml|升|l|大杯|小杯|杯|瓶)\\s*(?:白开|温|热|冰|矿泉|纯净|苏打|气泡)?水(?![煮果饺蜜晶产])`, 'i')) ??
      take(/喝了?\s*(\d{3,4})\s*(?:白开|温|热|冰|矿泉|纯净|苏打|气泡)?水(?![煮果饺蜜晶产])/) ??
      take(/\bwater\s*(\d+(?:\.\d+)?)\s*(ml|l|cups?)?/i);
    if (waterAmount) {
      const n = parseChineseNumber(waterAmount[1]) ?? 0;
      const u = (waterAmount[2] ?? '').toLowerCase();
      const ml = /^(升|l)$/.test(u)
        ? n * 1000
        : /杯|cup/.test(u)
          ? n * (u === '大杯' ? 400 : u === '小杯' ? 200 : 250)
          : u === '瓶'
            ? n * 500
            : n <= 10 && !u
              ? n * 250
              : n;
      if (ml >= 20 && ml <= 6000) items.push({ kind: 'water', raw: waterAmount[0].trim(), ml: Math.round(ml), date });
    }

    if (/^(?:我)?(?:刚刚?)?喝了?(?:点|口|杯)?水了?$/.test(rest)) {
      items.push({ kind: 'water', raw: rest, ml: 250, date });
      rest = '';
    }

    // --- Food
    const clock = readClock(rest);
    if (clock) {
      rest = clock.rest;
      minutes = clock.minutes;
      mealType = guessMealType(clock.minutes);
    }
    for (const [meal, re] of MEAL_WORDS) {
      if (re.test(rest)) {
        mealType = meal;
        if (!clock) minutes = null;
        rest = rest.replace(re, ' ');
        break;
      }
    }
    if (!clock) {
      const dayPart = /(早上|早晨|上午|中午|下午|傍晚|晚上)/.exec(rest);
      if (dayPart) {
        mealType = /早|上午/.test(dayPart[1]) ? 'breakfast' : dayPart[1] === '中午' ? 'lunch' : dayPart[1] === '下午' ? 'snack' : 'dinner';
        minutes = null;
        rest = rest.replace(dayPart[0], ' ');
      }
    }

    for (const piece of splitFoods(rest)) {
      const quantity = readQuantity(piece);
      const name = piece
        .replace(QTY_RE, ' ')
        .replace(/(?:^|\s)\d+(?:\.\d+)?(?=\s*[a-z一-龥])/i, ' ')
        .replace(FILLER, '')
        .replace(/^的/, '')
        .trim();
      if (!name || !/[a-z一-龥]{1,}/i.test(name) || /没吃|不吃|没喝|没有吃/.test(piece)) continue;
      const hit = matchFood(name, ctx.catalog);
      if (!hit) {
        if (name.length >= 2) items.push({ kind: 'unknown', raw: piece.replace(FILLER, '').trim() || name, mealType, minutes, date });
        continue;
      }
      let grams = hit.food.defaultServingGrams;
      let servingLabel = hit.food.defaultServingName;
      if (quantity?.grams) {
        grams = Math.max(1, Math.min(3000, Math.round(quantity.grams)));
        servingLabel = `${grams}${quantity.unit}`;
      } else if (quantity) {
        const s = servingFromCount(hit.food, quantity.qty, quantity.unit);
        grams = s.grams;
        servingLabel = s.label;
      }
      items.push({
        kind: 'food',
        raw: piece,
        food: hit.food,
        grams,
        servingLabel,
        macros: scaleFoodMacros(hit.food, grams),
        mealType,
        minutes,
        date,
        approximate: !hit.exact || !quantity,
      });
    }
  }
  return items;
}

/** Where an item with no stated time should sit on the dial */
export function itemMinutes(item: { mealType: MealType; minutes: number | null }): number {
  return item.minutes ?? MEAL_DEFAULT_MINUTES[item.mealType];
}
