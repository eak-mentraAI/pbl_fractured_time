// Readability of the science text (GAME_STATE §5c "Accessibility rules", §11 check 10). Pure.
import type { ContentPack, Puzzle } from '../content/schema';
import { isTally } from '../content/schema';

const WORD = /[A-Za-z0-9][A-Za-z0-9'’-]*/g;

export function words(text: string): string[] {
  return text.match(WORD) ?? [];
}

/** Sentences: split after . ! ? … (and a closing quote or bracket), ignoring "1836." style numbers inside. */
export function sentences(text: string): string[] {
  return text
    .split(/(?<=[.!?…])["'”’)]*\s+/)
    .map((s) => s.trim())
    .filter((s) => words(s).length > 0);
}

/** Syllables by vowel groups, with the usual silent-e and -le rules. A heuristic, like every FK tool. */
export function syllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return 1; // numbers read as one beat
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  const groups = trimmed.match(/[aeiouy]{1,2}/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Flesch-Kincaid grade level. */
export function fkGrade(text: string): number {
  const ss = sentences(text);
  const ws = words(text);
  if (!ws.length || !ss.length) return 0;
  const syl = ws.reduce((n, w) => n + syllables(w), 0);
  return 0.39 * (ws.length / ss.length) + 11.8 * (syl / ws.length) - 15.59;
}

/** The player text of one science moment, by part (§5c). */
export function sciencePlayerText(p: Puzzle): { part: string; text: string; maxWords?: number }[] {
  const out: { part: string; text: string; maxWords?: number }[] = [];
  if (p.setup) out.push({ part: 'setup', text: p.setup, maxWords: 25 });
  out.push({ part: 'question', text: p.question, maxWords: 25 });
  if (isTally(p)) {
    for (const r of p.tally.rows) out.push({ part: `${r.symbol} hints`, text: `${r.hintLeft} ${r.hintRight}` });
    out.push({ part: 'solved', text: p.tally.solved }, { part: 'explain', text: p.tally.explain.join(' ') });
  } else for (const slot of ['A', 'B', 'X'] as const) {
    const a = p.answers[slot];
    out.push({ part: `answer ${slot}`, text: a.text, maxWords: 15 });
    if (a.why) out.push({ part: `answer ${slot} why`, text: a.why });
    if (a.warn) out.push({ part: `answer ${slot} ⚠️`, text: a.warn });
  }
  p.hints.forEach((h, i) => out.push({ part: `hint ${i + 1}`, text: h }));
  const card = [`${p.noteWord}: ${p.noteCard}`, ...(p.moreTerms ?? []).map((t) => `${t.word}: ${t.card}`)].join(' ');
  out.push({ part: 'notebook card', text: card, maxWords: 50 });
  if (p.tryAtHome) out.push({ part: 'try it with an adult', text: p.tryAtHome });
  return out;
}

export type ReadabilityIssue = { puzzle: string; part: string; msg: string };

export const READABILITY = { maxSentenceWords: 15, maxGrade: 6 } as const;

/** §11 check 10: word counts per part, sentences of 15 words or fewer, FK grade ≤ 6 per science moment. */
export function checkReadability(pack: ContentPack): ReadabilityIssue[] {
  const issues: ReadabilityIssue[] = [];
  for (const p of Object.values(pack.puzzles)) {
    const parts = sciencePlayerText(p);
    for (const { part, text, maxWords } of parts) {
      const n = words(text).length;
      if (maxWords && n > maxWords) issues.push({ puzzle: p.id, part, msg: `${n} words (max ${maxWords})` });
      for (const s of sentences(text)) {
        const sw = words(s).length;
        if (sw > READABILITY.maxSentenceWords)
          issues.push({ puzzle: p.id, part, msg: `sentence of ${sw} words (max ${READABILITY.maxSentenceWords}): "${s}"` });
      }
    }
    const grade = fkGrade(parts.map((x) => x.text).join(' '));
    if (grade > READABILITY.maxGrade) issues.push({ puzzle: p.id, part: 'all text', msg: `Flesch-Kincaid grade ${grade.toFixed(1)} (max ${READABILITY.maxGrade})` });
  }
  return issues;
}

/**
 * §5c "Safety first": every answer marked ⚠️ in GAME_STATE §5c carries that exact warning in the data,
 * and no other answer does. `gameStateMd` is the text of docs/GAME_STATE.md (read by the tool, not here).
 */
export function checkSafetyLines(pack: ContentPack, gameStateMd: string): ReadabilityIssue[] {
  const issues: ReadabilityIssue[] = [];
  for (const p of Object.values(pack.puzzles)) {
    const head = gameStateMd.indexOf(`· ${p.title} *(`);
    const start = gameStateMd.lastIndexOf('#### ', head);
    if (head < 0 || start < 0 || !gameStateMd.slice(start, head).includes(p.id)) {
      issues.push({ puzzle: p.id, part: 'heading', msg: `no §5c block "${p.id} · ${p.title}" in GAME_STATE.md` });
      continue;
    }
    const end = gameStateMd.indexOf('\n---', head);
    const block = gameStateMd.slice(head, end < 0 ? undefined : end);
    for (const slot of ['A', 'B', 'X'] as const) {
      const row = block.match(new RegExp(`^- \\*\\*${slot} [^*]*\\*\\*.*$`, 'm'))?.[0] ?? '';
      const docWarn = row.match(/⚠️ \*\*(.+?)\*\*/)?.[1];
      const dataWarn = isTally(p) ? undefined : p.answers[slot].warn;
      if (docWarn && dataWarn !== docWarn) issues.push({ puzzle: p.id, part: `answer ${slot}`, msg: `unsafe answer needs the ⚠️ line "${docWarn}"` });
      if (!docWarn && dataWarn) issues.push({ puzzle: p.id, part: `answer ${slot}`, msg: `⚠️ line "${dataWarn}" is not in GAME_STATE §5c` });
    }
  }
  return issues;
}
