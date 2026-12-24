import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';
import { minutesOfDay } from '@/lib/clock';
import { toLocalIsoDate } from '@/lib/date';
import { guessMealType } from '@/lib/dayClock';
import { isEnglishLocale, tr } from '@/lib/i18n';

export function ShortcutsHandler() {
  const [open, setOpen] = useState(false);
  const locale = useHealthStore((s) => s.preferences.locale ?? 'zh');
  const isEn = isEnglishLocale(locale);
  const setLocale = useHealthStore((s) => s.setLocale);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const setSelectedDate = useHealthStore((s) => s.setSelectedDate);
  const shiftSelectedDate = useHealthStore((s) => s.shiftSelectedDate);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const commandPaletteOpen = useHealthStore((s) => s.commandPaletteOpen);
  const setCommandPaletteOpen = useHealthStore((s) => s.setCommandPaletteOpen);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);

  const shortcuts = [
    { keys: ['N'], desc: tr(locale, '记一笔', 'Log something') },
    { keys: ['F'], desc: tr(locale, '翻食物库', 'Browse the food list') },
    { keys: ['W'], desc: tr(locale, '记体重', 'Log weight') },
    { keys: ['A'], desc: tr(locale, 'AI 助手', 'AI coach') },
    { keys: ['[', ']'], desc: tr(locale, '前一天，后一天', 'Previous or next day') },
    { keys: ['H'], desc: tr(locale, '回到今天', 'Back to today') },
    { keys: ['1', '–', '6'], desc: tr(locale, '切换页面', 'Switch pages') },
    { keys: ['Ctrl', 'K'], desc: tr(locale, '搜索和快捷指令', 'Search and commands') },
    { keys: ['T'], desc: tr(locale, '深色或浅色', 'Dark or light') },
    { keys: ['L'], desc: tr(locale, '中文或英文', 'Chinese or English') },
    { keys: ['U'], desc: tr(locale, '下载和更新', 'Downloads and updates') },
    { keys: ['?'], desc: tr(locale, '打开或关闭这张表', 'Show or hide this list') },
  ];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen(!commandPaletteOpen);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      // A letter pressed inside an open sheet belongs to that sheet
      if (e.key !== '?' && document.querySelector('[role="dialog"]')) return;

      if (e.key === '?') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setActiveTab('ai');
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setQuickFoodMeal(guessMealType(minutesOfDay(new Date())));
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        openQuickLog();
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setQuickWeighOpen(true);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        toggleTheme();
      } else if (e.key.toLowerCase() === 'l') {
        e.preventDefault();
        setLocale(isEn ? 'zh' : 'en');
      } else if (e.key.toLowerCase() === 'u') {
        e.preventDefault();
        setIphoneGuideOpen(true);
      } else if (e.key === '[') {
        e.preventDefault();
        shiftSelectedDate(-1);
      } else if (e.key === ']') {
        e.preventDefault();
        shiftSelectedDate(1);
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setSelectedDate(toLocalIsoDate());
      } else if (e.key === '1') {
        setActiveTab('dashboard');
      } else if (e.key === '2') {
        setActiveTab('diary');
      } else if (e.key === '3') {
        setActiveTab('ai');
      } else if (e.key === '4') {
        setActiveTab('trends');
      } else if (e.key === '5') {
        setActiveTab('habits');
      } else if (e.key === '6') {
        setActiveTab('plan');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    commandPaletteOpen,
    isEn,
    setActiveTab,
    setCommandPaletteOpen,
    setIphoneGuideOpen,
    setLocale,
    openQuickLog,
    setQuickFoodMeal,
    setQuickWeighOpen,
    setSelectedDate,
    shiftSelectedDate,
    toggleTheme,
  ]);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title={tr(locale, '键盘快捷键', 'Keyboard shortcuts')}
      subtitle={tr(locale, '打字时不会触发', 'Paused while you type')}
      maxWidth="max-w-md"
    >
      <div className="space-y-2">
        {shortcuts.map((s) => (
          <div
            key={s.desc}
            className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0"
          >
            <span className="text-ink">{s.desc}</span>
            <div className="flex shrink-0 items-center gap-1">
              {s.keys.map((k) => (
                <kbd
                  key={k}
                  className="min-w-7 rounded-md bg-ink/10 px-2 py-0.5 text-center text-xs font-semibold text-ink"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}
