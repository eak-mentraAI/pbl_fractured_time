// Makes the PWA icons in public/icons from the compass HUD art.
// Reads art/ui only (source art is read-only); writes public/icons.
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const src = join(root, 'art/ui/u12_hud_compass_strong.png');
const out = join(root, 'public/icons');
const paper = { r: 0xef, g: 0xe4, b: 0xcc, alpha: 1 };

await mkdir(out, { recursive: true });
const sizes = [
  ['icon-192.png', 192],
  ['icon-512.png', 512],
  ['apple-touch-icon.png', 180],
];
for (const [name, size] of sizes) {
  const inner = Math.round(size * 0.8); // safe zone for maskable icons
  const art = await sharp(src).resize(inner, inner, { fit: 'contain', background: { ...paper, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: paper } })
    .composite([{ input: art, gravity: 'center' }])
    .flatten({ background: paper })
    .png()
    .toFile(join(out, name));
  console.log(`wrote public/icons/${name}`);
}
