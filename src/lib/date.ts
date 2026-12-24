import type { WeekdayKey } from '@/types/health';

export const WEEKDAY_KEYS: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];

export const WEEKDAY_LABELS_ZH: Record<WeekdayKey, string> = {
  mon: '周一',
  tue: '周二',
  wed: '周三',
  thu: '周四',
  fri: '周五',
  sat: '周六',
  sun: '周日',
};

export const WEEKDAY_LABELS_EN: Record<WeekdayKey, string> = {
  mon: 'Mon',
  tue: 'Tue',
  wed: 'Wed',
  thu: 'Thu',
  fri: 'Fri',
  sat: 'Sat',
  sun: 'Sun',
};

// One UTC+8 calendar for the UI and CLI. Stored timestamps remain absolute.
export const BEIJING_OFFSET_MS = 8 * 3_600_000;

function beijingWallTime(ms: number): string {
  const shifted = new Date(ms + BEIJING_OFFSET_MS);
  return Number.isFinite(shifted.getTime()) ? shifted.toISOString() : '';
}

/** App-local YYYY-MM-DD is always the Beijing calendar date. */
export function toLocalIsoDate(date: Date = new Date()): string {
  return beijingWallTime(date.getTime()).slice(0, 10);
}

export function formatBeijingTime(ms: number): string {
  return beijingWallTime(ms).slice(11, 16) || '--:--';
}

/** Reject invalid dates and times that Date.parse would otherwise normalize. */
export function beijingDateTimeMs(iso: string, time: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !/^\d{2}:\d{2}$/.test(time)) return NaN;
  const local = `${iso}T${time}`;
  const ms = Date.parse(`${local}:00Z`) - BEIJING_OFFSET_MS;
  return beijingWallTime(ms).slice(0, 16) === local ? ms : NaN;
}

/** Calendar-only dates are carried at UTC midnight. Use UTC accessors for arithmetic. */
export function parseIsoDate(iso: string): Date {
  return new Date(`${iso}T00:00:00Z`);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const dt = parseIsoDate(iso);
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return Number.isFinite(dt.getTime()) ? dt.toISOString().slice(0, 10) : '';
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function getWeekdayKey(iso: string): WeekdayKey {
  const day = parseIsoDate(iso).getUTCDay(); // 0=Sun, 1=Mon...
  return day === 0 ? 'sun' : WEEKDAY_KEYS[day - 1];
}

/** Monday of the week containing iso */
export function getWeekStartIso(iso: string): string {
  const day = parseIsoDate(iso).getUTCDay();
  const offsetToMon = day === 0 ? -6 : 1 - day;
  return addDaysIso(iso, offsetToMon);
}

export function getWeekDates(iso: string): string[] {
  const start = getWeekStartIso(iso);
  return Array.from({ length: 7 }, (_, i) => addDaysIso(start, i));
}

export function formatShortDateZh(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${Number(m)}月${Number(d)}日`;
}

export function formatMonthDay(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${m}/${d}`;
}

export function formatDisplayDate(iso: string, todayIso: string, locale: 'zh' | 'en' = 'zh'): string {
  const diff = diffDaysIso(todayIso, iso);
  if (locale === 'zh') {
    const wk = WEEKDAY_LABELS_ZH[getWeekdayKey(iso)];
    if (diff === 0) return `今天 ${formatShortDateZh(iso)} ${wk}`;
    if (diff === -1) return `昨天 ${formatShortDateZh(iso)} ${wk}`;
    if (diff === 1) return `明天 ${formatShortDateZh(iso)} ${wk}`;
    return `${formatShortDateZh(iso)} ${wk}`;
  }
  const wk = WEEKDAY_LABELS_EN[getWeekdayKey(iso)];
  if (diff === 0) return `Today ${formatMonthDay(iso)} ${wk}`;
  if (diff === -1) return `Yesterday ${formatMonthDay(iso)} ${wk}`;
  if (diff === 1) return `Tomorrow ${formatMonthDay(iso)} ${wk}`;
  return `${formatMonthDay(iso)} ${wk}`;
}
