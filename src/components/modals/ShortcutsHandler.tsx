import { useEffect, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { Modal } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';
import { toLocalIsoDate } from '@/lib/date';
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
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setIphoneGuideOpen = useHealthStore((s) => s.setIphoneGuideOpen);
  const commandPaletteOpen = useHealthStore((s) => s.commandPaletteOpen);
  const setCommandPaletteOpen = useHealthStore((s) => s.setCommandPaletteOpen);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);

  const shortcuts = [
    {
      keys: ['Ctrl', 'K'],
      desc: tr(locale, '打开全局快捷命令面板（支持自定义增删改）', 'Open customizable command palette'),
    },
    {
      keys: ['A'],
      desc: tr(locale, '切换到 AI 减脂智能助手（多图识图 + 问答）', 'Jump to AI Vision Coach'),
    },
    {
      keys: ['F'],
      desc: tr(locale, '快速记一餐（打开食物库 / 一句话速记）', 'Quick log a meal'),
    },
    {
      keys: ['W'],
      desc: tr(locale, '快速记录晨起体重', 'Quick log morning weight'),
    },
    {
      keys: ['[', ']'],
      desc: tr(locale, '切换前一天 / 后一天（配合 7 日打卡条）', 'Step to previous / next day'),
    },
    {
      keys: ['H'],
      desc: tr(locale, '一键回到今天', 'Jump straight back to Today'),
    },
    {
      keys: ['1', '–', '6'],
      desc: tr(locale, '快速切换 6 个核心页面', 'Switch between 6 core tabs'),
    },
    {
      keys: ['T'],
      desc: tr(locale, '快速切换深色 / 浅色护眼主题', 'Toggle Dark / Light theme'),
    },
    {
      keys: ['L'],
      desc: tr(locale, '实时切换 中文 / English 界面语言', 'Toggle 中文 / English language'),
    },
    {
      keys: ['U'],
      desc: tr(locale, '打开多端客户端下载与端内检查更新中心', 'Open Downloads & In-App Updater'),
    },
    {
      keys: ['?'],
      desc: tr(locale, '打开 / 关闭快捷键指南', 'Toggle keyboard shortcuts guide'),
    },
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

      if (e.key === '?') {
        e.preventDefault();
        setOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setActiveTab('ai');
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setQuickFoodMeal('lunch');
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
      title={tr(locale, '效率快捷键指南', 'Keyboard Shortcuts')}
      subtitle={tr(locale, '桌面端单手极速记录，省去层层点击', 'Navigate and log hands-free on desktop')}
      maxWidth="max-w-md"
    >
      <div className="space-y-2">
        {shortcuts.map((s) => (
          <div
            key={s.desc}
            className="lp-surface-2 flex items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs"
          >
            <span className="text-[var(--text-primary)]">{s.desc}</span>
            <div className="flex shrink-0 items-center gap-1">
              {s.keys.map((k) => (
                <kbd
                  key={k}
                  className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]"
                >
                  {k}
                </kbd>
              ))}
            </div>
          </div>
        ))}
        <div className="flex items-center gap-1.5 pt-1 text-[11px] text-[var(--text-muted)]">
          <Keyboard className="h-3.5 w-3.5 text-emerald-500" />
          {tr(
            locale,
            '在输入框打字时自动屏蔽单键快捷键，放心输入。',
            'Single-key shortcuts automatically pause while typing inside any text input.',
          )}
        </div>
      </div>
    </Modal>
  );
}
