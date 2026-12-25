/** True where things should keep still: the system asks for it, or there is no way to tell */
export function calm(): boolean {
  return typeof window === 'undefined' || !window.matchMedia || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const CURVES = {
  /** Lands with a bounce */
  bouncy: ['linear(0, .096, .317, .576, .812, .991, 1.105, 1.156, 1.16, 1.134, 1.094, 1.053, 1.017, .992, .978, .974, .975, .981, .988, .994, .999, 1.002, 1.004, 1.004, 1.004, 1.003, 1)', 'cubic-bezier(.3, 1.5, .5, 1)'],
  /** Arrives and leans a little past */
  soft: ['linear(0, .047, .159, .301, .45, .59, .712, .813, .892, .95, .991, 1.017, 1.031, 1.037, 1.038, 1.035, 1.03, 1.025, 1.019, 1.014, 1.01, 1.006, 1.003, 1.001, 1)', 'cubic-bezier(.3, 1.15, .4, 1)'],
  /** Stops where it should */
  firm: ['linear(0, .07, .219, .386, .54, .669, .771, .846, .901, .938, .963, .98, .99, .996, .999, 1)', 'cubic-bezier(.2, .8, .2, 1)'],
} as const;

/** A spring the browser can run by itself, or the nearest plain curve where it knows no springs */
export function curve(name: keyof typeof CURVES): string {
  const [spring, plain] = CURVES[name];
  return typeof CSS !== 'undefined' && CSS.supports?.('transition-timing-function', 'linear(0, 1)') ? spring : plain;
}

export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Runs `step` from 0 to 1. Returns a way to stop it. Where things keep still it goes straight to the end */
export function tween(ms: number, ease: (t: number) => number, step: (f: number) => void, done?: () => void): () => void {
  if (calm()) {
    step(1);
    done?.();
    return () => {};
  }
  let raf = 0;
  let start = 0;
  const frame = (now: number) => {
    start ||= now;
    const f = Math.min(1, (now - start) / ms);
    step(ease(f));
    if (f < 1) raf = requestAnimationFrame(frame);
    else done?.();
  };
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}

export const easeOut = (t: number) => 1 - (1 - t) ** 3;
