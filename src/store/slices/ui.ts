import { addDaysIso, toLocalIsoDate } from '@/lib/date';
import type { SliceTools, UiSlice } from '../types';

export function createUiSlice({ set, say, toast }: SliceTools): UiSlice {
  return {
    activeTab: 'today',
    selectedDate: toLocalIsoDate(),
    toast: null,
    sheet: null,
    demoNoticeHidden: false,
    meSection: null,
    aiDraft: null,

    setActiveTab: (activeTab) => set({ activeTab }),
    setSelectedDate: (selectedDate) => set({ selectedDate }),
    shiftSelectedDate: (deltaDays) =>
      set((s) => {
        const next = addDaysIso(s.selectedDate, deltaDays);
        // Nothing can be eaten tomorrow yet
        return next > toLocalIsoDate() ? {} : { selectedDate: next };
      }),
    rollToToday: (previousToday, today) =>
      set((s) => (s.selectedDate === previousToday ? { selectedDate: today } : {})),

    openSheet: (sheet) => set({ sheet }),
    closeSheet: () => set({ sheet: null }),
    openLog: (preset) => set({ sheet: { kind: 'log', mode: 'say', ...preset } }),
    openMe: (meSection) => set({ activeTab: 'me', meSection, sheet: null }),
    askAi: (text) => set({ aiDraft: text, activeTab: 'ai', sheet: null }),
    setAiDraft: (aiDraft) => set({ aiDraft }),
    // Hides the notice only. The data stays marked as a sample, so it can never sync over real records
    dismissDemoBanner: () => set({ demoNoticeHidden: true }),

    showToast: (message, undo) => set({ toast: toast(message, undo) }),
    clearToast: () => set({ toast: null }),

    setTheme: (theme) => set((s) => ({ preferences: { ...s.preferences, theme } })),
    toggleTheme: () =>
      set((s) => ({ preferences: { ...s.preferences, theme: s.preferences.theme === 'dark' ? 'light' : 'dark' } })),
    setLocale: (locale) => set((s) => ({ preferences: { ...s.preferences, locale } })),
    setWeightUnit: (weightUnit) =>
      set((s) => ({
        preferences: { ...s.preferences, weightUnit },
        toast: toast(
          say(`体重改用${weightUnit === 'jin' ? '斤' : weightUnit === 'lbs' ? '磅' : '公斤'}显示`, `Weights now in ${weightUnit}`),
        ),
      })),
  };
}
