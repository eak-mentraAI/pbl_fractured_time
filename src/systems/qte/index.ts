// QTE runner (TECH_SPEC §8): lead-in, pause and result around the five pattern runners.
// Pure logic on an injected clock: no timers, DOM or randomness. The shell calls tick() every frame
// and feeds input(); the overlay draws view().
import type { Action } from '../input/types';
import { createPatternRunner, type Outcome } from './patterns';
import type { QteRun, QteView, RunQte } from './types';

export type { Arrow, Clock, QteRun, QteSettings, QteView, RunQte } from './types';
export { hashString, rngFor } from './determinism';

/** 3-2-1 lead-in: three steps of this length before input counts. */
export const LEAD_IN_STEP_MS = 600;
export const LEAD_IN_MS = 3 * LEAD_IN_STEP_MS;
/** autoSucceed: length of the short success animation. */
export const AUTO_SUCCEED_MS = 800;

export const runQte: RunQte = (spec, settings, clock) => {
  let resolveResult!: (v: boolean) => void;
  const result = new Promise<boolean>((r) => (resolveResult = r));

  const start = clock.now();
  let pausedTotal = 0;
  let pausedAt: number | undefined;
  let outcome: Outcome | undefined;
  let frozenE = 0;
  const held = new Set<Action>();
  const runner = settings.autoSucceed ? undefined : createPatternRunner({ spec, settings, held });

  /** Active time since start (pauses removed). */
  const elapsed = () => (outcome ? frozenE : (pausedAt ?? clock.now()) - start - pausedTotal);

  const finish = (o: Outcome) => {
    if (outcome) return;
    frozenE = elapsed();
    outcome = o;
    resolveResult(o === 'success');
  };

  const tick = () => {
    if (outcome || pausedAt !== undefined) return;
    const e = elapsed();
    if (!runner) {
      if (e >= AUTO_SUCCEED_MS) finish('success');
      return;
    }
    if (e < LEAD_IN_MS) return;
    const o = runner.update(e - LEAD_IN_MS);
    if (o) finish(o);
  };

  const run: QteRun = {
    result,
    tick,
    input(action, down, _t) {
      // Evaluate against the injected clock (the shell's clock and the event timestamps share
      // performance.now(), and the runner may not have ticked since the event).
      tick();
      if (down) held.add(action);
      else held.delete(action);
      if (outcome || pausedAt !== undefined || !runner) return;
      const e = elapsed();
      if (e < LEAD_IN_MS) return;
      const o = runner.input(action, down, e - LEAD_IN_MS);
      if (o) finish(o);
    },
    pause() {
      if (outcome || pausedAt !== undefined) return;
      tick();
      // Key-ups during a pause may never arrive (menu, disconnect): forget what was held. A key still
      // down after resume must be pressed again to count.
      held.clear();
      if (outcome) return;
      pausedAt = clock.now();
    },
    resume() {
      if (pausedAt === undefined) return;
      held.clear();
      pausedTotal += clock.now() - pausedAt;
      pausedAt = undefined;
    },
    view(): QteView {
      const e = elapsed();
      const head = { pattern: spec.pattern, prompt: spec.prompt };
      const phase: QteView['phase'] =
        outcome ?? (pausedAt !== undefined ? 'paused' : !runner || e >= LEAD_IN_MS ? 'running' : 'leadIn');
      if (!runner) {
        return { ...head, phase, timeLeft: 1, progress: outcome ? 1 : Math.min(1, e / AUTO_SUCCEED_MS) };
      }
      if (e < LEAD_IN_MS) {
        const countdown = 3 - Math.floor(e / LEAD_IN_STEP_MS);
        return { ...runner.view(0), ...head, phase, countdown, timeLeft: 1 };
      }
      const v = runner.view(e - LEAD_IN_MS);
      return { ...v, ...head, phase, progress: outcome === 'success' ? 1 : v.progress };
    },
  };
  return run;
};
