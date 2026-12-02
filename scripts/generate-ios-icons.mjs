import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure-Node anti-aliased RGBA PNG icon generator for iPhone apple-touch-icon & PWA icons
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return Math.hypot(px - projX, py - projY);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function renderLeanPulseIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const ringR = size * 0.33;
  const ringHalfW = size * 0.044;
  const pulseHalfW = size * 0.028;

  // Normalized pulse polyline points (0..1)
  const pts = [
    [0.29, 0.53],
    [0.40, 0.53],
    [0.465, 0.37],
    [0.545, 0.63],
    [0.615, 0.47],
    [0.71, 0.47],
  ].map(([nx, ny]) => [nx * size, ny * size]);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // Deep obsidian gradient background (iOS clips icon corners automatically, so keep full bleed opaque!)
      const gx = x / size;
      const gy = y / size;
      let r = lerp(9, 15, gy);
      let g = lerp(14, 24, (gx + gy) * 0.5);
      let b = lerp(22, 34, gx);

      // Subtle emerald top-left ambient glow
      const glowD = Math.hypot(gx - 0.25, gy - 0.22);
      const glowA = Math.max(0, 1 - glowD * 1.45) * 0.24;
      r = lerp(r, 16, glowA);
      g = lerp(g, 185, glowA);
      b = lerp(b, 129, glowA);

      // Concentric ring track + gradient arc (~290 deg)
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const ringDist = Math.abs(dist - ringR);
      const ringAlpha = clamp01(ringHalfW + 1.0 - ringDist);

      if (ringAlpha > 0) {
        let angle = Math.atan2(dy, dx); // -PI..PI, 0 = right
        // Shift so top (-PI/2) is 0..2PI clockwise
        let cw = (angle + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
        const arcFrac = cw / (2 * Math.PI);

        // Track color
        let tr = 30;
        let tg = 41;
        let tb = 59;

        // Emerald -> Cyan -> Indigo active arc covering 0..0.78
        if (arcFrac <= 0.78) {
          const t = arcFrac / 0.78;
          if (t < 0.55) {
            const u = t / 0.55;
            tr = lerp(16, 6, u);
            tg = lerp(185, 182, u);
            tb = lerp(129, 212, u);
          } else {
            const u = (t - 0.55) / 0.45;
            tr = lerp(6, 99, u);
            tg = lerp(182, 102, u);
            tb = lerp(212, 241, u);
          }
        }
        r = lerp(r, tr, ringAlpha);
        g = lerp(g, tg, ringAlpha);
        b = lerp(b, tb, ringAlpha);
      }

      // Crisp white pulse ECG waveform
      let minSegD = 1e9;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(x, y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < minSegD) minSegD = d;
      }
      const pulseAlpha = clamp01(pulseHalfW + 0.9 - minSegD);
      if (pulseAlpha > 0) {
        r = lerp(r, 248, pulseAlpha);
        g = lerp(g, 250, pulseAlpha);
        b = lerp(b, 252, pulseAlpha);
      }

      const idx = (y * size + x) * 4;
      rgba[idx] = Math.round(r);
      rgba[idx + 1] = Math.round(g);
      rgba[idx + 2] = Math.round(b);
      rgba[idx + 3] = 255;
    }
  }

  return encodePng(size, size, rgba);
}

const outDir = path.resolve(process.cwd(), 'public');
fs.mkdirSync(outDir, { recursive: true });

for (const [name, size] of [
  ['apple-touch-icon.png', 180],
  ['icon-192.png', 192],
  ['icon-512.png', 512],
]) {
  const png = renderLeanPulseIcon(size);
  fs.writeFileSync(path.join(outDir, name), png);
  console.log(`Generated public/${name} (${size}x${size}, ${png.length} bytes)`);
}
