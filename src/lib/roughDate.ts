import { parseIsoDate } from '@/lib/date';
import { tr, type AppLocale } from '@/lib/i18n';

/** Which part of a month a far-off day falls in: a date by the day would promise too much */
export function roughly(iso: string, locale: AppLocale, year = true): string {
  const [y, m, d] = iso.split('-').map(Number);
  return tr(
    locale,
    `${year ? `${y} 年 ` : ''}${m} 月${d <= 10 ? '上旬' : d <= 20 ? '中旬' : '下旬'}`,
    parseIsoDate(iso).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', ...(year ? { year: 'numeric' } : {}) }),
  );
}
