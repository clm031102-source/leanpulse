import { useEffect, useLayoutEffect, useRef } from 'react';
import { buzz } from '@/lib/buzz';
import { calm } from '@/lib/motion';

/**
 * A measuring tape: slide it under the mark, flick it and it runs on. Used for every number that
 * is set by hand, so there is one way to learn.
 */
export function Tape({ value, min, max, step, gap = 9, every = 10, label, text, mark, onChange, onRest }: {
  value: number;
  min: number;
  max: number;
  step: number;
  /** Pixels between two ticks */
  gap?: number;
  /** A long tick with a figure every so many */
  every?: number;
  label: string;
  /** The value in words, for screen readers */
  text: string;
  /** The figure under a long tick */
  mark: (v: number) => string;
  onChange: (v: number) => void;
  /** Called once the tape has stopped */
  onRest?: (v: number) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const own = useRef(false);
  const drag = useRef<{ x: number; left: number } | null>(null);
  const rest = useRef(0);
  const count = Math.round((max - min) / step);
  // Long ticks stand at round figures, wherever the tape begins
  const lead = (every - (Math.round(min / step) % every)) % every;
  const at = Math.max(0, Math.min(count, Math.round((value - min) / step)));
  const now = useRef({ at, onChange, onRest });
  useLayoutEffect(() => { now.current = { at, onChange, onRest }; });
  const valueAt = (i: number) => Number((min + i * step).toFixed(4));

  // A number that was typed moves the tape, one read off the tape does not
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || own.current) return;
    if (Math.abs(el.scrollLeft - at * gap) > gap * 0.6) el.scrollLeft = at * gap;
  }, [at, gap]);
  useEffect(() => () => window.clearTimeout(rest.current), []);

  const onScroll = () => {
    const el = box.current!;
    const i = Math.max(0, Math.min(count, Math.round(el.scrollLeft / gap)));
    if (i !== now.current.at) {
      own.current = true;
      if ((i - lead) % every === 0) buzz(4);
      now.current.onChange(valueAt(i));
    }
    window.clearTimeout(rest.current);
    rest.current = window.setTimeout(() => {
      own.current = false;
      if (Math.abs(el.scrollLeft - i * gap) > 0.5) el.scrollTo({ left: i * gap, behavior: calm() ? 'auto' : 'smooth' });
      now.current.onRest?.(valueAt(i));
    }, 110);
  };
  const set = (i: number) => {
    const v = valueAt(Math.max(0, Math.min(count, i)));
    onChange(v);
    onRest?.(v);
  };

  return (
    <div className="tape">
      <div
        ref={box}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={valueAt(at)}
        aria-valuetext={text}
        className="tape-run no-scrollbar"
        onScroll={onScroll}
        onKeyDown={(e) => {
          const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -every, PageUp: every }[e.key];
          const to = e.key === 'Home' ? 0 : e.key === 'End' ? count : by ? at + by : null;
          if (to === null) return;
          e.preventDefault();
          set(to);
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse') return;
          e.currentTarget.setPointerCapture?.(e.pointerId);
          drag.current = { x: e.clientX, left: e.currentTarget.scrollLeft };
        }}
        onPointerMove={(e) => {
          if (drag.current) e.currentTarget.scrollLeft = drag.current.left - (e.clientX - drag.current.x);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerCancel={() => { drag.current = null; }}
      >
        <div className="tape-strip">
          <div className="tape-ticks" style={{ width: count * gap + 2, backgroundSize: `${gap}px 100%, ${gap * every}px 100%`, backgroundPosition: `0 0, ${lead * gap}px 0` }} />
          {Array.from({ length: Math.floor((count - lead) / every) + 1 }, (_, i) => (
            <span key={i} className="tape-figure" style={{ transform: `translateX(calc(${(lead + i * every) * gap}px - 50%))` }}>{mark(valueAt(lead + i * every))}</span>
          ))}
        </div>
      </div>
      <span className="tape-mark" aria-hidden="true" />
    </div>
  );
}
