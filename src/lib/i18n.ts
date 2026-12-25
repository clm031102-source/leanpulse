import type { AppPreferences, AppTab } from '@/types/health';
import { diffDaysIso, formatDisplayDate, parseIsoDate } from '@/lib/date';

export type AppLocale = AppPreferences['locale'];

export function isEnglishLocale(locale: AppLocale | string | undefined): boolean {
  return locale === 'en' || locale === 'en-US';
}

export function tr(locale: AppLocale, zh: string, en: string): string {
  return isEnglishLocale(locale) ? en : zh;
}

export const NAV_COPY: Record<
  AppTab,
  { zh: string; zhShort: string; en: string; enShort: string }
> = {
  dashboard: { zh: '今天', zhShort: '今天', en: 'Today', enShort: 'Today' },
  diary: { zh: '饮食和运动', zhShort: '饮食', en: 'Food & exercise', enShort: 'Diary' },
  ai: { zh: 'AI 助手', zhShort: 'AI', en: 'AI coach', enShort: 'AI' },
  trends: { zh: '趋势', zhShort: '趋势', en: 'Trends', enShort: 'Trends' },
  habits: { zh: '坚持', zhShort: '坚持', en: 'Consistency', enShort: 'Habits' },
  plan: { zh: '方案和数据', zhShort: '方案', en: 'Plan & data', enShort: 'Plan' },
};

export function getNavLabel(tab: AppTab, locale: AppLocale, compact = false): string {
  const entry = NAV_COPY[tab];
  if (isEnglishLocale(locale)) {
    return compact ? entry.enShort : entry.en;
  }
  return compact ? entry.zhShort : entry.zh;
}

const EN_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];
const EN_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** What a day is called in passing: by its place next to today, or by its date */
export function dayWord(iso: string, todayIso: string, locale: AppLocale): string {
  const diff = diffDaysIso(todayIso, iso);
  if (diff === 0) return tr(locale, '今天', 'Today');
  if (diff === -1) return tr(locale, '昨天', 'Yesterday');
  if (diff === 1) return tr(locale, '明天', 'Tomorrow');
  const d = parseIsoDate(iso);
  return tr(locale, `${d.getUTCMonth() + 1}月${d.getUTCDate()}日`, `${EN_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`);
}

export function formatDisplayDateLocalized(
  iso: string,
  todayIso: string,
  locale: AppLocale,
): string {
  if (!isEnglishLocale(locale)) {
    return formatDisplayDate(iso, todayIso);
  }
  const dt = parseIsoDate(iso);
  const label = `${EN_MONTHS[dt.getUTCMonth()] ?? 'Jan'} ${dt.getUTCDate()}, ${EN_WEEKDAYS[dt.getUTCDay()] ?? ''}`;
  if (iso === todayIso) return `Today ${label}`;
  return label;
}
