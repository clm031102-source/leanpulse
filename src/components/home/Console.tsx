import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Camera, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { useLayer } from '@/lib/layers';
import { calm } from '@/lib/motion';
import { mealToLog } from '@/lib/oneTap';
import type { DayData } from '@/lib/useDayData';
import { useGrow } from '@/lib/useGrow';
import { useLocale } from '@/lib/useLocale';
import type { NextSteps } from '@/lib/useNextSteps';
import { useHealthStore } from '@/store/useHealthStore';
import { askForPhotos, putPhotosAway, takePhotos } from '@/store/usePhotos';
import type { MealType } from '@/types/health';
import type { DraftHandle } from '@/components/log/DraftPanel';
import { WeighForm } from '@/components/log/WeighForm';
import type { EggInTheMaking, StageHandle } from '@/components/stage/Stage';
import { MealIdeas } from '@/components/today/MealIdeas';
import { Button } from '@/components/ui/Primitives';
import { Headline } from './bits';
import { MealPanel, PanelHead, SleepPanel, StepsPanel } from './panels';
import { Tokens } from './Tokens';
import { useStepActions, type StepAction } from './useStepAction';

const loadDraft = () => import('@/components/log/DraftPanel');
const DraftPanel = lazy(() => loadDraft().then((m) => ({ default: m.DraftPanel })));
const loadSetup = () => import('./Setup');
const Setup = lazy(() => loadSetup().then((m) => ({ default: m.Setup })));
const PhotoPanel = lazy(() => import('./PhotoPanel').then((m) => ({ default: m.PhotoPanel })));

export type Panel = { kind: 'meal'; key: string } | { kind: 'ideas'; meal: MealType } | { kind: 'steps' } | { kind: 'sleep' } | null;
export type Mode = 'idle' | 'write' | 'weigh' | 'setup' | 'photo' | NonNullable<Panel>['kind'];

/** What is being set by hand, shown on the corner it belongs to before it is saved */
export interface Setting {
  weigh?: number;
  steps?: number;
  sleep?: number;
}

/** The sentence for a day that is not today */
function otherDay(data: DayData, locale: 'zh' | 'en'): { title: string; why: string; button: string } {
  const eaten = data.macros.calories;
  const none = data.foods.length === 0;
  const left = data.plan.targetCalories - eaten;
  const gap = Math.abs(left).toLocaleString();
  if (data.when === 'ahead') {
    return {
      title: none ? tr(locale, '这天还没到', 'This day is still ahead') : tr(locale, `这天先排了 ${eaten.toLocaleString()} 千卡`, `${eaten.toLocaleString()} kcal planned`),
      why: none
        ? tr(locale, '想提前排好吃什么，可以先记上，到那天再改。', 'Plan a meal now if you like, and change it on the day.')
        : tr(locale, `${left >= 0 ? `离目标还有 ${gap}` : `比目标多 ${gap}`} 千卡，到那天随时能改。`, `${gap} kcal ${left >= 0 ? 'below' : 'above'} target. You can still change it on the day.`),
      button: tr(locale, '先排一餐', 'Plan a meal'),
    };
  }
  return {
    title: none ? tr(locale, '这天没有记录', 'Nothing logged on this day') : tr(locale, `这天吃了 ${eaten.toLocaleString()} 千卡`, `${eaten.toLocaleString()} kcal eaten`),
    why: none
      ? tr(locale, '想起来吃了什么，可以现在补上，不记也不影响周预算。', 'Add it now if you remember. An empty day does not count against your week.')
      : tr(locale, `比目标${left >= 0 ? '少' : '多'} ${gap} 千卡。`, `${gap} kcal ${left >= 0 ? 'below' : 'above'} target.`),
    button: tr(locale, '补记这一天', 'Add to this day'),
  };
}

function Actions({ list }: { list: StepAction[] }) {
  return list.map((a, i) => (
    <Button key={a.label} variant={i === 0 ? 'primary' : 'subtle'} className="shrink-0" onClick={a.run}>{a.label}</Button>
  ));
}

/**
 * Under the egg: one sentence on what to do now, and one place to do it. Whatever is being
 * changed takes this place, so there is never a window over the day.
 */
export function Console({ data, next, stage, mode, panel, setPanel, onGhost, onSetting, onMaking, budgetFor }: {
  data: DayData;
  next: NextSteps;
  stage: React.RefObject<StageHandle | null>;
  mode: Mode;
  panel: Panel;
  setPanel: (p: Panel) => void;
  onGhost: (ghost: { kcal: number; protein: number } | null) => void;
  onSetting: (s: Setting) => void;
  onMaking: (m: EggInTheMaking | null) => void;
  budgetFor: (meal: MealType) => number;
}) {
  const locale = useLocale();
  const isDemo = useHealthStore((s) => s.preferences.showDemoBanner);
  const quickLog = useHealthStore((s) => s.quickLog);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const closeQuickLog = useHealthStore((s) => s.closeQuickLog);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const draft = useRef<DraftHandle>(null);
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const input = useGrow(text);
  const [leaving, setLeaving] = useState(false);
  const [turn, setTurn] = useState(0);
  const writing = mode === 'write';

  // The reader of sentences is the heaviest part of the app; fetch it once the page has settled
  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadDraft();
      if (isDemo) void loadSetup();
    }, 1800);
    return () => window.clearTimeout(t);
  }, [isDemo]);

  useLayoutEffect(() => {
    if (!writing) return;
    if (quickLog.text) setText(quickLog.text);
    if (document.activeElement !== input.current) input.current?.focus({ preventScroll: true });
  }, [writing, quickLog, input]);

  const stop = () => {
    setText('');
    setLeaving(false);
    closeQuickLog();
    input.current?.blur();
  };
  const close = () => {
    setPanel(null);
    putPhotosAway();
    setQuickWeighOpen(false);
    onSetting({});
  };

  useLayer(mode !== 'idle' && mode !== 'setup', writing ? stop : close, true);

  // Nothing of their own yet: one thing to do, and it is not reading advice
  const first = useHealthStore((s) => !s.preferences.showDemoBanner && s.foodLogs.length === 0) && data.isToday;
  const steps = data.isToday && !first ? next.list : [];
  const step = steps[turn % Math.max(1, steps.length)];
  const actions = useStepActions(step, data, next, (meal) => setPanel({ kind: 'ideas', meal }));
  const other = first
    ? {
        title: tr(locale, '从最近一顿开始', 'Start with your last meal'),
        why: tr(locale, '点一样，看它掉进蛋黄里。或者直接说：早上两个鸡蛋一杯豆浆。', 'Tap one and watch it drop into the yolk. Or just say it: 2 eggs and a latte this morning.'),
        button: tr(locale, '记第一笔', 'Log it'),
      }
    : data.isToday ? null : otherDay(data, locale);
  const logged = new Set(data.foods.map((f) => f.mealType));
  const meal = step?.action.type === 'meal-ideas' || step?.action.type === 'log-meal' ? step.action.mealType : mealToLog(data.nowMinutes, logged);
  const openMeal = panel?.kind === 'meal' ? data.dial.meals.find((m) => m.key === panel.key) : undefined;

  return (
    <div ref={box} className="console" data-mode={mode}>
      <div key={writing ? 'idle' : mode} className={cn('console-page', writing && 'is-writing')}>
        {(mode === 'idle' || writing) && (
          <>
            {!writing && (
              <section aria-label={tr(locale, '现在做什么', 'What to do now')}>
                <Headline text={other ? other.title : step ? tr(locale, step.titleZh, step.titleEn) : ''} className="text-[30px] leading-[1.18] lg:text-[38px]" />
                <p className="mt-2 max-w-[44ch] text-sm leading-relaxed text-ink-2 lg:text-[15px]">
                  <span className="mr-2">{other ? other.why : step ? tr(locale, step.whyZh, step.whyEn) : ''}</span>{' '}
                  {steps.length > 1 && (
                    <button type="button" className="more-steps" onClick={() => setTurn((t) => (t + 1) % steps.length)}>
                      {turn % steps.length === 0
                        ? tr(locale, `还有 ${steps.length - 1} 件小事`, `${steps.length - 1} more`)
                        : tr(locale, `第 ${(turn % steps.length) + 1} 件，共 ${steps.length} 件`, `${(turn % steps.length) + 1} of ${steps.length}`)}
                    </button>
                  )}
                </p>
                <Tokens data={data} meal={meal} stage={stage}>
                  {other ? (
                    <Button className="shrink-0" onClick={() => openQuickLog()}>{other.button}</Button>
                  ) : (
                    <Actions list={actions} />
                  )}
                </Tokens>
              </section>
            )}

            <div className={cn('composer', writing && 'is-open')}>
              <textarea
                ref={input}
                rows={1}
                value={text}
                className="lp-inline"
                enterKeyHint="done"
                onFocus={() => !writing && openQuickLog()}
                onChange={(e) => setText(e.target.value)}
                onPaste={(e) => {
                  if (!takePhotos(e.clipboardData.files, text)) return;
                  e.preventDefault();
                  setText('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    stop();
                  }
                  if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    draft.current?.save();
                  }
                }}
                placeholder={tr(locale, '吃了什么，直接说：两个鸡蛋一杯豆浆', 'Say what you had: 2 eggs and toast')}
                aria-label={tr(locale, '用一句话记录', 'Log in one sentence')}
              />
              {writing ? (
                <button type="button" onClick={stop} aria-label={tr(locale, '不记了', 'Cancel')} className="composer-side">
                  <X className="h-5 w-5" />
                </button>
              ) : (
                <button type="button" onClick={askForPhotos} aria-label={tr(locale, '拍照识别', 'Photo log')} title={tr(locale, '拍照识别', 'Photo log')} className="composer-side">
                  <Camera className="h-5 w-5" strokeWidth={1.8} />
                </button>
              )}
            </div>

            {writing && !leaving && (
              <Suspense fallback={<div className="h-24" aria-busy="true" />}>
                <DraftPanel
                  ref={draft}
                  text={text}
                  onText={(t) => {
                    setText(t);
                    if (t) input.current?.focus();
                  }}
                  preset={quickLog}
                  quiet
                  onGhost={onGhost}
                  onLeave={(foods) => {
                    onGhost(null);
                    foods.forEach(({ food, from }, i) => {
                      const at = from ?? box.current!.getBoundingClientRect();
                      // One after the other, so each is seen to land
                      if (calm() || i === 0) stage.current?.drop(at, food);
                      else stage.current?.drop(at, food, i * 130);
                    });
                    if (foods.length > 0 && !calm()) setLeaving(true);
                  }}
                  onDone={() => {
                    if (calm()) return stop();
                    input.current?.blur();
                    // Stay until the food has landed, then make room again
                    window.setTimeout(stop, 760);
                  }}
                />
              </Suspense>
            )}
          </>
        )}

        {mode === 'setup' && (
          <Suspense fallback={<div className="h-80" aria-busy="true" />}>
            <Setup onMaking={onMaking} onLean={(by) => stage.current?.lean(by)} />
          </Suspense>
        )}
        {mode === 'ideas' && panel?.kind === 'ideas' && (
          <>
            <PanelHead title={tr(locale, '吃这些正好', 'These fit')} onClose={close} />
            <MealIdeas data={data} mealType={panel.meal} budgetKcal={budgetFor(panel.meal)} onTake={(from, food) => stage.current?.drop(from, food)} onDone={close} />
          </>
        )}
        {mode === 'meal' && openMeal && <MealPanel meal={openMeal} data={data} onClose={close} />}
        {mode === 'weigh' && (
          <>
            <PanelHead title={tr(locale, '记体重', 'Weigh-in')} onClose={close} />
            <WeighForm onDraft={(kg) => onSetting(kg === null ? {} : { weigh: kg })} onSaved={close} />
          </>
        )}
        {mode === 'photo' && (
          <Suspense fallback={<div className="h-56" aria-busy="true" />}>
            <PhotoPanel data={data} stage={stage} onGhost={onGhost} onClose={close} />
          </Suspense>
        )}
        {mode === 'steps' && <StepsPanel data={data} onDraft={(v) => onSetting(v === null ? {} : { steps: v })} onClose={close} />}
        {mode === 'sleep' && <SleepPanel data={data} onDraft={(v) => onSetting(v === null ? {} : { sleep: v })} onClose={close} />}
      </div>
    </div>
  );
}
