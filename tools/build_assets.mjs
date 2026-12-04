#!/usr/bin/env node
// Build the shipped images from the source art (TECH_SPEC section 12).
//
//   npm run assets                 convert art/ PNGs to public/assets/<id>.webp, then write the index
//   npm run assets -- --index-only only write src/content/generated/assets.ts (fast, for typecheck)
//
// Source art in art/ is only read, never changed. Outputs go to public/assets/ (git-ignored).
// Files whose output is newer than the source are skipped, so reruns are fast.
// Fails (exit 1) if the shipped images add up to more than the 45 MB budget.

import { readdir, readFile, stat, mkdir, writeFile, unlink } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ART = join(ROOT, 'art');
const OUT = join(ROOT, 'public', 'assets');
const INDEX = join(ROOT, 'src', 'content', 'generated', 'assets.ts');
const BUDGET_BYTES = 45 * 1024 * 1024;
const QUALITY = 82;
const ALPHA_QUALITY = 90;
const CONCURRENCY = 4;

const indexOnly = process.argv.includes('--index-only');

/**
 * Decide what to do with one source file.
 * Returns null to skip it, or { kind, fit } where fit is one of
 *   { width }   scale to this width (never larger than the source)
 *   { height }  scale to this height (never larger than the source)
 *   { box }     fit inside a box x box square (never larger than the source)
 * and alpha says whether to keep transparency.
 */
function plan(folder, name) {
  const id = name.replace(/\.png$/, '');
  switch (folder) {
    case 'scenes':
      return { kind: 'scene', fit: { width: 1536 }, alpha: false };
    case 'foreground':
      return { kind: 'fg', fit: { width: 1536 }, alpha: true };
    case 'props':
      return { kind: 'prop', fit: { box: 768 }, alpha: false };
    case 'cutouts':
      return { kind: 'cutout', fit: { height: 1200 }, alpha: true };
    case 'drawings':
      // The owner's own drawings, shown as sketches taped into the journal (D22).
      return { kind: 'drawing', fit: { width: 1200 }, alpha: false };
    case 'ui': {
      const n = Number(id.slice(1, 3));
      if (n >= 6 && n <= 13) return { kind: 'icon', fit: { box: 256 }, alpha: n === 12 || n === 13 };
      return { kind: 'ui', fit: { width: 1536 }, alpha: false };
    }
    case 'characters': {
      if (/_expressions_[a-z]+$/.test(id)) return { kind: 'portrait', fit: { box: 512 }, alpha: false };
      if (/_expressions$/.test(id)) return null; // 2x2 sheets are not shipped
      if (/_body$/.test(id)) return null; // shipped only as a reviewed cut-out from art/cutouts
      if (/_select$/.test(id)) return { kind: 'select', fit: { width: 1536 }, alpha: false };
      if (/_epilogue$/.test(id)) return { kind: 'epilogue', fit: { width: 1536 }, alpha: false };
      if (/^c1[2-5]_/.test(id)) return { kind: 'group', fit: { height: 1200 }, alpha: true };
      console.warn(`  ? art/characters/${name}: no rule for this picture, not shipped`);
      return null;
    }
    default:
      return null;
  }
}

/** Output size for a source of size w x h, never enlarging. */
function targetSize(w, h, fit) {
  let scale = 1;
  if (fit.width) scale = fit.width / w;
  else if (fit.height) scale = fit.height / h;
  else if (fit.box) scale = fit.box / Math.max(w, h);
  scale = Math.min(scale, 1);
  return { w: Math.round(w * scale), h: Math.round(h * scale) };
}

/** Cut-outs the game expects: one per art/characters/*_body.png (the cut-out itself lives in art/cutouts). */
async function expectedCutouts() {
  const dir = join(ART, 'characters');
  if (!existsSync(dir)) return [];
  return (await readdir(dir))
    .filter((n) => /_body\.png$/.test(n))
    .map((n) => basename(n, '.png'))
    .sort();
}

async function listJobs() {
  const jobs = [];
  for (const folder of ['scenes', 'foreground', 'characters', 'props', 'ui', 'cutouts', 'drawings']) {
    const dir = join(ART, folder);
    if (!existsSync(dir)) continue;
    const names = (await readdir(dir)).filter((n) => n.endsWith('.png')).sort();
    for (const name of names) {
      const p = plan(folder, name);
      if (!p) continue;
      const id = basename(name, '.png');
      jobs.push({ id, folder, src: join(dir, name), out: join(OUT, `${id}.webp`), ...p });
    }
  }
  const seen = new Map();
  for (const j of jobs) {
    if (seen.has(j.id)) throw new Error(`Two pictures share the ID ${j.id}: ${seen.get(j.id)} and ${j.folder}`);
    seen.set(j.id, j.folder);
  }
  return jobs;
}

async function isFresh(job) {
  if (!existsSync(job.out)) return false;
  const [s, o] = await Promise.all([stat(job.src), stat(job.out)]);
  return o.mtimeMs >= s.mtimeMs;
}

async function convert(job) {
  const meta = await sharp(job.src).metadata();
  const { w, h } = targetSize(meta.width, meta.height, job.fit);
  let img = sharp(job.src).resize(w, h, { kernel: 'lanczos3' });
  if (!job.alpha) img = img.removeAlpha();
  await img.webp({ quality: QUALITY, alphaQuality: ALPHA_QUALITY, effort: 5, smartSubsample: true }).toFile(job.out);
}

async function dimensions(job) {
  // Prefer the real output; fall back to working it out from the source.
  if (existsSync(job.out)) {
    const m = await sharp(job.out).metadata();
    return { w: m.width, h: m.height };
  }
  const m = await sharp(job.src).metadata();
  return targetSize(m.width, m.height, job.fit);
}

async function runPool(items, fn) {
  let next = 0;
  const workers = Array.from({ length: Math.min(CONCURRENCY, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}

function mb(bytes) {
  return (bytes / 1024 / 1024).toFixed(1);
}

async function writeIndex(jobs, pending) {
  const rows = [];
  for (const job of [...jobs].sort((a, b) => a.id.localeCompare(b.id))) {
    const { w, h } = await dimensions(job);
    rows.push(`  ${job.id}: { url: 'assets/${job.id}.webp', w: ${w}, h: ${h}, kind: '${job.kind}' },`);
  }
  const text = [
    '// Generated by tools/build_assets.mjs (npm run assets). Do not edit by hand.',
    '',
    'export type AssetKind =',
    "  | 'scene'",
    "  | 'fg'",
    "  | 'portrait'",
    "  | 'select'",
    "  | 'epilogue'",
    "  | 'prop'",
    "  | 'icon'",
    "  | 'ui'",
    "  | 'cutout'",
    "  | 'drawing'",
    "  | 'group';",
    '',
    '/** Pictures this build ships (public/assets). */',
    'export const ASSETS = {',
    ...rows,
    '} as const satisfies Record<string, { url: string; w: number; h: number; kind: AssetKind }>;',
    '',
    '/**',
    ' * Cut-outs the story uses that are not in art/cutouts yet (waiting for approval, WP-02).',
    ' * They are valid IDs for the content, but not shipped: the stage shows a portrait card instead.',
    ' */',
    `export const PENDING_CUTOUTS = [${pending.map((id) => `'${id}'`).join(', ')}] as const;`,
    '',
    '/** Every picture ID the content may name: shipped pictures plus cut-outs still waiting. */',
    'export type AssetId = keyof typeof ASSETS | (typeof PENDING_CUTOUTS)[number];',
    '',
  ].join('\n');
  await mkdir(dirname(INDEX), { recursive: true });
  // Leave the file alone when nothing changed, so watchers do not reload for nothing.
  if (existsSync(INDEX) && (await readFile(INDEX, 'utf8')) === text) return;
  await writeFile(INDEX, text);
}

/** Print a loud notice naming every cut-out that is missing, so a fresh clone does not ship them silently. */
function warnPending(pending, loud) {
  if (!pending.length) return;
  if (!loud) {
    console.warn(`note: ${pending.length} cut-out(s) missing from art/cutouts, shown as portrait cards: ${pending.join(', ')}`);
    return;
  }
  const bar = '!'.repeat(72);
  console.warn(`\n${bar}`);
  console.warn(`!! ${pending.length} CUT-OUT(S) MISSING from art/cutouts/ — NOT SHIPPED.`);
  console.warn('!! The game will show a portrait card instead of the full figure for:');
  for (const id of pending) console.warn(`!!   - ${id}  (expected art/cutouts/${id}.png)`);
  console.warn('!! Make them with tools/cut_bodies.py and have a person approve them (WP-02).');
  console.warn(`${bar}\n`);
}

async function main() {
  const jobs = await listJobs();
  const shippedCutouts = new Set(jobs.filter((j) => j.kind === 'cutout').map((j) => j.id));
  const pending = (await expectedCutouts()).filter((id) => !shippedCutouts.has(id));

  if (!indexOnly) {
    await mkdir(OUT, { recursive: true });
    const todo = [];
    for (const job of jobs) if (!(await isFresh(job))) todo.push(job);
    console.log(`${jobs.length} pictures to ship, ${todo.length} need converting`);
    let done = 0;
    await runPool(todo, async (job) => {
      await convert(job);
      done++;
      console.log(`  [${done}/${todo.length}] ${job.id}.webp`);
    });

    // Remove outputs whose source has gone, so the size total is honest.
    const wanted = new Set(jobs.map((j) => `${j.id}.webp`));
    for (const name of await readdir(OUT)) {
      if (name.endsWith('.webp') && !wanted.has(name)) {
        await unlink(join(OUT, name));
        console.log(`  removed old ${name}`);
      }
    }
  }

  await writeIndex(jobs, pending);
  console.log(`wrote ${INDEX.slice(ROOT.length + 1)} (${jobs.length} assets)`);
  warnPending(pending, !indexOnly);

  if (indexOnly) return;

  let total = 0;
  const byKind = {};
  for (const job of jobs) {
    const size = (await stat(job.out)).size;
    total += size;
    byKind[job.kind] = (byKind[job.kind] ?? 0) + size;
  }
  for (const [kind, size] of Object.entries(byKind)) console.log(`  ${kind.padEnd(9)} ${mb(size).padStart(6)} MB`);
  console.log(`total ${mb(total)} MB in ${jobs.length} files (budget ${mb(BUDGET_BYTES)} MB)`);
  if (total > BUDGET_BYTES) {
    console.error('Over the 45 MB image budget. Lower the quality or sizes before shipping.');
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
