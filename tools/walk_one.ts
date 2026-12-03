// Debug helper: walk one configuration and print stats.
//   npx tsx tools/walk_one.ts rowan full classroom|timers
import { pack } from '../src/content/index';
import { walk } from '../src/core/walker';

const [ch = 'rowan', mode = 'full', kind = 'classroom'] = process.argv.slice(2);
const opts =
  kind === 'classroom'
    ? { timersOff: true, classroomMode: true, contentNotes: true }
    : { timersOff: false, classroomMode: false, contentNotes: true };
const t = Date.now();
const r = walk(pack, { character: ch as never, mode: mode as never, opts, label: `${ch}/${mode}/${kind}` }, Number(process.env.LIMIT ?? 400000));
const endings: Record<string, number> = {};
for (const x of r.terminals) endings[x.ending] = (endings[x.ending] ?? 0) + 1;
console.log(r.config.label, r.states, 'states', Date.now() - t, 'ms', endings);
console.log('errors', r.errors.slice(0, 5));
console.log('checks', r.checks.slice(0, 8), 'stuckAt', [...r.stuckAt]);
