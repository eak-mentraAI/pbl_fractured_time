// FIX-6 "show what the script says": per-stage QTE prompts, the scripted escape-fail lines, the right
// answer after two wrong tries, Archive lead-ins and the script's italics. Story states are reached
// only by legal play (tests/narrative/play.ts); the QTE runner is the real one on a fake clock.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pack } from '../../src/content/index';
import type { Request } from '../../src/core/engine';
import { checkStructure } from '../../src/core/structure';
import { runQte } from '../../src/systems/qte';
import { LEAD_IN_MS } from '../../src/systems/qte';
import type { Action } from '../../src/systems/input/types';
import { disciplineMark, emphasis, leadIn, plainText, revealSpans, stagePrompt } from '../../src/presentation/ui/present';
import { play } from '../narrative/play';

const SCRIPT_07 = readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'script', '07_san_jacinto.md'), 'utf8');
const scriptLine = (re: RegExp) => {
  const m = SCRIPT_07.match(re);
  if (!m) throw new Error(`not in script 07: ${re}`);
  return m[1]!.trim();
};
const S_EXTRACT_PROMPTS = [...scriptLine(/\*\*Prompts:\*\* (① Through the smoke!.*)/).matchAll(/[①②③④⑤]\s*([^①②③④⑤]+)/g)].map((m) => m[1]!.trim());

const lineTexts = (r: Request) => (r.kind === 'lines' ? r.lines.map((l) => l.text) : []);

describe('staged QTE prompts (02-M1)', () => {
  it('S_EXTRACT carries the five script prompts, one per stage', () => {
    expect(S_EXTRACT_PROMPTS).toHaveLength(5);
    const node = pack.nodes.S_EXTRACT!;
    expect(node.kind === 'qte' && node.stagePrompts).toEqual(S_EXTRACT_PROMPTS);
  });

  it('the S_EXTRACT request reached by play carries the stage prompts', () => {
    const r = play('rowan', 'full', {
      choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' },
      stopAt: (x) => x.request.kind === 'qte' && x.request.spec.id === 'S_EXTRACT',
    });
    const q = r.result.request;
    expect(q.kind).toBe('qte');
    if (q.kind === 'qte') expect(q.stagePrompts).toEqual(S_EXTRACT_PROMPTS);
  });

  it('a 5-stage run shows the 5 prompts in turn, never a joined string', () => {
    const t = { now: 1000 };
    const spec = { ...pack.qtes.S_EXTRACT, attempt: 1, stages: 5, difficulty: 4 };
    const run = runQte(spec, { timerMultiplier: 1, holdToConfirm: false, autoSucceed: false }, { now: () => t.now });
    const step = (ms: number) => {
      for (const end = t.now + ms; t.now < end; ) {
        t.now += 16;
        run.tick();
      }
    };
    step(LEAD_IN_MS);
    const shown: string[] = [];
    for (let guard = 0; guard < 200 && run.view().phase === 'running'; guard++) {
      const v = run.view();
      const p = stagePrompt(S_EXTRACT_PROMPTS, v.stage);
      if (shown[shown.length - 1] !== p) shown.push(p);
      if (v.sequence) {
        step(100);
        const a = run.view().expect as Action;
        run.input(a, true, t.now);
        run.input(a, false, t.now);
      } else break; // the last stage is the timed jump
    }
    expect(shown).toEqual(S_EXTRACT_PROMPTS);
    for (const p of shown) expect(p).not.toMatch(/·|! [A-Z]/);
  });

  it('fewer stages keep the early prompts in order and end on the last one', () => {
    expect([0, 1].map((i) => stagePrompt(S_EXTRACT_PROMPTS, { index: i, count: 2 }))).toEqual(['Through the smoke!', 'JUMP!']);
    const c3 = ['Over the rubble!', 'Across the ditch!', 'Into the tall grass!'];
    expect([0, 1].map((i) => stagePrompt(c3, { index: i, count: 2 }))).toEqual(['Over the rubble!', 'Into the tall grass!']);
    expect(stagePrompt(c3, undefined)).toBe('Over the rubble!');
  });

  it('validator T2 (28 words) runs on the per-stage prompts', () => {
    const node = pack.nodes.C3_ESCAPE!;
    if (node.kind !== 'qte') throw new Error('C3_ESCAPE is a QTE');
    const long = Array.from({ length: 29 }, () => 'run').join(' ');
    const bad = { ...pack, nodes: { ...pack.nodes, C3_ESCAPE: { ...node, stagePrompts: [long, 'b', 'c'] } } };
    expect(checkStructure(bad, null).some((i) => i.node === 'C3_ESCAPE' && /29 words/.test(i.msg))).toBe(true);
    expect(checkStructure(pack, null).filter((i) => /stage prompt|stagePrompts/.test(i.msg))).toEqual([]);
  });
});

describe('scripted escape-fail lines (02-M2)', () => {
  const boost = [
    scriptLine(/lab boost[^\n]*NARRATION: ([^\n]+)/),
    scriptLine(/lab boost[^\n]*\n\s*VEGA ✉: ([^\n]+)/),
  ];
  const secondChance = scriptLine(/second chance: Ellis[^\n]*\n\s*YOU \(determined\): ([^\n]+)/);

  it('the lab boost shows the script lines instead of the generic notice', () => {
    const r = play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' }, qte: { S_EXTRACT: [false, false] } });
    const i = r.trail.findIndex((q) => q.kind === 'qte' && q.spec.id === 'S_EXTRACT');
    expect(lineTexts(r.trail[i + 1]!)).toEqual(boost);
    expect(r.trail.some((q) => q.kind === 'notice' && /boosting/i.test(q.text))).toBe(false);
    expect(r.trail[i + 2]!.kind).toBe('qte'); // then the retry
  });

  it("Ellis's second chance shows her script line before the retry", () => {
    const r = play('ellis', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' }, qte: { S_EXTRACT: [false, false, false] } });
    const tries = r.trail.flatMap((q, i) => (q.kind === 'qte' && q.spec.id === 'S_EXTRACT' ? [i] : []));
    expect(tries).toHaveLength(3);
    expect(lineTexts(r.trail[tries[0]! + 1]!)).toEqual(boost);
    expect(lineTexts(r.trail[tries[1]! + 1]!)).toEqual([secondChance]);
  });
});

describe('two wrong tries show the right answer (02-M4)', () => {
  it('the result carries the correct answer in its own words', () => {
    const r = play('morgan', 'full', {
      answers: { CHEM_INDICATOR: ['B', 'X'] },
      stopAt: (x) => x.request.kind === 'scienceResult',
    });
    const q = r.result.request;
    expect(q.kind).toBe('scienceResult');
    if (q.kind !== 'scienceResult') return;
    expect(q.result).toBe('wrong');
    const pz = pack.puzzles.CHEM_INDICATOR;
    expect('answers' in pz && q.correctText).toBe('answers' in pz && pz.answers.A.text);
  });
});

describe('Archive lead-ins (02-M3)', () => {
  it('"Still debated:", "Bigger picture:", "Based on fact:" are their own label, not a Fact', () => {
    const paras = Object.values(pack.records).flatMap((r) => r.fact);
    const leads = paras.map((p) => leadIn(p).lead).filter(Boolean);
    expect(new Set(leads)).toEqual(new Set(['Still debated:', 'Bigger picture:', 'Based on fact:']));
    expect(leadIn('Still debated: Historians disagree.')).toEqual({ lead: 'Still debated:', rest: 'Historians disagree.' });
    expect(leadIn('In 1831, Mexican officials lent Gonzales a small cannon.').lead).toBeNull();
  });
});

describe("the script's italics (02-L3)", () => {
  it('splits *emphasis* into spans and strips the markers for reading aloud', () => {
    const t = "On page one she writes a survivor's words from Goliad: *Tell someone that boy let me live.* Now someone knows.";
    expect(emphasis(t).filter((s) => s.em).map((s) => s.text)).toEqual(['Tell someone that boy let me live.']);
    expect(plainText(t)).not.toContain('*');
    expect(plainText('Then *too* blue.')).toBe('Then too blue.');
  });

  it('the typewriter reveals plain letters and keeps the emphasis', () => {
    const r = revealSpans(emphasis('Then *too* blue.'), 7);
    expect(r.shown).toEqual([
      { text: 'Then ', em: false },
      { text: 'to', em: true },
    ]);
    expect(r.hidden[0]).toEqual({ text: 'o', em: true });
  });

  it('the Goliad survivor quote is marked in the content', () => {
    const lines = Object.values(pack.nodes).flatMap((n) => (n.kind === 'scene' ? n.lines : []));
    expect(lines.some((l) => l.text.includes('*Tell someone that boy let me live.*'))).toBe(true);
  });
});

describe('discipline marks (02-L8)', () => {
  it('physics shows the lever mark, never the flask', () => {
    expect(pack.puzzles.PHYS_SOUND.discipline).toBe('physics');
    expect(disciplineMark('physics')).toBe('⚙️');
    expect(disciplineMark('chemistry')).toBe('🧪');
  });
});
