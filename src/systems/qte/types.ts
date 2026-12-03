// Contract for QTE runners (TECH_SPEC §8). Runners are pure logic on an injected clock + action stream;
// the overlay draws them from QteView snapshots.
import type { ResolvedQteSpec } from '../../core/qteRules';
import type { Action } from '../input/types';

export type Clock = { now(): number };
export type QteSettings = {
  timerMultiplier: number; // 1, 1.5, 2
  holdToConfirm: boolean; // rhythm → hold to fill
  autoSucceed: boolean;
};
export type Arrow = 'NAV_UP' | 'NAV_DOWN' | 'NAV_LEFT' | 'NAV_RIGHT';
export type QteView = {
  pattern: ResolvedQteSpec['pattern'];
  prompt: string;
  phase: 'leadIn' | 'running' | 'success' | 'fail' | 'paused';
  countdown?: number; // 3-2-1
  timeLeft: number; // 0..1 of the current window/time bar
  progress: number; // 0..1 overall
  expect?: Action | Arrow; // the input to press now
  sequence?: { arrow: Arrow; state: 'done' | 'current' | 'todo' }[];
  stage?: { index: number; count: number };
  watcherLooking?: boolean; // stealth
  zone?: { marker: number; from: number; to: number }; // timed press, 0..1
  hold?: boolean; // hold-to-confirm rhythm
};
export interface QteRun {
  /** Feed every input action event. */
  input(action: Action, down: boolean, t: number): void;
  /** Call each frame; the runner reads the clock. */
  tick(): void;
  view(): QteView;
  pause(): void;
  resume(): void;
  /** Settles with true (success) or false (fail). */
  result: Promise<boolean>;
}
export type RunQte = (spec: ResolvedQteSpec, settings: QteSettings, clock: Clock) => QteRun;
