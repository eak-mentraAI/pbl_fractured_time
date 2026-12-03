// npm run validate — narrative validation over the real content (GAME_STATE §11, TECH_SPEC §15).
// Prints every check (1–16, T1–T5) as pass or fail by number; check 17 is a manual device checklist.
// --partial: only static checks (for use while chapters are still being transcribed).
// --exact:   also run the exact-state walk (whole run state in the key, no liveness) for one girl's demo,
//            and fail if its verdicts differ from the normal walk's. Slow; meant for CI.
import { existsSync, readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join } from 'node:path';
import { Worker } from 'node:worker_threads';
import { ASSETS, PENDING_CUTOUTS } from '../src/content/generated/assets';
import { pack } from '../src/content/index';
import { checkArchiveWording, checkGraphFile, checkStructure, type Issue } from '../src/core/structure';
import { checkReadability, checkSafetyLines } from '../src/core/readability';
import {
  CHECK_ORDER,
  CHECK_TITLES,
  CONFIGS,
  mergeWalks,
  newChecks,
  runNarrativeChecks,
  walkFromJson,
  focusJobs,
  type CheckResult,
  type WalkConfig,
  type WalkResult,
} from '../src/core/walker';
import type { WalkJob } from './walk_worker';

const ROOT = join(import.meta.dirname, '..');

/**
 * Picture IDs the content may use: what the build actually ships (the generated index, rebuilt from
 * art/ before every validate), plus cut-outs still waiting for approval, which show as portrait cards.
 * A source picture that is never shipped (for example art/characters/*_body.png) is not accepted.
 */
export function shippedAssetIds(): Set<string> {
  return new Set<string>([...Object.keys(ASSETS), ...PENDING_CUTOUTS]);
}

/**
 * Findings that need someone outside this check to act. Each is matched word for word against a failure
 * (so a changed text or a fixed bug is judged normally again) and shown as "waiting" instead of failing
 * the build. Keep this list short, and say who acts.
 */
const WAITING: { check: string; match: string; why: string; accepted?: boolean }[] = [
  {
    check: '10',
    match: 'CHEM_INK: try it with an adult: sentence of 16 words (max 15): "An adult presses the paper with a warm iron, no steam, until the words turn brown."',
    why: 'locked GAME_STATE §5c text; only the science teacher can change it (CLAUDE.md)',
  },
  {
    check: '10',
    match: 'CHEM_BATTERY: try it with an adult: sentence of 16 words (max 15): "Push a copper coin and a galvanized (zinc-coated) nail into each of 3 or 4 lemons."',
    why: 'locked GAME_STATE §5c text; only the science teacher can change it (CLAUDE.md)',
  },
  {
    check: '15',
    match: 'the ✗ result of CHEM_WOUNDS is never reached',
    why: 'CHEM_WOUNDS has one ✗ answer and a 🌀 answer (which counts as right), so two wrong answers are impossible. Accepted exception: user decision D17, GAME_STATE §11 check 15',
    accepted: true,
  },
  {
    check: '1',
    match: 'line CHEM_WOUNDS.fail.01 (base text) is never shown',
    why: 'same as check 15: the CHEM_WOUNDS ✗ result cannot happen (accepted, D17)',
    accepted: true,
  },
];

/**
 * The walks are split at these story choices (their effects stay live for a long time, so the subtrees
 * barely overlap) and run on worker threads. Each part is legal play from the start; the merged result is
 * the same walk, just faster. --serial runs everything on one thread instead.
 */
const SPLIT_AT = ['P0_COVER'];

type Job = WalkJob & { ci: number; level: number };

/** A small pool of worker threads (tools/walk_worker.ts). `onDone` may queue more jobs. */
async function runPool(first: WalkJob[], onDone: (job: WalkJob, result: unknown, queue: (j: WalkJob) => void) => void): Promise<void> {
  const queue = [...first];
  const size = Math.max(1, Math.min(availableParallelism() - 1, 24));
  const url = new URL('./walk_worker.ts', import.meta.url);
  const workers = Array.from({ length: Math.min(size, Math.max(1, queue.length * 4)) }, () => new Worker(url, { execArgv: ['--import', 'tsx'] }));
  const jobs = new Map<number, WalkJob>();
  const idle = [...workers];
  let nextId = 0;
  await new Promise<void>((resolve, reject) => {
    const pump = () => {
      while (idle.length && queue.length) {
        const j = { ...queue.shift()!, job: nextId++ };
        jobs.set(j.job, j);
        idle.pop()!.postMessage(j);
      }
      if (!queue.length && idle.length === workers.length) resolve();
    };
    for (const w of workers) {
      w.on('error', reject);
      w.on('message', (m: { job: number; result: unknown }) => {
        onDone(jobs.get(m.job)!, m.result, (j) => queue.push(j));
        idle.push(w);
        pump();
      });
    }
    pump();
  });
  await Promise.all(workers.map((w) => w.terminate()));
}

async function parallelWalks(configs: WalkConfig[]): Promise<WalkResult[]> {
  const parts: WalkResult[][] = configs.map(() => []);
  const first: Job[] = configs.map((c, ci) => ({ kind: 'walk', job: 0, label: c.label, prefix: [], frontierAt: SPLIT_AT[0], level: 0, ci }));
  await runPool(first, (j, result, queue) => {
    const job = j as Job;
    const r = walkFromJson(result);
    parts[job.ci]!.push(r);
    const level = job.level + 1;
    for (const prefix of r.frontier) queue({ ...job, prefix, frontierAt: SPLIT_AT[level], level } as Job);
  });
  return parts.map((p) => mergeWalks(p));
}

/** The focused walks (missing lines, risky lines) on the pool; any hit answers a key. */
async function parallelFocus(configs: WalkConfig[], walks: WalkResult[]): Promise<Map<string, boolean>> {
  const hits = new Map<string, boolean>();
  const jobs: WalkJob[] = focusJobs(pack, configs, walks).map((j) => ({ ...j, kind: 'focus' as const, focus: j.kind, job: 0, prefix: [] }));
  await runPool(jobs, (j, result) => {
    if (j.kind === 'focus' && result) hits.set(j.key, true);
  });
  return hits;
}

const partial = process.argv.includes('--partial');
const exact = process.argv.includes('--exact');
const t0 = Date.now();
const gameState = readFileSync(join(ROOT, 'docs', 'GAME_STATE.md'), 'utf8');
const dotPath = join(ROOT, 'docs', 'generated', 'story.dot');

if (PENDING_CUTOUTS.length)
  console.log(`! ${PENDING_CUTOUTS.length} cut-out(s) not in art/cutouts yet, shown as portrait cards: ${PENDING_CUTOUTS.join(', ')}`);

// Static checks
const statics: Issue[] = [
  ...checkStructure(pack, shippedAssetIds()),
  ...checkArchiveWording(pack, gameState),
  ...(existsSync(dotPath)
    ? checkGraphFile(pack, readFileSync(dotPath, 'utf8'))
    : [{ node: 'graph', msg: 'docs/generated/story.dot is missing (run npm run graph)', check: '8' }]),
];
for (const i of [...checkReadability(pack), ...checkSafetyLines(pack, gameState)]) statics.push({ node: i.puzzle, msg: `${i.part}: ${i.msg}`, check: '10' });

let checks: Map<string, CheckResult>;
let walkNote = '';
if (partial) checks = newChecks();
else {
  const configs = CONFIGS();
  const serial = process.argv.includes('--serial');
  const walks = serial ? undefined : await parallelWalks(configs);
  const tw = Date.now();
  const focusResults = walks ? await parallelFocus(configs, walks) : undefined;
  if (process.argv.includes('--verbose')) console.log(`walks ${((tw - t0) / 1000).toFixed(1)} s, focused line walks ${((Date.now() - tw) / 1000).toFixed(1)} s`);
  const report = runNarrativeChecks(pack, { configs, walks, focusResults });
  checks = report.checks;
  const states = report.results.reduce((n, r) => n + r.states, 0);
  walkNote = `${report.results.length} walks, ${states.toLocaleString('en-US')} states`;
  if (exact) {
    const cfg = CONFIGS().find((c) => c.label === 'rowan/demo/timers')!;
    const honest = runNarrativeChecks(pack, { configs: [cfg], requireStuckEverywhere: false, budget: null });
    // The exact walk keys on everything, so it needs no focused walks of its own.
    const full = runNarrativeChecks(pack, { configs: [cfg], requireStuckEverywhere: false, budget: null, walk: { exact: true }, focusResults: new Map() });
    const verdict = (m: Map<string, CheckResult>) => JSON.stringify([...m.values()].map((c) => [c.id, c.failures.length === 0]));
    // Lines: the exact walk shows each line the normal walk shows, and every other line it shows is one
    // the normal walk handed to a focused walk (which then showed it, or check 1 above would fail).
    const shown = honest.results[0]!.shownLines;
    const focused = new Set(focusJobs(pack, [cfg], honest.results).filter((j) => j.kind === 'show').map((j) => j.lineId));
    const exactShown = full.results[0]!.shownLines;
    const linesOk = [...shown].every((l) => exactShown.has(l)) && [...exactShown].every((l) => shown.has(l) || focused.has(l));
    const same = verdict(honest.checks) === verdict(full.checks) && linesOk;
    console.log(`${same ? '✓' : '✗'} exact-state walk (${cfg.label}): ${full.results[0]!.states.toLocaleString('en-US')} states vs ${honest.results[0]!.states.toLocaleString('en-US')}; verdicts ${same ? 'match' : 'DIFFER'}`);
    if (!same) checks.get('1')!.failures.push('the exact-state walk disagrees with the normal walk');
  }
}
for (const i of statics) {
  const c = checks.get(i.check) ?? checks.get('1')!;
  c.ran = true;
  c.failures.push(`${i.node}: ${i.msg}`);
}
for (const id of ['1', '6', '8', '10', '12', '15', 'T1', 'T2', 'T3']) checks.get(id)!.ran = true;
for (const w of WAITING) {
  const c = checks.get(w.check)!;
  const hit = c.failures.filter((f) => f.endsWith(w.match));
  if (!hit.length) continue;
  c.failures = c.failures.filter((f) => !f.endsWith(w.match));
  c.info.push(`${w.accepted ? 'accepted' : 'waiting'} (${hit.length}×): ${w.match} — ${w.why}`);
}

let failed = false;
console.log(`Narrative validation${walkNote ? ` (${walkNote})` : ''}`);
for (const id of CHECK_ORDER) {
  const c = checks.get(id)!;
  const mark = !c.ran ? '–' : c.failures.length ? '✗' : c.info.some((i) => i.startsWith('waiting')) ? '!' : '✓';
  if (c.failures.length) failed = true;
  console.log(`${mark} ${id.padStart(3)}  ${CHECK_TITLES[id]}${c.ran ? '' : ' (not run: --partial)'}`);
  for (const f of c.failures.slice(0, 12)) console.log(`        ✗ ${f}`);
  if (c.failures.length > 12) console.log(`        … and ${c.failures.length - 12} more`);
  for (const i of c.info) if (id !== '2' || process.argv.includes('--verbose')) console.log(`        · ${i}`);
}
console.log(`✓  17  manual: run the device checklist on the real iPad (speech, controller, offline install).`);
console.log(`\n${failed ? '✗ validation failed' : '✓ validation passed'} in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(failed ? 1 : 0);
