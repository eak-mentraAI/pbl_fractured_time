import type { ContentPack, QteCategory, QteId, QtePattern } from '../content/schema';
import type { Session } from './state';

/** A QTE spec with every story modifier applied (TECH_SPEC §8). Accessibility settings are the shell's. */
export type ResolvedQteSpec = {
  id: QteId;
  pattern: QtePattern;
  category: QteCategory;
  prompt: string;
  /** Window per input (sequence/staged), whole time (rhythm/stealth/timed_press), ms. */
  totalMs?: number;
  perInputMs?: number;
  inputs?: number;
  presses?: number;
  stages?: number;
  pressTargetMs?: number;
  attempt: number;
  difficulty?: number;
};

export const RECOVERABLE: QteCategory[] = ['stealth', 'trick', 'escape'];

/** S_EXTRACT difficulty (GAME_STATE §5 S2), before retries. */
export function extractDifficulty(s: Session): number {
  const st = s.state;
  let escape = 0;
  if (st.final_choice === 'leave') escape = -1;
  else if (st.final_choice === 'hide') escape = 1;
  else if (st.final_choice === 'help') {
    const help = [...s.logs.qteLog].reverse().find((e) => e.qteId === 'S_HELP');
    escape = help && help.result === 'fail' ? 1 : 0;
  }
  let d = 2 + escape;
  if (st.intel) d -= 1;
  if (st.device_integrity < 40) d += 1;
  return Math.max(1, Math.min(4, d));
}

export function resolveQte(pack: ContentPack, s: Session, id: QteId, attempt: number, difficulty?: number): ResolvedQteSpec {
  const spec = pack.qtes[id];
  const ch = pack.characters[s.state.character_id];
  const mod = s.state.qte_mods[id] ?? {};
  const mult = (ch.qteMultiplier[spec.category] ?? 1) * (mod.windowMultiply ?? 1);
  const add = mod.windowAddMs ?? 0;
  const win = (ms: number | undefined) => (ms === undefined ? undefined : Math.round((ms + add) * mult));
  // §5d has one "window" formula: the multipliers also widen the stealth reaction window and the
  // timed-press hit zone (pressTargetMs), as the settings multiplier already does in the pattern runner.
  // windowAddMs is a time bonus for the whole QTE, so it isn't added to these short windows.
  const zone = (ms: number | undefined) => (ms === undefined ? undefined : Math.round(ms * mult));
  const r: ResolvedQteSpec = {
    id,
    pattern: spec.pattern,
    category: spec.category,
    prompt: spec.prompt,
    totalMs: win(spec.totalMs),
    perInputMs: win(spec.perInputMs),
    inputs: spec.inputs,
    presses: spec.presses,
    stages: spec.stages,
    pressTargetMs: zone(spec.pressTargetMs),
    attempt,
  };
  if (id === 'S_EXTRACT') {
    r.difficulty = difficulty ?? extractDifficulty(s);
    r.stages = r.difficulty + 1;
  } else {
    if (r.stages !== undefined) r.stages = Math.max(1, r.stages + (mod.stageDelta ?? 0));
    if (attempt > 1) {
      // GAME_STATE §5d: retry difficulty = max(1, difficulty - 1)
      if (r.stages !== undefined) r.stages = Math.max(1, r.stages - 1);
      if (r.inputs !== undefined) r.inputs = Math.max(1, r.inputs - 1);
    }
  }
  return r;
}
