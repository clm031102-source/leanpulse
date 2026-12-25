import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { addDaysIso } from '@/lib/date';
import { MEAL_DEFAULT_MINUTES } from '@/lib/dayClock';
import { dayWord, tr } from '@/lib/i18n';
import { calm } from '@/lib/motion';
import { kcalForMeal, missedMeals } from '@/lib/nextStep';
import { useAbove } from '@/lib/useAbove';
import { useDayData, type DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useNextSteps } from '@/lib/useNextSteps';
import { usePhotoDrop } from '@/lib/usePhotoDrop';
import { useStreak, useStreakUp } from '@/lib/useStreak';
import { useSwipe } from '@/lib/useSwipe';
import { useHealthStore } from '@/store/useHealthStore';
import { putPhotosAway, usePhotos } from '@/store/usePhotos';
import type { MealType } from '@/types/health';
import { Console, type Mode, type Panel, type Setting } from '@/components/home/Console';
import { DayList } from '@/components/home/DayList';
import { StreakScene } from '@/components/home/StreakScene';
import { WeightScene } from '@/components/home/WeightScene';
import { Corners } from '@/components/stage/Corners';
import type { DialSuggestion } from '@/components/stage/Ring';
import { Stage, type EggInTheMaking, type StageHandle } from '@/components/stage/Stage';

/** The three kinds of energy, which also says what the colours on the ring stand for */
function MacroLine({ data, ghost, onClick }: { data: DayData; ghost: { protein: number } | null; onClick: () => void }) {
  const locale = useLocale();
  const { macros, plan } = data;
  const rows = [
    { zh: '蛋白质', en: 'Protein', has: macros.protein, goal: plan.proteinG, soon: ghost?.protein ?? 0, color: 'var(--protein)' },
    { zh: '碳水', en: 'Carbs', has: macros.carbs, goal: plan.carbsG, soon: 0, color: 'var(--carb)' },
    { zh: '脂肪', en: 'Fat', has: macros.fat, goal: plan.fatG, soon: 0, color: 'var(--fat)' },
  ];
  return (
    <button type="button" onClick={onClick} className="macros press">
      {rows.map((r) => (
        <span key={r.zh} className="min-w-0">
          <span className="flex items-baseline justify-between gap-1 text-xs">
            <span className="text-ink-2">{tr(locale, r.zh, r.en)}</span>
            <span className="tabular-nums text-ink-3"><strong className="font-semibold text-ink">{Math.round(r.has)}</strong>/{r.goal}</span>
          </span>
          <span className="macro-bar">
            <i style={{ transform: `scaleX(${Math.min(1, (r.has + r.soon) / Math.max(1, r.goal))})`, background: r.color, opacity: r.soon ? 0.4 : 0 }} />
            <i style={{ transform: `scaleX(${Math.min(1, r.has / Math.max(1, r.goal))})`, background: r.color }} />
          </span>
        </span>
      ))}
      <span className="sr-only">{tr(locale, '看成分表', 'Show nutrition facts')}</span>
    </button>
  );
}

export function TodayView() {
  const locale = useLocale();
  const data = useDayData();
  const next = useNextSteps(data);
  const stage = useRef<StageHandle>(null);
  const top = useRef<HTMLDivElement>(null);
  useAbove(top);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [ghost, setGhost] = useState<{ kcal: number; protein: number } | null>(null);
  const [setting, setSetting] = useState<Setting>({});
  const [making, setMaking] = useState<EggInTheMaking | null>(null);
  const settingUp = useHealthStore((s) => s.onboardingOpen);
  const writing = useHealthStore((s) => s.quickLog.open);
  const weighing = useHealthStore((s) => s.quickWeighOpen);
  const photo = usePhotos((s) => s.choosing || s.waiting?.at === 'home' || s.turn !== null);
  const dropping = usePhotoDrop(settingUp);
  const openQuickLog = useHealthStore((s) => s.openQuickLog);
  const closeQuickLog = useHealthStore((s) => s.closeQuickLog);
  const setQuickWeighOpen = useHealthStore((s) => s.setQuickWeighOpen);
  const setFoodTime = useHealthStore((s) => s.setFoodTime);
  const { dial, plan, macros, isToday, nowMinutes, date } = data;

  const gone = panel?.kind === 'meal' && !dial.meals.some((m) => m.key === panel.key);
  const mode: Mode = settingUp ? 'setup' : writing ? 'write' : weighing ? 'weigh' : photo ? 'photo' : panel && !gone ? panel.kind : 'idle';

  // Another day is another page
  const [shownDate, setShownDate] = useState(date);
  if (shownDate !== date) {
    setShownDate(date);
    setPanel(null);
    setActiveKey(null);
    setSetting({});
  }

  // Whatever is opened from further down happens at the top
  useEffect(() => {
    if (mode === 'idle' || !top.current) return;
    const over = top.current.getBoundingClientRect().top < -40;
    if (over || writing || mode === 'setup') window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
  }, [mode, writing]);

  // On a phone the day is turned like a page
  const slide = useRef<HTMLDivElement>(null);
  const shift = useHealthStore((s) => s.shiftSelectedDate);
  useSwipe(slide, {
    off: mode !== 'idle',
    onTurn: (to) => {
      shift(to);
      stage.current?.lean(to * 1.4);
    },
    onPush: (by) => stage.current?.lean(Math.max(-0.35, Math.min(0.35, by * -0.03))),
  });

  // Asked for from the title or from the news
  const cue = useHealthStore((s) => s.cue);
  const cueTaken = useHealthStore((s) => s.cueTaken);
  useEffect(() => {
    if (cue !== 'replay') return;
    cueTaken();
    window.scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' });
    stage.current?.replay();
  }, [cue, cueTaken]);

  useStreakUp(useStreak(data.today).currentStreak, data.today, () => stage.current?.shine());

  const show = (p: Panel) => {
    closeQuickLog();
    setQuickWeighOpen(false);
    putPhotosAway();
    setSetting({});
    setPanel(p);
  };

  const logged = useMemo(() => new Set(data.foods.map((f) => f.mealType)), [data.foods]);
  const left = plan.targetCalories - macros.calories;
  const budgetFor = useCallback(
    (m: MealType) =>
      m === 'snack' ? Math.min(Math.max(0, left), 250) : kcalForMeal(Math.max(0, left), m, logged, missedMeals(m, logged, next.usual)),
    [left, logged, next.usual],
  );
  const suggestion = useMemo<DialSuggestion | null>(() => {
    if (!isToday || left < 100) return null;
    const upcoming = (['breakfast', 'lunch', 'dinner'] as const).find((m) => !logged.has(m) && MEAL_DEFAULT_MINUTES[m] > nowMinutes - 60);
    if (!upcoming) return null;
    return { mealType: upcoming, minutes: Math.max(MEAL_DEFAULT_MINUTES[upcoming], nowMinutes), kcal: budgetFor(upcoming) };
  }, [isToday, left, logged, nowMinutes, budgetFor]);

  return (
    <div className="home" data-mode={mode}>
      {dropping && (
        <div className="drop-veil"><p className="font-display">{tr(locale, '放下来，我来认', 'Drop it, I will look')}</p></div>
      )}
      <section ref={top} className="home-first">
        <div className="home-stage">
          <div className="home-egg">
            <span className="egg-side" aria-hidden="true">{dayWord(addDaysIso(date, -1), data.today, locale)}</span>
            <span className="egg-side is-next" aria-hidden="true">{dayWord(addDaysIso(date, 1), data.today, locale)}</span>
            <div ref={slide} className="egg-slide">
              <Stage
                ref={stage}
                data={data}
                making={settingUp ? making : null}
                suggestion={suggestion}
                ghost={ghost}
                activeKey={activeKey ?? (panel?.kind === 'meal' ? panel.key : null)}
                onActive={setActiveKey}
                onPick={(key) => show({ kind: 'meal', key })}
                onAddAt={(minutes, mealType) => openQuickLog({ minutes, mealType })}
                onMoveMeal={(meal, minutes) => setFoodTime(meal.items.map((i) => i.id), minutes)}
              >
                <Corners
                  data={data}
                  mode={mode}
                  setting={setting}
                  onOpen={(what) => {
                    if (mode === what) {
                      show(null);
                    } else if (what === 'weigh') {
                      show(null);
                      setQuickWeighOpen(true);
                    } else show({ kind: what });
                  }}
                  onSip={(from) => stage.current?.sip(from, isToday ? nowMinutes : 1439)}
                />
              </Stage>
            </div>
          </div>
          <MacroLine data={data} ghost={ghost} onClick={() => stage.current?.turn()} />
        </div>
        <Console
          data={data} next={next} stage={stage} mode={mode} panel={panel} setPanel={show}
          onGhost={setGhost} onSetting={setSetting} onMaking={setMaking} budgetFor={budgetFor}
        />
      </section>

      {!settingUp && <DayList data={data} next={next} activeKey={activeKey} onActive={setActiveKey} />}
      {!settingUp && data.when !== 'ahead' && (
        <>
          <WeightScene data={data} adaptive={next.adaptive} />
          <StreakScene data={data} next={next} />
        </>
      )}
    </div>
  );
}
