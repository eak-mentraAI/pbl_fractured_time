// Breadth-first walk of every legal input (TECH_SPEC §15, GAME_STATE §11). Reachability is proved by
// playing, never by setting state by hand.
//
// De-duplication uses an HONEST key: two sessions are merged only when nothing that can still happen can
// tell them apart for anything this walk checks. The key holds:
//   - the node, phase and engine bookkeeping (notices, retry ladder, puzzle tries);
//   - the EXACT value (no meter bands) of every state variable and log fact that the current node or any
//     node after it reads: branch, option and LINE conditions, engine reads (resolve nodes, the QTE
//     ladder, the recap reason), placeholders like [companion], and the values the checks below read;
//   - per-discipline puzzle counts (check 9) and whether a 25-point 🌀 choice was taken (check 14).
// Every produced step, kept or merged, is observed (nodes, lines, unlocks, writes, in-walk checks), so a
// merged step still counts. `exact: true` keys on the whole run state and every fact instead (no
// liveness): the tests use it to show the honest key gives the same verdicts.
import type { CharacterId, Condition, ContentPack, Effect, EndingId, Line, RunMode, StoryNode } from '../content/schema';
import { isTally } from '../content/schema';
import { CHARACTERS } from '../content/schema';
import { canOfferRecovery, extractRetry, runResolve, start, step, type Event, type Request, type RunOptions, type StepResult } from './engine';
import { METER_RANGES, STATE_KEYS, clone, type RunState, type Session } from './state';
import { branchesOf, linesOf, nextTargets } from './structure';
import { raisesRipples } from './effects';
import { varsRead } from './conditions';
import { buildRecap, resolveEndingId } from './endings';
import { extractDifficulty } from './qteRules';
import { CAST } from './lines';
import { words } from './readability';

export type WalkConfig = { character: CharacterId; mode: RunMode; opts: RunOptions; label: string };
export type PathKind = 'short' | 'full' | 'demo';
/** What the checks need from an end state (one entry per distinct summary). */
export type Terminal = {
  ending: EndingId;
  recapWhy: string;
  rippleSources: number;
  kind: PathKind;
  chem: number;
  phys: number;
  took25: boolean;
  part2: boolean;
  returnWindow: boolean;
  /** Estimated play time to here (check 7), shortest and longest run, ms. */
  estMs: [number, number];
};
export type WalkResult = {
  config: WalkConfig;
  terminals: Terminal[];
  /** A few end-state sessions with different summaries (check 11 records what the code reads on them). */
  samples: Session[];
  visited: Set<string>;
  states: number;
  errors: string[];
  /** Line ids shown at least once. */
  shownLines: Set<string>;
  /** In-walk check failures, by check id. */
  findings: Map<string, Set<string>>;
  /** Resolve nodes that set the Stuck ending in some run. */
  stuckAt: Set<string>;
  records: Set<string>;
  notes: Set<string>;
  /** State keys some step changed. */
  written: Set<string>;
  /** 🌀-marked options and answers that raised Time Ripples when picked. */
  rippleRaised: Set<string>;
  /** Puzzles whose ✗ (two wrong answers) result was reached. */
  wrongResults: Set<string>;
  /** Focused walks: the step that made `stopWhen` true. */
  focusHit?: StepResult;
  /** With `frontierAt`: the event prefix of each distinct state reached there (not expanded here). */
  frontier: Event[][];
  /** Risky situations seen at nodes that show lines (check 4): 'lost' (Jonah stayed), 'part1' (a Part 1 ending). */
  situations: Map<string, Set<Risk>>;
};
export type Risk = 'demo' | 'lost' | 'part1';

// ---------------------------------------------------------------- what content and code read

type Reads = { vars: Set<string>; facts: Set<string> };

function condReads(c: Condition | undefined, r: Reads): void {
  if (!c) return;
  if ('chose' in c) r.facts.add(`chose:${c.chose}`);
  else if ('qte' in c) r.facts.add(`qte:${c.qte}`);
  else if ('puzzle' in c) r.facts.add(`puzzle:${c.puzzle}`);
  else if ('has' in c) r.facts.add(`has:${c.has}:${c.id}`);
  else if ('all' in c) c.all.forEach((x) => condReads(x, r));
  else if ('any' in c) c.any.forEach((x) => condReads(x, r));
  else if ('not' in c) condReads(c.not, r);
  else varsRead(c, r.vars); // character and mode are fixed for a walk; varsRead adds them harmlessly
}
function effectReads(es: Effect[] | undefined, r: Reads): void {
  for (const e of es ?? [])
    if ('when' in e) {
      condReads(e.when, r);
      effectReads(e.then, r);
      effectReads(e.else, r);
    }
}
function lineReads(l: Line, r: Reads): void {
  condReads(l.when, r);
  const texts = [l.text, ...Object.values(l.byCharacter ?? {}), ...Object.values(l.byLab ?? {})];
  if (l.speaker === 'COMPANION' || texts.some((t) => t?.includes('[companion]'))) r.vars.add('companion');
}

/**
 * What the engine reads at a resolve node (engine.ts runResolve). A unit test runs runResolve on a
 * recording proxy and checks every read is listed here, so this table can't drift from the code.
 */
export const RESOLVE_READS: Record<string, string[]> = {
  shelter: ['family_trust'],
  courier_fate: ['courier_plan', 'qte:C3_ESCAPE'],
  companion: ['companion', 'courier_fate', 'family_trust'],
  return_window: [],
  checkpoint: ['timeline_risk', 'ending'],
  c5_ripple_check: ['timeline_risk', 'ending'],
  ending: ['extraction_result', 'timeline_risk', 'companion_saved', 'ending'],
  demo_snapshot: ['device_integrity', 'historical_records'],
};
/**
 * Read on every step: the engine's ripple warnings at 40 and 50 (engine finish()), and the values the
 * in-walk checks read on every state (checks 4, 5, 14, T4), which are all set once, late, or rarely.
 */
const READ_EVERYWHERE = ['timeline_risk', 'ending', 'checkpoint_choice', 'return_window', 'courier_fate', 'courier_plan', 'companion', 'companion_saved'];
/** Values a check reads at one node (check 16 at C2_FAMILY; check 5 "Keep going at 40+" at CHECKPOINT). */
const CHECK_READS_AT: Record<string, string[]> = { C2_FAMILY: ['supplies'], CHECKPOINT: ['timeline_risk'] };

/**
 * What a node itself reads (no successors). Line conditions only change what is shown, not where the
 * story goes, so the path walk leaves them out (`withLines` false); line visibility is proved by a
 * focused walk per line instead (see `focusLine`).
 */
export function ownReads(pack: ContentPack, n: StoryNode, withLines = false): Reads {
  const r: Reads = { vars: new Set(), facts: new Set() };
  if (withLines) for (const l of linesOf(n)) lineReads(l, r);
  for (const b of branchesOf(n)) {
    effectReads(b.effects, r);
    if (typeof b.to !== 'string') b.to.forEach((x) => condReads(x.when, r));
  }
  if (n.kind === 'scene' || n.kind === 'card') effectReads(n.onEnter, r);
  if (n.kind === 'choice') n.options.forEach((o) => condReads(o.showWhen, r));
  if (n.kind === 'prompt') condReads(n.when, r);
  if (n.kind === 'resolve') for (const x of RESOLVE_READS[n.compute] ?? []) (x.includes(':') ? r.facts : r.vars).add(x);
  if (n.kind === 'science') {
    const p = pack.puzzles[n.puzzleId];
    [p.correctEffects, p.wrongEffects, p.rippleExtra, ...Object.values(p.bonus ?? {})].forEach((x) => effectReads(x, r));
  }
  if (n.kind === 'qte') {
    r.vars.add(`qte_mods.${n.qteId}`);
    r.vars.add('recoveries_left');
    if (n.qteId === 'S_EXTRACT') {
      ['device_integrity', 'intel', 'final_choice'].forEach((v) => r.vars.add(v));
      r.facts.add('qte:S_HELP');
    }
  }
  if (n.kind === 'ending') ['final_choice', 'companion', 'ending'].forEach((v) => r.vars.add(v)); // the recap reason
  for (const v of CHECK_READS_AT[n.id] ?? []) r.vars.add(v);
  return r;
}

export type Live = { vars: string[]; facts: string[] };

/**
 * For each node: the state variables and log facts that it or anything after it can read.
 * `extra` adds reads at given nodes (a focused walk adds one line's condition at its node).
 */
export function liveness(pack: ContentPack, extra?: Map<string, Condition[]>): Map<string, Live> {
  const live = new Map<string, Reads>();
  const succ = new Map<string, string[]>();
  for (const n of Object.values(pack.nodes)) {
    const r = ownReads(pack, n);
    READ_EVERYWHERE.forEach((v) => r.vars.add(v));
    for (const c of extra?.get(n.id) ?? []) condReads(c, r);
    live.set(n.id, r);
    succ.set(n.id, branchesOf(n).flatMap((b) => nextTargets(b.to)));
  }
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, l] of live)
      for (const t of succ.get(id) ?? []) {
        const o = live.get(t);
        if (!o) continue;
        for (const v of o.vars) if (!l.vars.has(v)) {
          l.vars.add(v);
          changed = true;
        }
        for (const f of o.facts) if (!l.facts.has(f)) {
          l.facts.add(f);
          changed = true;
        }
      }
  }
  return new Map([...live].map(([k, v]) => [k, { vars: [...v.vars].sort(), facts: [...v.facts].sort() }]));
}

// ---------------------------------------------------------------- meter abstraction (proved sound)
//
// Eyes on You and Device Power take many values, but the rules only compare them with a few numbers.
// For each node we compute its CRITICAL POINTS: the values where some comparison still ahead flips,
// worked back through every change the meter can get on the way (each change is a clamped, monotone
// function of the value, so a comparison after it is a plain threshold on the value now). Two values with
// no critical point between them answer every future comparison the same way, and every change maps them
// to values that again have no critical point between them, so merging them can't change anything the
// walk sees. (Extra points only make the walk finer, never wrong.) The tests check this against the exact
// walk.

export const ABSTRACT_METERS = ['suspicion', 'device_integrity', 'timeline_risk'] as const;
/** Comparisons the engine itself makes (engine.ts, toasts.ts RIPPLE_WARNINGS), by node kind or resolve. */
const ENGINE_THRESHOLDS: { m: Meter; at: (n: StoryNode) => boolean; b: number[] }[] = [
  { m: 'timeline_risk', at: () => true, b: [40, 50] }, // ripple warnings, checked after every step
  { m: 'timeline_risk', at: (n) => n.kind === 'resolve' && n.compute === 'checkpoint', b: [60] },
  { m: 'timeline_risk', at: (n) => n.kind === 'resolve' && (n.compute === 'c5_ripple_check' || n.compute === 'ending'), b: [55] },
  { m: 'device_integrity', at: (n) => n.kind === 'qte' && n.qteId === 'S_EXTRACT', b: [40] }, // difficulty and lab boost
];
type Meter = (typeof ABSTRACT_METERS)[number];
/** Sorted critical points; null means compare exactly. */
export type Bounds = number[] | null;

function comparisons(c: Condition | undefined, m: string, out: { b: number[]; exact: boolean }): void {
  if (!c) return;
  if ('var' in c) {
    if (c.var !== m) return;
    if (c.op === 'gte' || c.op === 'lt') out.b.push(c.value as number);
    else if (c.op === 'gt' || c.op === 'lte') out.b.push((c.value as number) + 1);
    else out.exact = true;
  } else if ('all' in c) c.all.forEach((x) => comparisons(x, m, out));
  else if ('any' in c) c.any.forEach((x) => comparisons(x, m, out));
  else if ('not' in c) comparisons(c.not, m, out);
}

type Step = { add: number } | { atLeast: number };
/** Every sequence of changes to meter m an effect list can make (both sides of each `when`). */
function sequences(es: Effect[] | undefined, m: string, conds: Condition[]): Step[][] {
  let out: Step[][] = [[]];
  for (const e of es ?? []) {
    if ('add' in e && e.add === m) out = out.map((q) => [...q, { add: e.by }]);
    else if ('macro' in e && m === 'suspicion') out = out.map((q) => [...q, { add: 10 }]);
    else if ('when' in e) {
      conds.push(e.when);
      const a = sequences(e.then, m, conds);
      const b = sequences(e.else, m, conds);
      out = out.flatMap((q) => [...a, ...b].map((r) => [...q, ...r]));
    }
  }
  return out;
}
// Clamp to 0–100 after each change (all three meters); Time Ripples never go down (effects.ts).
const applyFor = (m: string) => (v: number, steps: Step[]) =>
  steps.reduce((x, st) => {
    if (!('add' in st)) return Math.max(x, st.atLeast);
    const to = Math.max(0, Math.min(100, x + st.add));
    return m === 'timeline_risk' && to < x ? x : to;
  }, v);
let apply = applyFor('suspicion');

/** Each way through a node, as sequences of changes to meter m; and every condition the node evaluates. */
function nodeOutcomes(pack: ContentPack, n: StoryNode, m: string): { seqs: Step[][]; conds: Condition[] } {
  const conds: Condition[] = [];
  const seqs: Step[][] = [];
  const onEnter = n.kind === 'scene' || n.kind === 'card' ? sequences(n.onEnter, m, conds) : [[]];
  if (n.kind === 'science') {
    const p = pack.puzzles[n.puzzleId];
    const bonus = [[], ...Object.values(p.bonus ?? {}).flatMap((b) => sequences(b, m, conds))];
    const results: [Effect[], Effect[] | undefined][] = [
      [p.correctEffects, n.onCorrect.effects],
      [[...p.correctEffects, ...(p.rippleExtra ?? [])], (n.onRipple ?? n.onCorrect).effects],
      [p.wrongEffects, n.onWrong.effects],
    ];
    for (const [pe, be] of results)
      for (const a of sequences(pe, m, conds)) for (const bo of bonus) for (const c of sequences(be, m, conds)) seqs.push([...a, ...bo, ...c]);
  } else if (n.kind === 'scene' || n.kind === 'card') seqs.push(...onEnter);
  else for (const b of branchesOf(n)) seqs.push(...sequences(b.effects, m, conds));
  if (n.kind === 'resolve' && n.compute === 'demo_snapshot' && m === 'device_integrity') seqs.push([{ atLeast: 40 }]);
  for (const b of branchesOf(n)) if (typeof b.to !== 'string') b.to.forEach((x) => x.when && conds.push(x.when));
  if (n.kind === 'choice') n.options.forEach((o) => o.showWhen && conds.push(o.showWhen));
  if (n.kind === 'prompt' && n.when) conds.push(n.when);
  if (!seqs.length) seqs.push([]);
  return { seqs, conds };
}

export function meterBounds(pack: ContentPack, extra?: Map<string, Condition[]>): Map<string, Partial<Record<Meter, Bounds>>> {
  const nodes = Object.values(pack.nodes);
  const succ = new Map(nodes.map((n) => [n.id, branchesOf(n).flatMap((b) => nextTargets(b.to)).filter((t) => pack.nodes[t])]));
  const out = new Map<string, Partial<Record<Meter, Bounds>>>(nodes.map((n) => [n.id, {}]));
  for (const m of ABSTRACT_METERS) {
    apply = applyFor(m);
    const info = new Map<string, { seqs: Step[][]; own: Set<number>; exact: boolean }>();
    for (const n of nodes) {
      const { seqs, conds } = nodeOutcomes(pack, n, m);
      conds.push(...(extra?.get(n.id) ?? []));
      const o = { b: [] as number[], exact: false };
      conds.forEach((c) => comparisons(c, m, o));
      for (const e of ENGINE_THRESHOLDS) if (e.m === m && e.at(n)) o.b.push(...e.b);
      // A comparison inside the node may come after some of its changes: add its threshold through every prefix.
      const own = new Set<number>();
      for (const c of o.b)
        for (const q of seqs)
          for (let k = 0; k <= q.length; k++) {
            const t = threshold(q.slice(0, k), c);
            if (t !== null) own.add(t);
          }
      info.set(n.id, { seqs, own, exact: o.exact });
    }
    const crit = new Map(nodes.map((n) => [n.id, new Set(info.get(n.id)!.own)]));
    const exact = new Map(nodes.map((n) => [n.id, info.get(n.id)!.exact]));
    for (let changed = true; changed; ) {
      changed = false;
      for (const n of nodes) {
        const mine = crit.get(n.id)!;
        for (const t of succ.get(n.id)!) {
          if (exact.get(t) && !exact.get(n.id)) {
            exact.set(n.id, true);
            changed = true;
          }
          for (const c of crit.get(t)!)
            for (const q of info.get(n.id)!.seqs) {
              const v = threshold(q, c);
              if (v !== null && !mine.has(v)) {
                mine.add(v);
                changed = true;
              }
            }
        }
      }
    }
    for (const n of nodes) out.get(n.id)![m] = exact.get(n.id) ? null : [...crit.get(n.id)!].sort((a, b) => a - b);
  }
  return out;
}

/** The smallest value v in 0..100 with apply(v) ≥ c, or null when the answer is the same for every v. */
function threshold(steps: Step[], c: number): number | null {
  if (apply(0, steps) >= c || apply(100, steps) < c) return null;
  for (let v = 1; v <= 100; v++) if (apply(v, steps) >= c) return v;
  return null;
}

/**
 * Proof by brute force that the meter classes are closed under every change in the content: at every
 * node, for every meter, every pair of values in the same class (a) gives the same answer to every
 * comparison the node makes (also after part of its changes), and (b) lands in the same class at every
 * next node after every way through the node. Returns the counterexamples (empty = proved).
 */
export function meterSoundness(pack: ContentPack): string[] {
  const bounds = meterBounds(pack);
  const bad: string[] = [];
  for (const n of Object.values(pack.nodes))
    for (const m of ABSTRACT_METERS) {
      const b = bounds.get(n.id)![m];
      if (b === null || b === undefined) continue;
      apply = applyFor(m);
      const { seqs, conds } = nodeOutcomes(pack, n, m);
      const o = { b: [] as number[], exact: false };
      conds.forEach((c) => comparisons(c, m, o));
      for (const e of ENGINE_THRESHOLDS) if (e.m === m && e.at(n)) o.b.push(...e.b);
      const succ = branchesOf(n).flatMap((x) => nextTargets(x.to)).filter((t) => pack.nodes[t]);
      for (let v = 0; v < 100; v++) {
        const w = v + 1;
        if (abstractMeter(v, b) !== abstractMeter(w, b)) continue;
        for (const q of seqs) {
          for (let k = 0; k <= q.length; k++)
            for (const c of o.b) if ((apply(v, q.slice(0, k)) >= c) !== (apply(w, q.slice(0, k)) >= c)) bad.push(`${n.id} ${m}: ${v} and ${w} answer "≥ ${c}" differently`);
          for (const t of succ) {
            const bt = bounds.get(t)![m];
            if (bt && abstractMeter(apply(v, q), bt) !== abstractMeter(apply(w, q), bt)) bad.push(`${n.id} → ${t} ${m}: ${v} and ${w} land in different classes`);
          }
        }
      }
    }
  return bad;
}

/** The class of a meter value at a node: how many critical points are at or below it. */
export function abstractMeter(v: number, b: Bounds): number | string {
  if (!b) return v;
  let k = 0;
  while (k < b.length && b[k]! <= v) k++;
  return `c${k}`;
}

/** Nodes from which one of `targets` can be reached in the story graph (targets included). */
export function canReach(pack: ContentPack, targets: string[]): Set<string> {
  const ok = new Set(targets);
  for (let changed = true; changed; ) {
    changed = false;
    for (const n of Object.values(pack.nodes))
      if (!ok.has(n.id) && branchesOf(n).some((b) => nextTargets(b.to).some((t) => ok.has(t)))) {
        ok.add(n.id);
        changed = true;
      }
  }
  return ok;
}

/** Every fact any condition anywhere reads (the exact walk keys on all of them). */
function allFacts(pack: ContentPack): string[] {
  const all = new Set<string>();
  for (const n of Object.values(pack.nodes)) ownReads(pack, n, true).facts.forEach((f) => all.add(f));
  return [...all].sort();
}

function readVar(st: RunState, v: string): unknown {
  return v.startsWith('qte_mods.') ? st.qte_mods[v.slice(9) as never] : (st as unknown as Record<string, unknown>)[v];
}
function factValue(s: Session, f: string): unknown {
  const [kind, a, b] = f.split(':') as [string, string, string?];
  if (kind === 'chose') return s.logs.choiceLog.some((c) => c.optionId === a) ? 1 : 0;
  if (kind === 'has') return (a === 'record' ? s.state.historical_records : s.state.science_notes).includes(b!) ? 1 : 0;
  if (kind === 'qte') {
    for (let i = s.logs.qteLog.length - 1; i >= 0; i--) if (s.logs.qteLog[i]!.qteId === a) return s.logs.qteLog[i]!.result;
    return '';
  }
  for (let i = s.logs.puzzleLog.length - 1; i >= 0; i--) {
    const p = s.logs.puzzleLog[i]!;
    if (p.puzzleId === a) return `${p.result}/${p.firstTry}`;
  }
  return '';
}

// ---------------------------------------------------------------- data-derived rule facts

/** The most a list of effects can raise Time Ripples in one go. */
export function rippleAmount(effects: Effect[] | undefined): number {
  let n = 0;
  for (const e of effects ?? []) {
    if ('add' in e && e.add === 'timeline_risk' && e.by > 0) n += e.by;
    else if ('macro' in e) n += 15;
    else if ('when' in e) n += Math.max(rippleAmount(e.then), rippleAmount(e.else));
  }
  return n;
}
/** §4 / §8: the 25-point 🌀 choices, read from the content (not a hand list). */
export function twentyFivePointOptions(pack: ContentPack): Set<string> {
  const out = new Set<string>();
  for (const n of Object.values(pack.nodes)) if (n.kind === 'choice') for (const o of n.options) if (rippleAmount(o.effects) >= 25) out.add(o.id);
  return out;
}
/** Resolve computes that can set the Stuck ending (§7 "Who sets ending"). */
const STUCK_SETTERS = new Set(['checkpoint', 'c5_ripple_check', 'ending']);
/** Cast members who speak only in Part 2 (chapters m and s): they must not appear in Part 1 endings. */
export function part2People(pack: ContentPack): { id: string; names: string[] }[] {
  const part1 = new Set<string>();
  const part2 = new Set<string>();
  for (const n of Object.values(pack.nodes))
    for (const l of linesOf(n))
      if (typeof l.speaker === 'string' && CAST[l.speaker]) (['m', 's'].includes(n.chapter) ? part2 : ['endings', 'cards'].includes(n.chapter) ? new Set<string>() : part1).add(l.speaker);
  return [...part2]
    .filter((id) => !part1.has(id))
    .map((id) => ({ id, names: [...new Set([CAST[id]!.name, CAST[id]!.name.split(' ').at(-1)!])] }));
}

// ---------------------------------------------------------------- events and time

export function eventsFor(r: Request, opts: RunOptions): Event[] {
  switch (r.kind) {
    case 'lines':
    case 'card':
    case 'notice':
    case 'scienceResult':
    case 'ending':
      return [{ type: 'advanced' }];
    case 'contentNote':
    case 'prompt':
      return [
        { type: 'answeredPrompt', yes: true },
        { type: 'answeredPrompt', yes: false },
      ];
    case 'choice': {
      const ev: Event[] = r.options.map((o) => ({ type: 'chose', optionId: o.id, timedOut: false, atMs: 0 }));
      if (r.timerMs !== null && !opts.timersOff) ev.push({ type: 'chose', optionId: '', timedOut: true, atMs: r.timerMs });
      return ev;
    }
    case 'scienceCue':
      return [{ type: 'opened' }];
    case 'science':
      // The counting screen: the right counts, and one wrong set (every box left at 0).
      if (r.puzzle.tally) return [{ type: 'tallied', counts: r.puzzle.tally.answer }, { type: 'tallied', counts: r.puzzle.tally.answer.map(() => 0) }];
      return r.puzzle.answers.filter((a) => !a.eliminated).map((a) => ({ type: 'answered', answerId: a.slot }));
    case 'qte':
      return [
        { type: 'qteResult', success: true },
        { type: 'qteResult', success: false },
      ];
    case 'offerRecovery':
      return [
        { type: 'recoveryAnswer', use: true },
        { type: 'recoveryAnswer', use: false },
      ];
    case 'end':
      return [];
  }
}

/**
 * Check 7 time model (an estimate until the timed playtest): 150 words a minute read or heard, plus a
 * second per line, a few seconds per decision, 20 s per puzzle try and each QTE's own length.
 */
export const TIME_MODEL = { wordsPerSecond: 2.5, perLineMs: 1000, decisionMs: 4000, puzzleTryMs: 20000, qteLeadInMs: 3000, recapMs: 20000 };
const readMs = (t: string) => (words(t).length / TIME_MODEL.wordsPerSecond) * 1000;

export function estimateMs(r: Request): number {
  const M = TIME_MODEL;
  switch (r.kind) {
    case 'lines':
    case 'card':
      return r.lines.reduce((t, l) => t + M.perLineMs + readMs(l.text), r.kind === 'card' ? M.decisionMs : 0);
    case 'choice':
      return M.decisionMs + readMs([r.prompt, ...r.options.map((o) => o.label)].join(' '));
    case 'prompt':
    case 'contentNote':
    case 'notice':
    case 'offerRecovery':
    case 'scienceCue':
      return M.decisionMs;
    case 'science':
      return M.puzzleTryMs + readMs([r.puzzle.setup ?? '', r.puzzle.question, r.puzzle.tally?.equation ?? '', ...r.puzzle.answers.map((a) => a.text)].join(' '));
    case 'scienceResult':
      return M.decisionMs + readMs([r.noteCard, r.explain ?? ''].join(' '));
    case 'qte': {
      const s = r.spec;
      const ms = s.totalMs ?? (s.stages ?? 1) * (s.inputs ?? 1) * (s.perInputMs ?? 1500) + (s.pattern === 'staged' ? 3000 : 0);
      return M.qteLeadInMs + ms;
    }
    case 'ending':
      return M.recapMs;
    case 'end':
      return 0;
  }
}

// ---------------------------------------------------------------- the walk

const DEMO_FORBIDDEN = new Set(['c2', 'm', 's']);
const DEMO_ALLOWED = new Set(['CHEM_BATTERY', 'BATTLE_CARD', 'C6_FINAL', 'S_HELP', 'S_EXTRACT']);
const PART2_CHAPTERS = new Set(['m', 's']);

type Ctx = {
  pack: ContentPack;
  cfg: WalkConfig;
  live: Map<string, Live>;
  bounds: Map<string, Partial<Record<Meter, Bounds>>>;
  /** Key on the run state from before a puzzle's effects (only lines read it: focused walks). */
  keyBefore: boolean;
  exact: boolean;
  allFacts: string[];
  twentyFive: Set<string>;
  part2: { id: string; names: string[] }[];
  chem: Set<string>;
  phys: Set<string>;
  c6Cache: Map<string, string[]>;
};

function keyOf(s: Session, x: Ctx): string {
  const l = x.live.get(s.nodeId);
  const vars = x.exact ? (STATE_KEYS as readonly string[]) : (l?.vars ?? []);
  const facts = x.exact ? x.allFacts : (l?.facts ?? []);
  const bnd = x.exact ? undefined : x.bounds.get(s.nodeId);
  const vals = vars.map((v) => {
    const val = readVar(s.state, v);
    const b = bnd?.[v as Meter];
    return b === undefined ? val : abstractMeter(val as number, b);
  });
  const before = (x.exact || x.keyBefore) && s.interaction?.stateBefore ? vars.map((v) => readVar(s.interaction!.stateBefore!, v)) : null;
  let chem = 0;
  let phys = 0;
  for (const p of s.logs.puzzleLog) {
    if (x.chem.has(p.puzzleId)) chem++;
    if (x.phys.has(p.puzzleId)) phys++;
  }
  const took25 = s.logs.choiceLog.some((c) => x.twentyFive.has(c.optionId));
  const it = s.interaction;
  return JSON.stringify([
    s.nodeId,
    s.phase,
    s.after?.to,
    s.pendingNotices,
    s.noticesShown,
    s.skipHard,
    s.labBoostUsed,
    it ? [it.attempt, it.eliminated, it.answers, it.feedback, it.hintsShown] : null,
    vals,
    facts.map((f) => factValue(s, f)),
    before,
    chem,
    phys,
    took25,
  ]);
}

/** 64-bit hash of a key (two independent 32-bit hashes), so millions of states fit in memory. */
function hash64(t: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x9747b28c;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ c, 0x5bd1e995);
    h2 ^= h2 >>> 15;
  }
  return (h1 >>> 0).toString(36) + ':' + (h2 >>> 0).toString(36);
}

function add(res: WalkResult, check: string, msg: string): void {
  let set = res.findings.get(check);
  if (!set) res.findings.set(check, (set = new Set()));
  set.add(msg);
}

const isPart1End = (st: RunState) => st.ending !== 'unset' && !st.return_window && st.checkpoint_choice !== 'keep_going';

/** Observe one produced step (kept or merged): this is what makes merged steps count. */
function observe(res: WalkResult, x: Ctx, parent: StepResult | null, ev: Event | null, r: StepResult): void {
  const { pack, cfg } = x;
  const s = r.session;
  // nodes entered by this step (the walker keeps visitedNodes empty between steps)
  const entered = s.logs.visitedNodes;
  entered.forEach((v) => res.visited.add(v));
  for (const c of r.changes) {
    if (c.kind === 'unlock') (c.what === 'record' ? res.records : res.notes).add(c.id);
    else if (c.kind === 'meter' || c.kind === 'set') res.written.add(c.key);
    else if (c.kind === 'qteMod') res.written.add('qte_mods');
    if (c.kind === 'set' && c.key === 'ending' && c.to === 'stuck') {
      const setter = entered.find((id) => {
        const n = pack.nodes[id];
        return n?.kind === 'resolve' && STUCK_SETTERS.has(n.compute);
      });
      if (setter) res.stuckAt.add(setter);
    }
  }
  s.logs.visitedNodes = [];
  if (r.changes.some((c) => c.kind === 'unlock' && c.what === 'record')) res.written.add('historical_records');
  if (r.changes.some((c) => c.kind === 'unlock' && c.what === 'note')) res.written.add('science_notes');

  const st = s.state;
  // check 5: values in range and consistent
  for (const [k, [lo, hi]] of Object.entries(METER_RANGES)) {
    const v = (st as unknown as Record<string, number>)[k]!;
    if (v < lo || v > hi) add(res, '5', `${k}=${v} out of range`);
  }
  if (st.courier_plan === 'stay' && st.courier_fate !== 'unknown' && st.courier_fate !== 'lost') add(res, '5', 'courier_fate inconsistent with courier_plan=stay');
  if (st.companion_saved && st.companion === 'none' && st.return_window) add(res, '5', 'companion saved without a companion');
  const node = pack.nodes[s.nodeId] as StoryNode | undefined;
  if (node) {
    if (cfg.mode === 'demo' && DEMO_FORBIDDEN.has(node.chapter) && !DEMO_ALLOWED.has(node.id) && !node.id.startsWith('S2_')) add(res, 'T4', `demo entered ${node.id}`);
    if (st.checkpoint_choice === 'end_here' && PART2_CHAPTERS.has(node.chapter)) add(res, 'T4', `short path entered ${node.id}`);
    if (st.ending !== 'unset' && PART2_CHAPTERS.has(node.chapter) && !st.return_window && st.checkpoint_choice !== 'keep_going' && cfg.mode === 'full')
      add(res, 'T4', `a Part 1 ending entered ${node.id}`);
  }
  const req = r.request;
  if (req.kind === 'choice' && req.id === 'CHECKPOINT' && st.timeline_risk >= 40 && req.options.some((o) => o.id === 'CHECKPOINT_B'))
    add(res, '5', 'Keep going offered at 40+ Time Ripples');
  if (req.kind === 'choice' && req.id === 'C2_FAMILY' && st.supplies < 1) add(res, '16', `supplies ${st.supplies} at C2`);
  if (req.kind === 'lines' || req.kind === 'card') {
    const part1End = isPart1End(st);
    const sit = res.situations.get(s.nodeId) ?? new Set<Risk>();
    if (st.courier_fate === 'lost') sit.add('lost');
    if (part1End) sit.add('part1');
    if (cfg.mode === 'demo') sit.add('demo');
    res.situations.set(s.nodeId, sit);
    for (const l of req.lines) {
      res.shownLines.add(l.id);
      if (cfg.mode === 'demo' && l.speakerKey === 'TOMAS') add(res, '4', `Tomás speaks in the demo (${l.id})`);
      if (st.courier_fate === 'lost' && l.speakerKey === 'JONAH') add(res, '4', `Jonah speaks after he stayed (${l.id})`);
      if (part1End)
        for (const p of x.part2)
          if (l.speakerKey === p.id || p.names.some((nm) => new RegExp(`\\b${nm}\\b`).test(l.text)))
            add(res, '4', `Part 2 person ${p.id} in a Part 1 ending (${l.id})`);
      if (/\[[^\]]*\]/.test(l.text)) add(res, 'T2', `unresolved placeholder in ${l.id}: "${l.text}"`);
    }
  }
  if (req.kind === 'scienceResult' && req.result === 'wrong') res.wrongResults.add(req.puzzleId);

  if (!parent || !ev) return;
  const pr = parent.request;
  const raised = r.changes.some((c) => c.kind === 'meter' && c.key === 'timeline_risk' && c.to > c.from);
  // T5: a 🌀 marker on exactly the options and answers that raise Time Ripples
  if (pr.kind === 'choice' && ev.type === 'chose' && !ev.timedOut) {
    const o = pr.options.find((q) => q.id === ev.optionId)!;
    if (raised && !o.ripple) add(res, 'T5', `${o.id} raised Time Ripples without a 🌀 marker`);
    if (raised && o.ripple) res.rippleRaised.add(o.id);
  }
  if (pr.kind === 'science' && ev.type === 'answered') {
    const a = pr.puzzle.answers.find((q) => q.slot === ev.answerId)!;
    const id = `${pr.puzzle.id}.${a.slot}`;
    if (raised && !a.ripple) add(res, 'T5', `${id} raised Time Ripples without a 🌀 marker`);
    if (raised && a.ripple) res.rippleRaised.add(id);
  }
  // check 3 / WP-11: every ending is reached straight from an epilogue line
  if (req.kind === 'ending') {
    const pn = pack.nodes[parent.session.nodeId];
    const fromEpilogue = pn?.kind === 'scene' && nextTargets(pn.next).includes(s.nodeId) && pr.kind === 'lines';
    if (!fromEpilogue) add(res, '3', `${req.ending} (${s.nodeId}) reached with no epilogue line before it (from ${parent.session.nodeId})`);
  }
}

/** Check 13: what each C6 option leads to, by legal play up to the final escape. */
function c6Outcomes(x: Ctx, r: StepResult): Map<string, { saved: number[]; ease: number[]; calm: number[]; power: number[] }> {
  const out = new Map<string, { saved: number[]; ease: number[]; calm: number[]; power: number[] }>();
  if (r.request.kind !== 'choice') return out;
  const base = r.session.state;
  for (const o of r.request.options) {
    const m = { saved: [] as number[], ease: [] as number[], calm: [] as number[], power: [] as number[] };
    let frontier: StepResult[] = [step(x.pack, r.session, { type: 'chose', optionId: o.id, timedOut: false, atMs: 0 }, x.cfg.opts)];
    for (let depth = 0; depth < 60 && frontier.length; depth++) {
      const next: StepResult[] = [];
      for (const q of frontier) {
        const req = q.request;
        const done = (req.kind === 'qte' && req.spec.id === 'S_EXTRACT') || req.kind === 'ending' || req.kind === 'end';
        if (done) {
          const st = q.session.state;
          m.saved.push(st.companion_saved ? 1 : 0);
          // No escape at all (C6 Y) is the hardest possible escape.
          m.ease.push(req.kind === 'qte' ? -(req.spec.difficulty ?? 0) : st.return_window ? 0 : -99);
          m.calm.push(-(st.timeline_risk - base.timeline_risk));
          m.power.push(st.device_integrity - base.device_integrity);
          continue;
        }
        for (const ev of eventsFor(req, x.cfg.opts)) next.push(step(x.pack, q.session, ev, x.cfg.opts));
      }
      frontier = next;
    }
    out.set(o.id, m);
  }
  return out;
}

function dominance(outs: Map<string, { saved: number[]; ease: number[]; calm: number[]; power: number[] }>): string[] {
  const found: string[] = [];
  const range = (a: number[]) => [Math.min(...a), Math.max(...a)] as const;
  for (const [p, mp] of outs)
    for (const [q, mq] of outs) {
      if (p === q || !mp.saved.length || !mq.saved.length) continue;
      const atLeast = (['saved', 'ease', 'calm', 'power'] as const).every((k) => {
        const [pl, ph] = range(mp[k]);
        const [ql, qh] = range(mq[k]);
        return pl >= ql && ph >= qh;
      });
      if (atLeast) found.push(`${p} is at least as good as ${q} on every measure (companion saved, escape difficulty, Time Ripples, Device Power)`);
    }
  return found;
}

export type WalkOptions = {
  limit?: number;
  exact?: boolean;
  /** Configs to look focus-job labels up in, besides CONFIGS() (fixtures). */
  configs?: WalkConfig[];
  /** Start after these events (legal play from the start): one subtree of the walk. */
  prefix?: Event[];
  /**
   * Don't expand states at this node's choice: report the event prefix of each of their options in
   * `frontier` instead, so other workers can walk them. Each distinct state there is reported once, with
   * every option, so nothing is lost.
   */
  frontierAt?: string;
  /**
   * Focused walk: also key on these conditions at these nodes, stop once `stopWhen` is true, and don't
   * expand states that can no longer reach any of `target` nodes (they can't show what we look for).
   */
  focus?: { conds: Map<string, Condition[]>; stopWhen: (r: StepResult) => boolean; target?: string[] };
};

function terminalSummary(x: Ctx, r: StepResult): Omit<Terminal, 'estMs'> {
  const s = r.session;
  const st = s.state;
  const req = r.request as Extract<Request, { kind: 'ending' }>;
  let chem = 0;
  let phys = 0;
  for (const p of s.logs.puzzleLog) {
    if (x.chem.has(p.puzzleId)) chem++;
    if (x.phys.has(p.puzzleId)) phys++;
  }
  return {
    ending: req.ending,
    recapWhy: req.recap.why,
    rippleSources: req.recap.rippleSources.length,
    kind: x.cfg.mode === 'demo' ? 'demo' : st.return_window ? 'full' : 'short',
    chem,
    phys,
    took25: s.logs.choiceLog.some((c) => x.twentyFive.has(c.optionId)),
    part2: st.checkpoint_choice === 'keep_going',
    returnWindow: st.return_window,
  };
}

/**
 * Depth-first over the state graph. Each new state gets an id; every transition is recorded so check 7
 * can find the shortest and longest estimated run to each end state afterwards (a DP over the graph).
 */
export function walk(pack: ContentPack, cfg: WalkConfig, wo: WalkOptions = {}): WalkResult {
  const limit = wo.limit ?? 8_000_000;
  const x: Ctx = {
    pack,
    cfg,
    live: liveness(pack, wo.focus?.conds),
    bounds: meterBounds(pack, wo.focus?.conds),
    keyBefore: !!wo.focus,
    exact: !!wo.exact,
    allFacts: allFacts(pack),
    twentyFive: twentyFivePointOptions(pack),
    part2: part2People(pack),
    chem: new Set(Object.values(pack.puzzles).filter((p) => p.discipline === 'chemistry' && !p.practice).map((p) => p.id)),
    phys: new Set(Object.values(pack.puzzles).filter((p) => p.discipline === 'physics').map((p) => p.id)),
    c6Cache: new Map(),
  };
  const res: WalkResult = {
    config: cfg,
    terminals: [],
    samples: [],
    visited: new Set(),
    states: 0,
    errors: [],
    shownLines: new Set(),
    findings: new Map(),
    stuckAt: new Set(),
    records: new Set(),
    notes: new Set(),
    written: new Set(),
    rippleRaised: new Set(),
    wrongResults: new Set(),
    frontier: [],
    situations: new Map(),
  };
  const ids = new Map<string, number>();
  const cost: number[] = [];
  const eFrom: number[] = [];
  const eTo: number[] = [];
  const terminalIds: { id: number; summary: string }[] = [];
  const summaries = new Map<string, Omit<Terminal, 'estMs'>>();

  // A prefix of events (legal play from the start) lets several workers each walk one subtree.
  let first = start(pack, cfg.character, cfg.mode, cfg.opts);
  observe(res, x, null, null, first);
  let prefixMs = 0;
  for (const ev of wo.prefix ?? []) {
    prefixMs += estimateMs(first.request);
    const next = step(pack, first.session, ev, cfg.opts);
    observe(res, x, first, ev, next);
    first = next;
  }
  const stack: { r: StepResult; id: number; path?: Event[] }[] = [];
  const track = !!wo.frontierAt;
  const reach = wo.focus?.target ? canReach(pack, wo.focus.target) : null;
  const admit = (r: StepResult, path?: Event[]): number | null => {
    const k = hash64(keyOf(r.session, x));
    const known = ids.get(k);
    if (known !== undefined) return known;
    const id = cost.length;
    ids.set(k, id);
    cost.push(estimateMs(r.request));
    stack.push({ r, id, path });
    return null;
  };
  admit(first, track ? [...(wo.prefix ?? [])] : undefined);
  cost[0]! += prefixMs;
  while (stack.length) {
    const { r, id, path } = stack.pop()!;
    if (++res.states > limit) {
      res.errors.push(`state limit ${limit} reached`);
      break;
    }
    const req = r.request;
    if (track && req.kind === 'choice' && req.id === wo.frontierAt) {
      // one job per option; the step into each option is observed by that job
      for (const ev of eventsFor(req, cfg.opts)) res.frontier.push([...path!, ev]);
      continue;
    }
    if (req.kind === 'ending') {
      const sum = terminalSummary(x, r);
      const sk = JSON.stringify(sum);
      if (!summaries.has(sk)) {
        summaries.set(sk, sum);
        if (res.samples.length < 400) res.samples.push(r.session);
      }
      terminalIds.push({ id, summary: sk });
    }
    if (req.kind === 'choice' && req.id === 'C6_FINAL' && !cfg.opts.classroomMode) {
      const st = r.session.state;
      const ck = JSON.stringify([st.intel, st.device_integrity, st.timeline_risk, st.recoveries_left, st.qte_mods.S_HELP, req.options.map((o) => o.id)]);
      if (!x.c6Cache.has(ck)) x.c6Cache.set(ck, dominance(c6Outcomes(x, r)));
      for (const f of x.c6Cache.get(ck)!) add(res, '13', f);
    }
    const evs = eventsFor(req, cfg.opts);
    if (!evs.length && req.kind !== 'end') add(res, '6', `dead end at ${r.session.nodeId} (${req.kind}): nothing the player can do`);
    for (const ev of evs) {
      let child: StepResult;
      try {
        child = step(pack, r.session, ev, cfg.opts);
      } catch (e) {
        res.errors.push(`${r.session.nodeId}/${r.session.phase.p} ${JSON.stringify(ev)}: ${(e as Error).message}`);
        continue;
      }
      observe(res, x, r, ev, child);
      if (wo.focus?.stopWhen(child)) {
        res.focusHit = child;
        return res;
      }
      if (reach && !reach.has(child.session.nodeId)) continue;
      const before = cost.length;
      const known = admit(child, track ? [...path!, ev] : undefined);
      eFrom.push(id);
      eTo.push(known ?? before);
    }
  }

  // Check 7: shortest and longest estimated time from the start to each end state (Kahn order).
  const n = cost.length;
  const indeg = new Int32Array(n);
  for (const t of eTo) indeg[t]!++;
  const off = new Int32Array(n + 1);
  for (const f of eFrom) off[f + 1]!++;
  for (let i = 0; i < n; i++) off[i + 1]! += off[i]!;
  const adj = new Int32Array(eTo.length);
  const fill = off.slice(0, n);
  for (let e = 0; e < eFrom.length; e++) adj[fill[eFrom[e]!]!++] = eTo[e]!;
  const lo = new Float64Array(n).fill(Infinity);
  const hi = new Float64Array(n).fill(-Infinity);
  if (n) {
    lo[0] = cost[0]!;
    hi[0] = cost[0]!;
  }
  const queue: number[] = [];
  for (let i = 0; i < n; i++) if (indeg[i] === 0) queue.push(i);
  let done = 0;
  for (let q = 0; q < queue.length; q++) {
    const u = queue[q]!;
    done++;
    for (let e = off[u]!; e < off[u + 1]!; e++) {
      const v = adj[e]!;
      if (lo[u]! + cost[v]! < lo[v]!) lo[v] = lo[u]! + cost[v]!;
      if (hi[u]! + cost[v]! > hi[v]!) hi[v] = hi[u]! + cost[v]!;
      if (--indeg[v]! === 0) queue.push(v);
    }
  }
  if (done < n) add(res, '7', `the state graph has a loop (${n - done} states): a run might never end`);
  const span = new Map<string, [number, number]>();
  for (const t of terminalIds) {
    const cur = span.get(t.summary) ?? [Infinity, -Infinity];
    span.set(t.summary, [Math.min(cur[0], lo[t.id]!), Math.max(cur[1], hi[t.id]!)]);
  }
  for (const [sk, sum] of summaries) res.terminals.push({ ...sum, estMs: span.get(sk)! });
  return res;
}

/** Merge the subtree walks of one config into one result (a union: every run in any part is a legal run). */
export function mergeWalks(parts: WalkResult[]): WalkResult {
  const out = parts[0]!;
  for (const p of parts.slice(1)) {
    out.states += p.states;
    out.errors.push(...p.errors);
    for (const k of ['visited', 'shownLines', 'stuckAt', 'records', 'notes', 'written', 'rippleRaised', 'wrongResults'] as const) p[k].forEach((v) => out[k].add(v));
    for (const [c, fs] of p.findings) for (const f of fs) add(out, c, f);
    for (const [n, rs] of p.situations) {
      const mine = out.situations.get(n) ?? new Set<Risk>();
      rs.forEach((r) => mine.add(r));
      out.situations.set(n, mine);
    }
    for (const t of p.terminals) {
      const { estMs, ...sum } = t;
      const had = out.terminals.find((u) => JSON.stringify({ ...u, estMs: 0 }) === JSON.stringify({ ...sum, estMs: 0 }));
      if (had) had.estMs = [Math.min(had.estMs[0], estMs[0]), Math.max(had.estMs[1], estMs[1])];
      else out.terminals.push(t);
    }
    for (const s of p.samples) if (out.samples.length < 400) out.samples.push(s);
  }
  return out;
}

/** WalkResult ⇄ plain JSON, to pass between worker threads. */
export function walkToJson(r: WalkResult): unknown {
  return JSON.parse(
    JSON.stringify(r, (_k, v: unknown) => (v instanceof Set ? { __set: [...v] } : v instanceof Map ? { __map: [...v] } : v)),
  );
}
export function walkFromJson(j: unknown): WalkResult {
  return JSON.parse(JSON.stringify(j), (_k, v: unknown) => {
    if (v && typeof v === 'object' && '__set' in v) return new Set((v as { __set: unknown[] }).__set);
    if (v && typeof v === 'object' && '__map' in v) return new Map((v as { __map: [unknown, unknown][] }).__map);
    return v;
  }) as WalkResult;
}

// ---------------------------------------------------------------- the checks

export const CHECK_TITLES: Record<string, string> = {
  '1': 'every target exists; every node and every line variant is reached by legal play',
  '2': 'every character reaches every ending (full: 5, demo: all but Home Early)',
  '3': 'every ending is explained (recap reason, Stuck ripple sources, an epilogue line)',
  '4': "nobody appears whom the player hasn't met (demo, Jonah after he stayed, Part 1 epilogues)",
  '5': 'no impossible state',
  '6': 'every QTE failure lets the story go on (no dead ends)',
  '7': 'every path completes, within the time budget (estimate)',
  '8': 'the story graph is generated from the same data',
  '9': 'science per run (chemistry + physics)',
  '10': 'readability of science text and ⚠️ safety lines',
  '11': 'every variable is written somewhere and read somewhere',
  '12': 'timeouts never pick a harmful or character-only option',
  '13': 'no C6 option is at least as good as another on every measure',
  '14': 'Stuck reachable at every limit, never without a 25-point 🌀 choice',
  '15': 'correct-answer slots spread; every ✗ path reachable for Morgan and Ellis',
  '16': 'supplies ≥ 1 at C2',
  T1: 'every asset, speaker, expression, placeholder and node ID exists',
  T2: 'every line is at most 28 words (every variant, longest name)',
  T3: 'every record and note can be unlocked and has journal text; §5e wording present',
  T4: 'demo and short paths stay on their side',
  T5: 'every 🌀 marker matches effects that raise Time Ripples, and the reverse',
};
export const CHECK_ORDER = [...Array.from({ length: 16 }, (_, i) => String(i + 1)), 'T1', 'T2', 'T3', 'T4', 'T5'];

export type CheckResult = { id: string; failures: string[]; info: string[]; ran: boolean };

export function newChecks(): Map<string, CheckResult> {
  return new Map(CHECK_ORDER.map((id) => [id, { id, failures: [], info: [], ran: false }]));
}

export const CONFIGS = (): WalkConfig[] => {
  const out: WalkConfig[] = [];
  for (const character of CHARACTERS)
    for (const mode of ['full', 'demo'] as RunMode[]) {
      out.push({ character, mode, label: `${character}/${mode}/classroom`, opts: { timersOff: true, classroomMode: true, contentNotes: true } });
      out.push({ character, mode, label: `${character}/${mode}/timers`, opts: { timersOff: false, classroomMode: false, contentNotes: true } });
    }
  return out;
};

export const ALL_ENDINGS: EndingId[] = ['home_early', 'stuck', 'stranded', 'protector', 'observer'];
/** §0 target lengths in minutes ("about"); check 7 fails above the top of the range + 25 %. */
export const TIME_BUDGET_MIN: Record<PathKind, number> = { short: 14, full: 27, demo: 13 };

/**
 * Keys the shell reads (outside src/core): the compass screen (Overlays.tsx: suspicion, timeline_risk,
 * device_integrity, supplies), the People page (FieldNotes.tsx: family_trust, courier_trust), the journal
 * (historical_records, science_notes) and the Director (character_id, run_mode, companion, courier_fate).
 */
export const SHELL_READS = [
  'suspicion', 'timeline_risk', 'device_integrity', 'supplies', 'family_trust', 'courier_trust',
  'historical_records', 'science_notes', 'character_id', 'run_mode', 'companion', 'courier_fate',
];

/** Run fn with a session whose state records every key read and written. */
export function recordAccess(s: Session, fn: (s: Session) => void): { reads: Set<string>; writes: Set<string> } {
  const reads = new Set<string>();
  const writes = new Set<string>();
  const target = clone(s.state) as unknown as Record<string, unknown>;
  const state = new Proxy(target, {
    get(t, k) {
      if (typeof k === 'string') reads.add(k);
      return t[k as string];
    },
    set(t, k, v) {
      if (typeof k === 'string') writes.add(k);
      t[k as string] = v;
      return true;
    },
  }) as unknown as RunState;
  try {
    fn({ ...clone(s), state });
  } catch {
    // a read that throws (e.g. a resolve that doesn't apply here) still counts what it read
  }
  return { reads, writes };
}
export const recordReads = (s: Session, fn: (s: Session) => void): Set<string> => recordAccess(s, fn).reads;

/** Keys the core's code reads (recap, ending order, escape difficulty and ladder, resolve nodes) on these sessions. */
export function codeReads(pack: ContentPack, sessions: Session[]): Set<string> {
  const out = new Set<string>();
  const merge = (x: Set<string>) => x.forEach((k) => out.add(k));
  for (const s of sessions) {
    merge(recordReads(s, (p) => buildRecap(pack, p)));
    merge(recordReads(s, (p) => resolveEndingId(p)));
    merge(recordReads(s, (p) => extractDifficulty(p)));
    merge(recordReads(s, (p) => extractRetry(p)));
    merge(recordReads(s, (p) => canOfferRecovery('stealth', p)));
    for (const id of Object.keys(RESOLVE_READS)) merge(recordReads({ ...s, state: { ...s.state, ending: 'unset' } }, (p) => runResolve(pack, p, id, [])));
  }
  return out;
}

export type NarrativeOptions = {
  configs?: WalkConfig[];
  /** Endings each walk must reach (default: §11 check 2). */
  expectEndings?: { full: EndingId[]; demo: EndingId[] };
  /** Check 7 budget in minutes; null skips the budget (fixtures). */
  budget?: Record<PathKind, number> | null;
  /** Require Stuck at each limit in full timers walks (check 14 first half). Default true. */
  requireStuckEverywhere?: boolean;
  walk?: WalkOptions;
  /** Walks already run (e.g. in worker threads), one per config, in `configs` order. */
  walks?: WalkResult[];
  /**
   * Results of the focused walks (FocusJob.key → hit), run elsewhere (e.g. worker threads). When given,
   * no focused walks run here.
   */
  focusResults?: Map<string, boolean>;
};

export type MissingLine = { key: string; lineId: string; nodeId: string; variant: string; characters: CharacterId[]; line: Line };

/** Line variants (base, per-girl, lab) that no walk showed. Lines the engine can never show are left out. */
export function missingLines(pack: ContentPack, configs: WalkConfig[], shownBy: Map<CharacterId, Set<string>>): MissingLine[] {
  const out: MissingLine[] = [];
  const characters = [...new Set(configs.map((c) => c.character))];
  for (const n of Object.values(pack.nodes)) {
    // The tutorial practice QTE can't fail (engine.ts qteResult), so its fail lines never show.
    const never = n.kind === 'qte' && pack.qtes[n.qteId].category === 'practice' ? new Set((n.onFail.lines ?? []).map((l) => l.id)) : new Set<string>();
    for (const l of linesOf(n)) {
      if (never.has(l.id)) continue;
      const byVariant = new Map<string, CharacterId[]>();
      for (const c of characters) {
        if (l.onlyFor && !l.onlyFor.includes(c)) continue;
        const [t1, t2] = pack.characters[c].teammates;
        const lab = l.byLab?.[t1] ?? l.byLab?.[t2];
        const raw = lab || l.byCharacter?.[c] || l.text;
        if (!raw) continue;
        const v = lab ? 'lab variant' : l.byCharacter?.[c] ? `${c} variant` : 'base text';
        byVariant.set(v, [...(byVariant.get(v) ?? []), c]);
      }
      for (const [v, cs] of byVariant)
        if (!cs.some((c) => shownBy.get(c)?.has(l.id))) out.push({ key: `${l.id}|${v}`, lineId: l.id, nodeId: n.id, variant: v, characters: cs, line: l });
    }
  }
  return out;
}

/**
 * A focused walk (legal play) about one line. 'show': can it be shown at all (its variant)? A risk: can
 * it be shown in that bad situation (check 4)? Several jobs may share a key (one per config): any hit
 * answers it.
 */
export type FocusJob = { key: string; label: string; lineId: string; nodeId: string; kind: 'show' | Risk };

function lineFlags(l: Line, mode: RunMode, character: CharacterId): boolean {
  return !(l.fullOnly && mode === 'demo') && !(l.demoOnly && mode === 'full') && (!l.onlyFor || l.onlyFor.includes(character));
}

/**
 * The focused walks the path walks call for: one per line variant they never showed, and one per line
 * that might show someone the player hasn't met where the path key can't tell (its condition reads
 * something the path key leaves out, at a node where the bad situation does happen).
 */
export function focusJobs(pack: ContentPack, configs: WalkConfig[], walks: WalkResult[]): FocusJob[] {
  const jobs: FocusJob[] = [];
  const shownBy = new Map<CharacterId, Set<string>>();
  walks.forEach((w, i) => {
    const c = configs[i]!.character;
    if (!shownBy.has(c)) shownBy.set(c, new Set());
    w.shownLines.forEach((l) => shownBy.get(c)!.add(l));
  });
  for (const m of missingLines(pack, configs, shownBy))
    for (const c of configs)
      if (m.characters.includes(c.character) && !c.opts.classroomMode && lineFlags(m.line, c.mode, c.character))
        jobs.push({ key: m.key, label: c.label, lineId: m.lineId, nodeId: m.nodeId, kind: 'show' });
  const live = liveness(pack);
  const p2 = part2People(pack);
  walks.forEach((w, i) => {
    const cfg = configs[i]!;
    if (cfg.opts.classroomMode) return; // its runs are a subset of the timers walk's
    for (const [nodeId, sits] of w.situations) {
      const node = pack.nodes[nodeId]!;
      const l0 = live.get(nodeId)!;
      for (const l of linesOf(node)) {
        if (!l.when || !lineFlags(l, cfg.mode, cfg.character)) continue;
        const r: Reads = { vars: new Set(), facts: new Set() };
        condReads(l.when, r);
        if ([...r.vars].every((v) => l0.vars.includes(v) || v === 'character_id' || v === 'run_mode') && [...r.facts].every((f) => l0.facts.includes(f))) continue;
        const sp = typeof l.speaker === 'string' ? l.speaker : '';
        const texts = [l.text, ...Object.values(l.byCharacter ?? {})].join(' ');
        const risks: Risk[] = [];
        if (sits.has('demo') && (sp === 'TOMAS' || sp === 'COMPANION')) risks.push('demo');
        if (sits.has('lost') && (sp === 'JONAH' || sp === 'COMPANION')) risks.push('lost');
        if (sits.has('part1') && (sp === 'COMPANION' || texts.includes('[companion]') || p2.some((p) => sp === p.id || p.names.some((nm) => texts.includes(nm)))))
          risks.push('part1');
        for (const k of risks) jobs.push({ key: `${k}|${l.id}|${cfg.label}`, label: cfg.label, lineId: l.id, nodeId, kind: k });
      }
    }
  });
  return jobs;
}

/** Walk options for a focus job: key on the line's condition, prune what can't reach it, stop on a hit. */
export function focusOn(pack: ContentPack, j: Pick<FocusJob, 'lineId' | 'nodeId' | 'kind'>): NonNullable<WalkOptions['focus']> {
  const line = linesOf(pack.nodes[j.nodeId]!).find((l) => l.id === j.lineId)!;
  const p2 = part2People(pack);
  const bad = (r: StepResult, l: { speakerKey: string; text: string }): boolean => {
    const st = r.session.state;
    if (j.kind === 'show') return true;
    if (j.kind === 'demo') return l.speakerKey === 'TOMAS';
    if (j.kind === 'lost') return st.courier_fate === 'lost' && l.speakerKey === 'JONAH';
    return isPart1End(st) && p2.some((p) => l.speakerKey === p.id || p.names.some((nm) => new RegExp(`\\b${nm}\\b`).test(l.text)));
  };
  return {
    conds: new Map([[j.nodeId, line.when ? [line.when] : []]]),
    target: [j.nodeId],
    stopWhen: (r) => (r.request.kind === 'lines' || r.request.kind === 'card') && r.request.lines.some((l) => l.id === j.lineId && bad(r, l)),
  };
}

/** Run one focus job: true when legal play shows the line (in the bad situation, for a risk job). */
export function runFocus(pack: ContentPack, j: FocusJob, wo: WalkOptions = {}): boolean {
  const cfg = CONFIGS().find((c) => c.label === j.label) ?? wo.configs?.find((c) => c.label === j.label);
  if (!cfg) throw new Error(`no config ${j.label}`);
  return !!walk(pack, cfg, { ...wo, focus: focusOn(pack, j) }).focusHit;
}

export function runNarrativeChecks(pack: ContentPack, o: NarrativeOptions = {}): { checks: Map<string, CheckResult>; results: WalkResult[]; failed: boolean } {
  const configs = o.configs ?? CONFIGS();
  const expect = o.expectEndings ?? { full: ALL_ENDINGS, demo: ALL_ENDINGS.filter((e) => e !== 'home_early') };
  const budget = o.budget === undefined ? TIME_BUDGET_MIN : o.budget;
  const checks = newChecks();
  const fail = (id: string, m: string) => checks.get(id)!.failures.push(m);
  const shownBy = new Map<CharacterId, Set<string>>();
  const info = (id: string, m: string) => checks.get(id)!.info.push(m);
  for (const id of ['1', '2', '3', '4', '5', '6', '7', '9', '11', '13', '14', '15', '16', 'T3', 'T4', 'T5']) checks.get(id)!.ran = true;

  const results: WalkResult[] = [];
  const visitedAll = new Set<string>();
  const recordsAll = new Set<string>();
  const notesAll = new Set<string>();
  const writtenAll = new Set<string>();
  const raisedAll = new Set<string>();
  const terminalsAll: Session[] = [];
  const times: Record<PathKind, number[]> = { short: [], full: [], demo: [] };
  for (const [ci, cfg] of configs.entries()) {
    const r = o.walks?.[ci] ?? walk(pack, cfg, o.walk);
    results.push(r);
    r.visited.forEach((v) => visitedAll.add(v));
    r.records.forEach((v) => recordsAll.add(v));
    r.notes.forEach((v) => notesAll.add(v));
    r.written.forEach((v) => writtenAll.add(v));
    r.rippleRaised.forEach((v) => raisedAll.add(v));
    let shown = shownBy.get(cfg.character);
    if (!shown) shownBy.set(cfg.character, (shown = new Set()));
    r.shownLines.forEach((v) => shown.add(v));
    for (const [id, fs] of r.findings) for (const f of fs) fail(id, `${cfg.label}: ${f}`);
    if (r.errors.length) fail('6', `${cfg.label}: ${r.errors.length} error(s), first: ${r.errors[0]}`);
    const endings = new Set(r.terminals.map((t) => t.ending));
    const missing = expect[cfg.mode].filter((e) => !endings.has(e));
    if (missing.length) fail('2', `${cfg.label}: ending(s) not reachable: ${missing.join(', ')}`);
    info('2', `${cfg.label}: ${r.states} states, ${r.terminals.length} end states (${[...endings].sort().join(', ')})`);
    terminalsAll.push(...r.samples);
    for (const t of r.terminals) {
      times[t.kind].push(...t.estMs);
      // check 3
      if (!t.recapWhy) fail('3', `${cfg.label}: a ${t.ending} ending has no recap reason`);
      if (t.ending === 'stuck' && t.rippleSources === 0) fail('3', `${cfg.label}: a Stuck recap lists no Time Ripples source`);
      // check 9. User decision 2 Dec 2026 (TODO.md §0): a demo that ends Stuck at the checkpoint needs only 2 chemistry.
      const earlyStuck = t.ending === 'stuck' && !t.returnWindow && !t.part2;
      const needChem = cfg.mode === 'demo' ? (earlyStuck ? 2 : 3) : t.part2 && t.returnWindow ? 5 : 3;
      const stuckAtCamp = t.ending === 'stuck' && t.part2 && !t.returnWindow; // before the battery (§8)
      if (!stuckAtCamp && (t.chem < needChem || t.phys < 1))
        fail('9', `${cfg.label}: a ${t.ending} run had ${t.chem} chemistry + ${t.phys} physics puzzles (needs ${needChem} + 1)`);
      // check 14 (second half)
      if (t.ending === 'stuck' && !t.took25) fail('14', `${cfg.label}: Stuck without any 25-point 🌀 choice`);
    }
    if ((o.requireStuckEverywhere ?? true) && cfg.mode === 'full' && !cfg.opts.classroomMode) {
      const setters = Object.values(pack.nodes).filter((n) => n.kind === 'resolve' && STUCK_SETTERS.has(n.compute)).map((n) => n.id);
      for (const id of setters) if (!r.stuckAt.has(id)) fail('14', `${cfg.label}: Stuck is not reachable at ${id}`);
    }
    // check 15 (second half): every ✗ path for Morgan and Ellis
    if (cfg.character !== 'rowan' && cfg.mode === 'full' && !cfg.opts.classroomMode) {
      const reached = new Set([...r.visited].flatMap((v) => (pack.nodes[v]?.kind === 'science' ? [(pack.nodes[v] as { puzzleId: string }).puzzleId] : [])));
      for (const id of reached) if (!r.wrongResults.has(id)) fail('15', `${cfg.label}: the ✗ result of ${id} is never reached`);
    }
  }
  info('14', `25-point 🌀 options from the content: ${[...twentyFivePointOptions(pack)].sort().join(', ')}`);

  // check 1: every node, and every line variant
  for (const id of Object.keys(pack.nodes)) if (!visitedAll.has(id)) fail('1', `node ${id} is never reached`);
  // A line the path walk never showed may still be reachable (the path key leaves out line conditions):
  // a focused walk that also keys on that line's condition settles it, by legal play.
  // Risky lines get the same treatment for check 4.
  const jobs = focusJobs(pack, configs, results);
  const hits = o.focusResults ?? new Map<string, boolean>();
  if (!o.focusResults)
    for (const j of jobs) if (!hits.get(j.key)) hits.set(j.key, runFocus(pack, j, { ...o.walk, configs }));
  const done = new Set<string>();
  for (const j of jobs) {
    if (done.has(j.key)) continue;
    done.add(j.key);
    const hit = !!hits.get(j.key);
    if (j.kind === 'show' && !hit) fail('1', `line ${j.key.replace('|', ' (')}) is never shown`);
    if (j.kind !== 'show' && hit) fail('4', `${j.label}: line ${j.lineId} shows someone the player hasn't met (${j.kind}; found by a focused walk)`);
  }
  const shows = jobs.filter((j) => j.kind === 'show');
  info('1', `focused walks: ${new Set(shows.map((j) => j.key)).size} line variant(s) the path walks didn't show, ${new Set(jobs.filter((j) => j.kind !== 'show').map((j) => j.key)).size} risky line(s) for check 4`);

  // check 7: path lengths
  for (const k of ['short', 'full', 'demo'] as PathKind[]) {
    const ts = times[k];
    if (!ts.length) continue;
    const lo = Math.min(...ts) / 60000;
    const hi = Math.max(...ts) / 60000;
    info('7', `${k} game: ${lo.toFixed(1)}–${hi.toFixed(1)} min (estimate; target about ${budget?.[k] ?? '?'} min; the timed playtest P8 decides)`);
    // The reading-speed model is a guess, so only fail when even the fastest run is far over the target.
    if (budget && lo > budget[k] * 1.5) fail('7', `even the fastest ${k} run is about ${lo.toFixed(1)} min, target about ${budget[k]} min`);
  }

  // T3: every record and note unlockable
  for (const id of Object.keys(pack.records)) if (!recordsAll.has(id)) fail('T3', `record ${id} is never unlocked`);
  for (const p of Object.values(pack.puzzles)) if (!notesAll.has(p.note)) fail('T3', `note ${p.note} is never unlocked`);

  // T5: every 🌀 marker raises Time Ripples somewhere (the reverse is checked on every step)
  for (const n of Object.values(pack.nodes))
    if (n.kind === 'choice') for (const op of n.options) if (raisesRipples(op.effects) && !op.hidden && visitedAll.has(n.id) && !raisedAll.has(op.id)) fail('T5', `${op.id} shows 🌀 but never raised Time Ripples`);
  for (const p of Object.values(pack.puzzles))
    for (const s of ['A', 'B', 'X'] as const)
      if (!isTally(p) && p.answers[s].verdict === 'ripple' && !raisedAll.has(`${p.id}.${s}`)) fail('T5', `${p.id}.${s} 🌀 answer never raised Time Ripples`);

  // check 11: written (seen in the walk) and read (content conditions, core code, the shell)
  const read = new Set<string>(SHELL_READS);
  for (const n of Object.values(pack.nodes)) ownReads(pack, n).vars.forEach((v) => read.add(v.split('.')[0]!));
  // Line conditions read state too (they change what is shown, e.g. the glowing-watch rumour).
  for (const n of Object.values(pack.nodes)) for (const l of linesOf(n)) varsRead(l.when, read);
  codeReads(pack, terminalsAll).forEach((v) => read.add(v));
  for (const k of STATE_KEYS) {
    if (k === 'character_id' || k === 'run_mode') continue; // set when the run starts
    if (!writtenAll.has(k)) fail('11', `${k} is never written`);
    if (!read.has(k)) fail('11', `${k} is never read`);
  }

  const failed = [...checks.values()].some((c) => c.failures.length);
  return { checks, results, failed };
}
