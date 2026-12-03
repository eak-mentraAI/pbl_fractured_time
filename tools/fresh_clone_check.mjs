#!/usr/bin/env node
// Proves a fresh copy of the project builds and checks (FIX-1, review 05-F3):
//
//   npm run check:fresh                     copy the working tree as git sees it (tracked + new files,
//                                           nothing git-ignored: no node_modules, no public/assets,
//                                           no src/content/generated, no art/cutouts) to a temp folder
//   npm run check:fresh -- --head           a real `git clone` of the committed HEAD instead
//   npm run check:fresh -- --with-assets    also run the full `npm run assets` (slow) and expect the
//                                           loud "cut-outs missing" warning
//   npm run check:fresh -- --keep           leave the temp folder for a look afterwards
//
// Then, in that copy:
//   1. `npm ci && npm run check` must exit 0
//   2. a planted validation error (a scene pointing at a node that does not exist) must make
//      `npm run build` fail, before anything is bundled
import { execSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = new Set(process.argv.slice(2));
const dir = mkdtempSync(join(process.env.FRESH_TMP ?? tmpdir(), 'ft-fresh-'));
const PLANT_FILE = 'src/content/chapters/02_gonzales.ts';
const PLANT_ID = 'PLANTED_MISSING_NODE';

function step(title, cmd, opts = {}) {
  console.log(`\n▶ ${title}\n  $ ${cmd}`);
  const t = Date.now();
  const r = spawnSync(cmd, { cwd: dir, shell: true, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, CI: '1' } });
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  console.log(`  exit ${r.status} in ${((Date.now() - t) / 1000).toFixed(0)} s`);
  if (opts.show) console.log(out.split('\n').filter(opts.show).map((l) => `  | ${l}`).join('\n'));
  return { status: r.status, out };
}

function fail(msg, out) {
  if (out) console.error(out.split('\n').slice(-60).join('\n'));
  console.error(`\n✗ ${msg}\n  (copy kept at ${dir})`);
  process.exit(1);
}

console.log(`fresh copy in ${dir}`);
if (args.has('--head')) {
  execSync(`git clone --quiet --no-local "${ROOT}" "${dir}"`, { stdio: 'inherit' });
} else {
  // Exactly what a clone plus the uncommitted work would contain: git's own list, ignored files left out.
  const list = execSync('git ls-files -z --cached --others --exclude-standard', { cwd: ROOT })
    .toString()
    .split('\0')
    .filter(Boolean);
  const present = list.filter((f) => spawnSync('test', ['-e', join(ROOT, f)]).status === 0);
  writeFileSync(join(dir, '.fresh-files'), present.join('\0'));
  execSync(`rsync -a --from0 --files-from="${join(dir, '.fresh-files')}" "${ROOT}/" "${dir}/"`, { stdio: 'inherit' });
  rmSync(join(dir, '.fresh-files'));
  console.log(`copied ${present.length} files`);
}

let r = step('install', 'npm ci --prefer-offline --no-audit --no-fund');
if (r.status !== 0) fail('npm ci failed', r.out);

r = step('check on the fresh copy', 'npm run check', { show: (l) => /^(✓|✗|!|note:)|Tests |Test Files|error/.test(l) });
if (r.status !== 0) fail('npm run check failed on a fresh copy', r.out);
console.log('✓ npm ci && npm run check exit 0 on a fresh copy');

if (args.has('--with-assets')) {
  r = step('full picture build', 'npm run assets', { show: (l) => /^!!|total|pictures to ship/.test(l) });
  if (r.status !== 0) fail('npm run assets failed', r.out);
  if (!/CUT-OUT\(S\) MISSING/.test(r.out)) fail('npm run assets did not warn about the missing cut-outs', r.out);
  console.log('✓ npm run assets names every missing cut-out');
}

// Plant a validation error that still typechecks: a scene whose next node does not exist.
const file = join(dir, PLANT_FILE);
const src = readFileSync(file, 'utf8');
const planted = src.replace(/next: '([A-Z0-9_]+)'/, `next: '${PLANT_ID}'`);
if (planted === src) fail(`could not plant a bad next node in ${PLANT_FILE}`);
writeFileSync(file, planted);
r = step('build with a planted validation error', 'npm run build', { show: (l) => l.includes(PLANT_ID) || /^✗/.test(l) });
writeFileSync(file, src);
if (r.status === 0) fail('npm run build passed with a planted validation error', r.out);
if (!r.out.includes(PLANT_ID)) fail('npm run build failed, but not because of the planted error', r.out);
if (/vite v\d|building client environment/.test(r.out)) fail('the bundler ran before validation stopped the build', r.out);
console.log('✓ npm run build fails on a planted validation error, before bundling');

if (!args.has('--keep')) rmSync(dir, { recursive: true, force: true });
console.log('\n✓ fresh copy checks passed');
