import zlib from 'node:zlib';

/**
 * The app icon is one day drawn the way the app draws it: a yolk filled to the day's
 * intake, one ray per meal at the hour it was eaten (noon on top). Pure Node, no packages,
 * so CI can render it anywhere.
 */
const GROUND = [31, 17, 32];
const YOLK = [255, 184, 31];
const PALE = [255, 226, 160];
const RAY = [247, 239, 242];

// Fractions of the icon size, measured from the centre
export const ART = {
  cy: 0.065,
  r: 0.215,
  level: 0.055, // yolk surface, above the centre
  wave: 0.014,
  rayStart: 0.298,
  rayHalf: 0.034,
  meals: [
    { hour: 7.6, len: 0.085 },
    { hour: 12.1, len: 0.1 },
    { hour: 15.9, len: 0.03 },
    { hour: 18.7, len: 0.1 },
  ],
};

const angleOf = (hour) => ((hour - 12) / 24) * 2 * Math.PI - Math.PI / 2;

function rays() {
  return ART.meals.map((m) => {
    const a = angleOf(m.hour);
    return [
      Math.cos(a) * ART.rayStart,
      Math.sin(a) * ART.rayStart,
      Math.cos(a) * (ART.rayStart + m.len),
      Math.sin(a) * (ART.rayStart + m.len),
    ];
  });
}

function segmentDistance(px, py, [x1, y1, x2, y2]) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}

const RAYS = rays();

function colorAt(x, y) {
  const v = y - ART.cy;
  if (Math.hypot(x, v) <= ART.r) {
    const surface = -ART.level + Math.sin(x * 16) * ART.wave;
    return v > surface ? YOLK : PALE;
  }
  return RAYS.some((s) => segmentDistance(x, v, s) <= ART.rayHalf) ? RAY : GROUND;
}

/** @param {{ rounded?: boolean, scale?: number }} options scale < 1 leaves room for launcher masks */
export function renderIcon(size, { rounded = false, scale = 1 } = {}) {
  const rgba = Buffer.alloc(size * size * 4);
  const S = size >= 256 ? 3 : 5;
  const corner = 0.22;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0];
      let inside = 0;
      for (let j = 0; j < S; j++) {
        for (let i = 0; i < S; i++) {
          const nx = (x + (i + 0.5) / S) / size - 0.5;
          const ny = (y + (j + 0.5) / S) / size - 0.5;
          if (rounded) {
            const qx = Math.max(0, Math.abs(nx) - (0.5 - corner));
            const qy = Math.max(0, Math.abs(ny) - (0.5 - corner));
            if (Math.hypot(qx, qy) > corner) continue;
          }
          const c = colorAt(nx / scale, ny / scale);
          inside++;
          for (let k = 0; k < 3; k++) sum[k] += c[k];
        }
      }
      const o = (y * size + x) * 4;
      for (let k = 0; k < 3; k++) rgba[o + k] = inside ? Math.round(sum[k] / inside) : 0;
      rgba[o + 3] = Math.round((255 * inside) / (S * S));
    }
  }
  return encodePng(size, size, rgba);
}

/** The same drawing as SVG, for the browser tab */
export function iconSvg() {
  const u = (n) => (n * 64).toFixed(2).replace(/\.?0+$/, '');
  const hex = (c) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  const cy = 0.5 + ART.cy;
  const surface = [];
  for (let i = 0; i <= 12; i++) {
    const x = -ART.r + (2 * ART.r * i) / 12;
    surface.push(`${u(0.5 + x)} ${u(cy - ART.level + Math.sin(x * 16) * ART.wave)}`);
  }
  const lines = RAYS.map(([x1, y1, x2, y2]) => `M${u(0.5 + x1)} ${u(cy + y1)}L${u(0.5 + x2)} ${u(cy + y2)}`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="${hex(GROUND)}" />
  <clipPath id="y"><circle cx="32" cy="${u(cy)}" r="${u(ART.r)}" /></clipPath>
  <g clip-path="url(#y)">
    <rect width="64" height="64" fill="${hex(PALE)}" />
    <path d="M${surface.join('L')}V64H0Z" fill="${hex(YOLK)}" />
  </g>
  <path d="${lines}" stroke="${hex(RAY)}" stroke-width="${u(ART.rayHalf * 2)}" stroke-linecap="round" />
</svg>
`;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const head = Buffer.alloc(4);
  head.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([head, body, crc]);
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bits per channel
  ihdr[9] = 6; // RGBA
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
