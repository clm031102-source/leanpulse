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

/** Returns local YYYY-MM-DD without UTC off-by-one drift */
export function toLocalIsoDate(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return toLocalIsoDate(dt);
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = parseIsoDate(fromIso);
  const b = parseIsoDate(toIso);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function getWeekdayKey(iso: string): WeekdayKey {
  const day = parseIsoDate(iso).getDay(); // 0=Sun, 1=Mon...
  return day === 0 ? 'sun' : WEEKDAY_KEYS[day - 1];
}

/** Monday of the week containing iso */
export function getWeekStartIso(iso: string): string {
  const day = parseIsoDate(iso).getDay();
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
    if (diff === 0) return `今天 · ${formatShortDateZh(iso)} ${wk}`;
    if (diff === -1) return `昨天 · ${formatShortDateZh(iso)} ${wk}`;
    if (diff === 1) return `明天 · ${formatShortDateZh(iso)} ${wk}`;
    return `${formatShortDateZh(iso)} · ${wk}`;
  }
  const wk = WEEKDAY_LABELS_EN[getWeekdayKey(iso)];
  if (diff === 0) return `Today · ${formatMonthDay(iso)} ${wk}`;
  if (diff === -1) return `Yesterday · ${formatMonthDay(iso)} ${wk}`;
  if (diff === 1) return `Tomorrow · ${formatMonthDay(iso)} ${wk}`;
  return `${formatMonthDay(iso)} · ${wk}`;
}
