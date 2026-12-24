import type { UserProfile, WeekdayKey } from '@/types/health';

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

const BEIJING_OFFSET_MS = 8 * 3_600_000;

/**
 * One calendar for the UI and CLI: Beijing time, unless the profile asks to follow the device.
 * Stored timestamps are absolute, and stored dates and times are what the clock showed.
 */
let followDevice = false;

export function setClock(clock: UserProfile['clock']): void {
  followDevice = clock === 'device';
}

function deviceOffset(ms: number): number {
  return -new Date(ms).getTimezoneOffset() * 60_000;
}

export function deviceIsOnBeijingTime(now: Date = new Date()): boolean {
  return deviceOffset(now.getTime()) === BEIJING_OFFSET_MS;
}

/** The name to show beside a time, or null when it is simply the time where you are */
export function clockName(locale: 'zh' | 'en'): string | null {
  if (followDevice) return null;
  return locale === 'en' ? 'Beijing time' : '北京时间';
}

/** What the app's clock shows, as a UTC date to read with the UTC accessors */
export function wallTime(ms: number): number {
  return ms + (followDevice ? deviceOffset(ms) : BEIJING_OFFSET_MS);
}

/** The moment the app's clock shows this. Asking twice settles the days on which clocks change. */
export function fromWallTime(wall: number): number {
  if (!followDevice) return wall - BEIJING_OFFSET_MS;
  return wall - deviceOffset(wall - deviceOffset(wall));
}

function wallIso(ms: number): string {
  const shifted = new Date(wallTime(ms));
  return Number.isFinite(shifted.getTime()) ? shifted.toISOString() : '';
}

/** YYYY-MM-DD on the app's clock */
export function toLocalIsoDate(date: Date = new Date()): string {
  return wallIso(date.getTime()).slice(0, 10);
}

export function formatTime(ms: number): string {
  return wallIso(ms).slice(11, 16) || '--:--';
}

/** Reject invalid dates and times that Date.parse would otherwise normalize. */
export function dateTimeMs(iso: string, time: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !/^\d{2}:\d{2}$/.test(time)) return NaN;
  const wall = Date.parse(`${iso}T${time}:00Z`);
  if (!Number.isFinite(wall) || new Date(wall).toISOString().slice(0, 16) !== `${iso}T${time}`) return NaN;
  return fromWallTime(wall);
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

/** Past this many days, a month and a day alone could be read as this year's */
const NEEDS_YEAR_DAYS = 300;

export function formatPastDay(iso: string, todayIso: string): string {
  return diffDaysIso(iso, todayIso) > NEEDS_YEAR_DAYS ? iso.replace(/-/g, '/') : formatMonthDay(iso);
}

/** Labels under a chart: days, or months of a year once it covers that long */
export function dayTicks(dates: string[]): string[] {
  const long = dates.length > 1 && diffDaysIso(dates[0], dates[dates.length - 1]) > NEEDS_YEAR_DAYS;
  return dates.map((d) => (long ? `${d.slice(0, 4)}/${Number(d.slice(5, 7))}` : formatMonthDay(d)));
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
