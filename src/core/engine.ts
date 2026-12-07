// The interpreter: start() and step(). Pure and deterministic (ARCHITECTURE §5).
import type {
  AnswerSlot,
  Branch,
  ChoiceNode,
  ChoiceOption,
  ContentPack,
  Effect,
  EndingId,
  Next,
  Puzzle,
  QteSpec,
  RunMode,
  StageSpec,
  StoryNode,
  CharacterId,
} from '../content/schema';
import { isTally } from '../content/schema';
import { evaluate } from './conditions';
import { applyEffects, raisesRipples, type StateChange } from './effects';
import { resolveLines, substitute } from './lines';
import { RECOVERABLE, extractDifficulty, resolveQte, type ResolvedQteSpec } from './qteRules';
import { clone, initialRunState, type ResolvedLine, type Session } from './state';
import { toastsFor, RIPPLE_WARNINGS } from './toasts';
import { buildRecap, resolveEndingId, starCount, type Recap } from './endings';

export type RunOptions = { timersOff: boolean; classroomMode: boolean; contentNotes: boolean };

export type ResolvedOption = {
  id: string;
  slot: string;
  label: string;
  hint?: string;
  emblem?: CharacterId;
  ripple: boolean;
};
export type ResolvedPuzzle = {
  id: string;
  discipline: Puzzle['discipline'];
  title: string;
  picture: string;
  question: string;
  setup?: string;
  answers: { slot: AnswerSlot; text: string; ripple: boolean; eliminated: boolean }[];
  hints: string[];
  /** Symbols to light up on the periodic table. */
  elements: string[];
  /** The counting screen (D23). Rows are filled left, right, left, right… in `counts` order. */
  tally?: {
    equation: string;
    rows: { symbol: string; name: string }[];
    /** Right counts, flattened; the shell shows them only for `filled` rows. */
    answer: number[];
    /** Rows filled in for the player (Rowan). */
    filled: number[];
    /** The counts from the wrong first check, kept in the boxes. */
    last?: number[];
  };
};

export type Request =
  | { kind: 'lines'; stage: StageSpec; lines: ResolvedLine[] }
  | { kind: 'card'; stage: StageSpec; title: string; subtitle?: string; dateLine?: string; lines: ResolvedLine[] }
  | { kind: 'contentNote'; stage: StageSpec }
  | { kind: 'choice'; id: string; stage: StageSpec; prompt: string; timerMs: number | null; options: ResolvedOption[] }
  | { kind: 'prompt'; id: string; stage: StageSpec; prompt: string; yesLabel: string; noLabel: string }
  | { kind: 'scienceCue'; stage: StageSpec; discipline: Puzzle['discipline'] }
  | {
      kind: 'science';
      stage: StageSpec;
      puzzle: ResolvedPuzzle;
      attempt: 1 | 2;
      hintsShown: number;
      feedback?: { slot: string; why?: string; warn?: string; cells?: { index: number; hint: string }[] };
    }
  | {
      kind: 'scienceResult';
      stage: StageSpec;
      puzzleId: string;
      discipline: Puzzle['discipline'];
      result: 'correct' | 'ripple' | 'wrong';
      star: boolean;
      /** D24: ⭐s this run, this one included (the practice puzzle doesn't count). */
      starsSoFar: number;
      /** D24: how a right answer helped. */
      helped?: string;
      chosen: string;
      correctSlot: string;
      /** The right answer's own words, shown again after a wrong result (§5c "then the answer is explained"). */
      correctText: string;
      explain?: string;
      warn?: string;
      noteWord: string;
      noteCard: string;
      moreTerms: { word: string; card: string }[];
      known: string;
      tryAtHome?: string;
      practice: boolean;
    }
  | { kind: 'qte'; stage: StageSpec; spec: ResolvedQteSpec; prompt: string; stagePrompts?: string[]; promptByDevice?: { touch?: string; keyboard?: string } }
  | { kind: 'offerRecovery'; qteId: string }
  | { kind: 'notice'; text: string; from: 'LAB' }
  | { kind: 'ending'; ending: EndingId; recap: Recap }
  | { kind: 'end' };

export type Event =
  | { type: 'advanced' }
  | { type: 'chose'; optionId: string; timedOut: boolean; atMs: number }
  | { type: 'answeredPrompt'; yes: boolean }
  | { type: 'opened' }
  | { type: 'hintRequested' }
  | { type: 'answered'; answerId: AnswerSlot }
  /** The counting screen's Check (D23): atoms per element, left then right, row by row. */
  | { type: 'tallied'; counts: number[] }
  | { type: 'qteResult'; success: boolean }
  | { type: 'recoveryAnswer'; use: boolean };

export type StepResult = {
  session: Session;
  request: Request;
  changes: StateChange[];
  toasts: string[];
  saveHere: boolean;
};

const LAB_BOOST_NOTICE = 'The lab is boosting the signal. Go again!';
/** A pending "notice" that is really a QTE node's scripted retry lines (shown as dialogue). */
const RETRY_LINES = 'retryLines:';
type RetryKind = 'labBoost' | 'recovery';

/** Queue the node's scripted lines for this retry; false when it has none (or none apply now). */
function queueRetryLines(pack: ContentPack, s: Session, node: Extract<StoryNode, { kind: 'qte' }>, kind: RetryKind): boolean {
  if (!resolveLines(pack, s, node.retryLines?.[kind]).length) return false;
  s.pendingNotices.push(RETRY_LINES + kind);
  return true;
}

// ---------------------------------------------------------------- public API

export function newSession(pack: ContentPack, character: CharacterId, mode: RunMode, skipTutorial = false): Session {
  const start = mode === 'demo' ? pack.startNode.demo : skipTutorial ? pack.startNode.fullSkipTutorial : pack.startNode.full;
  return {
    state: initialRunState(character, mode, pack.characters[character].extraRecoveries),
    nodeId: start,
    phase: { p: 'enter' },
    skipHard: false,
    labBoostUsed: false,
    noticesShown: [],
    pendingNotices: [],
    logs: { choiceLog: [], qteLog: [], puzzleLog: [], visitedNodes: [] },
  };
}

export function start(pack: ContentPack, character: CharacterId, mode: RunMode, opts: RunOptions, skipTutorial = false): StepResult {
  const s = newSession(pack, character, mode, skipTutorial);
  const changes: StateChange[] = [];
  enter(pack, s, opts, changes);
  return finish(pack, s, opts, changes, true);
}

/** Rebuild the current request from a saved session (resume after reload). */
export function resume(pack: ContentPack, saved: Session, opts: RunOptions): StepResult {
  const s = clone(saved);
  // A QTE restarts from its beginning after a reload; everything else resumes exactly.
  return { session: s, request: derive(pack, s, opts), changes: [], toasts: [], saveHere: false };
}

export function step(pack: ContentPack, session: Session, ev: Event, opts: RunOptions): StepResult {
  const s = clone(session);
  const changes: StateChange[] = [];
  let save = false;

  if (s.pendingNotices.length) {
    if (ev.type !== 'advanced') throw new Error(`Expected advanced for notice, got ${ev.type}`);
    s.pendingNotices.shift();
    return finish(pack, s, opts, changes, false);
  }

  const node = getNode(pack, s.nodeId);
  const ph = s.phase;
  const bad = () => new Error(`Event ${ev.type} does not fit ${node.kind}/${ph.p} at ${node.id}`);

  switch (ph.p) {
    case 'leadIn': {
      if (ev.type !== 'advanced') throw bad();
      if (node.kind === 'choice') s.phase = { p: 'body' };
      else if (node.kind === 'qte') {
        startQte(pack, s, node, opts, changes);
        if (s.phase.p === 'enter') enter(pack, s, opts, changes);
      }
      else if (node.kind === 'science') s.phase = { p: 'cue' };
      else throw bad();
      break;
    }
    case 'after': {
      if (ev.type !== 'advanced') throw bad();
      const to = s.after!.to;
      s.after = undefined;
      goto(pack, s, to, opts, changes);
      save = true;
      break;
    }
    case 'body': {
      if (node.kind === 'scene' || node.kind === 'card') {
        if (ev.type !== 'advanced') throw bad();
        goto(pack, s, nextOf(node.next, s), opts, changes);
        save = true;
      } else if (node.kind === 'contentNote') {
        if (ev.type !== 'answeredPrompt') throw bad();
        s.skipHard = !ev.yes;
        goto(pack, s, nextOf(node.next, s), opts, changes);
        save = true;
      } else if (node.kind === 'choice') {
        if (ev.type !== 'chose') throw bad();
        const opt = pickOption(pack, s, node, ev.optionId, ev.timedOut);
        s.logs.choiceLog.push({ choiceId: node.id, optionId: opt.id, timedOut: ev.timedOut, atMs: ev.atMs });
        applyEffects(opt.effects, s, changes);
        afterBranch(pack, s, { effects: [], lines: opt.lines, to: opt.to }, opts, changes);
        save = true;
      } else if (node.kind === 'prompt') {
        if (ev.type !== 'answeredPrompt') throw bad();
        s.logs.choiceLog.push({ choiceId: node.id, optionId: `${node.id}_${ev.yes ? 'yes' : 'no'}`, timedOut: false, atMs: 0 });
        const br = ev.yes ? node.yes : node.no;
        applyEffects(br.effects, s, changes);
        afterBranch(pack, s, br, opts, changes);
        save = true;
      } else if (node.kind === 'ending') {
        if (ev.type !== 'advanced') throw bad();
        s.phase = { p: 'body' };
        s.nodeId = '__END__';
      } else throw bad();
      break;
    }
    case 'cue': {
      if (ev.type !== 'opened' || node.kind !== 'science') throw bad();
      const pz = pack.puzzles[node.puzzleId];
      s.interaction = {
        kind: 'puzzle',
        attempt: 1,
        hintsShown: 0,
        eliminated: s.state.character_id === 'rowan' && !isTally(pz) ? [pz.rowanEliminates] : [],
        answers: [],
      };
      s.phase = { p: 'puzzle' };
      save = true;
      break;
    }
    case 'puzzle': {
      if (node.kind !== 'science') throw bad();
      const it = s.interaction!;
      const pz = pack.puzzles[node.puzzleId];
      if (ev.type === 'hintRequested') {
        it.hintsShown = Math.min(2, it.hintsShown + 1);
        save = true;
        break;
      }
      let verdict: 'correct' | 'ripple' | 'wrong';
      let feedback: string;
      if (isTally(pz)) {
        if (ev.type !== 'tallied') throw bad();
        const want = tallyAnswer(pz.tally);
        if (ev.counts.length !== want.length || !ev.counts.every((n) => Number.isInteger(n) && n >= 0 && n <= 99)) throw new Error('Bad counts');
        const counts = ev.counts.map((n, i) => (tallyFilled(pz, s).includes(Math.floor(i / 2)) ? want[i]! : n));
        it.answers.push(counts.join(','));
        verdict = counts.every((n, i) => n === want[i]) ? 'correct' : 'wrong';
        feedback = 'tally';
      } else {
        if (ev.type !== 'answered') throw bad();
        if (it.eliminated.includes(ev.answerId) || it.answers.includes(ev.answerId)) throw new Error('Answer not available');
        it.answers.push(ev.answerId);
        verdict = pz.answers[ev.answerId].verdict;
        feedback = ev.answerId;
      }
      if (verdict === 'wrong' && it.attempt === 1) {
        it.attempt = 2;
        it.feedback = feedback;
        it.hintsShown = Math.max(it.hintsShown, 1); // the "here's why" line comes with Hint 1
        save = true;
        break;
      }
      resolvePuzzle(pack, s, pz, verdict, changes);
      s.phase = { p: 'puzzleDone', result: verdict };
      save = true;
      break;
    }
    case 'puzzleDone': {
      if (ev.type !== 'advanced' || node.kind !== 'science') throw bad();
      const r = ph.result;
      const br = r === 'correct' ? node.onCorrect : r === 'ripple' ? (node.onRipple ?? node.onCorrect) : node.onWrong;
      // §4: the result's lines read the state from before the answer's effects (the puzzle log already has it).
      const before = s.interaction?.stateBefore;
      s.interaction = undefined;
      applyEffects(br.effects, s, changes);
      afterBranch(pack, s, br, opts, changes, false, before);
      save = true;
      break;
    }
    case 'qte': {
      if (ev.type !== 'qteResult' || node.kind !== 'qte') throw bad();
      qteResult(pack, s, node, ev.success, opts, changes);
      save = true;
      break;
    }
    case 'offerRecovery': {
      if (ev.type !== 'recoveryAnswer' || node.kind !== 'qte') throw bad();
      s.logs.choiceLog.push({ choiceId: `${node.qteId}_recovery`, optionId: ev.use ? 'use' : 'decline', timedOut: false, atMs: 0 });
      if (ev.use) {
        applyEffects([{ add: 'recoveries_left', by: -1 }], s, changes);
        s.phase = { p: 'qte', attempt: ph.attempt + 1, usedRecovery: true, usedLabBoost: false };
      } else {
        // The failed try was logged when it happened. A save made before that rule has no row yet: add it.
        const last = s.logs.qteLog[s.logs.qteLog.length - 1];
        if (!last || last.qteId !== node.qteId || last.attempt !== ph.attempt || last.result !== 'fail')
          logQte(s, node.qteId, ph.attempt, 'fail', ph.attempt > 1, false);
        applyEffects(node.onFail.effects, s, changes);
        afterBranch(pack, s, node.onFail, opts, changes);
      }
      save = true;
      break;
    }
    default:
      throw bad();
  }
  return finish(pack, s, opts, changes, save);
}

// ---------------------------------------------------------------- internals

export function getNode(pack: ContentPack, id: string): StoryNode {
  const n = pack.nodes[id];
  if (!n) throw new Error(`Unknown node ${id}`);
  return n;
}

export function nextOf(next: Next, s: Session): string {
  if (typeof next === 'string') return next;
  for (const n of next) if (evaluate(n.when, s)) return n.to;
  throw new Error('No matching next');
}

function finish(pack: ContentPack, s: Session, opts: RunOptions, changes: StateChange[], save: boolean): StepResult {
  // Ripple warnings: first time Time Ripples reach each threshold (GAME_STATE §4).
  for (const w of RIPPLE_WARNINGS) {
    if (s.state.timeline_risk >= w.at && !s.noticesShown.includes(`ripple${w.at}`) && s.state.ending === 'unset') {
      s.noticesShown.push(`ripple${w.at}`);
      s.pendingNotices.push(w.text);
    }
  }
  const request = derive(pack, s, opts);
  return { session: s, request, changes, toasts: toastsFor(changes), saveHere: save && request.kind !== 'end' };
}

function goto(pack: ContentPack, s: Session, to: string, opts: RunOptions, changes: StateChange[]): void {
  s.nodeId = to;
  s.phase = { p: 'enter' };
  enter(pack, s, opts, changes);
}

/** Enter the current node; run resolve nodes and skip empty ones until something needs the shell. */
function enter(pack: ContentPack, s: Session, opts: RunOptions, changes: StateChange[]): void {
  for (let guard = 0; guard < 500; guard++) {
    const node = getNode(pack, s.nodeId);
    s.logs.visitedNodes.push(node.id);
    switch (node.kind) {
      case 'resolve':
        runResolve(pack, s, node.compute, changes);
        s.nodeId = nextOf(node.next, s);
        continue;
      case 'scene':
        applyEffects(node.onEnter, s, changes);
        if (resolveLines(pack, s, node.lines).length === 0) {
          s.nodeId = nextOf(node.next, s);
          continue;
        }
        s.phase = { p: 'body' };
        return;
      case 'card':
        applyEffects(node.onEnter, s, changes);
        s.phase = { p: 'body' };
        return;
      case 'contentNote':
        if (!opts.contentNotes) {
          s.skipHard = false;
          s.nodeId = nextOf(node.next, s);
          continue;
        }
        s.phase = { p: 'body' };
        return;
      case 'prompt':
        if (!evaluate(node.when, s)) {
          s.nodeId = nextOf(node.skipTo, s);
          continue;
        }
        s.phase = { p: 'body' };
        return;
      case 'choice':
        s.phase = resolveLines(pack, s, node.leadIn).length ? { p: 'leadIn' } : { p: 'body' };
        return;
      case 'science':
        s.phase = resolveLines(pack, s, node.leadIn).length ? { p: 'leadIn' } : { p: 'cue' };
        return;
      case 'qte':
        if (resolveLines(pack, s, node.leadIn).length) {
          s.phase = { p: 'leadIn' };
          return;
        }
        startQte(pack, s, node, opts, changes);
        if (s.phase.p === 'enter') continue; // auto-resolved (Classroom S_EXTRACT) and moved on
        return;
      case 'ending':
        s.phase = { p: 'body' };
        return;
    }
  }
  throw new Error('Too many automatic nodes in a row');
}

function startQte(pack: ContentPack, s: Session, node: Extract<StoryNode, { kind: 'qte' }>, opts: RunOptions, changes: StateChange[]): void {
  if (node.qteId === 'S_EXTRACT' && opts.classroomMode) {
    logQte(s, node.qteId, 1, 'success', false, false);
    applyEffects(node.onSuccess.effects, s, changes);
    afterBranch(pack, s, node.onSuccess, opts, changes, true);
    return;
  }
  s.phase = { p: 'qte', attempt: 1, usedRecovery: false, usedLabBoost: false };
}

function qteResult(pack: ContentPack, s: Session, node: Extract<StoryNode, { kind: 'qte' }>, success: boolean, opts: RunOptions, changes: StateChange[]): void {
  const ph = s.phase as Extract<Session['phase'], { p: 'qte' }>;
  const spec = pack.qtes[node.qteId];
  if (spec.category === 'practice') success = true; // the tutorial practice can't fail
  if (success) {
    logQte(s, node.qteId, ph.attempt, 'success', ph.usedRecovery, ph.usedLabBoost);
    applyEffects(node.onSuccess.effects, s, changes);
    afterBranch(pack, s, node.onSuccess, opts, changes);
    return;
  }
  if (node.qteId === 'S_EXTRACT') {
    const next = extractRetry(s);
    // Every failed try is logged, with the flags of that try (§7 recaps read the logs).
    logQte(s, node.qteId, ph.attempt, 'fail', ph.usedRecovery, ph.usedLabBoost);
    if (next === 'labBoost') {
      s.labBoostUsed = true;
      // The script's scene lines (07 S_EXTRACT ✗ lab boost) replace the generic notice; never both.
      if (!queueRetryLines(pack, s, node, 'labBoost')) s.pendingNotices.push(LAB_BOOST_NOTICE);
      s.phase = { p: 'qte', attempt: ph.attempt + 1, difficulty: 1, usedRecovery: false, usedLabBoost: true };
      return;
    }
    if (next === 'recovery') {
      applyEffects([{ add: 'recoveries_left', by: -1 }], s, changes);
      queueRetryLines(pack, s, node, 'recovery');
      // §5 S2: the recovery retry is max(1, difficulty − 1) of the FORMULA difficulty, even after the lab boost.
      s.phase = { p: 'qte', attempt: ph.attempt + 1, difficulty: Math.max(1, extractDifficulty(s) - 1), usedRecovery: true, usedLabBoost: false };
      return;
    }
    applyEffects(node.onFail.effects, s, changes);
    afterBranch(pack, s, node.onFail, opts, changes);
    return;
  }
  logQte(s, node.qteId, ph.attempt, 'fail', ph.usedRecovery, false);
  if (canOfferRecovery(spec.category, s)) {
    s.phase = { p: 'offerRecovery', attempt: ph.attempt };
    return;
  }
  applyEffects(node.onFail.effects, s, changes);
  afterBranch(pack, s, node.onFail, opts, changes);
}

/** S_EXTRACT ✗ ladder (§5 S2): the free lab boost, then a recovery, then a real fail. Pure read of the session. */
export function extractRetry(s: Session): 'labBoost' | 'recovery' | 'fail' {
  if (s.state.device_integrity >= 40 && !s.labBoostUsed) return 'labBoost';
  if (s.state.recoveries_left >= 1) return 'recovery';
  return 'fail';
}

/** A second chance is offered after a failed stealth, trick or escape QTE (§3, TECH_SPEC §6.9). */
export function canOfferRecovery(category: QteSpec['category'], s: Session): boolean {
  return RECOVERABLE.includes(category) && s.state.recoveries_left >= 1;
}

function logQte(s: Session, id: string, attempt: number, result: 'success' | 'fail', usedRecovery: boolean, usedLabBoost: boolean) {
  s.logs.qteLog.push({ qteId: id as never, attempt, result, usedRecovery, usedLabBoost });
}

function afterBranch(
  pack: ContentPack,
  s: Session,
  br: Branch,
  opts: RunOptions,
  changes: StateChange[],
  fromEnter = false,
  linesState?: Session['state'],
): void {
  const to = nextOf(br.to, s);
  const lines = resolveLines(pack, linesState ? { ...s, state: linesState } : s, br.lines);
  if (lines.length) {
    s.after = { lines, to };
    s.phase = { p: 'after', lines: lines.length };
    return;
  }
  if (fromEnter) {
    s.nodeId = to;
    s.phase = { p: 'enter' };
    return;
  }
  goto(pack, s, to, opts, changes);
}

function pickOption(pack: ContentPack, s: Session, node: ChoiceNode, optionId: string, timedOut: boolean): ChoiceOption {
  if (timedOut) {
    const o = node.options.find((x) => x.id === node.timeoutOptionId);
    if (!o) throw new Error(`Timeout option ${node.timeoutOptionId} missing`);
    return o;
  }
  const visible = visibleOptions(s, node);
  const o = visible.find((x) => x.id === optionId);
  if (!o) throw new Error(`Option ${optionId} not available at ${node.id}`);
  return o;
}

/** One option per slot: the first whose showWhen passes (character variants come first in data). */
export function visibleOptions(s: Session, node: ChoiceNode): ChoiceOption[] {
  const out: ChoiceOption[] = [];
  for (const slot of ['A', 'B', 'X', 'Y'] as const) {
    const o = node.options.find((x) => x.slot === slot && !x.hidden && evaluate(x.showWhen, s));
    if (o) out.push(o);
  }
  return out;
}

/** The counting screen's right counts, flattened: row 0 left, row 0 right, row 1 left… */
export function tallyAnswer(t: { rows: { left: number; right: number }[] }): number[] {
  return t.rows.flatMap((r) => [r.left, r.right]);
}
/** Rows filled in for the player: Rowan's one row (her version of crossing an answer out). */
function tallyFilled(pz: Puzzle, s: Session): number[] {
  return isTally(pz) && s.state.character_id === 'rowan' ? [pz.tally.rowanRow] : [];
}

function resolvePuzzle(pack: ContentPack, s: Session, pz: Puzzle, verdict: 'correct' | 'ripple' | 'wrong', changes: StateChange[]): void {
  const it = s.interaction!;
  const me = s.state.character_id;
  const firstTry = it.answers.length === 1 || (me === 'ellis' && verdict !== 'wrong');
  let bonusApplied = false;
  const eff: Effect[] = [];
  if (verdict === 'wrong') eff.push(...pz.wrongEffects);
  else {
    eff.push(...pz.correctEffects);
    if (verdict === 'ripple') eff.push(...(pz.rippleExtra ?? []));
    const b = pz.bonus?.[me];
    // D4 (user decision 3 Dec 2026): a 🌀 answer doesn't also earn the first-try bonus (one trust step, as scripted).
    if (firstTry && b && verdict !== 'ripple') {
      eff.push(...b);
      bonusApplied = true;
    }
  }
  eff.push({ unlock: 'note', id: pz.note });
  it.stateBefore = clone(s.state);
  applyEffects(eff, s, changes);
  s.logs.puzzleLog.push({
    puzzleId: pz.id,
    answers: [...it.answers],
    hintsShown: it.hintsShown,
    result: verdict,
    firstTry: verdict !== 'wrong' && firstTry,
    bonusApplied,
  });
}

/** Resolve nodes (TECH_SPEC §6.18). Exported for the validator, which records what each one reads. */
export function runResolve(pack: ContentPack, s: Session, id: string, changes: StateChange[]): void {
  const st = s.state;
  const set = (k: string, to: unknown) => applyEffects([{ set: k, to }], s, changes);
  switch (id) {
    case 'shelter':
      set('shelter_available', st.family_trust >= 1);
      break;
    case 'courier_fate': {
      const esc = [...s.logs.qteLog].reverse().find((e) => e.qteId === 'C3_ESCAPE');
      const ok = esc?.result === 'success';
      const fate =
        st.courier_plan === 'stay' ? 'lost' : st.courier_plan === 'leave_together' ? (ok ? 'safe' : 'injured') : 'safe';
      set('courier_fate', fate);
      break;
    }
    case 'companion':
      if (st.companion === 'none') {
        const c = st.courier_fate === 'safe' || st.courier_fate === 'injured' ? 'courier' : st.family_trust >= 1 ? 'tomas' : 'will';
        set('companion', c);
      }
      break;
    case 'return_window':
      set('return_window', true);
      break;
    case 'demo_snapshot':
      set('device_integrity', Math.max(st.device_integrity, 40));
      for (const r of ['bexar', 'declaration', 'slavery_in_texas', 'runaway_scrape', 'goliad'])
        applyEffects([{ unlock: 'record', id: r }], s, changes);
      break;
    case 'checkpoint':
      if (st.ending === 'unset' && st.timeline_risk >= 60) set('ending', 'stuck');
      break;
    case 'c5_ripple_check':
      if (st.ending === 'unset' && st.timeline_risk >= 55) set('ending', 'stuck');
      break;
    case 'ending':
      if (st.ending === 'unset') set('ending', resolveEndingId(s));
      break;
    default:
      throw new Error(`Unknown resolve ${id}`);
  }
}

/** The request for the session's current position. Pure function of the session. */
export function derive(pack: ContentPack, s: Session, opts: RunOptions): Request {
  if (s.nodeId === '__END__') return { kind: 'end' };
  const notice = s.pendingNotices[0];
  if (notice !== undefined && !notice.startsWith(RETRY_LINES)) return { kind: 'notice', text: notice, from: 'LAB' };
  const node = getNode(pack, s.nodeId);
  const ph = s.phase;
  const stage: StageSpec = 'stage' in node ? node.stage : { bg: 'u01_paper' };
  if (notice !== undefined && node.kind === 'qte') {
    const kind = notice.slice(RETRY_LINES.length) as RetryKind;
    return { kind: 'lines', stage, lines: resolveLines(pack, s, node.retryLines?.[kind]) };
  }
  if (ph.p === 'after') return { kind: 'lines', stage, lines: s.after!.lines };
  if (ph.p === 'leadIn' && 'leadIn' in node) return { kind: 'lines', stage, lines: resolveLines(pack, s, node.leadIn) };
  switch (node.kind) {
    case 'scene':
      return { kind: 'lines', stage, lines: resolveLines(pack, s, node.lines) };
    case 'card':
      return {
        kind: 'card',
        stage,
        title: substitute(pack, s, node.title),
        subtitle: node.subtitle,
        dateLine: node.dateLine,
        lines: resolveLines(pack, s, node.body),
      };
    case 'contentNote':
      return { kind: 'contentNote', stage };
    case 'choice':
      return {
        kind: 'choice',
        id: node.id,
        stage,
        prompt: substitute(pack, s, node.prompt),
        timerMs: opts.timersOff ? null : node.timerMs,
        options: visibleOptions(s, node).map((o) => ({
          id: o.id,
          slot: o.slot,
          label: substitute(pack, s, o.label),
          hint: o.hint,
          emblem: o.emblem,
          ripple: raisesRipples(o.effects),
        })),
      };
    case 'prompt':
      return { kind: 'prompt', id: node.id, stage, prompt: node.prompt, yesLabel: node.yesLabel, noLabel: node.noLabel };
    case 'science': {
      const pz = pack.puzzles[node.puzzleId];
      if (ph.p === 'cue') return { kind: 'scienceCue', stage, discipline: pz.discipline };
      const it = s.interaction!;
      const resolved: ResolvedPuzzle = {
        id: pz.id,
        discipline: pz.discipline,
        title: pz.title,
        picture: pz.picture,
        setup: pz.setup,
        question: pz.question,
        answers: isTally(pz)
          ? []
          : (['A', 'B', 'X'] as const).map((slot) => ({
              slot,
              text: pz.answers[slot].text,
              ripple: pz.answers[slot].verdict === 'ripple',
              eliminated: it?.eliminated.includes(slot) || it?.answers.includes(slot) || false,
            })),
        hints: pz.hints.slice(0, it?.hintsShown ?? 0),
        elements: pz.elements ?? [],
      };
      const lastCounts = isTally(pz) && it?.answers.length ? it.answers[it.answers.length - 1]!.split(',').map(Number) : undefined;
      if (isTally(pz))
        resolved.tally = {
          equation: pz.tally.equation,
          rows: pz.tally.rows.map((r) => ({ symbol: r.symbol, name: r.name })),
          answer: tallyAnswer(pz.tally),
          filled: tallyFilled(pz, s),
          last: lastCounts,
        };
      if (ph.p === 'puzzleDone') {
        const last = s.logs.puzzleLog[s.logs.puzzleLog.length - 1]!;
        const chosen = last.answers[last.answers.length - 1]!;
        if (isTally(pz)) {
          const t = pz.tally;
          return {
            kind: 'scienceResult',
            stage,
            puzzleId: pz.id,
            discipline: pz.discipline,
            result: ph.result,
            star: last.firstTry,
            starsSoFar: starCount(s),
            helped: ph.result === 'wrong' ? undefined : pz.helped,
            chosen,
            correctSlot: 'tally',
            correctText: `${t.equation}: ${t.rows.map((r) => `${r.symbol} ${r.left} = ${r.right}`).join(' · ')}`,
            explain: ph.result === 'wrong' ? t.explain.join(' ') : t.solved,
            noteWord: pz.noteWord,
            noteCard: pz.noteCard,
            moreTerms: pz.moreTerms ?? [],
            known: pz.known,
            tryAtHome: pz.tryAtHome,
            practice: !!pz.practice,
          };
        }
        const correctSlot = (['A', 'B', 'X'] as const).find((k) => pz.answers[k].verdict === 'correct')!;
        const a = pz.answers[chosen as AnswerSlot];
        return {
          kind: 'scienceResult',
          stage,
          puzzleId: pz.id,
          discipline: pz.discipline,
          result: ph.result,
          star: last.firstTry,
          starsSoFar: starCount(s),
          helped: ph.result === 'wrong' ? undefined : pz.helped,
          chosen,
          correctSlot,
          correctText: pz.answers[correctSlot].text,
          explain: ph.result === 'correct' ? undefined : a.why,
          warn: a.warn,
          noteWord: pz.noteWord,
          noteCard: pz.noteCard,
          moreTerms: pz.moreTerms ?? [],
          known: pz.known,
          tryAtHome: pz.tryAtHome,
          practice: !!pz.practice,
        };
      }
      if (isTally(pz)) {
        const want = tallyAnswer(pz.tally);
        const cells =
          it.feedback && lastCounts
            ? lastCounts.flatMap((n, i) => {
                const row = pz.tally.rows[Math.floor(i / 2)]!;
                return n === want[i] ? [] : [{ index: i, hint: i % 2 ? row.hintRight : row.hintLeft }];
              })
            : undefined;
        return {
          kind: 'science',
          stage,
          puzzle: resolved,
          attempt: it.attempt,
          hintsShown: it.hintsShown,
          feedback: cells ? { slot: 'tally', cells } : undefined,
        };
      }
      const fb = it.feedback ? pz.answers[it.feedback as AnswerSlot] : undefined;
      return {
        kind: 'science',
        stage,
        puzzle: resolved,
        attempt: it.attempt,
        hintsShown: it.hintsShown,
        feedback: fb && it.feedback ? { slot: it.feedback, why: fb.why, warn: fb.warn } : undefined,
      };
    }
    case 'qte': {
      if (ph.p === 'offerRecovery') return { kind: 'offerRecovery', qteId: node.qteId };
      const q = ph as Extract<Session['phase'], { p: 'qte' }>;
      const spec = resolveQte(pack, s, node.qteId, q.attempt, q.difficulty);
      return {
        kind: 'qte',
        stage,
        spec,
        prompt: node.prompt,
        ...(node.stagePrompts ? { stagePrompts: node.stagePrompts } : {}),
        ...(node.promptByDevice ? { promptByDevice: node.promptByDevice } : {}),
      };
    }
    case 'ending':
      return { kind: 'ending', ending: s.state.ending as EndingId, recap: buildRecap(pack, s) };
    case 'resolve':
      throw new Error('resolve nodes never reach the shell');
  }
}
