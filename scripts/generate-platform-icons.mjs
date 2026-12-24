import fs from 'node:fs';
import path from 'node:path';
import { renderIcon } from './icon-art.mjs';

// Windows .ico and Android launcher icons, both run in CI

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
    png: renderIcon(size, { rounded: true }),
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
    const squarePng = renderIcon(iconSize);
    const roundPng = renderIcon(iconSize, { rounded: true });
    // Launchers crop the foreground to its middle two thirds
    const fgPng = renderIcon(fgSize, { scale: 0.7 });
    fs.writeFileSync(path.join(targetDir, 'ic_launcher.png'), squarePng);
    fs.writeFileSync(path.join(targetDir, 'ic_launcher_round.png'), roundPng);
    fs.writeFileSync(path.join(targetDir, 'ic_launcher_foreground.png'), fgPng);
    console.log(`Updated Android ${dir} icons (${iconSize}px / fg ${fgSize}px)`);
  }
}
