import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { Modal } from '@/components/ui';

export function ShortcutsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const locale = useLocale();
  const rows: [string[], string][] = [
    [['N'], tr(locale, '记一笔', 'Log something')],
    [['F'], tr(locale, '翻食物库', 'Browse the food list')],
    [['W'], tr(locale, '记体重', 'Log weight')],
    [['E'], tr(locale, '记运动', 'Log exercise')],
    [['A'], tr(locale, 'AI 助手', 'AI coach')],
    [['[', ']'], tr(locale, '前一天，后一天', 'Previous or next day')],
    [['H'], tr(locale, '回到今天', 'Back to today')],
    [['1', '–', '5'], tr(locale, '切换页面', 'Switch pages')],
    [['T'], tr(locale, '深色或浅色', 'Dark or light')],
    [['L'], tr(locale, '中文或英文', 'Chinese or English')],
    [['?'], tr(locale, '打开或关闭这张表', 'Show or hide this list')],
  ];
  return (
    <Modal open={open} onClose={onClose} title={tr(locale, '键盘快捷键', 'Keyboard shortcuts')} subtitle={tr(locale, '打字时不会触发', 'Paused while you type')} maxWidth="max-w-md">
      <dl className="divide-y divide-line">
        {rows.map(([keys, desc]) => (
          <div key={desc} className="flex items-center justify-between gap-2 py-2 text-sm">
            <dt className="text-ink">{desc}</dt>
            <dd className="flex shrink-0 items-center gap-1">
              {keys.map((k) => (
                <kbd key={k} className="min-w-7 rounded-md bg-ink/10 px-2 py-0.5 text-center text-xs font-semibold text-ink">{k}</kbd>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </Modal>
  );
}
