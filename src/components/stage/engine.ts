import { buzz } from '@/lib/buzz';
import { toHhMm } from '@/lib/clock';
import { calm, easeInOut } from '@/lib/motion';
import type { DayDialModel } from '@/lib/dayClock';
import { centerAfter, centerOf, type Center } from './center';
import { crossed, dayAt } from './dayAt';
import { EggPainter, type EggLook } from './eggGl';
import { EggSim } from './eggSim';
import { C, minuteToAngle, R_YOLK } from './geometry';
import { lightAt, mixHex } from './light';

export interface StageDay {
  date: string;
  when: 'past' | 'today' | 'ahead';
  model: DayDialModel;
  /** The last minute there is something to see: now, or midnight on a day that is over */
  end: number;
  kcal: number;
  protein: number;
  targetKcal: number;
  targetProtein: number;
  ghost: { kcal: number; protein: number } | null;
  /** Something else to say in the yolk than what is left to eat. A figure of null is one nobody knows yet */
  say?: { zh: string; en: string; kcal: number | null };
  dark: boolean;
  en: boolean;
}

export interface StageParts {
  canvas: HTMLCanvasElement | null;
  svg: SVGSVGElement;
}

const LOOK = {
  dark: {
    cWhite: '#fbf3ec', cWhiteShade: '#dfc8d0', cPale: '#ffe3a3', cPaleShade: '#f5c878', cYolk: '#ffb81f', cYolkShade: '#f2951c', cYolkTop: '#ffd063',
    cOver: '#f0842b', cOverShade: '#d96716', cProtein: '#f0664c', cTrack: '#ebdedb', cShadow: '#0f060f', cGlint: '#fffaf0',
  },
  light: {
    cWhite: '#ffffff', cWhiteShade: '#d3dcc6', cPale: '#ffe6ae', cPaleShade: '#f7cd80', cYolk: '#ffb81f', cYolkShade: '#f2951c', cYolkTop: '#ffd063',
    cOver: '#ee7f2a', cOverShade: '#d45f12', cProtein: '#e8603f', cTrack: '#e6eadb', cShadow: '#c6d0b1', cGlint: '#fffdf6',
  },
} as const;

/** How much each colour takes on the colour of the light */
const TINT: Record<string, number> = { cWhite: 0.3, cWhiteShade: 0.3, cTrack: 0.3, cGlint: 0.6, cPale: 0.15, cPaleShade: 0.15 };

const ease = (from: number, to: number, rate: number, dt: number, near: number) => {
  const next = to + (from - to) * Math.exp(-rate * dt);
  return Math.abs(next - to) < near ? to : next;
};

/**
 * Runs the stage: one clock, one liquid, one light. React draws what is on the dial and hands
 * over the numbers; everything that moves between two renders happens here, and stops when
 * there is nothing left to move.
 */
export class StageEngine {
  readonly sim = new EggSim();
  /** The minute of the day that is being shown */
  minute = 0;
  private day: StageDay | null = null;
  private painter: EggPainter | null = null;
  private play: { from: number; to: number; ms: number; at: number; fills: boolean } | null = null;
  private held: number | null = null;
  private landed = { kcal: 0, protein: 0 };
  /** Food on its way through the air: on record already, not yet in the egg */
  private flying = { kcal: 0, protein: 0 };
  private figure = 0;
  private protein = 0;
  private over = 0;
  private queue: { wait: number; run: () => void }[] = [];
  private raf = 0;
  private last = 0;
  private aliveFor = 0;
  private clock = 0;
  private visible = true;
  private readonly still = calm();

  constructor(private readonly parts: StageParts) {
    this.use(parts.canvas);
  }

  /** The canvas to draw the egg on, or none, which leaves it to the plain picture. Says whether it can be used */
  use(canvas: HTMLCanvasElement | null): boolean {
    this.parts.canvas = canvas;
    this.painter = null;
    if (canvas && typeof WebGL2RenderingContext !== 'undefined') {
      try {
        this.painter = new EggPainter(canvas);
      } catch {
        // This one cannot, the picture will do
      }
    }
    return this.living;
  }

  get living(): boolean {
    return this.painter !== null;
  }

  update(day: StageDay, intro: boolean) {
    const before = this.day;
    this.day = day;
    if (!before || before.date !== day.date) {
      this.held = null;
      this.flying = { kcal: 0, protein: 0 };
      this.queue = [];
      if (this.still || (!before && !intro) || day.when === 'ahead') {
        this.play = null;
        this.minute = day.end;
        this.fill();
        if (!before || this.still) this.settle();
      } else {
        // Every day starts with an empty yolk
        if (!before) this.settle();
        this.begin(before && !intro ? 900 : 1500);
      }
    } else if (!this.play && this.held === null) {
      this.minute = day.end;
      // Taken back before it landed
      if (day.kcal < before.kcal) this.flying = { kcal: 0, protein: 0 };
      const was = this.landed.kcal;
      this.fill();
      const change = this.landed.kcal - was;
      if (this.still) this.settle();
      else if (change > 0 && this.flying.kcal === 0) this.sim.hit(0.1, Math.min(1, 0.3 + change / 700));
      else if (change < 0) this.sim.nudge([0, 1], 0.6);
    }
    this.marks();
    if (this.still) this.step(1);
    // A minute that has gone by moves the sun, it is no reason to stir the egg
    const same = before?.date === day.date && before.kcal === day.kcal && before.protein === day.protein && before.ghost === day.ghost && before.say === day.say && before.dark === day.dark;
    this.wake(same ? 0 : undefined);
  }

  /** The day once more, from its first hours to now */
  replay() {
    if (!this.day || this.still || this.day.when === 'ahead') return;
    this.held = null;
    this.begin(1700);
    this.marks();
    this.wake();
  }

  private begin(ms: number) {
    const day = this.day!;
    // A little before anything happened, so the sun is moving from the first moment
    const first = Math.min(day.end, ...day.model.meals.map((m) => m.minutes), ...day.model.water.map((w) => w.minutes));
    const from = Math.max(0, Math.min(first - 150, day.end - 420));
    this.minute = from - 1;
    this.landed = { kcal: 0, protein: 0 };
    this.sim.to(0);
    this.play = { from, to: day.end, ms, at: 0, fills: true };
  }

  /** The sun is held at a minute of the day; null lets it run back to where it belongs */
  hold(minute: number | null) {
    const day = this.day;
    if (!day) return;
    if (minute === null) {
      if (this.held === null) return;
      this.held = null;
      if (this.still) {
        this.minute = day.end;
        this.fill();
        this.settle();
      } else this.play = { from: this.minute, to: day.end, ms: 420, at: 0, fills: false };
    } else {
      this.play = null;
      const next = Math.max(0, Math.min(day.end, minute));
      const forward = crossed(day.model, this.held ?? next, next, day.end);
      this.held = next;
      this.minute = next;
      this.fill();
      if (this.still) this.settle();
      else for (const e of forward) if (e.kind === 'meal') this.land(e.at, e.kcal);
    }
    this.marks();
    if (this.still) this.step(1);
    this.wake();
  }

  /** Food leaves the hand: it counts from now on, but the yolk waits for it */
  launch(kcal: number, protein: number) {
    this.flying.kcal += kcal;
    this.flying.protein += protein;
  }

  arrive(kcal: number, protein: number, x = 0) {
    this.flying.kcal = Math.max(0, this.flying.kcal - kcal);
    this.flying.protein = Math.max(0, this.flying.protein - protein);
    if (!this.play && this.held === null) this.fill();
    if (this.still) {
      this.settle();
      this.step(1);
    } else this.sim.hit(x, Math.min(1, 0.32 + kcal / 420), [x, -1]);
    this.wake();
  }

  poke(x: number, y: number, power: number) {
    if (this.still) return;
    this.sim.hit(Math.max(-0.8, Math.min(0.8, x)), power, [x, y]);
    this.wake();
  }

  sway(speed: number) {
    if (this.still) return;
    this.sim.tip(speed);
    this.wake();
  }

  /** Someone is here: keep the liquid breathing for a while */
  wake(seconds = 9) {
    this.aliveFor = this.still ? 0 : Math.max(this.aliveFor, seconds);
    if (this.raf || typeof requestAnimationFrame === 'undefined') return;
    this.last = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  show(visible: boolean) {
    this.visible = visible;
    if (visible) this.wake();
  }

  resize() {
    this.wake(0);
  }

  stop() {
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    this.painter?.dispose();
    this.painter = null;
  }

  // ---------------------------------------------------------------- one frame

  private readonly frame = (now: number) => {
    this.raf = 0;
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : 1 / 60;
    this.last = now;
    if (this.step(dt)) this.raf = requestAnimationFrame(this.frame);
  };

  /** Moves everything on by `dt` seconds and draws it. False once there is nothing left to move */
  step(dt: number): boolean {
    const day = this.day;
    if (!day) return false;
    this.clock += dt;
    this.queue = this.queue.filter((q) => {
      q.wait -= dt;
      if (q.wait > 0) return true;
      q.run();
      return false;
    });
    if (this.play) {
      const p = this.play;
      p.at += dt * 1000;
      const f = Math.min(1, p.at / p.ms);
      const before = this.minute;
      this.minute = f >= 1 ? day.end : p.from + (p.to - p.from) * easeInOut(f);
      if (p.fills) {
        for (const e of crossed(day.model, before, this.minute, day.end)) {
          if (e.kind !== 'meal') continue;
          const meal = day.model.meals.find((m) => m.key === e.key)!;
          this.queue.push({
            wait: 0.17,
            run: () => {
              this.landed.kcal += meal.calories;
              this.landed.protein += meal.protein;
              this.sim.to(this.landed.kcal / Math.max(1, day.targetKcal));
              this.land(e.at, e.kcal);
            },
          });
        }
      } else this.fill();
      if (f >= 1) {
        this.play = null;
        // What is on record is what stands, whatever was still in the air
        this.queue.push({ wait: 0.2, run: () => this.play === null && this.held === null && this.fill() });
      }
      this.marks();
    }
    this.aliveFor = Math.max(0, this.aliveFor - dt);
    this.sim.lean = this.still ? 0 : Math.sin(this.clock * 1.7) * 0.03 * Math.min(1, this.aliveFor / 3);
    if (!this.still) this.sim.step(dt);

    // What is still in the air is as good as eaten: say so at once, the liquid follows
    const ghost = this.ghost(day);
    const center = day.say
      ? { ...day.say, kcal: day.say.kcal ?? 0 }
      : ghost
      ? centerAfter(day.when, this.landed.kcal + ghost.kcal, day.targetKcal)
      : centerOf(this.minute < day.end && day.when === 'past' ? 'today' : day.when, day.model.meals.length, this.landed.kcal, day.targetKcal);
    const fast = this.still ? 1e3 : 1;
    this.figure = ease(this.figure, center.kcal, 9 * fast, dt, 0.5);
    const proteinTo = this.landed.protein / Math.max(1, day.targetProtein);
    const was = this.protein;
    this.protein = ease(this.protein, proteinTo, 6 * fast, dt, 1e-3);
    if (was < 0.995 && this.protein >= 0.995 && !this.still && !this.play && this.held === null) this.closeRing();
    const overTo = this.landed.kcal > day.targetKcal + 0.5 ? 1 : 0;
    this.over = ease(this.over, overTo, 5 * fast, dt, 0.01);
    if (this.visible) this.paint(center);
    return (
      this.play !== null || this.queue.length > 0 || this.sim.busy || this.aliveFor > 0 ||
      this.figure !== center.kcal || this.protein !== proteinTo || this.over !== overTo
    );
  }

  /** Enough protein: a gleam runs once around the ring */
  private closeRing() {
    this.parts.svg.querySelector('[data-gleam]')?.animate?.(
      [{ strokeDashoffset: 0, opacity: 0 }, { opacity: 0.95, offset: 0.15 }, { opacity: 0.95, offset: 0.8 }, { strokeDashoffset: -100, opacity: 0 }],
      { duration: 1100, easing: 'cubic-bezier(.45, 0, .3, 1)' },
    );
    buzz([10, 50, 16]);
  }

  private ghost(day: StageDay) {
    return day.ghost ?? (this.flying.kcal > 0.5 && !this.play && this.held === null ? this.flying : null);
  }

  private land(at: number, kcal: number) {
    const a = (at / 1440) * 2 * Math.PI;
    this.sim.hit(-Math.sin(a) * 0.55, Math.min(1, 0.3 + kcal / 800), [-Math.sin(a), Math.cos(a)]);
  }

  /** Puts into the yolk what had been eaten by the minute on show */
  private fill() {
    const day = this.day!;
    const at = this.minute < day.end ? dayAt(day.model, this.minute, day.end) : { kcal: day.kcal, protein: day.protein };
    this.landed = {
      kcal: Math.max(0, at.kcal - (this.minute < day.end ? 0 : this.flying.kcal)),
      protein: Math.max(0, at.protein - (this.minute < day.end ? 0 : this.flying.protein)),
    };
    this.sim.to(this.landed.kcal / Math.max(1, day.targetKcal));
  }

  private settle() {
    const day = this.day!;
    this.sim.settle(this.landed.kcal / Math.max(1, day.targetKcal));
    this.figure = day.say ? (day.say.kcal ?? 0) : centerOf(day.when, day.model.meals.length, this.landed.kcal, day.targetKcal).kcal;
    this.protein = this.landed.protein / Math.max(1, day.targetProtein);
    this.over = this.landed.kcal > day.targetKcal + 0.5 ? 1 : 0;
  }

  // ---------------------------------------------------------------- drawing

  /** Records come out as the sun gets to them */
  private marks() {
    const { svg } = this.parts;
    const day = this.day!;
    for (const el of svg.querySelectorAll<SVGElement>('[data-at]')) {
      el.toggleAttribute('data-in', Math.min(Number(el.dataset.at), day.end) <= this.minute);
    }
    svg.toggleAttribute('data-playing', this.play?.fills ?? false);
    for (const el of svg.querySelectorAll<SVGElement>('[data-from]')) {
      const from = Number(el.dataset.from);
      const long = Math.max(0, Math.min(Number(el.dataset.to), this.minute) - from);
      el.setAttribute('stroke-dasharray', `0 ${from} ${long} 1440`);
      el.style.visibility = long > 1 ? '' : 'hidden';
    }
    svg.querySelector('[data-sun]')?.setAttribute('transform', `rotate(${minuteToAngle(Math.max(0, this.minute))} ${C} ${C})`);
    const night = lightAt(this.minute).night;
    svg.querySelector('[data-sun]')?.toggleAttribute('data-night', night);
  }

  private paint(center: Center) {
    const { svg, canvas } = this.parts;
    const day = this.day!;
    const figure = day.say?.kcal === null ? '?' : Math.round(this.figure).toLocaleString('en-US');
    const num = svg.querySelector('[data-figure]');
    if (num && num.textContent !== figure) {
      num.textContent = figure;
      num.setAttribute('font-size', figure.length > 3 ? '62' : '72');
    }
    const label = svg.querySelector('[data-label]');
    const word = day.en ? center.en : center.zh;
    // While time runs, say which moment this is
    const moving = this.held !== null || (this.play?.fills ?? false);
    const text = moving ? `${toHhMm(Math.min(1439, Math.max(0, Math.round(this.minute))))} ${word}` : word;
    if (label && label.textContent !== text) label.textContent = text;
    const light = lightAt(day.when === 'ahead' ? 720 : Math.max(0, this.minute));
    if (this.painter && canvas && !this.painter.lost) {
      const width = Math.round(canvas.clientWidth * Math.min(2, window.devicePixelRatio || 1));
      if (width === 0) return;
      // A new canvas is 300 by 150, so its width alone says nothing
      if (canvas.width !== width || canvas.height !== width) canvas.width = canvas.height = width;
      const set = day.dark ? LOOK.dark : LOOK.light;
      const colors = {} as EggLook['colors'];
      for (const [name, hex] of Object.entries(set)) {
        const c = mixHex(hex, hex, 0);
        const k = TINT[name] ?? 0;
        colors[name as keyof EggLook['colors']] = c.map((v, i) => v * (1 - k + k * light.tint[i])) as [number, number, number];
      }
      const total = Math.max(1, day.targetKcal);
      const ghost = this.ghost(day);
      this.painter.draw(this.sim, {
        light: [light.x, light.y, light.reach],
        protein: this.protein,
        ghost: ghost ? (this.landed.kcal + ghost.kcal) / total : null,
        ghostProtein: ghost ? (this.landed.protein + ghost.protein) / Math.max(1, day.targetProtein) : 0,
        over: this.over,
        shadow: light.night ? 0.8 : 1,
        colors,
      });
    } else {
      const level = svg.querySelector<SVGElement>('[data-level]');
      level?.setAttribute('transform', `translate(0 ${this.sim.level >= 0.999 ? C - R_YOLK - 12 : C + this.sim.surface})`);
      level?.setAttribute('fill', this.over > 0.5 ? 'var(--brine)' : 'var(--yolk)');
      svg.querySelector('[data-protein]')?.setAttribute('stroke-dasharray', `${Math.min(100, this.protein * 100).toFixed(2)} 100`);
    }
  }
}
