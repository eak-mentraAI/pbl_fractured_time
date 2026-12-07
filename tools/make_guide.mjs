// Builds the companion guide from docs/guide/guide.html (owner's request, 7 Dec 2026):
//   public/guide/how_fractured_time_was_made.pdf  the PDF players can save
//   public/guide/page-N.webp                      one picture per page, shown in the game's guide viewer
// Pictures are read from art/ (never changed) and shrunk first, so the PDF stays small.
// Usage: npm run guide   (needs Playwright's Chromium: npx playwright install chromium)
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(ROOT, 'docs/guide/guide.html');
const OUT = join(ROOT, 'public/guide');
const PDF = 'how_fractured_time_was_made.pdf';

const work = mkdtempSync(join(tmpdir(), 'ft-guide-'));
let html = readFileSync(SRC, 'utf8');
// Shrink every art picture into the work folder (the paper texture stays as a light JPEG too).
const pics = [...new Set([...html.matchAll(/\.\.\/\.\.\/(art\/[^'")]+\.png)/g)].map((m) => m[1]))];
for (const [i, pic] of pics.entries()) {
  const name = `img${i}.jpg`;
  const width = pic.includes('u01_paper') ? 1100 : 1300;
  await sharp(join(ROOT, pic))
    .flatten({ background: '#f4ead2' })
    .resize({ width, withoutEnlargement: true })
    .jpeg({ quality: 78, mozjpeg: true })
    .toFile(join(work, name));
  html = html.split(`../../${pic}`).join(name);
}
// Screenshots of the game sit next to the source.
mkdirSync(join(work, 'shots'));
for (const f of readdirSync(join(ROOT, 'docs/guide/shots')))
  copyFileSync(join(ROOT, 'docs/guide/shots', f), join(work, 'shots', f));
html = html.split('../../node_modules/').join(pathToFileURL(join(ROOT, 'node_modules')).href + '/');
writeFileSync(join(work, 'guide.html'), html);

const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: 2 });
  await page.goto(pathToFileURL(join(work, 'guide.html')).href, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  const missing = await page.evaluate(() =>
    [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src),
  );
  if (missing.length) throw new Error(`pictures did not load: ${missing.join(', ')}`);

  // Nothing may run into the page number strip at the bottom of a page.
  const tooLong = await page.evaluate(() =>
    [...document.querySelectorAll('section.page')].flatMap((sec, k) => {
      const limit = sec.getBoundingClientRect().bottom - 0.45 * 96;
      const over = [...sec.querySelectorAll('*')].some(
        (el) => !el.closest('.cover .art') && el.getBoundingClientRect().bottom > limit + 1,
      );
      return over ? [k + 1] : [];
    }),
  );
  if (tooLong.length && !process.env.GUIDE_DRAFT)
    throw new Error(`text runs off the bottom of page(s) ${tooLong.join(', ')}`);
  if (tooLong.length) console.warn(`draft: text runs off the bottom of page(s) ${tooLong.join(', ')}`);
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  await page.pdf({ path: join(OUT, PDF), preferCSSPageSize: true, printBackground: true });

  await page.emulateMedia({ media: 'print' });
  const sections = page.locator('section.page');
  const n = await sections.count();
  for (let k = 0; k < n; k++) {
    const png = await sections.nth(k).screenshot();
    await sharp(png)
      .webp({ quality: 74 })
      .toFile(join(OUT, `page-${k + 1}.webp`));
  }
  // The game's viewer has the page count built in; catch a mismatch here.
  const ui = readFileSync(join(ROOT, 'src/presentation/ui/Guide.tsx'), 'utf8');
  const pages = Number(/GUIDE_PAGES = (\d+)/.exec(ui)?.[1]);
  if (pages !== n) throw new Error(`guide has ${n} pages but GUIDE_PAGES in Guide.tsx is ${pages}`);
  const kb = (f) => Math.round(readFileSync(join(OUT, f)).length / 1024);
  console.log(
    `✓ guide: ${n} pages, ${PDF} ${kb(PDF)} KB, pictures ${readdirSync(OUT)
      .filter((f) => f.endsWith('.webp'))
      .reduce((s, f) => s + kb(f), 0)} KB`,
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
