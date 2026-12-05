// Scripted playthrough helper: plays legal inputs only.
import { pack } from '../../src/content/index';
import { start, step, type Request, type RunOptions, type StepResult } from '../../src/core/engine';
import type { CharacterId, RunMode } from '../../src/content/schema';

export type Script = {
  choices?: Record<string, string>; // choice node id → option id ('timeout' for a timeout)
  answers?: Record<string, string[]>; // puzzle id → answers in order (default: the correct one); the counting screen takes 'right' / 'wrong'
  qte?: Record<string, boolean[]>; // qte id → results per attempt (default: success)
  prompts?: Record<string, boolean>; // prompt/content note node id → yes/no (default yes)
  recovery?: boolean; // use a second chance when offered (default false)
  stopAt?: (r: StepResult) => boolean; // stop early and return this step
};
export const CLASSROOM: RunOptions = { timersOff: true, classroomMode: true, contentNotes: true };
export const NORMAL: RunOptions = { timersOff: false, classroomMode: false, contentNotes: true };

export function play(character: CharacterId, mode: RunMode, script: Script, opts: RunOptions = NORMAL, maxSteps = 5000) {
  let r: StepResult = start(pack, character, mode, opts);
  const trail: Request[] = [];
  const steps: StepResult[] = []; // every step result, in order (toasts, changes)
  const qteAttempts: Record<string, number> = {};
  for (let i = 0; i < maxSteps; i++) {
    const q = r.request;
    trail.push(q);
    steps.push(r);
    if (script.stopAt?.(r)) return { result: r, trail, steps };
    const s = r.session;
    switch (q.kind) {
      case 'end':
        return { result: r, trail, steps };
      case 'choice': {
        const want = script.choices?.[q.id];
        if (want === 'timeout') r = step(pack, s, { type: 'chose', optionId: '', timedOut: true, atMs: 12000 }, opts);
        else {
          const id = want ?? q.options[0]!.id;
          if (!q.options.some((o) => o.id === id)) throw new Error(`${id} not offered at ${q.id}: ${q.options.map((o) => o.id)}`);
          r = step(pack, s, { type: 'chose', optionId: id, timedOut: false, atMs: 1 }, opts);
        }
        break;
      }
      case 'contentNote':
      case 'prompt':
        r = step(pack, s, { type: 'answeredPrompt', yes: script.prompts?.[s.nodeId] ?? true }, opts);
        break;
      case 'scienceCue':
        r = step(pack, s, { type: 'opened' }, opts);
        break;
      case 'science': {
        const list = script.answers?.[q.puzzle.id];
        const used = s.interaction!.answers.length;
        const t = q.puzzle.tally;
        if (t) {
          // The counting screen (D23): the right counts, or every box left at 0.
          const counts = (list?.[used] ?? 'right') === 'wrong' ? t.answer.map(() => 0) : t.answer;
          r = step(pack, s, { type: 'tallied', counts }, opts);
          break;
        }
        const pz = pack.puzzles[q.puzzle.id as keyof typeof pack.puzzles];
        const correct = 'answers' in pz ? (['A', 'B', 'X'] as const).find((k) => pz.answers[k].verdict === 'correct')! : 'A';
        const a = (list?.[used] ?? correct) as 'A' | 'B' | 'X';
        r = step(pack, s, { type: 'answered', answerId: a }, opts);
        break;
      }
      case 'qte': {
        const n = (qteAttempts[q.spec.id] = (qteAttempts[q.spec.id] ?? 0) + 1);
        const ok = script.qte?.[q.spec.id]?.[n - 1] ?? true;
        r = step(pack, s, { type: 'qteResult', success: ok }, opts);
        break;
      }
      case 'offerRecovery':
        r = step(pack, s, { type: 'recoveryAnswer', use: script.recovery ?? false }, opts);
        break;
      default:
        r = step(pack, s, { type: 'advanced' }, opts);
    }
  }
  throw new Error('playthrough did not end');
}
