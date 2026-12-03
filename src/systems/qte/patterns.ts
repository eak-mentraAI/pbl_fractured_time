// The five QTE patterns (TECH_SPEC §8). Each runner works in "running time" r: milliseconds since the
// lead-in ended, with pauses removed. The shell-facing wrapper (index.ts) owns the clock, lead-in and pause.
import type { ResolvedQteSpec } from '../../core/qteRules';
import type { Action } from '../input/types';
import { arrowsFrom, rngFor } from './determinism';
import type { Arrow, QteSettings, QteView } from './types';

export type Outcome = 'success' | 'fail';
export type PatternView = Omit<QteView, 'pattern' | 'prompt' | 'phase' | 'countdown'>;

export interface PatternRunner {
  /** Advance to running time r. May finish the QTE. */
  update(r: number): Outcome | undefined;
  /** An input edge at running time r (update(r) has already run). The shared held set is already updated. */
  input(action: Action, down: boolean, r: number): Outcome | undefined;
  view(r: number): PatternView;
}

export type PatternCtx = {
  spec: ResolvedQteSpec;
  settings: QteSettings;
  /** Actions held right now (shared, kept up to date by the wrapper). */
  held: ReadonlySet<Action>;
};

// Starting defaults (GAME_STATE §5d); used only when the spec leaves a number out.
export const DEFAULTS = {
  perInputMs: 1500,
  inputs: 4,
  stages: 3,
  rhythmTotalMs: 10000,
  rhythmPresses: 20,
  stealthTotalMs: 15000,
  stealthReactionMs: 600,
  timedTotalMs: 8000,
  timedPresses: 1,
  zoneMs: 400,
};

/** Hold-to-confirm: holding CONFIRM without a break fills the bar in this share of the time limit. */
export const HOLD_FILL_FRACTION = 0.6;
/** Timed press: one sweep of the marker from one end to the other, ms (not scaled; the zone is). */
export const SWEEP_MS = 1500;
/** Timed press: the zone never covers more than this share of the bar. */
export const MAX_ZONE_WIDTH = 0.8;
/** Staged: time allowed for the final timed press, before timerMultiplier (two full sweeps). */
export const STAGED_FINAL_MS = 2 * SWEEP_MS;
/** Stealth: milliseconds of moving needed to reach the end (not scaled; the time limit is). */
export const STEALTH_MOVE_MS = 6500;
/** Stealth watcher: fixed pattern of [away, looking] durations, ms. The start offset comes from the hash. */
export const WATCHER_PATTERN: readonly (readonly [number, number])[] = [
  [2500, 1500],
  [3500, 1200],
  [2000, 1800],
  [3000, 1400],
  [2800, 1600],
];

const ARROW_SET = new Set<Action>(['NAV_UP', 'NAV_DOWN', 'NAV_LEFT', 'NAV_RIGHT']);
const isArrow = (a: Action): a is Arrow => ARROW_SET.has(a);
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

// ---------------------------------------------------------------------------------------------
// Building blocks

type SequenceTrack = {
  readonly arrows: readonly Arrow[];
  index(): number;
  done(): boolean;
  update(r: number): Outcome | undefined;
  press(a: Action, r: number): 'fail' | 'advance' | undefined;
  timeLeft(r: number): number;
  view(): { arrow: Arrow; state: 'done' | 'current' | 'todo' }[];
};

function sequenceTrack(arrows: readonly Arrow[], perInputMs: number, startR: number): SequenceTrack {
  let i = 0;
  let windowStart = startR;
  return {
    arrows,
    index: () => i,
    done: () => i >= arrows.length,
    update(r) {
      if (i < arrows.length && r - windowStart >= perInputMs) return 'fail';
      return undefined;
    },
    press(a, r) {
      if (i >= arrows.length || !isArrow(a)) return undefined;
      if (a !== arrows[i]) return 'fail';
      i++;
      windowStart = r;
      return 'advance';
    },
    timeLeft: (r) => (i >= arrows.length ? 0 : clamp01(1 - (r - windowStart) / perInputMs)),
    view: () =>
      arrows.map((arrow, k) => ({ arrow, state: k < i ? 'done' : k === i ? 'current' : 'todo' }) as const),
  };
}

type ZoneTrack = {
  marker(r: number): number;
  zone(): { from: number; to: number };
  /** true = hit (a new zone is placed), false = miss. */
  press(r: number): boolean;
};

function zoneTrack(rng: () => number, zoneMs: number, startR: number): ZoneTrack {
  const width = Math.min(MAX_ZONE_WIDTH, zoneMs / SWEEP_MS);
  let from = 0;
  let to = 0;
  const place = () => {
    // Keep the zone away from the left end, where the marker starts.
    const lo = Math.max(width / 2, 0.3);
    const hi = Math.min(1 - width / 2, 0.85);
    const c = lo <= hi ? lo + rng() * (hi - lo) : 0.5;
    from = c - width / 2;
    to = c + width / 2;
  };
  place();
  const marker = (r: number) => {
    const p = (Math.max(0, r - startR) % (2 * SWEEP_MS)) / SWEEP_MS;
    return p <= 1 ? p : 2 - p;
  };
  return {
    marker,
    zone: () => ({ from, to }),
    press(r) {
      const m = marker(r);
      if (m < from || m > to) return false;
      place();
      return true;
    },
  };
}

// ---------------------------------------------------------------------------------------------
// sequence: arrows light one at a time; press each inside its window. Wrong arrow or timeout = fail.

function sequence({ spec, settings }: PatternCtx): PatternRunner {
  const perInput = (spec.perInputMs ?? DEFAULTS.perInputMs) * settings.timerMultiplier;
  const arrows = arrowsFrom(
    rngFor(spec.id, spec.attempt, 'sequence'),
    Math.max(1, spec.inputs ?? DEFAULTS.inputs),
  );
  const track = sequenceTrack(arrows, perInput, 0);
  return {
    update: (r) => track.update(r),
    input(action, down, r) {
      if (!down) return undefined;
      const res = track.press(action, r);
      if (res === 'fail') return 'fail';
      if (track.done()) return 'success';
      return undefined;
    },
    view: (r) => ({
      timeLeft: track.timeLeft(r),
      progress: track.index() / arrows.length,
      expect: arrows[track.index()],
      sequence: track.view(),
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// rhythm: alternate left/right (or CONFIRM/INTERACT) `presses` times before time runs out.
// holdToConfirm: hold CONFIRM to fill the bar instead.

function rhythm({ spec, settings, held }: PatternCtx): PatternRunner {
  const total = (spec.totalMs ?? DEFAULTS.rhythmTotalMs) * settings.timerMultiplier;
  const presses = Math.max(1, spec.presses ?? DEFAULTS.rhythmPresses);
  const timeout = (r: number): Outcome | undefined => (r >= total ? 'fail' : undefined);

  if (settings.holdToConfirm) {
    const fillMs = total * HOLD_FILL_FRACTION;
    let fill = 0;
    let lastR = 0;
    return {
      update(r) {
        const end = Math.min(r, total);
        if (held.has('CONFIRM') && end > lastR) fill += end - lastR;
        lastR = Math.max(lastR, end);
        if (fill >= fillMs) return 'success';
        return timeout(r);
      },
      input: () => undefined,
      view: (r) => ({
        timeLeft: clamp01(1 - r / total),
        progress: clamp01(fill / fillMs),
        expect: 'CONFIRM',
        hold: true,
      }),
    };
  }

  // 'a' = left side (NAV_LEFT or CONFIRM), 'b' = right side (NAV_RIGHT or INTERACT).
  const side = (a: Action): 'a' | 'b' | undefined =>
    a === 'NAV_LEFT' || a === 'CONFIRM' ? 'a' : a === 'NAV_RIGHT' || a === 'INTERACT' ? 'b' : undefined;
  let count = 0;
  let last: 'a' | 'b' | undefined;
  let buttons = false; // the player is using CONFIRM/INTERACT rather than the arrows
  return {
    update: timeout,
    input(action, down) {
      if (!down) return undefined;
      const s = side(action);
      if (!s || s === last) return undefined; // same side twice doesn't count, but isn't a fail
      last = s;
      buttons = action === 'CONFIRM' || action === 'INTERACT';
      count++;
      return count >= presses ? 'success' : undefined;
    },
    view: (r) => {
      const nextSide = last === 'a' ? 'b' : 'a';
      const expect: Action = buttons
        ? nextSide === 'a'
          ? 'CONFIRM'
          : 'INTERACT'
        : nextSide === 'a'
          ? 'NAV_LEFT'
          : 'NAV_RIGHT';
      return { timeLeft: clamp01(1 - r / total), progress: count / presses, expect };
    },
  };
}

// ---------------------------------------------------------------------------------------------
// stealth: hold NAV_RIGHT or CONFIRM to move. When the watcher turns you have pressTargetMs to stop.
// Moving while looking (after that window) = fail. Reach the end in time = success.

type WatcherSeg = { looking: boolean; start: number; end: number };

function watcherSchedule(offset: number) {
  const segs: WatcherSeg[] = [];
  let t = 0;
  let k = offset;
  const extend = (until: number) => {
    while (t <= until) {
      const [away, look] = WATCHER_PATTERN[k % WATCHER_PATTERN.length] ?? [3000, 1500];
      segs.push({ looking: false, start: t, end: t + away });
      segs.push({ looking: true, start: t + away, end: t + away + look });
      t += away + look;
      k++;
    }
  };
  return (r: number): WatcherSeg => {
    extend(r);
    // Segments are few (a handful per QTE); a linear scan is fine.
    for (const s of segs) if (r >= s.start && r < s.end) return s;
    return segs[segs.length - 1] as WatcherSeg;
  };
}

function stealth({ spec, settings, held }: PatternCtx): PatternRunner {
  const total = (spec.totalMs ?? DEFAULTS.stealthTotalMs) * settings.timerMultiplier;
  const reaction = (spec.pressTargetMs ?? DEFAULTS.stealthReactionMs) * settings.timerMultiplier;
  const offset = Math.floor(rngFor(spec.id, spec.attempt, 'stealth')() * WATCHER_PATTERN.length);
  const watcher = watcherSchedule(offset);
  const moving = () => held.has('NAV_RIGHT') || held.has('CONFIRM');
  let dist = 0;
  let lastR = 0;
  return {
    update(r) {
      const limit = Math.min(r, total);
      while (lastR < limit) {
        const seg = watcher(lastR);
        const end = Math.min(limit, seg.end);
        if (moving()) {
          if (seg.looking) {
            const failAt = seg.start + reaction;
            if (end >= failAt) {
              dist += Math.max(0, failAt - lastR);
              lastR = failAt;
              return 'fail';
            }
          }
          dist += end - lastR;
          if (dist >= STEALTH_MOVE_MS) {
            lastR = end - (dist - STEALTH_MOVE_MS);
            dist = STEALTH_MOVE_MS;
            return 'success';
          }
        }
        lastR = end;
      }
      return r >= total ? 'fail' : undefined;
    },
    input: () => undefined, // movement is read from the held set in update()
    view: (r) => ({
      timeLeft: clamp01(1 - r / total),
      progress: clamp01(dist / STEALTH_MOVE_MS),
      expect: 'NAV_RIGHT',
      watcherLooking: watcher(Math.min(r, total)).looking,
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// timed_press: a marker sweeps; press CONFIRM while it's in the zone. `presses` hits before time
// runs out. A miss = fail.

function timedPress({ spec, settings }: PatternCtx): PatternRunner {
  const total = (spec.totalMs ?? DEFAULTS.timedTotalMs) * settings.timerMultiplier;
  const presses = Math.max(1, spec.presses ?? DEFAULTS.timedPresses);
  const zoneMs = (spec.pressTargetMs ?? DEFAULTS.zoneMs) * settings.timerMultiplier;
  const track = zoneTrack(rngFor(spec.id, spec.attempt, 'timed'), zoneMs, 0);
  let hits = 0;
  return {
    update: (r) => (r >= total ? 'fail' : undefined),
    input(action, down, r) {
      if (!down || action !== 'CONFIRM') return undefined;
      if (!track.press(r)) return 'fail';
      hits++;
      return hits >= presses ? 'success' : undefined;
    },
    view: (r) => ({
      timeLeft: clamp01(1 - r / total),
      progress: hits / presses,
      expect: 'CONFIRM',
      zone: { marker: track.marker(r), ...track.zone() },
    }),
  };
}

// ---------------------------------------------------------------------------------------------
// staged: `stages` sequence stages of `inputs` arrows each; the last stage ends with one timed press.

function staged({ spec, settings }: PatternCtx): PatternRunner {
  const m = settings.timerMultiplier;
  const perInput = (spec.perInputMs ?? DEFAULTS.perInputMs) * m;
  const stages = Math.max(1, spec.stages ?? DEFAULTS.stages);
  const inputs = Math.max(1, spec.inputs ?? DEFAULTS.inputs);
  const zoneMs = (spec.pressTargetMs ?? DEFAULTS.zoneMs) * m;
  const finalMs = STAGED_FINAL_MS * m;
  const rng = rngFor(spec.id, spec.attempt, 'staged');
  const all = arrowsFrom(rng, stages * inputs);
  const totalSteps = stages * inputs + 1;

  let stage = 0;
  let doneInputs = 0;
  let seq: SequenceTrack | undefined = sequenceTrack(all.slice(0, inputs), perInput, 0);
  let zone: ZoneTrack | undefined;
  let zoneStart = 0;

  return {
    update(r) {
      if (seq) return seq.update(r);
      if (zone && r - zoneStart >= finalMs) return 'fail';
      return undefined;
    },
    input(action, down, r) {
      if (!down) return undefined;
      if (seq) {
        const res = seq.press(action, r);
        if (res === 'fail') return 'fail';
        if (res === 'advance') doneInputs++;
        if (seq.done()) {
          if (stage + 1 < stages) {
            stage++;
            seq = sequenceTrack(all.slice(stage * inputs, (stage + 1) * inputs), perInput, r);
          } else {
            seq = undefined;
            zone = zoneTrack(rng, zoneMs, r);
            zoneStart = r;
          }
        }
        return undefined;
      }
      if (zone && action === 'CONFIRM') return zone.press(r) ? 'success' : 'fail';
      return undefined;
    },
    view(r) {
      const base = { stage: { index: stage, count: stages }, progress: doneInputs / totalSteps };
      if (seq) {
        return { ...base, timeLeft: seq.timeLeft(r), expect: seq.arrows[seq.index()], sequence: seq.view() };
      }
      const z = zone as ZoneTrack;
      return {
        ...base,
        timeLeft: clamp01(1 - (r - zoneStart) / finalMs),
        expect: 'CONFIRM',
        zone: { marker: z.marker(r), ...z.zone() },
      };
    },
  };
}

export function createPatternRunner(ctx: PatternCtx): PatternRunner {
  switch (ctx.spec.pattern) {
    case 'sequence':
      return sequence(ctx);
    case 'rhythm':
      return rhythm(ctx);
    case 'stealth':
      return stealth(ctx);
    case 'timed_press':
      return timedPress(ctx);
    case 'staged':
      return staged(ctx);
  }
}
