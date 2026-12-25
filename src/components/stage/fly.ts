import { calm, curve } from '@/lib/motion';

export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface Block {
  color: string;
  /** Share of the energy, 0..1 */
  share: number;
}

/** A food as a small stack: one block for each kind of energy in it, three at most, big ones first */
export function blocksOf(m: Macros): Block[] {
  const parts = [
    { color: 'var(--protein)', v: m.protein * 4 },
    { color: 'var(--carb)', v: m.carbs * 4 },
    { color: 'var(--fat)', v: m.fat * 9 },
  ].filter((p) => p.v > 0);
  const total = parts.reduce((s, p) => s + p.v, 0);
  if (total <= 0) return [{ color: 'var(--ink-3)', share: 1 }];
  return parts.map((p) => ({ color: p.color, share: p.v / total })).filter((p) => p.share > 0.04).sort((a, b) => b.share - a.share);
}

/**
 * Throws the blocks of a food from where it was tapped into a point on screen. The way across is
 * even, the way down gathers speed, so each block falls the way a thing falls.
 */
export function throwBlocks(from: DOMRect, to: { x: number; y: number }, food: Macros, land: (share: number, index: number) => void, wait = 0) {
  const blocks = blocksOf(food);
  if (calm() || typeof document.body.animate !== 'function') {
    blocks.forEach((b, i) => land(b.share, i));
    return;
  }
  const layer = document.createElement('div');
  layer.setAttribute('aria-hidden', 'true');
  layer.className = 'fly-layer';
  document.body.append(layer);
  const start = { x: from.left + Math.min(from.width / 2, 40), y: from.top + from.height / 2 };
  let left = blocks.length;
  blocks.forEach((b, i) => {
    const size = 13 + 13 * Math.sqrt(b.share);
    const across = document.createElement('div');
    const fall = document.createElement('div');
    fall.className = 'fly-block';
    fall.style.cssText = `width:${size}px;height:${size}px;background:${b.color}`;
    across.append(fall);
    layer.append(across);
    const sx = start.x + (i - (blocks.length - 1) / 2) * 15;
    const delay = wait + i * 70;
    const duration = 560;
    across.animate(
      [{ transform: `translate(${sx}px, 0)` }, { transform: `translate(${to.x + (i - 1) * 8}px, 0)` }],
      { duration, delay, fill: 'both', easing: 'cubic-bezier(.35, .1, .6, .95)' },
    );
    const rise = Math.min(start.y, to.y) - 46;
    fall.animate(
      [
        { transform: `translate(-50%, -50%) translateY(${start.y}px) scale(.4) rotate(0deg)`, easing: 'cubic-bezier(.15, .75, .45, 1)' },
        { transform: `translate(-50%, -50%) translateY(${rise}px) scale(1.12) rotate(${90 + i * 50}deg)`, offset: 0.46, easing: 'cubic-bezier(.55, 0, .85, .45)' },
        { transform: `translate(-50%, -50%) translateY(${to.y}px) scale(.7) rotate(${210 + i * 70}deg)` },
      ],
      { duration, delay, fill: 'both' },
    ).finished.then(
      () => {
        across.remove();
        land(b.share, i);
        if (--left === 0) layer.remove();
      },
      () => layer.remove(),
    );
  });
}

/** One drop of water from the glass to its place on the ring */
export function throwDrop(from: DOMRect, to: { x: number; y: number }, land: () => void) {
  if (calm() || typeof document.body.animate !== 'function') return land();
  const drop = document.createElement('div');
  drop.setAttribute('aria-hidden', 'true');
  drop.className = 'fly-layer';
  const dot = document.createElement('div');
  dot.className = 'fly-drop';
  drop.append(dot);
  document.body.append(drop);
  const x = from.left + from.width / 2;
  const y = from.top + 6;
  const mid = { x: (x + to.x) / 2, y: Math.min(y, to.y) - 40 };
  dot
    .animate(
      [
        { transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(.3)`, easing: 'cubic-bezier(.2, .7, .5, 1)' },
        { transform: `translate(-50%, -50%) translate(${mid.x}px, ${mid.y}px) scale(1, 1.15)`, offset: 0.5, easing: 'cubic-bezier(.5, 0, .8, .5)' },
        { transform: `translate(-50%, -50%) translate(${to.x}px, ${to.y}px) scale(.8)` },
      ],
      { duration: 460, fill: 'both' },
    )
    .finished.then(
      () => { drop.remove(); land(); },
      () => drop.remove(),
    );
}

/** A quick swell, for a thing that was just given something */
export function swell(el: Element | null | undefined) {
  if (!el || calm()) return;
  el.animate?.([{ transform: 'scale(.86)' }, { transform: 'scale(1)' }], { duration: 520, easing: curve('bouncy') });
}
