import type { FoodItem } from '@/types/health';

/**
 * From the words someone used to a food in the list.
 *
 * Chinese dish names put the thing that carries the energy last ("牛奶巧克力" is chocolate),
 * so a partial match only counts at the end of the name. When nothing fits well enough the
 * answer is null: a cake is not a boiled egg.
 */
interface NameIndex {
  exact: Map<string, FoodItem>;
  /** Longest first, for finding a name inside a longer one */
  names: string[];
  /** Names that would be cut in half by an amount or a joining word: 三明治, 包子, 和牛 */
  tricky: string[];
}

let cache: { key: FoodItem[]; index: NameIndex } | null = null;

const clean = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[“”"'‘’]/g, '').replace(/\s+/g, ' ').trim();
const bare = (s: string) => clean(s.replace(/\s*[(（【].*?[)）】]\s*/g, ' '));

const TRICKY =
  /^[个颗粒只枚片块碗杯份勺匙袋根支盒罐听盘碟把串条瓶包张笼瓣牙朵段套桶盆锅口球板格卷对打壶]|[和加配跟与及夹蘸又还再也零一二两三四五六七八九十百半几大小中\d]|\b(?:and|with|half|a|an|one|of|in|on|over)\b|&/;

/** Where it came from */
const FROM = [
  '自己做的', '家里做的', '食堂的', '公司的', '楼下的', '便利店', '路边摊', '自助餐厅', '食堂', '公司', '家里', '外卖', '超市', '楼下',
  '麦当劳', '肯德基', '汉堡王', '必胜客', '德克士', '华莱士', '塔斯汀', '瑞幸', '星巴克', '喜茶', '奈雪的茶', '奈雪', '蜜雪冰城', '蜜雪', '一点点',
  '古茗', '茶百道', '沪上阿姨', '书亦', '库迪', '全家', '罗森', '盒马', '山姆', '沙县小吃', '沙县', '兰州', '吉野家', '真功夫', '老乡鸡', '西贝', '海底捞',
  '卫龙', '白象', '三全', '思念', '湾仔码头', '必品阁', '良品铺子', '百草味', '蒙牛', '伊利', '光明', '自热',
  'kfc', 'mcdonalds', 'starbucks', 'costco', 'trader joes', 'panda express', 'chick-fil-a', 'five guys', 'taco bell', 'manner', 'coco',
  // These also stand for what everyone has there, when nothing else is said
  'chipotle', 'subway', '赛百味', '霸王茶姬', '杨国福', '张亮',
];
/** Ways of cooking, sizes, styles */
const HOW = [
  '空气炸锅', '空气炸', '高压锅', '电饭煲', '平底锅', '微波炉', '烤箱',
  '香煎', '水煎', '嫩煎', '干煎', '煎', '水煮', '白灼', '白煮', '盐水', '煮', '清蒸', '蒸', '清炒', '素炒', '炒', '炭烤', '碳烤', '烘烤', '烟熏', '烤', '焖', '清炖', '炖',
  '卤', '酱', '凉拌', '拌', '蒜蓉', '蒜香', '黑椒', '孜然', '香辣', '麻辣', '五香', '椒盐', '酸辣', '手撕', '即食', '速冻', '冷冻', '原味', '经典', '招牌', '特色', '秘制', '自制', '家常',
  '新鲜', '鲜榨', '鲜', '纯', '熟', '生', '冰镇', '冰的', '冰', '热的', '热', '温', '常温', '无盐', '低脂', '脱脂', '全脂', '低卡', '减脂', '去皮', '无骨', '去骨', '带皮', '带骨',
  '超大', '大', '小', '中', '迷你', '白', '瘦', '整个', '整', '普通', '进口', '有机', '日式', '韩式', '美式', '法式', '意式', '港式', '台式', '广式', '川式', '泰式', '西式', '中式',
  '四川', '重庆', '北京', '东北', '新疆', '云南', '武汉', '广东', '潮汕', '上海', '蜜汁', '奥尔良', '新奥尔良', '全麦', '杂粮', '手工', '现磨', '现做', '剩的', '剩',
  'grilled', 'baked', 'roasted', 'steamed', 'boiled', 'poached', 'pan-seared', 'smoked', 'raw', 'fresh', 'organic', 'homemade', 'plain', 'iced', 'hot', 'large', 'medium', 'small', 'big', 'lean', 'boneless', 'skinless',
  'unsweetened', 'sliced', 'whole', 'leftover', 'cooked', 'frozen', 'spicy', 'crispy',
];
/** None of these changes which food it is */
const PLAIN = [...FROM, ...HOW].sort((a, b) => b.length - a.length);

/** These add fat or sugar, so the match is only a close one */
const RICHER = ['红烧', '干煸', '干锅', '照烧', '咖喱', '芝士', '奶油', '黄油', '糖醋', '酱爆', '爆炒', '油焖', '铁板', '石锅', '砂锅', '葱爆', '葱油', '奶香', '焦糖', 'creamy', 'buttered', 'cheesy', 'bbq'];

const HEAD_FILLER = [
  '跟着视频', '跟视频', '跟着', '遛娃', '带娃', '早起', '现在', '体脂秤显示', '秤显示', '显示', '到现在', '到目前', '目前', '起来', '起床', '打算', '准备', '计划', '待会儿', '待会', '等会儿', '等会', '一会儿', '等下', '估计', '热量', '奖励自己', '没忍住', '忍不住', '嘴馋', '放纵餐', '欺骗餐', '欺骗日', '起床后', '起床', '回来', '回家', '到家', '睡前', '饭后', '饭前', '餐后', '餐前', '空腹', '顺便', '之后', '以后', '过后', '路上', '期间',
  '今天', '刚刚', '刚才', '后来', '然后', '接着', '最后', '大概', '差不多', '大约', '可能', '应该', '好像', '另外', '一共', '总共', '一起', '我们', '自己', '以及', '还有', '外加', '加上', '记录', '记一下', '记下', '补记',
  '在家里', '在家', '在公司', '在食堂', '在外面', '炒了', '做了', '煮了', '蒸了', '煎了', '烤了', '炖了', '拌了', '弄了', '热了', '叫了', '订了', '拿了', '泡了', '冲了', '煮的', '做的', '吃了', '喝了', '来了', '点了', '买了', '啃了', '嗑了', '炫了', '干了', '造了', '整了', '嗦了', '尝了', '用了', '加了', '配了', '吃的是', '喝的是', '菜是', '主食是', '配菜是', '饮料是', '还是', '就是', '只有', '只是', '吃的', '喝的', '吃', '喝', '来', '点', '买', '啃', '炫', '嗦', '配', '加', '和', '跟', '又', '还', '再', '就', '只', '才', '都', '也', '先', '约', '刚', '我', '有', '是', '的', '了',
  'went for', 'i weigh', 'grabbed', 'got', 'made', 'cooked', 'ordered', 'enjoyed', 'having', 'finished', 'i had', 'i ate', 'i drank', 'snacked on', 'snacked', 'was', 'i', 'had', 'ate', 'drank', 'drink', 'eat', 'in', 'at', 'to', 'on', 'it was', 'then', 'plus', 'also', 'just', 'about', 'some', 'my', 'the', 'and', 'with', 'of', 'for', 'a', 'an',
].sort((a, b) => b.length - a.length);
/** Where they ate, with nothing about what */
const PLACE_ONLY =
  /^(?:在)?(?:食堂|公司|单位|学校|家里?|自己家|外面|外边|楼下|餐厅|饭店|饭馆|酒店|机场|飞机上?|高铁上?|火车上?|路上|路边摊|超市|便利店|外卖|健身房|朋友家|聚餐|应酬|随便|简单|正常|照常)(?:里|的|点|随便|简单|吃|解决|对付)*$/;
export const isPlaceOnly = (raw: string) => PLACE_ONLY.test(raw.trim()) || PLACE_ONLY.test(stripFiller(raw));
/** Shops and chains, which say nothing on their own either when a food comes with them */
export const isShop = (raw: string) =>
  FROM.includes(clean(raw)) || PLACES.some(([re, , shop]) => shop && re.exec(raw)?.[0].length === raw.trim().length);

const TAIL_FILLER = ['左右', '只', '就', '才', '之后', '以后', '吃完了', '喝完了', '而已', 'animal style', 'medium rare', 'well done', 'medium well', 'now', 'already', 'today', '当早餐', '当午饭', '当晚饭', '当午餐', '当晚餐', '当夜宵', '自助餐', '自助', '煮在一起', '一起煮', '拌在一起', '混在一起', '一起', '什么的', '之类的', '了', '的', '吧', '啊', '呢', '哦', '哈', '啦', '呀', '多', 'please', 'today', 'for'];

const latin = (s: string) => /^[\x20-\x7e]+$/.test(s);

function indexOf(catalog: FoodItem[]): NameIndex {
  if (cache?.key === catalog) return cache.index;
  const exact = new Map<string, FoodItem>();
  const put = (name: string, food: FoodItem) => {
    if (name && !exact.has(name)) exact.set(name, food);
  };
  // A food's own name beats a nickname, which beats one half of "三文鱼/北极贝寿司"
  for (const f of catalog) {
    put(clean(f.name), f);
    put(bare(f.name), f);
    if (f.enName) put(bare(f.enName), f);
  }
  for (const f of catalog) for (const a of f.aka ?? []) put(clean(a), f);
  for (const f of catalog) {
    for (const part of bare(f.name).split('/')) {
      const p = part.trim();
      if (p.length >= 3 && !PLAIN.includes(p)) put(p, f);
    }
  }
  const names = [...exact.keys()].sort((a, b) => b.length - a.length);
  const index = { exact, names, tricky: names.filter((n) => n.length >= 2 && TRICKY.test(n)) };
  cache = { key: catalog, index };
  return index;
}

function lookUp(name: string, index: NameIndex): FoodItem | undefined {
  const hit = index.exact.get(name);
  if (hit || !latin(name)) return hit;
  return index.exact.get(name.replace(/e?s$/, '')) ?? index.exact.get(name.replace(/s$/, '')) ?? index.exact.get(`${name}s`);
}

/** Take one leading or trailing word off, longest first */
function takeOff(name: string, words: string[], end: 'head' | 'tail'): string | null {
  for (const w of words) {
    if (name.length <= w.length) continue;
    const at = end === 'head' ? name.startsWith(w) : name.endsWith(w);
    if (!at) continue;
    const rest = end === 'head' ? name.slice(w.length) : name.slice(0, -w.length);
    if (latin(w) && !/^[^a-z]/.test(end === 'head' ? rest : [...rest].reverse().join(''))) continue;
    const trimmed = rest.replace(/^[\s的:：-]+|[\s:：-]+$/g, '');
    if (trimmed) return trimmed;
  }
  return null;
}

export function stripFiller(raw: string): string {
  let name = clean(raw).replace(/^[\s,.:：，。、·-]+|[\s,.:：，。、·!！?？~-]+$/g, '');
  for (let i = 0; i < 8; i += 1) {
    if (HEAD_FILLER.includes(name) || TAIL_FILLER.includes(name)) return '';
    const next = takeOff(name, HEAD_FILLER, 'head') ?? takeOff(name, TAIL_FILLER, 'tail');
    if (!next) break;
    name = next;
  }
  return name;
}

export interface FoodHit {
  food: FoodItem;
  /** False when only the main part of the name was recognised */
  exact: boolean;
}

/** Peel words off until what is left is a known name */
function peel(raw: string, index: NameIndex): (FoodHit & { rest: string }) | { rest: string; food?: undefined } {
  let name = clean(raw).replace(/^[\s,.:：，。、·-]+|[\s,.:：，。、·!！?？~-]+$/g, '');
  let exact = true;
  for (let i = 0; i < 10; i += 1) {
    const food = lookUp(name, index);
    if (food) return { food, exact, rest: name };
    // "妈妈做的红烧鱼", "楼下买的包子"
    const from = /^[一-龥]{1,5}(?:做|买|点|煮|炖|包|炒|烤|蒸|带|送|给|烧|卖|剩)的(?=..)/.exec(name);
    if (from) {
      name = name.slice(from[0].length);
      continue;
    }
    const filler = takeOff(name, HEAD_FILLER, 'head') ?? takeOff(name, TAIL_FILLER, 'tail');
    if (filler) {
      name = filler;
      continue;
    }
    const [, before, note] = /^(.+)\s(\S+)$/.exec(name) ?? [];
    const plain = takeOff(name, PLAIN, 'head') ?? (note && PLAIN.includes(note) ? before : null);
    if (plain) {
      name = plain;
      continue;
    }
    const richer = takeOff(name, RICHER, 'head');
    if (richer) {
      name = richer;
      exact = false;
      continue;
    }
    // "黄瓜片", "胡萝卜丝", "苹果块"
    if (name.length >= 3 && /[片丝块丁条段粒末碎肉]$/.test(name) && lookUp(name.slice(0, -1), index)) {
      name = name.slice(0, -1);
      continue;
    }
    break;
  }
  return { rest: name };
}

/** How a name is keyed when remembering what it meant */
export const wordKey = (name: string) => clean(name);

/** Whether the list has this under that name, give or take "冰" or "香煎" */
export const isKnownName = (name: string, catalog: FoodItem[]) => Boolean(peel(name, indexOf(catalog)).food);

/** Foods written straight after each other: 鸡蛋牛奶面包, eggs toast coffee */
function splitRun(name: string, index: NameIndex): { food: FoodItem; said: string }[] | null {
  const words = latin(name) ? name.split(' ') : null;
  const size = words ? words.length : name.length;
  if (size < (words ? 2 : 4) || size > 40) return null;
  const best: ({ food: FoodItem; said: string }[] | null)[] = [[]];
  for (let end = 1; end <= size; end += 1) {
    best[end] = null;
    for (let start = 0; start < end; start += 1) {
      const before = best[start];
      if (!before || (!words && end - start < 2)) continue;
      const piece = words ? words.slice(start, end).join(' ') : name.slice(start, end);
      const food = lookUp(piece, index);
      if (food && (!best[end] || before.length + 1 < best[end]!.length)) best[end] = [...before, { food, said: piece }];
    }
  }
  // "霸王茶姬伯牙绝弦" is one drink named twice
  if (best[size]?.[0].food.id === 'instant-noodles' && name.endsWith('面')) return [{ ...best[size]![0], said: name }];
  const found = best[size]?.filter((f, i, all) => f.food.id !== all[i - 1]?.food.id);
  return found?.length ? found : null;
}

/** What the last characters of a dish name say about it, whatever comes before them */
const HEADS =
  /(?:盖浇饭|盖饭|炒饭|焗饭|煲仔饭|饭团|炒面|拌面|汤面|拉面|炒粉|米粉|米线|河粉|肠粉|面|粥|汤|沙拉|三明治|三文治|汉堡|披萨|比萨|面包|吐司|贝果|蛋糕|饼干|曲奇|蛋挞|冰淇淋|雪糕|冰棍|布丁|月饼|奶茶|拿铁|咖啡|果汁|奶昔|酸奶|牛奶|豆浆|饺子|水饺|蒸饺|煎饺|包子|馄饨|寿司|火锅|卷饼|炒蛋|炒肉|炒牛肉|肉丝|鸡丁|牛腩|牛排|猪排|排骨|鸡翅|鸡腿|鸡爪|凤爪|豆腐|沙拉酱|坚果|薯条|薯片|蛋白棒|蛋白粉)$/;
const HEAD_FOOD: [is: RegExp, not: RegExp | null, food: string][] = [
  [/.堡$/, null, '汉堡'], [/..汁$/, null, '果汁'], [/..饺$/, null, '饺子'], [/..虾$/, null, '虾'], [/炒腊肉$/, null, '炒腊肉'],
  [/..粉$/, /(?:蛋白|藕|奶|淀|面|代餐|酵母|可可|抹茶|增肌|胡椒|辣椒).{0,2}粉$/, '米粉'],
];

/** Dishes named after what is in them: 鸡胸肉三明治 is one thing, not chicken and a sandwich */
const HOLDS = /(?:炒肉|炒牛肉|炒鸡蛋|炒蛋|炖肉|饭团|炒饭|炒面|拌面|汤面|拉面|米粉|米线|河粉|肠粉|面|粥|汤|沙拉|三明治|三文治|汉堡|披萨|比萨|卷饼|饺子|水饺|蒸饺|包子|馄饨|寿司|火锅|sandwich|burger|salad|wrap|pizza|soup|taco|burrito|bowl|sushi)s?$/;
/** Things that come in flavours: 草莓蛋糕, banana bread */
const FLAVOURED = /(?:面包|贝果|蛋糕|饼干|曲奇|冰淇淋|雪糕|布丁|酸奶|奶昔|拿铁|咖啡|奶茶|月饼|巧克力|冰沙|果冻|cake|bread|cookie|ice cream|yogurt|latte|muffin|smoothie)s?$/;
/** Spread on bread, not baked into it */
const SPREADS = new Set(['peanut-butter', 'jam', 'butter', 'cream-cheese', 'avocado', 'honey', 'guacamole', 'hummus']);
const isLiquid = (f: FoodItem) => f.category === 'drink' || /ml/.test(f.defaultServingName);

const OVER_RICE = /^(.{2,}?)(?:盖浇饭|盖码饭|盖饭|套餐饭|套饭|拌饭|捞饭|便当|饭)$/;
const OVER_NOODLES = /^(.{2,}?)(?:盖浇面|拌面|汤面|捞面|焖面|烩面|面|米粉|米线|粉)$/;

export interface NamedFood extends FoodHit {
  /** Set when the name itself implies a portion, like the topping on a rice bowl */
  grams?: number;
  /** What they wrote for this food */
  said: string;
}

/**
 * Every food in one stretch of text with no amounts or commas in it. Empty when it is not
 * something in the list.
 */
export function readFoods(raw: string, catalog: FoodItem[], words?: Map<string, FoodItem>): NamedFood[] {
  const index = indexOf(catalog);
  const wanted = stripFiller(raw);
  const taught = words?.get(clean(raw)) ?? words?.get(wanted);
  if (taught) return [{ food: taught, exact: true, said: wanted }];

  // With no dish in front, a rice bowl is a boxed meal
  if (/^盖(?:浇|码)?饭$/.test(wanted)) return [{ food: index.exact.get('盒饭')!, exact: false, said: wanted }].filter((x) => x.food);

  const { name, sugar } = drinkNotes(raw);
  if (!name) return [];
  const set = /^(.+?)(?:套餐|\s*(?:combo|meal))$/.exec(stripFiller(name));
  if (set) {
    const main = peel(set[1], index);
    if (main.food) {
      const sides = COMES_WITH_FRIES.has(main.food.id) ? [['薯条', 115], ['可乐', 400]] as const : [];
      return [
        { food: main.food, exact: main.exact, said: set[1] },
        ...sides.map(([n, grams]) => ({ food: index.exact.get(n)!, exact: true, grams, said: n })),
      ].filter((x) => x.food);
    }
  }

  const hit = peel(name, index);
  if (hit.food) {
    const food = sugar ? withSugar(hit.food, sugar, name, index) : hit.food;
    return food ? [{ food, exact: hit.exact, said: wanted }] : [];
  }
  const rest = hit.rest;

  const run = splitRun(rest, index);
  if (run && (run.length !== 2 || !isOneDish(rest, run[0].food))) return run.map((x) => ({ ...x, exact: true }));

  for (const [re, staple, grams, topping] of [[OVER_RICE, '米饭', 200, 200], [OVER_NOODLES, '面条', 250, 100]] as const) {
    const m = re.exec(rest);
    const top = m && peel(m[1], index);
    const base = index.exact.get(staple);
    if (!top?.food || !base || !/^(?:protein|veggie|takeout|dairy)$/.test(top.food.category)) continue;
    return [
      { food: top.food, exact: top.exact, grams: Math.min(top.food.defaultServingGrams, topping), said: m![1] },
      { food: base, exact: true, grams, said: staple },
    ];
  }

  const close = byEnding(rest, index);
  return close ? [{ food: close, exact: false, said: wanted }] : [];
}

const COMES_WITH_FRIES = new Set([
  'big-mac', 'whopper', 'cheeseburger', 'double-cheeseburger', 'crispy-chicken-burger', 'fish-burger', 'hamburger', 'mcd-grilled-chicken-burger',
  'original-fried-chicken', 'chicken-nuggets', 'popcorn-chicken', 'fried-chicken', 'cong-you-roll', 'hot-dog', 'chicken-tenders',
]);

function isOneDish(name: string, first: FoodItem): boolean {
  if (isLiquid(first) || SPREADS.has(first.id)) return false;
  if (HOLDS.test(name)) {
    // "鸡蛋包子" is breakfast, "鸡蛋三明治" is a sandwich
    return first.category !== 'staple' && !(first.id === 'boiled-egg' && /(?:包子|粥)$/.test(name));
  }
  return FLAVOURED.test(name) && (first.category === 'fruit' || first.category === 'snack' || first.id === 'cheese-slice');
}

function byEnding(name: string, index: NameIndex): FoodItem | null {
  if (latin(name)) {
    // The last words name the thing: "turkey sandwich", "mango smoothie"
    const words = name.split(' ');
    for (let i = 1; i < words.length; i += 1) {
      const hit = lookUp(words.slice(i).join(' '), index);
      if (hit) return hit;
    }
    return null;
  }
  // The known part has to be at least half of what they wrote
  for (const known of index.names) {
    if (known.length < 2 || known.length >= name.length || !name.endsWith(known) || known.length / name.length < 0.5) continue;
    // "玉米饼" is 玉米 + 饼, not 玉 + 米饼
    const at = name.length - known.length;
    const across = Array.from({ length: known.length - 1 }, (_, i) => name.slice(0, at + i + 1)).some((w) => w.length >= 2 && index.exact.has(w));
    if (!across) return index.exact.get(known)!;
  }
  const head = HEADS.exec(name);
  if (head && name.length - head[0].length <= 6) {
    const food = index.exact.get(head[0]);
    if (food) return food;
  }
  for (const [is, not, as] of HEAD_FOOD) if (is.test(name) && !not?.test(name) && name.length <= 7) return index.exact.get(as) ?? null;
  return null;
}

// ---------------------------------------------------------------- drinks

type Sugar = 'full' | 'half' | 'none';
const SUGAR: [RegExp, Sugar][] = [
  [/不另外?加糖|不加糖|没加糖|无糖|零糖|0\s*糖|零卡糖?|0\s*卡|代糖|去糖|三分糖|微糖|一分糖|no sugar|sugar[- ]free|zero sugar/g, 'none'],
  [/半糖|五分糖|少糖|七分糖|低糖|少甜|half sugar|less sugar/g, 'half'],
  [/全糖|正常糖|标准糖|多糖/g, 'full'],
];
const ICE = /(?:正常|少|多|去|加)冰|热的|冰的|(?:不带|去|带)(?:皮|骨)|去(?:珍珠|酱)|少(?:盐|油|辣|酱|珍珠)|\b(?:no|less) ice\b|\b(?:no|without|hold the) [a-z]+/g;

/** Only a note about the food beside it: "半糖", "去冰", "水煮". "美式" can be both, and then it is coffee */
export const isNote = (raw: string, catalog: FoodItem[]) => {
  if (indexOf(catalog).exact.has(clean(raw))) return false;
  const { name, sugar } = drinkNotes(raw);
  return !name ? Boolean(sugar || raw.trim()) : HOW.includes(name) || RICHER.includes(name);
};

/** "一杯奶茶少糖去冰": the notes are not part of the name */
function drinkNotes(raw: string): { name: string; sugar: Sugar | null } {
  let name = clean(raw);
  let sugar: Sugar | null = null;
  for (const [re, level] of SUGAR) {
    const next = name.replace(re, ' ');
    if (next !== name) {
      sugar ??= level;
      name = next;
    }
  }
  name = name.replace(ICE, ' ').replace(/\s+/g, ' ').trim();
  // "一杯奶茶，无糖的"
  return { name: sugar ? name.replace(/^的$/, '') : name, sugar };
}

function withSugar(food: FoodItem, sugar: Sugar, name: string, index: NameIndex): FoodItem | null {
  const named = (n: string) => index.exact.get(n) ?? null;
  if (food.id === 'bubble-tea') return named(sugar === 'none' ? '无糖奶茶' : sugar === 'half' ? '半糖奶茶' : '奶茶');
  if (food.category !== 'drink' && food.category !== 'dairy') return food;
  if (sugar !== 'none' || food.carbsPer100g <= 5.5) return food;
  if (/酸奶|yogurt/.test(name)) return named('无糖酸奶');
  if (/豆浆/.test(name)) return named('无糖豆浆');
  if (/功能|红牛|魔爪|energy|monster|red bull/.test(name)) return named('无糖功能饮料');
  if (/茶|tea/.test(name)) return named('无糖茶');
  if (/可乐|雪碧|汽水|芬达|饮料|cola|coke|sprite|soda/.test(name)) return named('无糖可乐');
  return food;
}

// ---------------------------------------------------------------- finding names in a sentence

const PUA = 0xe000;

/**
 * Hide names that contain a number, a counting word or a joining word ("三明治", "包子",
 * "mac and cheese") behind one private character each, so cutting the sentence up at
 * amounts and "和" leaves them whole.
 */
export function shield(text: string, catalog: FoodItem[]): { text: string; restore: (s: string) => string } {
  const { tricky } = indexOf(catalog);
  const lower = text.toLowerCase();
  const held: string[] = [];
  const taken = new Array<number>(text.length).fill(-1);
  for (const name of tricky) {
    if (held.length > 400) break;
    for (let at = lower.indexOf(name); at >= 0; at = lower.indexOf(name, at + 1)) {
      const end = at + name.length;
      if (taken.slice(at, end).some((x) => x >= 0)) continue;
      // English names have to be whole words, give or take a plural
      if (latin(name) && (/[a-z]/.test(lower[at - 1] ?? '') || !/^s?(?![a-z])/.test(lower.slice(end)))) continue;
      taken.fill(held.length, at, end);
      held.push(text.slice(at, end));
    }
  }
  let out = '';
  for (let i = 0; i < text.length; i += 1) {
    if (taken[i] < 0) out += text[i];
    else if (i === 0 || taken[i - 1] !== taken[i]) out += String.fromCharCode(PUA + taken[i]);
  }
  return {
    text: out,
    restore: (s) => s.replace(/[\ue000-\uf8ff]/g, (c) => held[c.charCodeAt(0) - PUA] ?? ''),
  };
}

// ---------------------------------------------------------------- suggestions

/** Places people name instead of what they had there */
const PLACES: [names: RegExp, usually: string[], shop?: boolean][] = [
  [/麦当劳|金拱门|麦记|mcdonald'?s?/i, ['巨无霸', '麦辣鸡腿堡', '板烧鸡腿堡', '麦乐鸡', '薯条'], true],
  [/肯德基|kfc/i, ['吮指原味鸡', '香辣鸡腿堡', '老北京鸡肉卷', '炸鸡块', '薯条'], true],
  [/汉堡王|burger king/i, ['皇堡', '汉堡', '薯条'], true],
  [/必胜客|达美乐|pizza hut|domino'?s?/i, ['披萨', '意面', '烤翅'], true],
  [/星巴克|starbucks|瑞幸|luckin|库迪|manner/i, ['拿铁', '美式', '生椰拿铁', '摩卡', '焦糖玛奇朵'], true],
  [/喜茶|奈雪|古茗|茶百道|蜜雪|沪上阿姨|coco|一点点/i, ['奶茶', '半糖奶茶', '水果茶', '柠檬水', '杨枝甘露'], true],
  [/panda express|熊猫/i, ['橙子鸡', '炒饭', '炒面', '西兰花牛肉'], true],
  [/茶$|tea$/i, ['无糖茶', '水果茶', '柠檬茶', '冰红茶']],
];

const pairs = (s: string) => new Set(Array.from({ length: Math.max(0, s.length - 1) }, (_, i) => s.slice(i, i + 2)));

/** The nearest names, for "did you mean" */
export function closeFoods(raw: string, catalog: FoodItem[], limit = 4, except?: string): FoodItem[] {
  const index = indexOf(catalog);
  const name = drinkNotes(stripFiller(raw)).name;
  const out: FoodItem[] = [];
  const add = (f: FoodItem | undefined) => {
    if (f && f.id !== except && out.length < limit && !out.some((x) => x.id === f.id)) out.push(f);
  };
  for (const [re, list] of PLACES) if (re.test(name)) list.forEach((n) => add(index.exact.get(n)));
  if (name.length < 1) return out;
  const mine = pairs(name);
  const scored = new Map<FoodItem, number>();
  for (const known of index.names) {
    const food = index.exact.get(known)!;
    const theirs = pairs(known);
    let score = 0;
    if (mine.size && theirs.size) {
      let shared = 0;
      for (const p of mine) if (theirs.has(p)) shared += 1;
      // Two letters in common means nothing in English
      if (latin(name) && shared < 2) shared = 0;
      score = (2 * shared) / (mine.size + theirs.size);
    }
    if (known.includes(name) || (known.length >= 2 && name.includes(known))) score += 0.35;
    // The last character carries most of the meaning in a dish name
    if (known.at(-1) === name.at(-1) && !latin(name)) score += 0.12;
    if (score > (scored.get(food) ?? 0)) scored.set(food, score);
  }
  [...scored.entries()].filter(([, s]) => s >= 0.3).sort((a, b) => b[1] - a[1]).forEach(([f]) => add(f));
  return out;
}

export interface FoodResult {
  food: FoodItem;
  /** The nickname that was searched for, when that is what matched */
  as?: string;
}

/** Search by name, English name, nickname or tag. With no query, what they eat most comes first. */
export function searchFoods(query: string, catalog: FoodItem[], often?: Map<string, number>): FoodResult[] {
  const q = clean(query);
  if (!q) {
    const count = (f: FoodItem) => often?.get(f.id) ?? 0;
    return [...catalog].sort((a, b) => count(b) - count(a)).map((food) => ({ food }));
  }
  const hits: (FoodResult & { rank: number; length: number })[] = [];
  for (const food of catalog) {
    let best: (typeof hits)[number] | null = null;
    const consider = (name: string, nickname: boolean) => {
      const text = clean(name);
      const rank = text === q ? 0 : text.startsWith(q) ? 1 : text.includes(q) ? 2 : -1;
      if (rank < 0 || (best && (best.rank < rank || (best.rank === rank && best.length <= text.length)))) return;
      best = { food, as: nickname && rank === 0 ? query.trim() : undefined, rank, length: text.length };
    };
    for (const part of [food.name, ...bare(food.name).split('/'), food.enName ?? '']) if (part) consider(part, false);
    for (const nickname of food.aka ?? []) consider(nickname, true);
    if (!best && food.tags.some((t) => clean(t).includes(q))) best = { food, rank: 3, length: 0 };
    if (best) hits.push(best);
  }
  if (!hits.length) return closeFoods(query, catalog, 6).map((food) => ({ food }));
  return hits.sort((a, b) => a.rank - b.rank || (often?.get(b.food.id) ?? 0) - (often?.get(a.food.id) ?? 0) || a.length - b.length);
}
