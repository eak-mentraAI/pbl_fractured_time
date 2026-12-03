// Makes the PWA icons in public/icons from the compass HUD art (npm run icons).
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
// [file, size, share of the width the compass may use]
// Plain icons use 80%. The maskable icon is cropped to a circle (or other shape) by the device; its
// safe zone is the centre circle with 80% of the width, so the art is kept to 56% — a square that
// small fits inside that circle even at its corners (0.56 x 1.414 = 0.79).
const sizes = [
  ['icon-192.png', 192, 0.8],
  ['icon-512.png', 512, 0.8],
  ['icon-maskable-512.png', 512, 0.56],
  ['apple-touch-icon.png', 180, 0.8],
];
for (const [name, size, share] of sizes) {
  const inner = Math.round(size * share);
  const art = await sharp(src).resize(inner, inner, { fit: 'contain', background: { ...paper, alpha: 0 } }).toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: paper } })
    .composite([{ input: art, gravity: 'center' }])
    .flatten({ background: paper })
    .png()
    .toFile(join(out, name));
  console.log(`wrote public/icons/${name}`);
}
