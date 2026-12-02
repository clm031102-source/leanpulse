import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Pure-Node RGBA PNG + Windows ICO + Android Mipmap icon generator (zero external deps)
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
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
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
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function renderLeanPulsePng(size, roundedMask = false) {
  const rgba = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const ringR = size * 0.33;
  const ringHalfW = size * 0.044;
  const pulseHalfW = size * 0.028;
  const cornerR = size * 0.22;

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
      let maskAlpha = 1;
      if (roundedMask) {
        const qx = Math.abs(x + 0.5 - cx) - (size / 2 - cornerR);
        const qy = Math.abs(y + 0.5 - cy) - (size / 2 - cornerR);
        const sdf = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - cornerR;
        maskAlpha = clamp01(0.5 - sdf);
      }

      const gx = x / size;
      const gy = y / size;
      let r = lerp(9, 15, gy);
      let g = lerp(14, 24, (gx + gy) * 0.5);
      let b = lerp(22, 34, gx);

      const glowD = Math.hypot(gx - 0.25, gy - 0.22);
      const glowA = Math.max(0, 1 - glowD * 1.45) * 0.24;
      r = lerp(r, 16, glowA);
      g = lerp(g, 185, glowA);
      b = lerp(b, 129, glowA);

      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const ringAlpha = clamp01(ringHalfW + 1.0 - Math.abs(dist - ringR));
      if (ringAlpha > 0) {
        const cw = (Math.atan2(dy, dx) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI);
        const arcFrac = cw / (2 * Math.PI);
        let tr = 30;
        let tg = 41;
        let tb = 59;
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
      rgba[idx + 3] = Math.round(255 * maskAlpha);
    }
  }

  return encodePng(size, size, rgba);
}

/**
 * Pack PNG images (sizes <= 256) into a valid Windows multi-size .ico file
 */
function encodeIco(pngEntries) {
  const count = pngEntries.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type 1 = ICO
  header.writeUInt16LE(count, 4);

  const dirEntries = [];
  let offset = 6 + count * 16;

  for (const { size, png } of pngEntries) {
    const entry = Buffer.alloc(16);
    entry[0] = size >= 256 ? 0 : size;
    entry[1] = size >= 256 ? 0 : size;
    entry[2] = 0; // color palette
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bpp
    entry.writeUInt32LE(png.length, 8);
    entry.writeUInt32LE(offset, 12);
    dirEntries.push(entry);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...pngEntries.map((e) => e.png)]);
}

const args = new Set(process.argv.slice(2));

if (args.has('--ico') || args.size === 0) {
  const buildDir = path.resolve(process.cwd(), 'build');
  fs.mkdirSync(buildDir, { recursive: true });
  const icoEntries = [32, 48, 64, 128, 256].map((size) => ({
    size,
    png: renderLeanPulsePng(size, true),
  }));
  const ico = encodeIco(icoEntries);
  fs.writeFileSync(path.join(buildDir, 'icon.ico'), ico);
  console.log(`Generated build/icon.ico (${ico.length} bytes, 5 sizes up to 256x256)`);
}

if (args.has('--android')) {
  const resBase = path.resolve(process.cwd(), 'android/app/src/main/res');
  const mipmaps = [
    ['mipmap-mdpi', 48, 108],
    ['mipmap-hdpi', 72, 162],
    ['mipmap-xhdpi', 96, 216],
    ['mipmap-xxhdpi', 144, 324],
    ['mipmap-xxxhdpi', 192, 432],
  ];
  for (const [dir, iconSize, fgSize] of mipmaps) {
    const targetDir = path.join(resBase, dir);
    if (!fs.existsSync(targetDir)) continue;
    const squarePng = renderLeanPulsePng(iconSize, false);
    const roundPng = renderLeanPulsePng(iconSize, true);
    const fgPng = renderLeanPulsePng(fgSize, false);
    fs.writeFileSync(path.join(targetDir, 'ic_launcher.png'), squarePng);
    fs.writeFileSync(path.join(targetDir, 'ic_launcher_round.png'), roundPng);
    fs.writeFileSync(path.join(targetDir, 'ic_launcher_foreground.png'), fgPng);
    console.log(`Updated Android ${dir} icons (${iconSize}px / fg ${fgSize}px)`);
  }
}
