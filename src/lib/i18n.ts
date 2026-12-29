import type { AppPreferences, AppTab } from '@/types/health';
import { formatDisplayDate, parseIsoDate } from '@/lib/date';

export type AppLocale = AppPreferences['locale'];

function isEnglishLocale(locale: AppLocale | string | undefined): boolean {
  return locale === 'en' || locale === 'en-US';
}

export function tr(locale: AppLocale, zh: string, en: string): string {
  return isEnglishLocale(locale) ? en : zh;
}

export const NAV_COPY: Record<
  AppTab,
  { zh: string; zhShort: string; en: string; enShort: string }
> = {
  today: { zh: '今天', zhShort: '今天', en: 'Today', enShort: 'Today' },
  trends: { zh: '趋势', zhShort: '趋势', en: 'Trends', enShort: 'Trends' },
  streak: { zh: '坚持', zhShort: '坚持', en: 'Streak', enShort: 'Streak' },
  ai: { zh: 'AI 助手', zhShort: 'AI', en: 'AI coach', enShort: 'AI' },
  me: { zh: '我的', zhShort: '我的', en: 'Me', enShort: 'Me' },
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
