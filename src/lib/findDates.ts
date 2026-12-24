export interface FoundDate {
  at: number;
  end: number;
  year?: number;
  month: number;
  day: number;
}

const DATE = /(^|[^\d./-])(?:(20\d{2})\s*[-/.年]\s*)?(\d{1,2})\s*([-/.月])\s*(\d{1,2})\s*([日号])?(?!\d|[/.-]\d)/g;
/** What people write after a date. Without one of these "12-20" is a range and "1/2" a half */
const ABOUT_A_DAY =
  /^[\s:：]*(?:早|午|晚|夜宵|中午|中饭|中餐|上午|下午|凌晨|傍晚|半夜|体重|体脂|空腹|称了|步数|加餐|零食|breakfast|lunch|dinner|supper|snack|morning|noon|evening|night|weigh|weight)/i;

/** Calendar dates written in a sentence: 2026-12-20, 12月20日, 12/20. "1/2 cup" and "2-3片" are amounts. */
export function findDates(text: string): FoundDate[] {
  const out: FoundDate[] = [];
  for (const m of text.matchAll(DATE)) {
    const [all, before, year, first, mark, second, suffix] = m;
    const at = m.index + before.length;
    const [month, day] = [Number(first), Number(second)];
    if (month < 1 || month > 12 || day < 1 || day > 31) continue;
    const end = m.index + all.trimEnd().length;
    const after = text.slice(end);
    const named = ABOUT_A_DAY.test(after);
    const plain = /^\s*(?:$|[^\d\s])/.test(after);
    const sure =
      Boolean(year || suffix) || mark === '月' ||
      // Nobody eats 12/20 or 11/3 of anything
      (mark === '/' && (named || (plain && (day > 10 || month > Math.max(5, day))))) ||
      (mark === '-' && named) ||
      (mark === '.' && named && second.length === 2 && /(?:^|[\n,，;；。])\s*$/.test(text.slice(0, at)));
    if (sure) out.push({ at, end, ...(year ? { year: Number(year) } : {}), month, day });
  }
  return out;
}
