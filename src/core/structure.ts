// Static checks over the content pack (TECH_SPEC §15 T1, T2 and GAME_STATE §11 checks 1, 12, 15). Pure.
import type { Branch, Condition, ContentPack, Effect, Line, Next, StoryNode } from '../content/schema';
import { isTally } from '../content/schema';
import { CAST_FACES } from './lines';
import { STATE_KEYS } from './state';
import { raisesRipples } from './effects';

/** `check` is the GAME_STATE §11 check number or TECH_SPEC §15 T-check the issue belongs to. */
export type Issue = { node: string; msg: string; check: string };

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
  const retry = n.kind === 'qte' ? [...(n.retryLines?.labBoost ?? []), ...(n.retryLines?.recovery ?? [])] : [];
  return [...own, ...retry, ...branchesOf(n).flatMap((b) => b.lines ?? [])];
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

/** Placeholders the engine fills in (lines.ts substitute), with the most words each can become. */
export const PLACEHOLDERS: Record<string, number> = { '[companion]': 2, '[name]': 1, '[T1]': 1, '[T2]': 1 };

function worstCase(t: string): string {
  let out = t;
  for (const [ph, n] of Object.entries(PLACEHOLDERS)) out = out.replaceAll(ph, Array(n).fill('word').join(' '));
  return out;
}
export function unknownPlaceholders(t: string): string[] {
  return (t.match(/\[[^\]]*\]/g) ?? []).filter((ph) => !(ph in PLACEHOLDERS));
}

/** Nodes from which some ending node can be reached in the graph (ignoring conditions). */
export function canReachEnding(pack: ContentPack): Set<string> {
  const ok = new Set(Object.values(pack.nodes).filter((n) => n.kind === 'ending').map((n) => n.id));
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

const normQuotes = (t: string) => t.replace(/[“”"]/g, '"').replace(/[‘’']/g, "'").replace(/["']/g, '"').replace(/\s+/g, ' ');

/**
 * T3: the §5e required Archive wording is in the records, word for word (quote marks may differ).
 * `gameStateMd` is docs/GAME_STATE.md, read by the tool (this module stays pure).
 */
export function checkArchiveWording(pack: ContentPack, gameStateMd: string): Issue[] {
  const issues: Issue[] = [];
  const start = gameStateMd.indexOf('## 5e.');
  const end = gameStateMd.indexOf('\n## ', start + 1);
  if (start < 0) return [{ node: 'journal', msg: 'GAME_STATE.md has no §5e', check: 'T3' }];
  const sec = gameStateMd.slice(start, end < 0 ? undefined : end);
  let found = 0;
  for (const m of sec.matchAll(/^- \*\*`([a-z_]+)`\*\*[^"]*"(.+)"\s*$/gm)) {
    found++;
    const [, id, quote] = m as unknown as [string, string, string];
    const r = pack.records[id as keyof typeof pack.records];
    if (!r) issues.push({ node: 'journal', msg: `§5e names record ${id}, which doesn't exist`, check: 'T3' });
    else if (!normQuotes(r.fact.join(' ')).includes(normQuotes(quote)))
      issues.push({ node: 'journal', msg: `record ${id} is missing the §5e wording: "${quote}"`, check: 'T3' });
  }
  if (!found) issues.push({ node: 'journal', msg: 'no required wording found in GAME_STATE.md §5e', check: 'T3' });
  return issues;
}

/** Check 8: the generated story graph (docs/generated/story.dot) has every node and every edge in the data. */
export function checkGraphFile(pack: ContentPack, dot: string): Issue[] {
  const issues: Issue[] = [];
  const nodes = new Set([...dot.matchAll(/^\s*"([^"]+)" \[/gm)].map((m) => m[1]!));
  const edges = new Set([...dot.matchAll(/^\s*"([^"]+)" -> "([^"]+)"/gm)].map((m) => `${m[1]}>${m[2]}`));
  for (const n of Object.values(pack.nodes)) {
    if (!nodes.has(n.id)) issues.push({ node: n.id, msg: 'missing from docs/generated/story.dot (run npm run graph)', check: '8' });
    for (const b of branchesOf(n))
      for (const t of nextTargets(b.to))
        if (!edges.has(`${n.id}>${t}`)) issues.push({ node: n.id, msg: `edge to ${t} missing from docs/generated/story.dot (run npm run graph)`, check: '8' });
  }
  for (const id of nodes) if (!pack.nodes[id]) issues.push({ node: id, msg: 'in docs/generated/story.dot but not in the content (run npm run graph)', check: '8' });
  return issues;
}

export function checkStructure(pack: ContentPack, assetIds: Set<string> | null): Issue[] {
  const issues: Issue[] = [];
  const keys = new Set<string>(STATE_KEYS);
  const lineIds = new Set<string>();
  const push = (node: string, msg: string, check = '1') => issues.push({ node, msg, check });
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
    for (const k of [...vars, ...conds]) if (!keys.has(k)) push(n.id, `unknown state variable ${k}`, 'T1');
    // T1 assets
    if (assetIds && 'stage' in n) {
      const st = n.stage;
      for (const a of [st.bg, st.fg, st.propCard, ...(st.cast ?? []).map((c) => c.asset)])
        if (a && !['COMPANION', 'T1', 'T2', 'CURRENT', 'EPILOGUE'].includes(a) && !assetIds.has(a)) push(n.id, `unknown asset ${a}`, 'T1');
    }
    // lines: ids unique, speakers/faces valid, T2 length
    for (const l of linesOf(n)) {
      if (lineIds.has(l.id)) push(n.id, `duplicate line id ${l.id}`, 'T1');
      lineIds.add(l.id);
      const sp = typeof l.speaker === 'string' ? l.speaker : 'EXTRA';
      const faces = SPEAKER_FACES[sp];
      if (l.face && faces && !faces.includes(l.face)) push(n.id, `${l.id}: ${sp} has no face "${l.face}"`, 'T1');
      for (const t of [l.text, ...Object.values(l.byCharacter ?? {}), ...Object.values(l.byLab ?? {})]) {
        // T2 on the longest the line can be on screen: every placeholder replaced by its longest value.
        const words = worstCase(t ?? '').split(/\s+/).filter(Boolean).length;
        if (words > 28 && l.kind !== 'stamp') push(n.id, `${l.id}: ${words} words (max 28)`, 'T2');
        for (const ph of unknownPlaceholders(t ?? '')) push(n.id, `${l.id}: unknown placeholder ${ph}`, 'T1');
      }
    }
    // placeholders in prompts, labels and titles
    const shown = n.kind === 'choice' ? [n.prompt, ...n.options.map((o) => o.label)] : n.kind === 'card' ? [n.title] : n.kind === 'prompt' ? [n.prompt] : [];
    for (const t of shown) for (const ph of unknownPlaceholders(t)) push(n.id, `unknown placeholder ${ph} in "${t}"`, 'T1');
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
        if (t.showWhen) push(n.id, 'timeout targets a character-only option', '12');
        if (raisesRipples(t.effects)) push(n.id, 'timeout raises Time Ripples', '12');
        if (t.effects.some((e) => 'add' in e && /trust/.test(e.add) && e.by < 0)) push(n.id, 'timeout lowers trust', '12');
        if (t.effects.some((e) => 'set' in e && e.set === 'courier_plan' && e.to === 'stay')) push(n.id, 'timeout makes Jonah stay', '12');
      }
    }
    if (n.kind === 'science' && !pack.puzzles[n.puzzleId]) push(n.id, `unknown puzzle ${n.puzzleId}`, 'T1');
    if (n.kind === 'qte' && !pack.qtes[n.qteId]) push(n.id, `unknown QTE ${n.qteId}`, 'T1');
    // T2 on the per-stage QTE prompts, and a staged QTE has a prompt for every stage it can run.
    if (n.kind === 'qte') {
      for (const p of n.stagePrompts ?? []) {
        const words = p.split(/\s+/).filter(Boolean).length;
        if (words > 28) push(n.id, `stage prompt "${p}": ${words} words (max 28)`, 'T2');
      }
      const spec = pack.qtes[n.qteId];
      if (spec?.pattern === 'staged' && !n.stagePrompts?.length) push(n.id, 'staged QTE has no stagePrompts');
      if (n.stagePrompts && spec?.pattern !== 'staged') push(n.id, 'stagePrompts on a QTE that is not staged');
    }
  }
  // 15. correct-answer slots: at most 3 of 7 in any slot
  const slots: Record<string, number> = {};
  for (const p of Object.values(pack.puzzles)) {
    if (isTally(p)) continue;
    const c = (['A', 'B', 'X'] as const).find((k) => p.answers[k].verdict === 'correct')!;
    slots[c] = (slots[c] ?? 0) + 1;
  }
  for (const [k, v] of Object.entries(slots)) if (v > 3) push('science', `slot ${k} is correct in ${v} puzzles (max 3)`, '15');
  // every start node exists
  for (const s of Object.values(pack.startNode)) if (!pack.nodes[s]) push('pack', `start node ${s} missing`);
  // 6. every QTE failure can still reach an ending (static half; the walk finds dead ends at run time)
  const endsFrom = canReachEnding(pack);
  for (const n of Object.values(pack.nodes))
    if (n.kind === 'qte') for (const t of nextTargets(n.onFail.to)) if (pack.nodes[t] && !endsFrom.has(t)) push(n.id, `QTE fail goes to ${t}, which can never reach an ending`, '6');
  // T3: journal text exists for every record and note
  for (const r of Object.values(pack.records)) if (!r.title.trim() || !r.fact.some((f) => f.trim())) push('journal', `record ${r.id} has no title or text`, 'T3');
  for (const p of Object.values(pack.puzzles))
    if (![p.noteWord, p.noteCard, p.known].every((x) => x?.trim())) push('journal', `note ${p.note} (${p.id}) has no word, card or "known when" label`, 'T3');
  return issues;
}
