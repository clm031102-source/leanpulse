import type { AppLocale } from '@/lib/i18n';
import { useHealthStore } from '@/store/useHealthStore';

export function useLocale(): AppLocale {
  return useHealthStore((s) => s.preferences.locale ?? 'zh');
}
