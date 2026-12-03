#!/usr/bin/env node
// Checks the production build in dist/ (runs at the end of `npm run build`).
//
//   node tools/check_build.mjs                 check dist/ as it is
//   node tools/check_build.mjs --revision-test also prove a changed picture gets a new revision:
//                                              rebuild with one byte added to one picture, compare,
//                                              then put the picture back and rebuild
//
// Fails (exit 1) when:
//   - a precached file whose name has no content hash has `revision: null` (an installed iPad would
//     never fetch a changed copy: review 05-F1)
//   - a precached URL is missing from dist/, or the precache is over the 45 MB budget
//   - a .woff (not .woff2) font is precached
//   - a dev-only test page made it into the build (FIX-9)
//   - dist/index.html does not carry exactly the CSP from src/offline/csp.ts
import { execSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const BUDGET_BYTES = 45 * 1024 * 1024;
/** Vite's content-hashed output names: `assets/name-AbCd1234.ext`. Keep in step with vite.config.ts. */
const HASHED = /^assets\/[^/]+-[A-Za-z0-9_-]{8}\.(?:js|css|woff2)$/;
/** Every dev-only test page carries this marker (dev/*.html, src/dev/*). */
const DEV_MARKER = 'ft-dev-test-page';

/** Reads the precache list workbox injected into dist/sw.js. */
export function readPrecache(dist = DIST) {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8');
  const entries = [];
  for (const m of sw.matchAll(/\{"revision":(null|"[0-9a-f]+"),"url":"([^"]+)"\}/g)) {
    entries.push({ url: m[2], revision: m[1] === 'null' ? null : m[1].slice(1, -1) });
  }
  if (!entries.length) throw new Error('could not find the precache list in dist/sw.js');
  return entries;
}

function walk(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function check() {
  const problems = [];
  if (!existsSync(join(DIST, 'sw.js'))) {
    console.error('✗ dist/sw.js not found: run `npm run build` first.');
    process.exit(1);
  }
  const entries = readPrecache();

  // 1. Revisions.
  const unhashedNull = entries.filter((e) => e.revision === null && !HASHED.test(e.url));
  for (const e of unhashedNull) problems.push(`${e.url} has no content hash in its name but revision: null`);
  const hashed = entries.filter((e) => HASHED.test(e.url)).length;

  // 2. Every precached file exists; total size against the budget.
  let total = 0;
  for (const e of entries) {
    const p = join(DIST, e.url);
    if (!existsSync(p)) problems.push(`${e.url} is precached but missing from dist/`);
    else total += statSync(p).size;
  }
  if (total > BUDGET_BYTES) problems.push(`precache is ${(total / 1048576).toFixed(1)} MB, over the 45 MB budget`);

  // 3. Fonts: woff2 only.
  for (const e of entries) if (/\.woff$/.test(e.url)) problems.push(`${e.url}: only woff2 fonts are precached`);

  // 4. No dev-only test page in the shipped build.
  if (existsSync(join(DIST, 'dev'))) problems.push('dist/dev/ exists: dev test pages must not be built');
  for (const f of walk(DIST)) {
    if (!/\.(html|js|css|webmanifest)$/.test(f)) continue;
    if (readFileSync(f, 'utf8').includes(DEV_MARKER)) problems.push(`${f.slice(ROOT.length + 1)} contains a dev test page (${DEV_MARKER})`);
  }
  for (const e of entries) if (/(^|\/)dev\//.test(e.url)) problems.push(`${e.url}: dev file is precached`);

  // 5. One CSP source.
  const csp = /export const CSP\s*=\s*\n?\s*"([^"]+)"/.exec(readFileSync(join(ROOT, 'src/offline/csp.ts'), 'utf8'))?.[1];
  const html = readFileSync(join(DIST, 'index.html'), 'utf8');
  const metas = [...html.matchAll(/http-equiv="Content-Security-Policy"\s+content="([^"]*)"/g)].map((m) => m[1]);
  if (!csp || metas.length !== 1 || metas[0] !== csp) problems.push('dist/index.html CSP differs from src/offline/csp.ts');

  console.log(
    `precache: ${entries.length} files, ${(total / 1048576).toFixed(2)} MB of ${BUDGET_BYTES / 1048576} MB; ` +
      `${hashed} hashed by name, ${entries.length - hashed} with a content revision`,
  );
  if (problems.length) {
    console.error(`✗ build check failed (${problems.length}):`);
    for (const p of problems) console.error(`  - ${p}`);
    process.exit(1);
  }
  console.log('✓ build check: every un-hashed file has a revision, woff2 only, no dev pages, CSP matches');
  return entries;
}

function revisionTest() {
  const before = check();
  const pic = before.find((e) => /^assets\/[^/]+\.webp$/.test(e.url));
  if (!pic) throw new Error('no picture in the precache to test with');
  const src = join(ROOT, 'public', pic.url);
  const original = readFileSync(src);
  const build = () => execSync('npx vite build', { cwd: ROOT, stdio: 'ignore' });
  let after;
  try {
    writeFileSync(src, Buffer.concat([original, Buffer.from([0])]));
    build();
    after = readPrecache().find((e) => e.url === pic.url);
  } finally {
    writeFileSync(src, original);
    build();
  }
  const restored = readPrecache().find((e) => e.url === pic.url);
  console.log(`${pic.url}: revision ${pic.revision} → ${after?.revision} after a one-byte change → ${restored?.revision} restored`);
  if (!after?.revision || after.revision === pic.revision || restored?.revision !== pic.revision) {
    console.error('✗ a changed picture did not get a new precache revision');
    process.exit(1);
  }
  console.log('✓ changing one byte of one picture changes its precache revision');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--revision-test')) revisionTest();
  else check();
}
