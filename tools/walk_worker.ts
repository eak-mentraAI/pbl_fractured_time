// Worker thread for tools/validate.ts. A 'walk' job walks one subtree of one config; a 'focus' job is one
// focused walk (walker.ts FocusJob): can legal play show this line (in this bad situation)?
import { parentPort } from 'node:worker_threads';
import { pack } from '../src/content/index';
import { CONFIGS, runFocus, walk, walkToJson, type FocusJob, type WalkOptions } from '../src/core/walker';

type Prefix = NonNullable<WalkOptions['prefix']>;
export type WalkJob =
  | { kind: 'walk'; job: number; label: string; prefix: Prefix; frontierAt?: string; exact?: boolean }
  | (Omit<FocusJob, 'kind'> & { kind: 'focus'; focus: FocusJob['kind']; job: number; prefix: Prefix });

parentPort!.on('message', (j: WalkJob) => {
  const t = Date.now();
  if (j.kind === 'walk') {
    const cfg = CONFIGS().find((c) => c.label === j.label)!;
    const r = walk(pack, cfg, { prefix: j.prefix, frontierAt: j.frontierAt, exact: j.exact });
    if (process.env.WALK_DEBUG) console.log(`  walk ${j.label} +${j.prefix.length}: ${r.states} states, ${Date.now() - t} ms`);
    parentPort!.postMessage({ job: j.job, result: walkToJson(r) });
    return;
  }
  const hit = runFocus(pack, { key: j.key, label: j.label, lineId: j.lineId, nodeId: j.nodeId, kind: j.focus });
  if (process.env.WALK_DEBUG) console.log(`  focus ${j.focus} ${j.lineId} ${j.label}: ${hit}, ${Date.now() - t} ms`);
  parentPort!.postMessage({ job: j.job, result: hit });
});
