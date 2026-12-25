import { R_YOLK } from './geometry';

/**
 * What the egg does when something lands in it. The surface of the yolk is a string of columns
 * that pull on each other; the edge of the white swings in the first six harmonics, the higher
 * ones faster, the way a drop does.
 */
const COLS = 48;
const HARMONICS = 6;

interface Mode { x: number; y: number; vx: number; vy: number }
interface Drop { x: number; y: number; vx: number; vy: number; r: number }

export class EggSim {
  readonly h = new Float32Array(COLS);
  private readonly v = new Float32Array(COLS);
  readonly modes: Mode[] = Array.from({ length: HARMONICS }, () => ({ x: 0, y: 0, vx: 0, vy: 0 }));
  level: number;
  tilt = 0;
  /** Where the surface comes to rest: level, or leaning with the dish */
  lean = 0;
  squash = 0;
  drops: Drop[] = [];
  private target: number;
  private levelV = 0;
  private tiltV = 0;
  private squashV = 0;
  private later: { wait: number; run: () => void }[] = [];

  constructor(level = 0) {
    this.level = level;
    this.target = level;
  }

  /** Y of the resting surface, measured down from the middle of the yolk */
  get surface(): number {
    return R_YOLK - 2 * R_YOLK * Math.min(1, Math.max(0, this.level));
  }

  /** Still moving enough to be seen */
  get busy(): boolean {
    if (this.drops.length > 0 || this.later.length > 0) return true;
    if (Math.abs(this.target - this.level) > 2e-4 || Math.abs(this.levelV) > 1e-3) return true;
    if (Math.abs(this.tilt - this.lean) > 6e-4 || Math.abs(this.tiltV) > 4e-3 || Math.abs(this.squash) > 4e-3 || Math.abs(this.squashV) > 0.03) return true;
    for (let i = 0; i < COLS; i++) if (Math.abs(this.h[i]) > 0.04 || Math.abs(this.v[i]) > 0.6) return true;
    return this.modes.some((m) => Math.abs(m.x) + Math.abs(m.y) > 0.03 || Math.abs(m.vx) + Math.abs(m.vy) > 0.5);
  }

  to(level: number) {
    this.target = level;
  }

  settle(level: number) {
    this.level = this.target = level;
    this.levelV = this.tilt = this.tiltV = this.squash = this.squashV = 0;
    this.h.fill(0);
    this.v.fill(0);
    this.drops = [];
    this.later = [];
    for (const m of this.modes) m.x = m.y = m.vx = m.vy = 0;
  }

  /** Something lands at x (-1..1). `from` is where it came from, seen from the middle */
  hit(x: number, power: number, from: [number, number] = [0, -1]) {
    this.push(x, power * 420, 2.6);
    this.push(x - 0.34, power * -150, 2.4);
    this.push(x + 0.34, power * -150, 2.4);
    this.nudge(from, power);
    this.squashV += power * 1.5;
    this.tiltV -= x * power * 1.5;
    const y = this.surface;
    for (const [side, f] of [[-1, 1], [1, 0.92], [-0.55, 0.62], [0.6, 0.7]]) {
      this.throwDrop({ x: x * 100 + side * 14, y: y - 2, vx: side * (70 + 60 * power) * f, vy: -(210 + 150 * power) * f, r: (3.4 + 4.2 * power) * (0.6 + 0.4 * f) });
    }
    // The hole closes and sends a drop straight back up
    this.later.push({
      wait: 0.15,
      run: () => {
        this.push(x, power * -620, 1.7);
        this.throwDrop({ x: x * 100, y: this.surface - 14, vx: 0, vy: -(250 + 170 * power), r: 4.6 + 5 * power });
      },
    });
  }

  /** The white gives way on the side that was touched */
  nudge(from: [number, number], power: number) {
    const a = Math.atan2(from[1], from[0]);
    for (let k = 2; k <= HARMONICS; k++) {
      this.modes[k - 1].vx += (power * 150 * Math.cos(k * a)) / k;
      this.modes[k - 1].vy += (power * 150 * Math.sin(k * a)) / k;
    }
  }

  /** The whole dish is tipped, so the liquid runs to one side */
  tip(speed: number) {
    this.tiltV += speed;
  }

  private push(x: number, speed: number, width: number) {
    const c = (x * 0.5 + 0.5) * (COLS - 1);
    for (let i = 0; i < COLS; i++) this.v[i] += speed * Math.exp(-(((i - c) / width) ** 2));
  }

  private throwDrop(d: Drop) {
    this.drops.push(d);
    if (this.drops.length > 10) this.drops.shift();
  }

  step(seconds: number) {
    const dt = Math.min(seconds, 1 / 30);
    this.later = this.later.filter((l) => {
      l.wait -= dt;
      if (l.wait > 0) return true;
      l.run();
      return false;
    });
    for (let s = 0; s < 3; s++) this.advance(dt / 3);
  }

  private advance(d: number) {
    const { h, v } = this;
    this.modes.forEach((m, i) => {
      const k = i + 1;
      const stiff = k === 1 ? 160 : 34 * k * (k * k - 1) ** 0.62;
      const drag = 4.2 + k * 1.1;
      m.vx += (-stiff * m.x - drag * m.vx) * d;
      m.vy += (-stiff * m.y - drag * m.vy) * d;
      m.x += m.vx * d;
      m.y += m.vy * d;
    });
    let sum = 0;
    for (let i = 0; i < COLS; i++) {
      const l = h[i > 0 ? i - 1 : 0];
      const r = h[i < COLS - 1 ? i + 1 : COLS - 1];
      v[i] = Math.max(-900, Math.min(900, v[i] + ((l + r - 2 * h[i]) * 3400 - h[i] * 40 - v[i] * 2.7) * d));
    }
    for (let i = 0; i < COLS; i++) {
      h[i] = Math.max(-70, Math.min(70, h[i] + v[i] * d));
      sum += h[i];
    }
    // What goes down in one place comes up in another
    for (let i = 0; i < COLS; i++) h[i] -= sum / COLS;
    this.levelV += ((this.target - this.level) * 46 - this.levelV * 9.5) * d;
    this.level += this.levelV * d;
    this.tiltV = Math.max(-6, Math.min(6, this.tiltV + ((this.lean - this.tilt) * 60 - this.tiltV * 3.2) * d));
    this.tilt += this.tiltV * d;
    this.squashV = Math.max(-12, Math.min(12, this.squashV + (-this.squash * 240 - this.squashV * 10) * d));
    this.squash += this.squashV * d;
    const y = this.surface;
    this.drops = this.drops.filter((p) => {
      p.vy += 1050 * d;
      p.x += p.vx * d;
      p.y += p.vy * d;
      if (p.vy < 0 || p.y < y + 6) return true;
      this.push(p.x / R_YOLK, 26, 2);
      return false;
    });
  }
}
