import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { buzz } from '@/lib/buzz';
import { cn } from '@/lib/cn';
import { tr } from '@/lib/i18n';
import { calm } from '@/lib/motion';
import type { DayData } from '@/lib/useDayData';
import { useLocale } from '@/lib/useLocale';
import { useHealthStore } from '@/store/useHealthStore';
import type { DayDialModel, DialMeal } from '@/lib/dayClock';
import type { MealType } from '@/types/health';
import { NutritionLabel } from '@/components/today/NutritionLabel';
import { centerOf } from './center';
import { StageEngine } from './engine';
import { blocksOf, throwBlocks, throwDrop, type Macros } from './fly';
import { polar, R_WATER, STAGE } from './geometry';
import { Ring, type DialSuggestion } from './Ring';

/** An egg that is still being made: what stands in it, and how full it is */
export interface EggInTheMaking {
  say: { zh: string; en: string; kcal: number | null };
  level: number;
}

const BARE: DayDialModel = { date: '', meals: [], fasts: [], water: [], exercise: [], weighInMinutes: null };

export interface StageHandle {
  /** Food goes from where it was tapped into the yolk. Call it right before the food is put on record */
  drop: (from: DOMRect, food: Macros, wait?: number) => void;
  /** Turns the egg over, to the nutrition label */
  turn: () => void;
  /** Water goes from the glass to its hour on the ring */
  sip: (from: DOMRect, minutes: number) => void;
  /** The liquid leans, as if the plate had been pushed */
  lean: (by: number) => void;
  /** The sun flares up once */
  shine: () => void;
  /** Plays the day once more */
  replay: () => void;
}

/** One replay when the app is opened, and again after it has been away for a while */
let lastSeen = 0;
const AWAY_MS = 30 * 60_000;
/** How often a new canvas is tried before the plain picture stays */
const NEW_CANVASES = 4;

export function Stage({
  ref, data, making = null, suggestion, ghost, activeKey, onActive, onPick, onAddAt, onMoveMeal, children, className,
}: {
  ref?: React.Ref<StageHandle>;
  data: DayData;
  /** Shown in place of the day until the first one begins */
  making?: EggInTheMaking | null;
  suggestion: DialSuggestion | null;
  /** What is being typed, before it is saved */
  ghost: { kcal: number; protein: number } | null;
  activeKey: string | null;
  onActive: (key: string | null) => void;
  onPick: (key: string) => void;
  onAddAt: (minutes: number, mealType?: MealType) => void;
  onMoveMeal: (meal: DialMeal, minutes: number) => void;
  /** The things in the corners */
  children?: React.ReactNode;
  className?: string;
}) {
  const locale = useLocale();
  const dark = useHealthStore((s) => s.preferences.theme === 'dark');
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const engine = useRef<StageEngine | null>(null);
  const made = useRef(false);
  const [living, setLiving] = useState(() => typeof WebGL2RenderingContext !== 'undefined');
  const [attempt, setAttempt] = useState(0);
  const [turned, setTurned] = useState(false);
  const { dial, macros, plan, when, nowMinutes, date } = data;
  const end = when === 'today' ? nowMinutes : 1440;
  const center = centerOf(when, dial.meals.length, macros.calories, plan.targetCalories);

  useLayoutEffect(() => {
    const e = new StageEngine({ canvas: canvas.current, svg: svg.current! });
    engine.current = e;
    setLiving(e.living);
    const el = box.current!;
    const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([x]) => e.show(x.isIntersecting), { rootMargin: '40px' });
    seen?.observe(el);
    const sized = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => e.resize());
    sized?.observe(el);
    return () => {
      lastSeen = Date.now();
      seen?.disconnect();
      sized?.disconnect();
      e.stop();
      engine.current = null;
    };
  }, []);

  // Phones take the picture card away from pages in the background. The egg is a plain picture until it
  // is given back, and if it is not, a new canvas asks for another one
  useLayoutEffect(() => {
    const el = canvas.current;
    const e = engine.current;
    if (!el || !e) return;
    if (attempt > 0) setLiving(e.use(el));
    let wait = 0;
    const again = () => {
      if (document.hidden) document.addEventListener('visibilitychange', again, { once: true });
      else setAttempt(attempt + 1);
    };
    const lost = (ev: Event) => {
      ev.preventDefault();
      e.use(null);
      setLiving(false);
      if (attempt < NEW_CANVASES) wait = window.setTimeout(again, 1500 * 2 ** attempt);
    };
    const back = () => {
      window.clearTimeout(wait);
      setLiving(e.use(el));
    };
    el.addEventListener('webglcontextlost', lost);
    el.addEventListener('webglcontextrestored', back);
    return () => {
      window.clearTimeout(wait);
      document.removeEventListener('visibilitychange', again);
      el.removeEventListener('webglcontextlost', lost);
      el.removeEventListener('webglcontextrestored', back);
    };
  }, [attempt]);

  useLayoutEffect(() => {
    const intro = Date.now() - lastSeen > AWAY_MS;
    if (!document.hidden) lastSeen = Date.now();
    const en = locale === 'en';
    if (making) {
      made.current = true;
      engine.current?.update({ date: 'making', when: 'ahead', model: BARE, end: 1440, kcal: making.level, protein: 0, targetKcal: 1, targetProtein: 1, ghost: null, say: making.say, dark, en }, false);
      return;
    }
    // The first day of an egg that has just been made is worth the whole replay
    const first = made.current;
    made.current = false;
    engine.current?.update(
      {
        date, when, model: dial, end, kcal: macros.calories, protein: macros.protein,
        targetKcal: plan.targetCalories, targetProtein: plan.proteinG, ghost, dark, en,
      },
      intro || first,
    );
  }, [making, date, when, dial, end, macros.calories, macros.protein, plan.targetCalories, plan.proteinG, ghost, dark, locale, living]);

  useEffect(() => {
    const back = () => {
      if (!document.hidden && Date.now() - lastSeen > AWAY_MS) engine.current?.replay();
      lastSeen = Date.now();
    };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, []);

  // The page moves, the liquid lags behind
  useEffect(() => {
    let y = window.scrollY;
    let speed = 0;
    const onScroll = () => {
      const now = window.scrollY;
      const next = now - y;
      y = now;
      if (Math.abs(next - speed) > 14) engine.current?.sway(Math.max(-0.7, Math.min(0.7, (next - speed) / 60)));
      speed = next;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useImperativeHandle(ref, () => {
    const spot = (x: number, y: number) => {
      const r = svg.current!.getBoundingClientRect();
      return { x: r.left + (x / STAGE) * r.width, y: r.top + (y / STAGE) * r.height };
    };
    return {
      turn: () => setTurned(true),
      lean: (by) => engine.current?.sway(by),
      replay: () => {
        setTurned(false);
        engine.current?.replay();
      },
      shine: () => {
        if (calm()) return;
        svg.current!.querySelector('.stage-sun-rays')?.animate?.(
          [{ transform: 'scale(1) rotate(0deg)' }, { transform: 'scale(1.75) rotate(50deg)', offset: 0.32 }, { transform: 'scale(1) rotate(90deg)' }],
          { duration: 1300, delay: 420, easing: 'ease-in-out' },
        );
      },
      drop: (from, food, wait = 0) => {
        const e = engine.current;
        if (!e) return;
        setTurned(false);
        e.launch(food.calories, food.protein);
        // The last block brings whatever was too little for a block of its own
        const last = blocksOf(food).length - 1;
        let kcal = food.calories;
        let protein = food.protein;
        throwBlocks(from, spot(STAGE / 2, STAGE / 2 + e.sim.surface * 0.6), food, (share, i) => {
          const part = i === last ? { kcal, protein } : { kcal: food.calories * share, protein: food.protein * share };
          kcal -= part.kcal;
          protein -= part.protein;
          buzz(4 + Math.round(share * 10));
          e.arrive(part.kcal, part.protein, (i - 1) * 0.16);
        }, wait);
      },
      sip: (from, minutes) => {
        const p = polar(STAGE / 2, R_WATER, minutes);
        throwDrop(from, spot(p.x, p.y), () => engine.current?.poke((p.x - STAGE / 2) / R_WATER, (p.y - STAGE / 2) / R_WATER, 0.18));
      },
    };
  }, []);

  return (
    <div ref={box} className={cn('stage', making && 'is-making', className)}>
      <div className={cn('stage-card', turned && 'is-turned')}>
        <div className="stage-face" inert={turned}>
          <canvas key={attempt} ref={canvas} className="absolute inset-0 h-full w-full" style={{ visibility: living ? undefined : 'hidden' }} aria-hidden="true" />
          <Ring
            engine={engine} svgRef={svg} living={living} model={dial} when={when} nowMinutes={when === 'today' ? nowMinutes : null} end={end}
            center={center} suggestion={suggestion} locale={locale} activeKey={activeKey} onActive={onActive} onPick={onPick}
            onAddAt={onAddAt} onMoveMeal={onMoveMeal} onYolk={making ? undefined : () => setTurned(true)}
          />
        </div>
        <div className="stage-face stage-back" inert={!turned}>
          <div className="relative w-full max-w-[400px]">
            <NutritionLabel data={data} />
            <button
              type="button" onClick={() => setTurned(false)} aria-label={tr(locale, '翻回去', 'Turn back')}
              className="absolute right-2.5 top-2.5 cursor-pointer rounded-full p-2 text-ink-2 hover:bg-ink/8 hover:text-ink"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>
      </div>
      <div className={cn('stage-corners', turned && 'is-away')} inert={turned}>{children}</div>
    </div>
  );
}

