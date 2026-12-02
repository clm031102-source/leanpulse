import { useEffect, useState } from 'react';
import { Keyboard } from 'lucide-react';
import { Modal } from '@/components/ui/Primitives';
import { useHealthStore } from '@/store/useHealthStore';

const SHORTCUTS = [
  { keys: ['Ctrl', 'K'], desc: '打开全局快捷命令面板' },
  { keys: ['A'], desc: 'AI 截图自动填表 (DeepSeek Vision)' },
  { keys: ['F'], desc: '快速记一餐（打开食物库 / 一句话速记）' },
  { keys: ['W'], desc: '快速记录晨起体重' },
  { keys: ['1', '–', '5'], desc: '快速切换 5 个核心页面' },
  { keys: ['T'], desc: '快速切换深色 / 浅色护眼主题' },
  { keys: ['?'], desc: '打开 / 关闭快捷键指南' },
];

export function ShortcutsHandler() {
  const [open, setOpen] = useState(false);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const setQuickFoodMeal = useHealthStore((s) => s.setQuickFoodMeal);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setAiScreenshotOpen = useHealthStore((s) => s.setAiScreenshotOpen);
  const toggleTheme = useHealthStore((s) => s.toggleTheme);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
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
        setAiScreenshotOpen(true);
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setQuickFoodMeal('lunch');
      } else if (e.key.toLowerCase() === 'w') {
        e.preventDefault();
        setQuickWeighOpen(true);
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        toggleTheme();
      } else if (e.key === '1') {
        setActiveTab('dashboard');
      } else if (e.key === '2') {
        setActiveTab('diary');
      } else if (e.key === '3') {
        setActiveTab('trends');
      } else if (e.key === '4') {
        setActiveTab('habits');
      } else if (e.key === '5') {
        setActiveTab('plan');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [setActiveTab, setAiScreenshotOpen, setQuickFoodMeal, setQuickWeighOpen, toggleTheme]);

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="效率快捷键指南"
      subtitle="桌面端单手极速记录，省去层层点击"
      maxWidth="max-w-md"
    >
      <div className="space-y-2.5">
        {SHORTCUTS.map((s) => (
          <div
            key={s.desc}
            className="lp-surface-2 flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs"
          >
            <span className="text-[var(--text-primary)]">{s.desc}</span>
            <div className="flex items-center gap-1">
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
          在输入框打字时自动屏蔽单键快捷键，放心输入。
        </div>
      </div>
    </Modal>
  );
}
