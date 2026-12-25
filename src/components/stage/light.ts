/**
 * The dial is a sundial: the light on the egg comes from where the sun is on the ring,
 * so the shadows turn and change length as the day goes by.
 */
export interface Light {
  /** Unit vector from the egg to the light; y points down as on screen */
  x: number;
  y: number;
  /** Length of a shadow, in stage units */
  reach: number;
  night: boolean;
  /** Colour of the light, 0..1 */
  tint: [number, number, number];
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function mixHex(a: string, b: string, t: number): [number, number, number] {
  const [x, y] = [rgb(a), rgb(b)];
  return [lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)];
}

const SKY: [hour: number, colour: string][] = [
  [0, '#c3cdfa'], [4.5, '#c8c9f5'], [6.2, '#ffcfae'], [8.5, '#fff0d8'], [12, '#ffffff'],
  [15.5, '#fff0d2'], [17.8, '#ffbe92'], [19.4, '#e9aecb'], [21, '#c6c6f4'], [24, '#c3cdfa'],
];

export function lightAt(minutes: number): Light {
  const m = ((minutes % 1440) + 1440) % 1440;
  const a = (m / 1440) * 2 * Math.PI;
  const x = -Math.sin(a);
  const y = Math.cos(a);
  const h = m / 60;
  const i = SKY.findIndex(([at]) => at > h);
  const [from, to] = [SKY[i - 1], SKY[i]];
  return {
    x,
    y,
    reach: 12 + 25 * (1 - Math.max(0, -y)),
    night: h < 5.75 || h >= 19,
    tint: mixHex(from[1], to[1], (h - from[0]) / (to[0] - from[0])),
  };
}
