// Web and iPhone icons. Run after changing icon-art.mjs: node scripts/generate-ios-icons.mjs
import fs from 'node:fs';
import path from 'node:path';
import { iconSvg, renderIcon } from './icon-art.mjs';

const out = path.resolve(process.cwd(), 'public');
// iOS and Android clip the corners themselves, so these stay full bleed
for (const [file, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  const png = renderIcon(size);
  fs.writeFileSync(path.join(out, file), png);
  console.log(`Generated public/${file} (${png.length} bytes)`);
}
fs.writeFileSync(path.join(out, 'favicon.svg'), iconSvg());
console.log('Generated public/favicon.svg');
