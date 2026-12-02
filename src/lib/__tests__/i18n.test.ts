import { describe, expect, it } from 'vitest';
import {
  NAV_COPY,
  formatDisplayDateLocalized,
  getNavLabel,
  tr,
} from '@/lib/i18n';
import type { AppTab } from '@/types/health';

describe('i18n bilingual ZH/EN utilities', () => {
  it('provides non-empty ZH and EN labels for every navigation tab', () => {
    const tabs: AppTab[] = ['dashboard', 'diary', 'ai', 'trends', 'habits', 'plan'];
    for (const tab of tabs) {
      expect(NAV_COPY[tab]).toBeDefined();
      expect(getNavLabel(tab, 'zh', false).length).toBeGreaterThan(0);
      expect(getNavLabel(tab, 'en', false).length).toBeGreaterThan(0);
      expect(getNavLabel(tab, 'en', true).length).toBeGreaterThan(0);
    }
  });

  it('switches inline copy and formatted dates cleanly between zh and en', () => {
    expect(tr('zh', '今日总览', 'Dashboard')).toBe('今日总览');
    expect(tr('en', '今日总览', 'Dashboard')).toBe('Dashboard');

    const enToday = formatDisplayDateLocalized('2026-12-02', '2026-12-02', 'en');
    expect(enToday).toContain('Today · Dec 2');
    const zhToday = formatDisplayDateLocalized('2026-12-02', '2026-12-02', 'zh');
    expect(zhToday).toContain('今天');
  });
});
