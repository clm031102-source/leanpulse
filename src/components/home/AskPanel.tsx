import { useEffect } from 'react';
import { Camera, ImagePlus } from 'lucide-react';
import { compressImageToDataUrl, loadAiConfig, type AiScreenshotExtraction } from '@/lib/aiScreenshotImport';
import type { ChatImageAttachment, HealthContextSnapshot } from '@/lib/aiCoachChat';
import { tr } from '@/lib/i18n';
import { calm } from '@/lib/motion';
import { say } from '@/lib/say';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { answerCoachMessage, useCoachChat } from '@/store/useCoachChat';
import { useHealthStore } from '@/store/useHealthStore';
import { openAiSettings, pickPhotos, useAsk } from '@/store/useAsk';
import { ActionConfirmCard, MealReceipt } from '@/components/ai/ReplyCards';
import { RichChatText } from '@/components/ai/RichChatText';
import { useHealthContext } from '@/components/ai/useHealthContext';
import type { StageHandle } from '@/components/stage/Stage';
import { Button } from '@/components/ui/Primitives';
import { PanelHead } from './panels';

const MOST = 9;
const newId = () => `ask-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
const howMany = (a: AiScreenshotExtraction) =>
  a.foods.length + a.exercises.length + [a.weight, a.measurements, a.steps, a.waterMl, a.sleep].filter(Boolean).length;

/** The assistant answers one thing at a time */
const free = () =>
  new Promise<void>((done) => {
    if (!useCoachChat.getState().sending) return done();
    const off = useCoachChat.subscribe((s) => {
      if (s.sending) return;
      off();
      done();
    });
  });

/** Question and answer end up in the talk with the assistant, where one can go on about them */
async function look(id: string, files: File[], text: string, context: HealthContextSnapshot) {
  const images: ChatImageAttachment[] = [];
  for (const file of files) {
    const dataUrl = await compressImageToDataUrl(file).catch(() => null);
    const n = images.length + 1;
    if (dataUrl) images.push({ id: `${id}-${n}`, dataUrl, label: say(`图${n}`, `Photo ${n}`) });
  }
  await free();
  // Put away in the meantime: nothing is sent
  if (useAsk.getState().turn?.id !== id) return;
  if (files.length > 0 && images.length === 0) {
    useAsk.setState({ turn: { id, count: files.length, error: say('这种图片打不开，换成 JPG 或 PNG 再试。', 'This kind of image cannot be opened. Try a JPG or PNG.') } });
    return;
  }
  await answerCoachMessage({ id, role: 'user', text, images: images.length ? images : undefined, timestamp: Date.now() }, loadAiConfig(), context);
  const { activeTab, showToast } = useHealthStore.getState();
  if (activeTab !== 'dashboard' && activeTab !== 'ai' && useAsk.getState().turn?.id === id) {
    showToast(files.length ? say('照片看好了，回今天核对一下', 'The photo is read. Check it on Today') : say('助手答好了，回今天看', 'The assistant has answered. See Today'));
  }
}

/**
 * The assistant, where the egg is. Photos are held up to the light, what is on them is checked, and
 * it drops into the yolk. A question is answered on the spot.
 */
export function AskPanel({ data, stage, onGhost, onClose }: {
  data: DayData;
  stage: React.RefObject<StageHandle | null>;
  onGhost: (ghost: { kcal: number; protein: number } | null) => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const { choosing, waiting, turn } = useAsk();
  const messages = useCoachChat((s) => s.messages);
  const setMessages = useCoachChat((s) => s.setMessages);
  const setActiveTab = useHealthStore((s) => s.setActiveTab);
  const context = useHealthContext();
  const asked = messages.find((m) => m.id === turn?.id);
  const reply = messages.find((m) => m.id === `reply-${turn?.id}`);

  useEffect(() => {
    if (waiting?.at !== 'home') return;
    const id = newId();
    const files = waiting.files.slice(0, MOST);
    if (files.length < waiting.files.length) {
      useHealthStore.getState().showToast(say('一次最多 9 张，已取前 9 张', 'Up to 9 at a time. Took the first 9'));
    }
    useAsk.setState({ waiting: null, turn: { id, count: files.length } });
    void look(id, files, waiting.text, context);
  }, [waiting, context]);

  const again = () => {
    if (!asked) return pickPhotos('album');
    const id = newId();
    setMessages((all) => all.filter((m) => m !== asked && m !== reply));
    useAsk.setState({ turn: { id, count: asked.images?.length ?? 0 } });
    void answerCoachMessage({ ...asked, id, timestamp: Date.now() }, loadAiConfig(), context);
  };
  const talk = () => {
    onClose();
    setActiveTab('ai');
  };

  if (choosing) {
    return (
      <>
        <PanelHead title={tr(locale, '拍一张，还是选一张', 'Take one or pick one')} onClose={onClose} />
        <div className="mt-4 grid grid-cols-2 gap-2">
          {([['camera', Camera, '拍一张', 'Camera'], ['album', ImagePlus, '从相册选', 'Album']] as const).map(([from, Icon, zh, en]) => (
            <button key={from} type="button" onClick={() => pickPhotos(from)} className="press flex cursor-pointer flex-col items-center gap-2 rounded-3xl bg-ink/7 py-7 text-[15px] text-ink hover:bg-ink/12">
              <Icon className="h-6 w-6" strokeWidth={1.7} />
              {tr(locale, zh, en)}
            </button>
          ))}
        </div>
      </>
    );
  }

  const count = turn?.count ?? waiting?.files.length ?? 0;
  const question = count === 0 ? (asked?.text ?? waiting?.text ?? '') : '';
  const wrong = turn?.error ?? (reply?.isError ? reply.text : undefined);
  const things = reply?.actions && !reply.committed ? howMany(reply.actions) : 0;
  const reading = !reply && !wrong;
  const title = wrong !== undefined
    ? count > 0 ? tr(locale, '这次没看成', 'That did not work') : tr(locale, '这次没答上来', 'No answer this time')
    : reading
      ? count > 1 ? tr(locale, `正在看这 ${count} 张照片`, `Looking at ${count} photos`) : count === 1 ? tr(locale, '正在看这张照片', 'Looking at your photo') : tr(locale, '让我想想', 'Let me think')
      : things > 0
        ? tr(locale, `看出来 ${things} 样`, things === 1 ? 'Found 1 thing' : `Found ${things} things`)
        : reply?.mealIds || reply?.committed ? tr(locale, '已经记上了', 'Logged') : count > 0 ? tr(locale, '没有要记的', 'Nothing to log') : tr(locale, '助手说', 'The assistant says');

  return (
    <>
      <PanelHead title={title} onClose={onClose} />
      <p role="status" className="sr-only">{title}</p>
      {question && <p className="mt-2 text-sm leading-relaxed text-ink-2">{question}</p>}
      {count > 0 && (
        <div className="prints" data-reading={reading || undefined}>
          {Array.from({ length: Math.min(count, MOST) }, (_, i) => {
            const image = asked?.images?.[i];
            return (
              <span key={i} className="print" style={{ '--i': i } as React.CSSProperties}>
                {image?.dataUrl && <img src={image.dataUrl} alt={image.label} />}
              </span>
            );
          })}
        </div>
      )}

      {reading && (
        <p className="mt-4 flex items-center gap-4 text-sm leading-relaxed text-ink-2">
          {count === 0 && <span className="thinking shrink-0" aria-hidden="true"><i /><i /><i /></span>}
          {tr(locale, '通常要几秒，先去做别的也行。', 'A few seconds, usually. Go on with something else if you like.')}
        </p>
      )}
      {wrong !== undefined && (
        <>
          <p role="alert" className="mt-3 text-sm leading-relaxed text-ink-2">{wrong}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={again}>{!asked ? tr(locale, '换一张', 'Pick another') : count > 0 ? tr(locale, '再看一次', 'Try again') : tr(locale, '再问一次', 'Ask again')}</Button>
            <Button variant="subtle" onClick={openAiSettings}>{tr(locale, '看看 AI 设置', 'AI settings')}</Button>
          </div>
        </>
      )}
      {reply && wrong === undefined && (
        <>
          {reply.mealIds && <MealReceipt ids={reply.mealIds} />}
          {things > 0 && (
            <ActionConfirmCard
              messageId={reply.id}
              initialActions={reply.actions!}
              selectedDate={reply.recordDate ?? data.date}
              eatenAt={reply.eatenAt}
              brief={reply.recordDate === data.date}
              onGhost={reply.recordDate === data.date ? onGhost : undefined}
              onLeave={(foods) => {
                if (reply.recordDate !== data.date) return;
                // A long list has been scrolled down to its button; the yolk is where it goes on
                window.scrollTo({ top: 0, behavior: 'auto' });
                foods.forEach(({ food, from }, i) => stage.current?.drop(from, food, calm() ? 0 : i * 130));
              }}
              onCommitted={(id, actions, ids) => {
                setMessages((all) => all.map((m) => (m.id === id ? { ...m, committed: true, mealIds: ids ?? m.mealIds, actions } : m)));
                onClose();
              }}
            />
          )}
          {things === 0 && !reply.mealIds && <div className="row-in mt-4 text-sm"><RichChatText content={reply.text} /></div>}
          <div className="mt-4 flex flex-wrap items-start justify-between gap-x-5 gap-y-2 text-sm text-ink-2">
            {(things > 0 || reply.mealIds) && (
              <details className="min-w-0 open:basis-full">
                <summary className="w-fit cursor-pointer underline decoration-line-2 underline-offset-4 hover:text-ink">{tr(locale, '怎么算的', 'How it was worked out')}</summary>
                <div className="mt-2"><RichChatText content={reply.text} /></div>
              </details>
            )}
            <button type="button" onClick={talk} className="cursor-pointer underline decoration-line-2 underline-offset-4 hover:text-ink">
              {count > 0 ? tr(locale, '不太对，跟助手说', 'Not right? Tell the assistant') : tr(locale, '接着聊', 'Go on talking')}
            </button>
          </div>
        </>
      )}
    </>
  );
}
