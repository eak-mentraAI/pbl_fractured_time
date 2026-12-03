// Static checks over the content pack (TECH_SPEC §15 T1, T2 and GAME_STATE §11 checks 1, 12, 15). Pure.
import type { Branch, Condition, ContentPack, Effect, Line, Next, StoryNode } from '../content/schema';
import { CAST_FACES } from './lines';
import { STATE_KEYS } from './state';
import { raisesRipples } from './effects';

export type Issue = { node: string; msg: string };

const SPEAKER_FACES: Record<string, string[]> = {
  ...CAST_FACES,
  YOU: CAST_FACES.GIRL!,
  T1: CAST_FACES.GIRL!,
  T2: CAST_FACES.GIRL!,
  COMPANION: [...new Set([...CAST_FACES.JONAH!, ...CAST_FACES.TOMAS!, ...CAST_FACES.WILL!])],
};

export function nextTargets(next: Next): string[] {
  return typeof next === 'string' ? [next] : next.map((x) => x.to);
}

export function branchesOf(n: StoryNode): Branch[] {
  switch (n.kind) {
    case 'choice':
      return n.options.map((o) => ({ to: o.to, lines: o.lines, effects: o.effects }));
    case 'prompt':
      return [n.yes, n.no, { to: n.skipTo }];
    case 'qte':
      return [n.onSuccess, n.onFail];
    case 'science':
      return [n.onCorrect, n.onWrong, ...(n.onRipple ? [n.onRipple] : [])];
    case 'ending':
      return [];
    default:
      return [{ to: n.next, effects: 'onEnter' in n ? n.onEnter : undefined }];
  }
}

export function linesOf(n: StoryNode): Line[] {
  const own =
    n.kind === 'scene' ? n.lines : n.kind === 'card' ? (n.body ?? []) : n.kind === 'ending' ? n.lines : 'leadIn' in n ? (n.leadIn ?? []) : [];
  return [...own, ...branchesOf(n).flatMap((b) => b.lines ?? [])];
}

function condVars(c: Condition | undefined, out: string[]): void {
  if (!c) return;
  if ('var' in c) out.push(c.var);
  else if ('all' in c) c.all.forEach((x) => condVars(x, out));
  else if ('any' in c) c.any.forEach((x) => condVars(x, out));
  else if ('not' in c) condVars(c.not, out);
}
function effVars(es: Effect[] | undefined, out: string[], conds: string[]): void {
  for (const e of es ?? []) {
    if ('set' in e) out.push(e.set);
    if ('when' in e) {
      condVars(e.when, conds);
      effVars(e.then, out, conds);
      effVars(e.else, out, conds);
    }
  }
}

export function checkStructure(pack: ContentPack, assetIds: Set<string> | null): Issue[] {
  const issues: Issue[] = [];
  const keys = new Set<string>(STATE_KEYS);
  const lineIds = new Set<string>();
  const push = (node: string, msg: string) => issues.push({ node, msg });
  for (const n of Object.values(pack.nodes)) {
    // 1. every target exists
    for (const b of branchesOf(n))
      for (const t of nextTargets(b.to)) if (!pack.nodes[t]) push(n.id, `points at missing node ${t}`);
    if (n.kind !== 'ending')
      for (const b of branchesOf(n))
        if (typeof b.to !== 'string' && b.to.length && b.to[b.to.length - 1]!.when)
          push(n.id, 'conditional next must end with an unconditional entry');
    // state keys
    const vars: string[] = [];
    const conds: string[] = [];
    for (const b of branchesOf(n)) effVars(b.effects, vars, conds);
    if (n.kind === 'choice') n.options.forEach((o) => condVars(o.showWhen, conds));
    for (const l of linesOf(n)) condVars(l.when, conds);
    for (const b of branchesOf(n)) if (typeof b.to !== 'string') b.to.forEach((x) => condVars(x.when, conds));
    for (const k of [...vars, ...conds]) if (!keys.has(k)) push(n.id, `unknown state variable ${k}`);
    // T1 assets
    if (assetIds && 'stage' in n) {
      const st = n.stage;
      for (const a of [st.bg, st.fg, st.propCard, ...(st.cast ?? []).map((c) => c.asset)])
        if (a && !['COMPANION', 'T1', 'T2', 'CURRENT', 'EPILOGUE'].includes(a) && !assetIds.has(a)) push(n.id, `unknown asset ${a}`);
    }
    // lines: ids unique, speakers/faces valid, T2 length
    for (const l of linesOf(n)) {
      if (lineIds.has(l.id)) push(n.id, `duplicate line id ${l.id}`);
      lineIds.add(l.id);
      const sp = typeof l.speaker === 'string' ? l.speaker : 'EXTRA';
      const faces = SPEAKER_FACES[sp];
      if (l.face && faces && !faces.includes(l.face)) push(n.id, `${l.id}: ${sp} has no face "${l.face}"`);
      for (const t of [l.text, ...Object.values(l.byCharacter ?? {}), ...Object.values(l.byLab ?? {})]) {
        const words = (t ?? '').split(/\s+/).filter(Boolean).length;
        if (words > 28 && l.kind !== 'stamp') push(n.id, `${l.id}: ${words} words (max 28)`);
      }
    }
    if (n.kind === 'choice') {
      const ids = new Set<string>();
      for (const o of n.options) {
        if (ids.has(o.id)) push(n.id, `duplicate option id ${o.id}`);
        ids.add(o.id);
      }
      const t = n.options.find((o) => o.id === n.timeoutOptionId);
      if (!t) push(n.id, `timeout option ${n.timeoutOptionId} missing`);
      // check 12: timeouts never pick character-only, ripple-raising or trust-losing options
      else {
        if (t.showWhen) push(n.id, 'timeout targets a character-only option');
        if (raisesRipples(t.effects)) push(n.id, 'timeout raises Time Ripples');
        if (t.effects.some((e) => 'add' in e && /trust/.test(e.add) && e.by < 0)) push(n.id, 'timeout lowers trust');
        if (t.effects.some((e) => 'set' in e && e.set === 'courier_plan' && e.to === 'stay')) push(n.id, 'timeout makes Jonah stay');
      }
    }
    if (n.kind === 'science' && !pack.puzzles[n.puzzleId]) push(n.id, `unknown puzzle ${n.puzzleId}`);
    if (n.kind === 'qte' && !pack.qtes[n.qteId]) push(n.id, `unknown QTE ${n.qteId}`);
  }
  // 15. correct-answer slots: at most 3 of 7 in any slot
  const slots: Record<string, number> = {};
  for (const p of Object.values(pack.puzzles)) {
    const c = (['A', 'B', 'X'] as const).find((k) => p.answers[k].verdict === 'correct')!;
    slots[c] = (slots[c] ?? 0) + 1;
  }
  for (const [k, v] of Object.entries(slots)) if (v > 3) push('science', `slot ${k} is correct in ${v} puzzles (max 3)`);
  // every start node exists
  for (const s of Object.values(pack.startNode)) if (!pack.nodes[s]) push('pack', `start node ${s} missing`);
  return issues;
}
