import { useCallback, useEffect, useRef, useState, type ClipboardEvent } from 'react';
import { Camera, ImagePlus, Loader2, Send, X } from 'lucide-react';
import { SEVEN_PHOTO_DEMO_REPLY, type AiChatMessage, type ChatImageAttachment } from '@/lib/aiCoachChat';
import { compressImageToDataUrl, loadAiConfig, type AiScreenshotExtraction, type AiVisionConfig } from '@/lib/aiScreenshotImport';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useLocale } from '@/lib/useLocale';
import { answerCoachMessage, useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';
import { Button, Collapse, IconButton } from '@/components/ui';
import { ChatMessage } from './ChatMessage';
import { KeySettings } from './KeySettings';
import { useHealthContext } from './useHealthContext';

const MAX_IMAGES = 9;
const uid = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const relabel = (list: ChatImageAttachment[], locale: 'zh' | 'en') =>
  list.map((img, i) => ({ ...img, label: tr(locale, `图${i + 1}`, `Photo ${i + 1}`) }));

/**
 * Say it or photograph it. Foods the app already knows are logged on the spot;
 * anything read from a photo waits for you to confirm it.
 */
export function AiAssistantView() {
  const locale = useLocale();
  const selectedDate = useHealthStore((s) => s.selectedDate);
  const showToast = useHealthStore((s) => s.showToast);
  const aiDraft = useHealthStore((s) => s.aiDraft);
  const setAiDraft = useHealthStore((s) => s.setAiDraft);
  const { messages, sending, setMessages } = useCoachChat();
  const context = useHealthContext();

  const [config, setConfig] = useState<AiVisionConfig>(() => loadAiConfig());
  const [showConfig, setShowConfig] = useState(false);
  const [text, setText] = useState('');
  const [images, setImages] = useState<ChatImageAttachment[]>([]);
  const [dragging, setDragging] = useState(false);
  const revision = useRef(0);
  const album = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  // Keep the newest message in view: at once when the page opens, gliding after that
  const seen = useRef<string | null>(null);
  const latest = messages.at(-1)?.id ?? '';
  useEffect(() => {
    if (seen.current === latest) return;
    const first = seen.current === null;
    seen.current = latest;
    if (!latest) return;
    end.current?.scrollIntoView?.({ block: 'end', behavior: first ? 'auto' : 'smooth' });
  }, [latest, sending]);

  // A question handed over from the log sheet
  useEffect(() => {
    if (!aiDraft) return;
    setText(aiDraft);
    setAiDraft(null);
    field.current?.focus();
  }, [aiDraft, setAiDraft]);

  // The box grows with what is typed, up to a few lines
  useEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(160, el.scrollHeight)}px`;
  }, [text]);

  const attach = async (list: FileList | File[]) => {
    const files = Array.from(list).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    const room = Math.max(0, MAX_IMAGES - images.length);
    if (files.length > room) showToast(tr(locale, `一次最多 ${MAX_IMAGES} 张，多的没有加`, `Up to ${MAX_IMAGES} photos at a time. The rest were left out`));
    const added: ChatImageAttachment[] = [];
    let unreadable = 0;
    for (const file of files.slice(0, room)) {
      try {
        added.push({ id: uid('img'), dataUrl: await compressImageToDataUrl(file, 1280, 0.82), label: '' });
      } catch {
        unreadable++;
      }
    }
    if (unreadable) showToast(tr(locale, `有 ${unreadable} 张图读不出来`, `${unreadable} photo(s) could not be read`));
    if (added.length) setImages((prev) => relabel([...prev, ...added].slice(0, MAX_IMAGES), locale));
  };

  const onPaste = (e: ClipboardEvent) => {
    const files = Array.from(e.clipboardData.items)
      .filter((item) => item.type.startsWith('image/'))
      .map((item) => item.getAsFile())
      .filter((f): f is File => f !== null);
    if (files.length === 0) return;
    e.preventDefault();
    void attach(files);
  };

  const send = async (override?: string) => {
    const body = (override ?? text).trim();
    if (!body && images.length === 0) return;
    if (useCoachChat.getState().sending) return;
    const sentImages = override === undefined ? images : [];
    const msg: AiChatMessage = { id: uid('msg-u'), role: 'user', text: body, images: sentImages.length ? sentImages : undefined, timestamp: Date.now() };
    const sentRevision = revision.current;
    if (override === undefined) {
      setText('');
      setImages([]);
    }
    await answerCoachMessage(msg, config, context, override !== undefined);
    const last = useCoachChat.getState().messages.at(-1);
    if (!last?.isError) return;
    // Nothing was saved, so hand the message back unless something new was typed meanwhile
    if (override === undefined && sentRevision === revision.current) {
      setText((draft) => draft || body);
      setImages((cur) => (cur.length ? cur : sentImages));
    }
    if (!config.apiKey.trim()) setShowConfig(true);
  };

  const runDemo = () => {
    const now = Date.now();
    setMessages((prev) => [
      ...prev,
      {
        id: uid('demo-u'), role: 'user', text: SEVEN_PHOTO_DEMO_REPLY.userPrompt, timestamp: now,
        images: relabel(Array.from({ length: 7 }, (_, i) => ({ id: `demo-img-${i + 1}`, dataUrl: '', label: '' })), locale),
      },
      { id: uid('demo-a'), role: 'assistant', text: SEVEN_PHOTO_DEMO_REPLY.displayText, actions: SEVEN_PHOTO_DEMO_REPLY.actions, recordDate: selectedDate, timestamp: now + 1 },
    ]);
  };

  const onCommitted = useCallback(
    (id: string, actions: AiScreenshotExtraction | null, ids?: string[]) =>
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, committed: true, mealIds: ids ?? m.mealIds, actions } : m))),
    [setMessages],
  );

  const left = context.remainingCalories;
  const starters = [
    {
      label: tr(locale, '今天吃得怎么样', 'How is today going'),
      prompt: tr(
        locale,
        `结合我今天剩余 ${left} kcal 预算和还需 ${context.remainingProteinG}g 蛋白，简短点评我今天吃得怎么样，下一餐怎么补最稳？`,
        `With ${left} kcal left today and ${context.remainingProteinG} g of protein still to go, how is my day looking and what should the next meal be?`,
      ),
    },
    {
      label: tr(locale, '晚饭吃什么能吃饱', 'A filling dinner'),
      prompt: tr(
        locale,
        `给我推荐 3 个约 ${Math.max(300, Math.min(600, left))} kcal、蛋白 ≥30g 的便利店或中餐外卖晚餐搭配。`,
        `Suggest three dinners of about ${Math.max(300, Math.min(600, left))} kcal with at least 30 g of protein that I can buy or order.`,
      ),
    },
    {
      label: tr(locale, '体重怎么涨了', 'Why is the scale up'),
      prompt: tr(
        locale,
        '如果我连续两天早起称重涨了 0.5kg，请结合我近期趋势帮我判断更像高钠/熬夜水肿还是脂肪反弹，今天该如何稳妥处理？',
        'My morning weight is up 0.5 kg two days running. Looking at my recent trend, is this more likely water from salt or short sleep, or fat? What should I do today?',
      ),
    },
  ];
  const hasKey = Boolean(config.apiKey.trim());

  return (
    <div className="flex min-h-[calc(100dvh-13.5rem)] flex-col md:min-h-[calc(100dvh-9.5rem)]">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="text-sm text-ink-2">
          {left >= 0
            ? tr(locale, `这一天还剩 ${left.toLocaleString()} 千卡`, `${left.toLocaleString()} kcal left for this day`)
            : tr(locale, `这一天超出 ${Math.abs(left).toLocaleString()} 千卡`, `${Math.abs(left).toLocaleString()} kcal over for this day`)}
          {tr(locale, context.remainingProteinG > 0 ? `，蛋白质还差 ${context.remainingProteinG} 克` : '，蛋白质够了', context.remainingProteinG > 0 ? `, ${context.remainingProteinG} g of protein to go` : ', protein done')}
        </p>
        <div className="-mr-3 flex">
          {messages.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => setMessages([])}>{tr(locale, '清空对话', 'Clear chat')}</Button>
          )}
          <Button size="sm" variant="ghost" className={cn(!hasKey && 'text-yolk-t')} onClick={() => setShowConfig((v) => !v)} aria-expanded={showConfig}>
            {showConfig ? tr(locale, '收起设置', 'Close settings') : hasKey ? tr(locale, '接口设置', 'AI settings') : tr(locale, '填 API Key', 'Add an API key')}
          </Button>
        </div>
      </div>
      <Collapse open={showConfig}>
        <div className="pt-3">
          <KeySettings config={config} onChange={setConfig} onSaved={() => setShowConfig(false)} />
        </div>
      </Collapse>

      <div className="flex flex-1 flex-col pb-4 pt-6" aria-live="polite">
        {messages.length === 0 ? (
          <div className="my-auto max-w-[52ch] py-6">
            <h2 className="font-display text-[44px] leading-[1.05] text-ink sm:text-[56px]">{tr(locale, '拍下来，我来算', 'Snap it, I will count')}</h2>
            <p className="mt-4 text-[15px] leading-relaxed text-ink-2">
              {tr(
                locale,
                '说清吃了什么，常见食物直接记上，比如“我刚吃了两个鸡蛋，喝了 250ml 牛奶”。发照片或截图会先请你核对，记错了可以整餐撤销。',
                'Say what you ate and common foods are logged right away, for example “two eggs and 250 ml of milk”. Photos and screenshots wait for you to check them, and a whole meal can be undone.',
              )}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              {starters.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  disabled={sending}
                  onClick={() => void send(s.prompt)}
                  className="lp-press cursor-pointer rounded-full bg-ink/8 px-4 py-2 text-sm text-ink hover:bg-ink/14 disabled:opacity-50"
                >
                  {s.label}
                </button>
              ))}
              <button type="button" onClick={runDemo} className="lp-press cursor-pointer rounded-full px-4 py-2 text-sm text-ink-2 underline decoration-line-2 underline-offset-4 hover:text-ink">
                {tr(locale, '先看个演示，不用 Key', 'See a demo, no key needed')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {messages.map((msg) => (
              <ChatMessage key={msg.id} msg={msg} fallbackDate={selectedDate} onCommitted={onCommitted} />
            ))}
          </div>
        )}
        {sending && (
          <p className="row-in mt-6 inline-flex items-center gap-2 text-sm text-ink-2" role="status">
            <Loader2 className="h-4 w-4 animate-spin text-yolk-t" />
            {tr(locale, '正在看', 'Working on it')}
          </p>
        )}
        <div ref={end} className="h-px scroll-mb-48" />
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void attach(e.dataTransfer.files);
        }}
        className="sticky bottom-[calc(4.6rem+env(safe-area-inset-bottom))] z-20 -mx-1 bg-canvas px-1 pb-2 pt-1 md:bottom-0 md:pb-4"
      >
        <input ref={album} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files) void attach(e.target.files); e.target.value = ''; }} />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { if (e.target.files) void attach(e.target.files); e.target.value = ''; }} />

        <div className={cn('rounded-[28px] bg-panel p-2 transition-shadow duration-200', dragging && 'ring-2 ring-yolk')}>
          {images.length > 0 && (
            <div className="no-scrollbar flex gap-2 overflow-x-auto px-1.5 pb-2 pt-1.5">
              {images.map((img) => (
                <div key={img.id} className="pop-in relative h-16 w-16 shrink-0 overflow-hidden rounded-xl">
                  <img src={img.dataUrl} alt={img.label} className="h-full w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setImages((prev) => relabel(prev.filter((i) => i.id !== img.id), locale))}
                    aria-label={tr(locale, `移除${img.label}`, `Remove ${img.label}`)}
                    className="absolute right-0.5 top-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full bg-[#170b16]/70 text-[#fff] hover:bg-chili"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
          <div className="flex items-end gap-1">
            <IconButton label={tr(locale, '从相册选图', 'Choose photos')} onClick={() => album.current?.click()} disabled={images.length >= MAX_IMAGES} className="h-11 w-11 shrink-0">
              <ImagePlus className="h-5 w-5" strokeWidth={1.8} />
            </IconButton>
            <IconButton label={tr(locale, '拍照', 'Take a photo')} onClick={() => camera.current?.click()} disabled={images.length >= MAX_IMAGES} className="h-11 w-11 shrink-0 md:hidden">
              <Camera className="h-5 w-5" strokeWidth={1.8} />
            </IconButton>
            <textarea
              ref={field}
              rows={1}
              value={text}
              onPaste={onPaste}
              onChange={(e) => {
                revision.current++;
                setText(e.target.value);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                  e.preventDefault();
                  void send();
                }
              }}
              aria-label={tr(locale, '报餐或提问', 'Report a meal or ask')}
              placeholder={tr(locale, '吃了什么，或者想问什么', 'What you ate, or a question')}
              className="lp-inline max-h-40 min-h-11 flex-1 resize-none bg-transparent px-2 py-2.5 text-base leading-snug text-ink outline-none placeholder:text-ink-3"
            />
            <button
              type="button"
              onClick={() => void send()}
              aria-label={tr(locale, '发送', 'Send')}
              disabled={sending || (!text.trim() && images.length === 0)}
              className="lp-press flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-yolk text-on-yolk disabled:cursor-default disabled:bg-ink/10 disabled:text-ink-3"
            >
              {sending ? <Loader2 className="h-5 w-5 animate-spin" /> : <Send className="h-5 w-5" />}
            </button>
          </div>
        </div>
        <p className="mt-1.5 hidden px-3 text-xs text-ink-3 md:block">{tr(locale, '可以把图拖进来，或直接粘贴截图。回车发送，Shift 加回车换行。', 'Drop photos here or paste a screenshot. Enter sends, Shift+Enter adds a line.')}</p>
      </div>
    </div>
  );
}
