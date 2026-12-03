// Small pure helpers for how script text is shown (no DOM, no Preact), so they can be unit-tested.

/**
 * The prompt for the current stage of a staged QTE. The script gives one prompt per stage (① ② ③ …).
 * A run can have fewer stages than prompts (easier retries, a ✓ science answer, S_EXTRACT difficulty):
 * the early stages use the prompts in order and the last stage always uses the last prompt
 * (it is the final jump / dash). With no stage info, the first prompt.
 */
/**
 * D9 (user decision 3 Dec 2026): with Hold to confirm on, a rhythm prompt keeps its first word
 * ("Push!", "Heave!", "Pull!") and the rest becomes "Hold to fill the bar."
 */
export function holdPrompt(prompt: string): string {
  const m = prompt.match(/^[^!.?]*[!.?]/);
  return m ? `${m[0]} Hold to fill the bar.` : 'Hold to fill the bar.';
}

export function stagePrompt(prompts: readonly string[], stage: { index: number; count: number } | undefined): string {
  if (!prompts.length) return '';
  if (!stage) return prompts[0]!;
  if (stage.index >= stage.count - 1) return prompts[prompts.length - 1]!;
  return prompts[Math.min(stage.index, prompts.length - 1)]!;
}

/** A run of text, either plain or in the script's *italics*. */
export type Span = { text: string; em: boolean };

/** Split `*emphasis*` markers (as written in the script) into spans. Unmatched `*` stays as text. */
export function emphasis(text: string): Span[] {
  const out: Span[] = [];
  const re = /\*([^*\n]+)\*/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index), em: false });
    out.push({ text: m[1]!, em: true });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last), em: false });
  return out;
}

/** The text without emphasis markers (for read-aloud and for counting typed letters). */
export const plainText = (text: string): string =>
  emphasis(text)
    .map((s) => s.text)
    .join('');

/** The first `n` letters of the plain text, keeping emphasis (for the typewriter). */
export function revealSpans(spans: Span[], n: number): { shown: Span[]; hidden: Span[] } {
  const shown: Span[] = [];
  const hidden: Span[] = [];
  let left = n;
  for (const s of spans) {
    if (left >= s.text.length) {
      shown.push(s);
      left -= s.text.length;
    } else if (left > 0) {
      shown.push({ text: s.text.slice(0, left), em: s.em });
      hidden.push({ text: s.text.slice(left), em: s.em });
      left = 0;
    } else hidden.push(s);
  }
  return { shown, hidden };
}

/**
 * Archive paragraphs that open with their own lead-in ("Still debated:", "Bigger picture:",
 * "Based on fact:") are not plain facts, so they keep their own words as the label instead of "✔ Fact".
 */
const LEAD_INS = ['Still debated:', 'Bigger picture:', 'Based on fact:'] as const;
export function leadIn(paragraph: string): { lead: string | null; rest: string } {
  const lead = LEAD_INS.find((l) => paragraph.startsWith(l));
  return lead ? { lead, rest: paragraph.slice(lead.length).trimStart() } : { lead: null, rest: paragraph };
}

/** Science discipline marks (GAME_STATE §1: flask for chemistry, lever for physics, leaf for biology). */
export const DISCIPLINE_MARK: Record<string, string> = { chemistry: '🧪', physics: '⚙️', biology: '🌿' };
export const disciplineMark = (d: string): string => DISCIPLINE_MARK[d] ?? '🧪';

/** D10: the wording for the device in use (controller wording is the base text). */
export function deviceText(
  l: { text: string; byDevice?: { touch?: string; keyboard?: string } },
  glyphs: string,
): string {
  if (glyphs === 'touch') return l.byDevice?.touch ?? l.text;
  if (glyphs === 'keyboard') return l.byDevice?.keyboard ?? l.text;
  return l.text;
}
