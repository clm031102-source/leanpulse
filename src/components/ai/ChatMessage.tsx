import { memo } from 'react';
import { Copy } from 'lucide-react';
import type { AiChatMessage } from '@/lib/aiCoachChat';
import type { AiScreenshotExtraction } from '@/lib/aiScreenshotImport';
import { formatBeijingTime } from '@/lib/date';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import { ConfirmCard } from './ConfirmCard';
import { MealReceipt } from './MealReceipt';
import { RichChatText } from './RichChatText';

/** One turn. What you said sits in a bubble on the right; answers are plain text on the page. */
export const ChatMessage = memo(function ChatMessage({
  msg, fallbackDate, onCommitted,
}: {
  msg: AiChatMessage;
  fallbackDate: string;
  onCommitted: (msgId: string, selected: AiScreenshotExtraction | null, ids?: string[]) => void;
}) {
  const locale = useLocale();
  const showToast = useHealthStore((s) => s.showToast);
  const mine = msg.role === 'user';

  const images = msg.images?.length ? (
    <div className="mb-2 flex flex-wrap gap-2">
      {msg.images.map((img) =>
        img.dataUrl ? (
          <span key={img.id} className="relative block overflow-hidden rounded-xl">
            <img src={img.dataUrl} alt={img.label} className="h-20 w-20 object-cover" />
            <span className="absolute left-1 top-1 rounded bg-[#170b16]/70 px-1.5 py-0.5 text-[11px] font-semibold text-[#fff]">{img.label}</span>
          </span>
        ) : (
          <span key={img.id} className="flex h-9 items-center rounded-lg bg-ink/10 px-2.5 text-xs font-medium text-ink-2">{img.label}</span>
        ),
      )}
    </div>
  ) : null;

  if (mine) {
    return (
      <div className="row-in flex justify-end">
        <div className="min-w-0 max-w-[88%] rounded-3xl rounded-br-lg bg-panel px-4 py-3 text-[15px] leading-relaxed text-ink sm:max-w-[72%]">
          {images}
          <p className="whitespace-pre-wrap break-words">{msg.text}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="row-in min-w-0 max-w-[72ch]">
      {msg.isError ? (
        <p className="whitespace-pre-wrap rounded-2xl bg-chili/12 px-4 py-3 text-sm leading-relaxed text-chili-t" role="alert">{msg.text}</p>
      ) : (
        <RichChatText content={msg.text} />
      )}
      {msg.mealIds?.length ? <MealReceipt ids={msg.mealIds} /> : null}
      {msg.actions && (
        <ConfirmCard
          key={msg.committed ? 'saved' : 'draft'}
          messageId={msg.id}
          initialActions={msg.actions}
          committed={msg.committed}
          date={msg.recordDate ?? fallbackDate}
          eatenAt={msg.eatenAt}
          onCommitted={onCommitted}
        />
      )}
      {!msg.isError && (
        <div className="mt-1.5 flex items-center gap-1 text-xs text-ink-3">
          <span className="tabular-nums">{formatBeijingTime(msg.timestamp)}</span>
          <button
            type="button"
            onClick={() => {
              const done = () => showToast(tr(locale, '已复制', 'Copied'));
              const failed = () => showToast(tr(locale, '这里不能自动复制，可以长按选中文字', 'Copying is not available here. Select the text instead'));
              if (!navigator.clipboard?.writeText) failed();
              else void navigator.clipboard.writeText(msg.text).then(done, failed);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-ink/8 hover:text-ink"
          >
            <Copy className="h-3 w-3" />
            {tr(locale, '复制', 'Copy')}
          </button>
        </div>
      )}
    </div>
  );
});
