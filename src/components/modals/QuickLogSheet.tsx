import { useRef, useState } from 'react';
import { formatDisplayDateLocalized, tr } from '@/lib/i18n';
import { useDayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { DraftPanel, type DraftHandle } from '@/components/log/DraftPanel';
import { Modal } from '@/components/ui/Primitives';

/** The one place to log anything, on every page but the first, which has it built in */
export function QuickLogSheet() {
  const locale = useLocale();
  const preset = useHealthStore((s) => s.quickLog);
  const close = useHealthStore((s) => s.closeQuickLog);
  const data = useDayData();
  const input = useRef<HTMLTextAreaElement>(null);
  const draft = useRef<DraftHandle>(null);
  const [text, setText] = useState(preset.text ?? '');

  return (
    <Modal open={preset.open} onClose={close} title={tr(locale, '记一笔', 'Log')} subtitle={formatDisplayDateLocalized(data.date, data.today, locale)} maxWidth="max-w-xl">
      <textarea
        ref={input}
        autoFocus
        rows={2}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            draft.current?.save();
          }
        }}
        placeholder={tr(locale, '吃了什么，直接说：两个鸡蛋一杯豆浆', 'Say what you had: 2 eggs and toast')}
        aria-label={tr(locale, '用一句话记录', 'Log in one sentence')}
        className="w-full resize-none rounded-2xl bg-ink/7 px-4 py-3 text-base leading-relaxed text-ink outline-none placeholder:text-ink-3 focus:bg-ink/10"
      />
      <DraftPanel
        ref={draft}
        text={text}
        onText={(next) => {
          setText(next);
          input.current?.focus();
        }}
        preset={preset}
        onDone={close}
      />
    </Modal>
  );
}
