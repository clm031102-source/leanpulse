import { LIFTS, type Lift } from '@/data/lifts';
import { NUMBER, parseChineseNumber } from '@/lib/amounts';
import { addDaysIso, diffDaysIso } from '@/lib/date';
import type { WeightUnit } from '@/lib/units';
import type { ExerciseLogEntry, LiftEntry, LiftSet, WeightLogEntry } from '@/types/health';

const LB = 0.45359237;
const OWN = 'own:';

/** Plates are marked in kilos or pounds, never in 斤 */
export type LiftUnit = 'kg' | 'lbs';
export const liftUnit = (unit: WeightUnit): LiftUnit => (unit === 'lbs' ? 'lbs' : 'kg');

const byId = new Map(LIFTS.map((l) => [l.id, l]));
const byName = new Map(LIFTS.flatMap((l) => [l.zh, l.en, ...l.aka].map((n) => [n.toLowerCase(), l] as const)));
const NAMES = [...byName.keys()].sort((a, b) => b.length - a.length);

export const findLift = (name: string): Lift | undefined => byName.get(name.trim().toLowerCase());
export const liftById = (id: string): Lift | undefined => byId.get(id);

export function liftLabel(entry: Pick<LiftEntry, 'id' | 'name'>, locale: 'zh' | 'en'): string {
  const lift = byId.get(entry.id);
  if (!lift) return entry.name ?? entry.id.replace(OWN, '');
  return locale === 'en' ? lift.en : lift.zh;
}

/** An entry for a name typed by hand: a known exercise, or their own */
export function liftNamed(name: string): Pick<LiftEntry, 'id' | 'name'> {
  const known = findLift(name);
  return known ? { id: known.id } : { id: OWN + name.trim(), name: name.trim() };
}

// ---------------------------------------------------------------- reading a sentence

type Token =
  | { kind: 'weight'; kg: number }
  | { kind: 'sets'; n: number }
  | { kind: 'reps'; n: number }
  | { kind: 'cross'; parts: number[]; kg?: number }
  | { kind: 'bare'; n: number };

const WEIGHT = 'kg|公斤|千克|kilos?|lbs?|pounds?|磅|斤';
const EN_COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const COUNT = `(?:${NUMBER}|(?:${EN_COUNT.join('|')})(?![a-z]))`;
const RANGE = '\\d+(?:\\.\\d+)?(?:\\s*[-~到至]\\s*\\d+)?';
const readCount = (text: string): number => {
  const word = EN_COUNT.indexOf(text);
  return word < 0 ? (parseChineseNumber(text) ?? 0) : word + 1;
};
const TOKEN = new RegExp(
  [
    `(?<a>\\d+(?:\\.\\d+)?)\\s*(?<au>${WEIGHT})?\\s*x\\s*(?<b>\\d+)(?!\\d|\\.\\d)(?:\\s*x\\s*(?<c>\\d+(?:\\.\\d+)?)\\s*(?<cu>${WEIGHT})?)?`,
    `(?<w>${NUMBER})\\s*(?<wu>${WEIGHT})(?![a-z])`,
    `(?<so>${COUNT})\\s*sets?\\s*of\\s*(?<ro>${RANGE}|${COUNT})(?:\\s*reps?(?![a-z]))?`,
    `(?<s>${COUNT})\\s*(?:组|sets?(?![a-z]))`,
    `(?<r>${COUNT})\\s*(?<ru>个|次|下|秒钟?|reps?(?![a-z])|s(?:ec(?:onds)?)?(?![a-z]))`,
    `(?<m>${NUMBER})\\s*(?:分钟|min(?:utes?)?(?![a-z]))`,
    `(?<n>${RANGE})(?![\\d.]|\\s*[a-z一-龥%])`,
    '(?<last>\\d+)$',
  ].join('|'),
  'y',
);
const BETWEEN = /(?:[\s,，、/:：;·@+]|每组|一组|每边|单边|单只|单手|每只|各|做了|练了|热身|的|用|x(?=\s*\d)|at(?![a-z])|for(?![a-z])|of(?![a-z])|with(?![a-z])|then(?![a-z]))*/y;

const kilos = (n: number, unit: string | undefined, fallback: LiftUnit) => {
  if (!unit) return fallback === 'lbs' ? n * LB : n;
  if (/斤$/.test(unit) && unit !== '公斤') return n / 2;
  return /lb|pound|磅/.test(unit) ? n * LB : n;
};

/** After a count, these say how it went. Anything else is what was counted: "2个鸡蛋", "20分钟跑步" */
const HOW_IT_WENT =
  /^(?:[^一-龥]|$|很|太|有点|比较|感觉|然后|接着|后来|再|又|还|和|跟|加|吃|喝|来|左右|一共|共|到|之后|以后|后|完|休息|间|不|没|最|第|都|就|左|右|每|各|力竭|轻松|累|吃力|标准|以上|多|正好|刚好|是|做|练|的|了|组|热身|正式|递减|超级|慢|离心|顶峰|停顿|减|为|算|大重量|也|只|才|但|用|[一二两三四五六七八九十]+\s*(?:组|个|次|下))/;

interface Said {
  token: Token;
  at: number;
  end: number;
  /** A comma came before it */
  apart: boolean;
}

/** Read set notation between `from` and `to`, until something else begins */
function readTokens(sentence: string, from: number, to: number, unit: LiftUnit, timed: boolean): Said[] {
  const text = sentence.slice(0, to);
  const said: Said[] = [];
  let end = from;
  let at = from;
  for (;;) {
    BETWEEN.lastIndex = at;
    at += BETWEEN.exec(text)?.[0].length ?? 0;
    TOKEN.lastIndex = at;
    const m = TOKEN.exec(text);
    if (!m) break;
    const g = m.groups!;
    const tokens: Token[] = [];
    // Up to the name of the next lift; whose number that is gets decided later
    const follows = text.slice(TOKEN.lastIndex).trimStart();
    if ((g.ru === '个' || g.m || g.wu === '斤') && !HOW_IT_WENT.test(follows)) break;
    if (g.a) {
      const parts = [Number(g.a), Number(g.b), ...(g.c ? [Number(g.c)] : [])];
      const kg = g.au ? kilos(parts[0], g.au, unit) : g.cu ? kilos(parts[2], g.cu, unit) : undefined;
      tokens.push({ kind: 'cross', parts, kg });
    } else if (g.w) tokens.push({ kind: 'weight', kg: kilos(parseChineseNumber(g.w) ?? 0, g.wu, unit) });
    else if (g.so) tokens.push({ kind: 'sets', n: readCount(g.so) }, { kind: 'reps', n: readCount(g.ro) });
    else if (g.s) tokens.push({ kind: 'sets', n: readCount(g.s) });
    else if (g.r) tokens.push({ kind: 'reps', n: readCount(g.r) });
    else if (g.m) {
      // Minutes belong to a hold; for anything else they time the whole session
      if (!timed) break;
      tokens.push({ kind: 'reps', n: (parseChineseNumber(g.m) ?? 0) * 60 });
    } else tokens.push({ kind: 'bare', n: readCount(g.n ?? g.last) });
    const apart = /[,，、;；]/.test(text.slice(end, at));
    for (const token of tokens) said.push({ token, at, end: TOKEN.lastIndex, apart: apart && token === tokens[0] });
    at = TOKEN.lastIndex;
    end = at;
  }
  return said;
}

/** What a sentence left out, to be filled from last time */
export interface LiftGaps {
  kg?: boolean;
  reps?: boolean;
}

/** In "3组10" the bare number is the reps; in "3组 10 8 6" and "三组，8个，6个，5个" there is one for each set */
function nameBareReps(tokens: Token[], most: number): Token[] {
  const out: Token[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    out.push(t);
    if (t.kind !== 'sets') continue;
    let run = 0;
    while (/^(?:bare|reps)$/.test(tokens[i + 1 + run]?.kind ?? '')) run += 1;
    const next = tokens[i + 1];
    if (run > 1 && run === t.n) out.pop();
    else if (next?.kind === 'bare' && next.n >= 1 && next.n <= most) {
      out.push({ kind: 'reps', n: next.n });
      i += 1;
    }
  }
  return out;
}

/** Turn "60kg, 5 sets, 8 reps" in any order into sets */
function toSets(said: Token[], unit: LiftUnit, lift?: Lift): { sets: LiftSet[]; missing: LiftGaps } {
  const usesBody = Boolean(lift && (lift.body || lift.timed || lift.group === '核心'));
  const saysWeight = said.some((t) => t.kind === 'weight' || (t.kind === 'cross' && t.kg !== undefined));
  // Without a weight, "3组 60" is more likely sixty kilos than sixty reps
  const tokens = nameBareReps(said, usesBody ? 300 : saysWeight ? 50 : 20);
  const crosses = tokens.filter((t) => t.kind === 'cross');
  const out: { kg?: number; reps: number }[] = [];
  let kg: number | undefined;
  let sets: number | undefined;
  let reps: number | undefined;
  const missing: LiftGaps = {};
  const add = (n: number, r: number, w = kg) => {
    for (let i = 0; i < Math.min(30, Math.round(n)); i += 1) out.push({ kg: w, reps: Math.round(r) });
  };
  const flush = () => {
    if (reps !== undefined) add(sets ?? 1, reps);
    else if (sets !== undefined && out.length === 0) {
      add(sets, usesBody ? 10 : 8);
      missing.reps = true;
    }
    sets = undefined;
    reps = undefined;
  };

  for (const t of tokens) {
    if (t.kind === 'weight') {
      flush();
      // "5x5 100kg": the weight came last
      if (out.length && out.every((s) => s.kg === undefined)) out.forEach((s) => (s.kg = t.kg));
      kg = t.kg;
    } else if (t.kind === 'sets') {
      if (reps !== undefined) {
        add(t.n, reps);
        reps = undefined;
      } else if (out.length === 1 && sets === undefined) add(t.n - 1, out[0].reps, out[0].kg);
      else sets = t.n;
    } else if (t.kind === 'reps') {
      if (reps !== undefined) flush();
      if (sets !== undefined) {
        add(sets, t.n);
        sets = undefined;
      } else reps = t.n;
    } else if (t.kind === 'cross') {
      flush();
      const [a, b, c] = t.parts;
      if (c !== undefined) {
        // 60x8x5 is weight first; 3x8x135 is sets first
        const setsFirst = t.kg !== undefined ? t.kg === kilos(c, undefined, unit) || a <= 10 : a <= 10 && c > 20;
        if (setsFirst && c > a) add(a, b, t.kg ?? kilos(c, undefined, unit));
        else add(c, b, t.kg ?? kilos(a, undefined, unit));
      } else if (t.kg !== undefined) add(1, b, t.kg);
      else if (saysWeight || usesBody || (a <= 10 && crosses.length === 1)) add(a, b);
      else add(1, b, kilos(a, undefined, unit));
    } else if (kg === undefined && !usesBody && out.length === 0 && !saysWeight && reps === undefined) {
      kg = kilos(t.n, undefined, unit); // "卧推60 5x8"
    } else if (Number.isInteger(t.n) && t.n >= 1 && t.n <= (usesBody ? 300 : 50)) {
      flush();
      add(1, t.n);
    }
  }
  flush();
  if (!usesBody && out.every((s) => s.kg === undefined)) missing.kg = true;
  return { sets: out.filter((s) => s.reps > 0).map((s) => ({ kg: Math.round((s.kg ?? 0) * 100) / 100, reps: s.reps })), missing };
}

/** A name the app does not know, followed by unmistakable sets: "蝴蝶机后束 30kg 4组12个" */
const UNKNOWN = new RegExp(
  `(?<![一-龥a-z])((?![一二两三四五六七八九十])[一-龥a-z][一-龥a-z -]{1,11}?)\\s*(?=\\d+(?:\\.\\d+)?\\s*(?:kg|公斤|lbs?|磅)\\s*(?:${NUMBER}\\s*组|\\d+\\s*(?:个|次)\\s*${NUMBER}\\s*组|\\d+\\s*x\\s*\\d+))`,
  'g',
);

/**
 * Lifts with their sets, and the text that is left once they are taken out. A name with no
 * sets beside it ("练了卧推") is left alone.
 */
export function readLifts(input: string, unit: LiftUnit): { lifts: LiftEntry[]; missing: Map<string, LiftGaps>; rest: string } {
  const text = input.normalize('NFKC').toLowerCase().replace(/(?<=\d\s*(?:kg|公斤|lbs?|磅)?\s*)[×✕*]\s*(?=\d)/g, 'x');
  const taken = new Array<boolean>(text.length).fill(false);
  const found: { at: number; end: number; lift?: Lift; name: string }[] = [];
  for (const name of NAMES) {
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      const end = at + name.length;
      if (/^[a-z]/.test(name) && (/[a-z]/.test(text[at - 1] ?? '') || /[a-z]/.test(text[end] ?? ''))) continue;
      if (taken.slice(at, end).some(Boolean)) continue;
      taken.fill(true, at, end);
      found.push({ at, end, lift: byName.get(name), name });
    }
  }
  for (const m of text.matchAll(UNKNOWN)) {
    const end = m.index + m[1].length;
    const name = m[1].replace(/^(?:练了|做了|然后|又|再|今天|昨天)+/, '').trim();
    const inside = found.filter((f) => f.at < end && f.end > m.index);
    // "宽距卧推" is still a bench press; "蝴蝶机后束" is not the chest machine
    if (name.length < 2 || inside.some((f) => f.end === end)) continue;
    for (const f of inside) found.splice(found.indexOf(f), 1);
    found.push({ at: m.index, end, name });
  }
  found.sort((a, b) => a.at - b.at);

  /** Counts written right before a name: "3 sets of 8 bench", "20个波比跳" */
  const leadOf = (i: number, free: number): Said[] => {
    const f = found[i];
    for (let from = free; from < f.at; from += 1) {
      if (!/[\d一二两三四五六七八九十]/.test(text[from]) || /[\d.一二两三四五六七八九十]/.test(text[from - 1] ?? '')) continue;
      const lead = readTokens(text, from, f.at, unit, false);
      BETWEEN.lastIndex = lead.at(-1)?.end ?? f.at;
      if (lead.length && BETWEEN.lastIndex + (BETWEEN.exec(text)?.[0].length ?? 0) >= f.at) return lead;
    }
    return [];
  };

  // From the last to the first, because "20" in "30 push-ups, 20 squats" is only the squats'
  // when the squats have no numbers of their own after them
  const own = found.map((f, i) => readTokens(text, f.end, found[i + 1]?.at ?? text.length, unit, Boolean(f.lift?.timed)));
  for (let i = found.length - 2; i >= 0; i -= 1) {
    const mine = own[i];
    const last = mine.at(-1);
    if (!last || /[^\s的]/.test(text.slice(last.end, found[i + 1].at))) continue;
    const next = own[i + 1].map((x) => x.token.kind);
    if (last.token.kind === 'weight') {
      if (last.apart && !own[i + 1].some((x) => x.token.kind === 'weight' || (x.token.kind === 'cross' && x.token.kg !== undefined))) mine.pop();
    } else if (!next.length) {
      const cut = mine.map((x) => x.apart).lastIndexOf(true);
      if (cut >= 0) mine.splice(cut);
      else if (leadOf(i, found[i - 1]?.end ?? 0).length) mine.length = 0;
    }
  }

  let lifts: LiftEntry[] = [];
  const gaps = new Map<string, LiftGaps>();
  const cuts: [number, number][] = [];
  let free = 0;
  found.forEach((f, i) => {
    let tokens = own[i].map((x) => x.token);
    let start = f.at;
    const end = own[i].at(-1)?.end ?? f.end;
    const counted = tokens.some((t) => t.kind !== 'weight' && t.kind !== 'bare');
    const weighed = tokens.some((t) => t.kind === 'weight' || t.kind === 'bare' || (t.kind === 'cross' && (t.kg !== undefined || t.parts.length > 2)));
    if (!counted || !weighed) {
      // "3 sets of 8 bench at 60kg", "5组卧推", "20kg哑铃飞鸟 3x12"
      const lead = leadOf(i, free);
      if (lead.length && (!counted || lead.every((x) => x.token.kind === 'weight'))) {
        tokens = [...lead.map(({ token: t }) => (t.kind === 'bare' ? { kind: 'reps' as const, n: t.n } : t)), ...tokens];
        start = lead[0].at;
      }
    }
    const { sets, missing } = toSets(tokens, unit, f.lift);
    if (!sets.length) return;
    const id = f.lift?.id ?? OWN + f.name;
    if (!lifts.some((l) => l.id === id)) gaps.set(id, missing);
    lifts = mergeLifts(lifts, [{ id, ...(f.lift ? {} : { name: f.name }), sets }]);
    cuts.push([start, end]);
    free = end;
  });
  let rest = input.normalize('NFKC');
  for (const [a, b] of cuts.reverse()) rest = `${rest.slice(0, a)} ${rest.slice(b)}`;
  return { lifts, missing: gaps, rest };
}

// ---------------------------------------------------------------- sets

export function mergeLifts(into: LiftEntry[], more: LiftEntry[]): LiftEntry[] {
  const out = into.map((l) => ({ ...l, sets: [...l.sets] }));
  for (const l of more) {
    const same = out.find((x) => x.id === l.id);
    if (same) same.sets.push(...l.sets);
    else out.push({ ...l, sets: [...l.sets] });
  }
  return out;
}

/** About three minutes a set, rest included */
export const workoutMinutes = (lifts: LiftEntry[]): number => Math.max(5, lifts.reduce((n, l) => n + l.sets.length, 0) * 3);

const round = (n: number) => Math.round(n * 2) / 2;
export const shownWeight = (kg: number, unit: LiftUnit): number => (unit === 'lbs' ? round(kg / LB) : Math.round(kg * 100) / 100);
export const fromShownWeight = (n: number, unit: LiftUnit): number => (unit === 'lbs' ? n * LB : n);

/** "60 公斤 8 次，3 组" when every set is the same, "60×8 60×8 55×10" when not */
export function setsText(sets: LiftSet[], unit: LiftUnit, locale: 'zh' | 'en', timed = false): string {
  if (!sets.length) return '';
  const zh = locale === 'zh';
  const w = (kg: number) => String(shownWeight(kg, unit));
  const unitName = zh ? (unit === 'lbs' ? '磅' : '公斤') : unit === 'lbs' ? 'lb' : 'kg';
  const rep = timed ? (zh ? '秒' : 's') : zh ? '次' : 'reps';
  const same = sets.every((s) => s.reps === sets[0].reps && s.kg === sets[0].kg);
  const count = zh ? `，${sets.length} 组` : `, ${sets.length} ${sets.length === 1 ? 'set' : 'sets'}`;
  if (sets.every((s) => s.kg === 0)) {
    return same ? `${sets[0].reps} ${rep}${count}` : `${sets.map((s) => s.reps).join(zh ? '、' : ', ')} ${rep}`;
  }
  if (same) return zh ? `${w(sets[0].kg)} ${unitName} ${sets[0].reps} ${rep}${count}` : `${w(sets[0].kg)} ${unitName} × ${sets[0].reps}${count}`;
  return sets.map((s) => (s.kg === 0 ? String(s.reps) : `${w(s.kg)}×${s.reps}`)).join(' ');
}

/** The sets done on the last day before `date` that had this lift */
export function lastSets(logs: ExerciseLogEntry[], liftId: string, date: string): { date: string; sets: LiftSet[] } | null {
  let best: { date: string; sets: LiftSet[] } | null = null;
  for (const e of logs) {
    if (e.date >= date || !e.lifts) continue;
    const sets = e.lifts.filter((l) => l.id === liftId).flatMap((l) => l.sets);
    if (!sets.length) continue;
    if (!best || e.date > best.date) best = { date: e.date, sets };
    else if (e.date === best.date) best = { date: e.date, sets: [...best.sets, ...sets] };
  }
  return best;
}

/** Epley's estimate. Past a dozen reps it says more about endurance than strength. */
export function oneRepMax({ kg, reps }: LiftSet): number | null {
  if (kg <= 0 || reps < 1 || reps > 12) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export function bestOneRepMax(entry: LiftEntry, bodyKg: number): number | null {
  const lift = byId.get(entry.id);
  if (lift?.timed || lift?.group === '核心') return null;
  const all = entry.sets.flatMap((s) => oneRepMax({ kg: s.kg + (lift?.body ?? 0) * bodyKg, reps: s.reps }) ?? []);
  return all.length ? Math.max(...all) : null;
}

// ---------------------------------------------------------------- did it hold

export interface LiftTrend {
  id: string;
  name?: string;
  /** Best estimated one-rep max on each day */
  points: { date: string; kg: number }[];
  /** Best of the last two weeks against the best of the first two, in percent */
  changePct: number | null;
}

export interface StrengthReport {
  lifts: LiftTrend[];
  /** Average change over the lifts that can be compared */
  changePct: number | null;
  weightChangeKg: number | null;
  verdict: 'up' | 'held' | 'down' | 'early';
}

const WINDOW_DAYS = 56;
const EDGE_DAYS = 14;

/**
 * Whether strength survived the cut, which is the closest thing to a muscle gauge that needs
 * no scale. Two-week windows at each end keep one good or bad day from deciding it.
 */
export function strengthReport(logs: ExerciseLogEntry[], weightLogs: WeightLogEntry[], date: string): StrengthReport {
  const from = addDaysIso(date, -WINDOW_DAYS);
  const weights = weightLogs.filter((w) => w.date <= date).sort((a, b) => (a.date < b.date ? -1 : 1));
  const bodyOn = (day: string) => {
    const near = weights.filter((w) => Math.abs(diffDaysIso(w.date, day)) <= 4);
    const pick = near.length ? near : weights.filter((w) => w.date <= day).slice(-1);
    return pick.length ? pick.reduce((s, w) => s + w.weightKg, 0) / pick.length : 70;
  };

  const byLift = new Map<string, { name?: string; days: Map<string, number> }>();
  for (const e of logs) {
    if (!e.lifts || e.date <= from || e.date > date) continue;
    for (const l of e.lifts) {
      const max = bestOneRepMax(l, bodyOn(e.date));
      if (max === null) continue;
      const entry = byLift.get(l.id) ?? { name: l.name, days: new Map<string, number>() };
      entry.days.set(e.date, Math.max(max, entry.days.get(e.date) ?? 0));
      byLift.set(l.id, entry);
    }
  }

  const lifts: LiftTrend[] = [...byLift.entries()].map(([id, { name, days }]) => {
    const points = [...days.entries()].map(([d, kg]) => ({ date: d, kg })).sort((a, b) => (a.date < b.date ? -1 : 1));
    const [first, last] = [points[0].date, points[points.length - 1].date];
    let changePct: number | null = null;
    if (diffDaysIso(first, last) >= EDGE_DAYS) {
      const best = (list: typeof points) => Math.max(...list.map((p) => p.kg));
      const start = best(points.filter((p) => diffDaysIso(first, p.date) < EDGE_DAYS));
      const end = best(points.filter((p) => diffDaysIso(p.date, last) < EDGE_DAYS));
      changePct = Math.round((end / start - 1) * 1000) / 10;
    }
    return { id, name, points, changePct };
  });
  lifts.sort((a, b) => Number(b.changePct !== null) - Number(a.changePct !== null) || b.points.length - a.points.length);

  const compared = lifts.filter((l) => l.changePct !== null).slice(0, 5);
  const changePct = compared.length ? compared.reduce((s, l) => s + l.changePct!, 0) / compared.length : null;
  const inWindow = weights.filter((w) => w.date > from);
  const mean = (list: WeightLogEntry[]) => list.reduce((s, w) => s + w.weightKg, 0) / list.length;
  const weightChangeKg =
    inWindow.length >= 2
      ? mean(inWindow.filter((w) => diffDaysIso(w.date, inWindow[inWindow.length - 1].date) < 7)) - mean(inWindow.filter((w) => diffDaysIso(inWindow[0].date, w.date) < 7))
      : null;
  return {
    lifts,
    changePct: changePct === null ? null : Math.round(changePct * 10) / 10,
    weightChangeKg,
    verdict: changePct === null ? 'early' : changePct >= 3 ? 'up' : changePct <= -5 ? 'down' : 'held',
  };
}

/** The last session and the trend, for the coach to read */
export function trainingLine(logs: ExerciseLogEntry[], weightLogs: WeightLogEntry[], date: string): string | undefined {
  const last = logs.filter((e) => e.lifts?.length && e.date <= date).sort((a, b) => (a.date < b.date ? 1 : -1))[0];
  if (!last || diffDaysIso(last.date, date) > 21) return undefined;
  const { changePct } = strengthReport(logs, weightLogs, date);
  const done = last.lifts!.slice(0, 6).map((l) => `${liftLabel(l, 'zh')} ${setsText(l.sets, 'kg', 'zh', byId.get(l.id)?.timed)}`).join('；');
  return `最近一次 ${last.date}：${done}${changePct === null ? '' : `。近 8 周主要动作力量变化 ${changePct > 0 ? '+' : ''}${changePct}%`}`;
}
