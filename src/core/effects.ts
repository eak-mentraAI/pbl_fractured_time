import type { Effect, MeterKey } from '../content/schema';
import { evaluate } from './conditions';
import { METER_RANGES, type Session } from './state';

export type StateChange =
  | { kind: 'meter'; key: MeterKey; from: number; to: number }
  | { kind: 'set'; key: string; from: unknown; to: unknown }
  | { kind: 'unlock'; what: 'record' | 'note'; id: string }
  | { kind: 'qteMod'; qte: string }
  | { kind: 'toast'; text: string };

const clamp = (k: MeterKey, n: number) => {
  const [lo, hi] = METER_RANGES[k];
  return Math.max(lo, Math.min(hi, n));
};

/** Apply effects in order, clamping after each one (GAME_STATE §4). Mutates the session. */
export function applyEffects(effects: Effect[] | undefined, s: Session, changes: StateChange[] = []): StateChange[] {
  for (const e of effects ?? []) applyOne(e, s, changes);
  return changes;
}

function applyOne(e: Effect, s: Session, changes: StateChange[]): void {
  const st = s.state as unknown as Record<string, unknown>;
  if ('add' in e) {
    const from = st[e.add] as number;
    let to = clamp(e.add, from + e.by);
    if (e.add === 'timeline_risk' && to < from) to = from; // Time Ripples never go down
    st[e.add] = to;
    if (to !== from) changes.push({ kind: 'meter', key: e.add, from, to });
  } else if ('set' in e) {
    if (!(e.set in st)) throw new Error(`Unknown state variable in effect: ${e.set}`);
    const from = st[e.set];
    if (e.set === 'ending' && from !== 'unset' && from !== e.to) throw new Error('ending set twice');
    st[e.set] = e.to;
    if (from !== e.to) changes.push({ kind: 'set', key: e.set, from, to: e.to });
  } else if ('unlock' in e) {
    const arr = e.unlock === 'record' ? s.state.historical_records : s.state.science_notes;
    if (!arr.includes(e.id)) {
      arr.push(e.id);
      arr.sort();
      changes.push({ kind: 'unlock', what: e.unlock, id: e.id });
    }
  } else if ('macro' in e) {
    applyOne({ add: 'timeline_risk', by: 15 }, s, changes);
    applyOne({ add: 'suspicion', by: 10 }, s, changes);
    applyOne({ set: 'device_exposed', to: true }, s, changes);
  } else if ('qteMod' in e) {
    const cur = s.state.qte_mods[e.qteMod] ?? {};
    const next = { ...cur };
    if (e.windowAddMs) next.windowAddMs = (cur.windowAddMs ?? 0) + e.windowAddMs;
    if (e.windowMultiply) next.windowMultiply = (cur.windowMultiply ?? 1) * e.windowMultiply;
    if (e.stageDelta) next.stageDelta = (cur.stageDelta ?? 0) + e.stageDelta;
    s.state.qte_mods[e.qteMod] = next;
    changes.push({ kind: 'qteMod', qte: e.qteMod });
  } else if ('when' in e) {
    applyEffects(evaluate(e.when, s) ? e.then : e.else, s, changes);
  } else if ('toast' in e) {
    changes.push({ kind: 'toast', text: e.toast });
  }
}

/** Every state variable an effect list may write (for the matrix and T5). */
export function varsWritten(effects: Effect[] | undefined, out: Set<string> = new Set()): Set<string> {
  for (const e of effects ?? []) {
    if ('add' in e) out.add(e.add);
    else if ('set' in e) out.add(e.set);
    else if ('unlock' in e) out.add(e.unlock === 'record' ? 'historical_records' : 'science_notes');
    else if ('macro' in e) ['timeline_risk', 'suspicion', 'device_exposed'].forEach((k) => out.add(k));
    else if ('qteMod' in e) out.add('qte_mods');
    else if ('when' in e) {
      varsWritten(e.then, out);
      varsWritten(e.else, out);
    }
  }
  return out;
}

/** True if these effects can raise Time Ripples (drives the 🌀 marker, TECH_SPEC §6.13). */
export function raisesRipples(effects: Effect[] | undefined): boolean {
  for (const e of effects ?? []) {
    if ('add' in e && e.add === 'timeline_risk' && e.by > 0) return true;
    if ('macro' in e) return true;
    if ('when' in e && (raisesRipples(e.then) || raisesRipples(e.else))) return true;
  }
  return false;
}
