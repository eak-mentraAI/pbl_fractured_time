// Breadth-first walk of every legal input (TECH_SPEC §15). Reachability is proved by playing,
// never by setting state by hand. De-duplicates on node + run state + the log facts that content reads.
import type { CharacterId, Condition, ContentPack, Effect, EndingId, RunMode, StoryNode } from '../content/schema';
import { CHARACTERS } from '../content/schema';
import { start, step, type Event, type Request, type RunOptions, type StepResult } from './engine';
import type { ResolvedLine, Session } from './state';
import { branchesOf, linesOf } from './structure';
import { raisesRipples, varsWritten } from './effects';
import { varsRead } from './conditions';
import { METER_RANGES } from './state';

export type WalkConfig = { character: CharacterId; mode: RunMode; opts: RunOptions; label: string };
export type Terminal = { session: Session; ending: EndingId; recapWhy: string };
export type WalkResult = {
  config: WalkConfig;
  terminals: Terminal[];
  visited: Set<string>;
  states: number;
  errors: string[];
  lines: Map<string, ResolvedLine>; // every line shown, by id+text
  checks: string[]; // failures of in-walk checks
  stuckAt: Set<string>;
  records: Set<string>;
  notes: Set<string>;
};

type LogFacts = { chose: Set<string>; qte: Set<string>; puzzle: Set<string> };

/** Option/QTE/puzzle facts that some content condition reads; only these matter for de-duplication. */
export function referencedLogFacts(pack: ContentPack): LogFacts {
  const f: LogFacts = { chose: new Set(), qte: new Set(), puzzle: new Set() };
  const visitC = (c?: Condition): void => {
    if (!c) return;
    if ('chose' in c) f.chose.add(c.chose);
    else if ('qte' in c) f.qte.add(c.qte);
    else if ('puzzle' in c) f.puzzle.add(c.puzzle);
    else if ('all' in c) c.all.forEach(visitC);
    else if ('any' in c) c.any.forEach(visitC);
    else if ('not' in c) visitC(c.not);
  };
  const visitE = (es?: Effect[]): void =>
    es?.forEach((e) => {
      if ('when' in e) {
        visitC(e.when);
        visitE(e.then);
        visitE(e.else);
      }
    });
  for (const n of Object.values(pack.nodes)) {
    for (const l of linesOf(n)) visitC(l.when);
    for (const b of branchesOf(n)) {
      visitE(b.effects);
      if (typeof b.to !== 'string') b.to.forEach((x) => visitC(x.when));
    }
    if (n.kind === 'choice') n.options.forEach((o) => visitC(o.showWhen));
    if (n.kind === 'prompt') visitC(n.when);
  }
  for (const p of Object.values(pack.puzzles)) {
    visitE(p.correctEffects);
    visitE(p.wrongEffects);
    visitE(p.rippleExtra);
    Object.values(p.bonus ?? {}).forEach((b) => visitE(b));
  }
  // facts the recap and the engine read
  ['C3_LETTER_A', 'C4_AID_X', 'C4_AID_X_ford', 'M3_ROAD_A', 'C3_COURIER_B'].forEach((x) => f.chose.add(x));
  ['S_HELP', 'C3_ESCAPE', 'P0_HIDE', 'S_TRICK'].forEach((x) => f.qte.add(x));
  return f;
}

type Liveness = Map<string, { vars: Set<string>; facts: Set<string> }>;

/** For each node, the state variables and log facts that it or anything after it can read. */
export function liveness(pack: ContentPack): Liveness {
  const own = new Map<string, { vars: Set<string>; facts: Set<string> }>();
  const succ = new Map<string, string[]>();
  const ENGINE_READS: Record<string, string[]> = {
    shelter: ['family_trust'],
    courier_fate: ['courier_plan', 'qte:C3_ESCAPE'],
    companion: ['companion', 'courier_fate', 'family_trust'],
    checkpoint: ['timeline_risk', 'ending'],
    c5_ripple_check: ['timeline_risk', 'ending'],
    ending: ['extraction_result', 'timeline_risk', 'companion_saved', 'ending'],
    demo_snapshot: ['device_integrity'],
  };
  for (const n of Object.values(pack.nodes)) {
    const vars = new Set<string>();
    const facts = new Set<string>();
    const addC = (c?: Condition): void => {
      if (!c) return;
      if ('chose' in c) facts.add(`chose:${c.chose}`);
      else if ('qte' in c) facts.add(`qte:${c.qte}`);
      else if ('puzzle' in c) facts.add(`puzzle:${c.puzzle}`);
      else if ('has' in c) facts.add(`has:${c.has}:${c.id}`);
      else if ('all' in c) c.all.forEach(addC);
      else if ('any' in c) c.any.forEach(addC);
      else if ('not' in c) addC(c.not);
      else varsRead(c, vars);
    };
    const addE = (es?: Effect[]): void =>
      es?.forEach((e) => {
        if ('when' in e) {
          addC(e.when);
          addE(e.then);
          addE(e.else);
        }
      });
    // Lines only change what is shown, not where the story goes, so they don't count here.
    for (const b of branchesOf(n)) {
      addE(b.effects);
      if (typeof b.to !== 'string') b.to.forEach((x) => addC(x.when));
    }
    if (n.kind === 'choice') n.options.forEach((o) => addC(o.showWhen));
    if (n.kind === 'prompt') addC(n.when);
    if (n.kind === 'resolve') for (const r of ENGINE_READS[n.compute] ?? []) (r.startsWith('qte:') ? facts : vars).add(r);
    if (n.kind === 'science') {
      const p = pack.puzzles[n.puzzleId];
      [p.correctEffects, p.wrongEffects, p.rippleExtra, ...Object.values(p.bonus ?? {})].forEach((x) => addE(x));
    }
    if (n.kind === 'qte') {
      vars.add(`qte_mods.${n.qteId}`);
      vars.add('recoveries_left');
      if (n.qteId === 'S_EXTRACT') {
        ['device_integrity', 'intel', 'final_choice'].forEach((v) => vars.add(v));
        facts.add('qte:S_HELP');
      }
    }
    own.set(n.id, { vars, facts });
    succ.set(n.id, branchesOf(n).flatMap((b) => (typeof b.to === 'string' ? [b.to] : b.to.map((x) => x.to))));
  }
  const live: Liveness = new Map([...own].map(([k, v]) => [k, { vars: new Set(v.vars), facts: new Set(v.facts) }]));
  for (let changed = true; changed; ) {
    changed = false;
    for (const [id, l] of live) {
      for (const t of succ.get(id) ?? []) {
        const o = live.get(t);
        if (!o) continue;
        for (const v of o.vars)
          if (!l.vars.has(v)) {
            l.vars.add(v);
            changed = true;
          }
        for (const f of o.facts)
          if (!l.facts.has(f)) {
            l.facts.add(f);
            changed = true;
          }
      }
    }
  }
  return live;
}

function keyOf(s: Session, live: Liveness): string {
  const l = live.get(s.nodeId);
  const st = s.state as unknown as Record<string, unknown>;
  const vals: unknown[] = [];
  const band = (v: number, cuts: number[]) => cuts.filter((c) => v >= c).length;
  if (l)
    for (const v of [...l.vars].sort()) {
      let x: unknown = v.startsWith('qte_mods.') ? s.state.qte_mods[v.slice(9) as never] : st[v];
      // Meters are banded at the thresholds the rules read. Merging only makes the walk less
      // complete, never unsound: every state it reports was reached by legal inputs.
      if (v === 'suspicion') x = band(x as number, [30, 40, 50, 60, 70, 80]);
      if (v === 'device_integrity') x = band(x as number, [20, 40, 60]);
      vals.push(v, x);
    }
  const facts: string[] = [];
  if (l)
    for (const f of [...l.facts].sort()) {
      const [kind, id] = f.split(':') as [string, string];
      if (kind === 'chose') facts.push(s.logs.choiceLog.some((c) => c.optionId === id) ? f : '');
      else if (kind === 'has') {
        const [, what, rid] = f.split(':') as [string, string, string];
        facts.push((what === 'record' ? s.state.historical_records : s.state.science_notes).includes(rid) ? f : '');
      }
      else {
        const log = kind === 'qte' ? s.logs.qteLog : s.logs.puzzleLog;
        const last = [...(log as { result: string }[])].reverse().find((e) => ('qteId' in e ? (e as { qteId: string }).qteId : (e as unknown as { puzzleId: string }).puzzleId) === id);
        facts.push(last ? `${f}=${last.result}` : '');
      }
    }
  const companionChosen = s.logs.choiceLog.some((c) => c.choiceId === 'S1_COMPANION');
  const where = [s.state.ending, s.state.checkpoint_choice, s.state.return_window];
  return JSON.stringify([s.nodeId, s.phase, where, vals, facts, s.interaction?.attempt, s.interaction?.eliminated, s.interaction?.answers.length, s.skipHard, s.labBoostUsed, s.pendingNotices.length, s.after?.to, s.noticesShown.length, companionChosen]);
}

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

const PART2_CHAPTERS = new Set(['m', 's']);
const DEMO_FORBIDDEN = new Set(['c2', 'm', 's']);

export function walk(pack: ContentPack, cfg: WalkConfig, limit = 3000000): WalkResult {
  const live = liveness(pack);
  const res: WalkResult = {
    config: cfg,
    terminals: [],
    visited: new Set(),
    states: 0,
    errors: [],
    lines: new Map(),
    checks: [],
    stuckAt: new Set(),
    records: new Set(),
    notes: new Set(),
  };
  const seen = new Set<string>();
  const check = (ok: boolean, msg: string) => {
    if (!ok && !res.checks.includes(msg)) res.checks.push(msg);
  };
  let queue: StepResult[] = [start(pack, cfg.character, cfg.mode, cfg.opts)];
  while (queue.length) {
    const nextQ: StepResult[] = [];
    for (const r of queue) {
      const s = r.session;
      const key = keyOf(s, live);
      if (seen.has(key)) continue;
      seen.add(key);
      if (++res.states > limit) {
        res.errors.push(`state limit ${limit} reached`);
        return res;
      }
      s.logs.visitedNodes.forEach((v) => res.visited.add(v));
      s.state.historical_records.forEach((x) => res.records.add(x));
      s.state.science_notes.forEach((x) => res.notes.add(x));
      inWalkChecks(pack, r, cfg, check);
      const req = r.request;
      if (req.kind === 'lines' || req.kind === 'card')
        for (const l of req.lines) res.lines.set(`${l.id}|${l.text}`, l);
      if (req.kind === 'ending') {
        res.terminals.push({ session: s, ending: req.ending, recapWhy: req.recap.why });
        if (req.ending === 'stuck') {
          const where = s.state.return_window ? 'end' : s.state.checkpoint_choice === 'keep_going' ? 'c5' : 'checkpoint';
          res.stuckAt.add(where);
        }
      }
      for (const ev of eventsFor(req, cfg.opts)) {
        try {
          nextQ.push(step(pack, s, ev, cfg.opts));
        } catch (e) {
          res.errors.push(`${s.nodeId}/${s.phase.p} ${JSON.stringify(ev)}: ${(e as Error).message}`);
        }
      }
    }
    queue = nextQ;
  }
  return res;
}

function inWalkChecks(pack: ContentPack, r: StepResult, cfg: WalkConfig, check: (ok: boolean, m: string) => void) {
  const s = r.session;
  const st = s.state as unknown as Record<string, unknown>;
  // 5. values in range
  for (const [k, [lo, hi]] of Object.entries(METER_RANGES)) {
    const v = st[k] as number;
    check(v >= lo && v <= hi, `check 5: ${k}=${v} out of range`);
  }
  check(!(s.state.courier_plan === 'stay' && s.state.courier_fate !== 'unknown' && s.state.courier_fate !== 'lost'), 'check 5: courier_fate inconsistent with stay');
  check(!(s.state.companion_saved && s.state.companion === 'none' && s.state.return_window), 'check 5: companion saved without a companion');
  const node = pack.nodes[s.nodeId] as StoryNode | undefined;
  if (node) {
    // T4 demo / short path
    if (cfg.mode === 'demo' && DEMO_FORBIDDEN.has(node.chapter) && node.id !== 'CHEM_BATTERY' && !node.id.startsWith('S2_') && node.id !== 'BATTLE_CARD' && !['C6_FINAL', 'S_HELP', 'S_EXTRACT'].includes(node.id))
      check(false, `T4: demo entered ${node.id}`);
    if (s.state.checkpoint_choice === 'end_here' && PART2_CHAPTERS.has(node.chapter)) check(false, `T4: short path entered ${node.id}`);
  }
  const req = r.request;
  if (req.kind === 'choice' && req.id === 'CHECKPOINT')
    check(!(s.state.timeline_risk >= 40 && req.options.some((o) => o.id === 'CHECKPOINT_B')), 'check 5: Keep going offered at 40+');
  if (req.kind === 'choice' && req.id === 'C2_FAMILY') check(s.state.supplies >= 1, 'check 16: supplies < 1 at C2');
  // 4. no Tomás in demo; no Jonah dialogue after he stayed
  if (req.kind === 'lines' || req.kind === 'card') {
    for (const l of req.lines) {
      if (cfg.mode === 'demo') check(l.speakerKey !== 'TOMAS', `check 4: Tomás speaks in demo (${l.id})`);
      if (s.state.courier_fate === 'lost') check(l.speakerKey !== 'JONAH', `check 4: Jonah speaks after he stayed (${l.id})`);
      check(!l.text.includes('[') || l.text.includes('[R]') === false, `unresolved placeholder in ${l.id}`);
    }
  }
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

const ALL_ENDINGS: EndingId[] = ['home_early', 'stuck', 'stranded', 'protector', 'observer'];
const TWENTY_FIVE = ['P0_COVER_Y', 'C3_COURIER_B', 'C5_CLAIM_Y'];

export function runNarrativeChecks(pack: ContentPack, configs: WalkConfig[] = CONFIGS()): { lines: string[]; failed: boolean; results: WalkResult[] } {
  const out: string[] = [];
  let failed = false;
  const fail = (m: string) => {
    failed = true;
    out.push(`✗ ${m}`);
  };
  const results: WalkResult[] = [];
  const visitedAll = new Set<string>();
  const recordsAll = new Set<string>();
  const notesAll = new Set<string>();
  for (const cfg of configs) {
    const r = walk(pack, cfg);
    results.push(r);
    r.visited.forEach((v) => visitedAll.add(v));
    r.records.forEach((v) => recordsAll.add(v));
    r.notes.forEach((v) => notesAll.add(v));
    const endings = new Set(r.terminals.map((t) => t.ending));
    const want = cfg.mode === 'full' ? ALL_ENDINGS : ALL_ENDINGS.filter((e) => e !== 'home_early');
    const missing = want.filter((e) => !endings.has(e));
    if (r.errors.length) fail(`${cfg.label}: ${r.errors.length} error(s), first: ${r.errors[0]}`);
    // check 2
    if (missing.length) fail(`check 2 ${cfg.label}: ending(s) not reachable: ${missing.join(', ')}`);
    for (const c of r.checks) fail(`${cfg.label}: ${c}`);
    // check 3: every ending explained
    if (r.terminals.some((t) => !t.recapWhy)) fail(`check 3 ${cfg.label}: an ending has no recap reason`);
    // check 9: science per run
    for (const t of r.terminals) {
      const pz = t.session.logs.puzzleLog.map((p) => pack.puzzles[p.puzzleId as never] as { discipline: string; practice?: boolean });
      const chem = pz.filter((p) => p.discipline === 'chemistry' && !p.practice).length;
      const phys = pz.filter((p) => p.discipline === 'physics').length;
      const part2 = t.session.state.checkpoint_choice === 'keep_going';
      // User decision 2 Dec 2026 (TODO.md §0): a demo that ends Stuck at the checkpoint needs only 2 chemistry puzzles.
      const earlyStuck = t.session.state.ending === 'stuck' && !t.session.state.return_window && !part2;
      const needChem = cfg.mode === 'demo' ? (earlyStuck ? 2 : 3) : part2 && t.session.state.return_window ? 5 : 3;
      if (t.session.state.ending === 'stuck' && part2 && !t.session.state.return_window) continue; // stuck at camp: before battery
      if (chem < needChem || phys < 1) {
        fail(`check 9 ${cfg.label}: a ${t.ending} run had ${chem} chemistry + ${phys} physics puzzles`);
        break;
      }
    }
    // check 14: stuck needs a 25-point choice
    for (const t of r.terminals)
      if (t.ending === 'stuck' && !t.session.logs.choiceLog.some((c) => TWENTY_FIVE.includes(c.optionId))) {
        fail(`check 14 ${cfg.label}: stuck without any 25-point 🌀 choice`);
        break;
      }
    if (cfg.mode === 'full' && !cfg.opts.classroomMode) {
      for (const w of ['checkpoint', 'c5', 'end']) if (!r.stuckAt.has(w)) fail(`check 14 ${cfg.label}: Stuck not reachable at ${w}`);
    }
    out.push(`  ${r.errors.length || missing.length ? '✗' : '✓'} ${cfg.label}: ${r.states} states, ${r.terminals.length} endings reached (${[...endings].sort().join(', ')})`);
  }
  // T3: every record and note unlockable
  for (const id of Object.keys(pack.records)) if (!recordsAll.has(id)) fail(`T3: record ${id} never unlocked`);
  for (const p of Object.values(pack.puzzles)) if (!notesAll.has(p.note)) fail(`T3: note ${p.note} never unlocked`);
  // every node reachable
  for (const id of Object.keys(pack.nodes)) if (!visitedAll.has(id)) fail(`node ${id} is never reached`);
  // T5: ripple answers raise ripples
  for (const p of Object.values(pack.puzzles))
    for (const a of Object.values(p.answers)) if (a.verdict === 'ripple' && !raisesRipples(p.rippleExtra)) fail(`T5: ${p.id} 🌀 answer raises no ripples`);
  // check 11: every variable written somewhere and read somewhere
  const written = new Set<string>();
  const read = new Set<string>();
  for (const n of Object.values(pack.nodes)) {
    for (const b of branchesOf(n)) {
      varsWritten(b.effects, written);
      if (typeof b.to !== 'string') b.to.forEach((x) => varsRead(x.when, read));
    }
    for (const l of linesOf(n)) varsRead(l.when, read);
    if (n.kind === 'choice') n.options.forEach((o) => varsRead(o.showWhen, read));
    if (n.kind === 'prompt') varsRead(n.when, read);
  }
  for (const p of Object.values(pack.puzzles)) varsWritten([...p.correctEffects, ...p.wrongEffects, ...(p.rippleExtra ?? [])], written);
  ['shelter_available', 'courier_fate', 'companion', 'return_window', 'ending', 'device_integrity', 'historical_records', 'science_notes', 'recoveries_left'].forEach((k) => written.add(k)); // resolve nodes and the engine
  ['intel', 'device_integrity', 'final_choice', 'extraction_result', 'companion_saved', 'timeline_risk', 'recoveries_left', 'qte_mods', 'checkpoint_choice', 'run_mode', 'character_id', 'courier_plan', 'family_trust', 'knowledge_claim', 'montage_choice', 'cover_identity', 'gonzales_choice', 'bexar_choice', 'historical_records', 'science_notes', 'suspicion', 'supplies', 'device_exposed', 'courier_trust', 'courier_fate'].forEach((k) => read.add(k)); // engine, endings, recap
  for (const k of Object.keys(pack.nodes ? {} : {})) void k;
  const stateKeys = ['suspicion', 'timeline_risk', 'device_integrity', 'family_trust', 'courier_trust', 'supplies', 'cover_identity', 'device_exposed', 'gonzales_choice', 'bexar_choice', 'shelter_available', 'courier_plan', 'courier_fate', 'checkpoint_choice', 'montage_choice', 'knowledge_claim', 'intel', 'companion', 'final_choice', 'companion_saved', 'return_window', 'extraction_result', 'ending'];
  for (const k of stateKeys) {
    if (!written.has(k)) fail(`check 11: ${k} is never written`);
    if (!read.has(k)) fail(`check 11: ${k} is never read`);
  }
  out.unshift(failed ? '✗ narrative checks failed' : `✓ narrative checks: ${configs.length} walks, every ending reachable, ${visitedAll.size} nodes visited`);
  return { lines: out, failed, results };
}
