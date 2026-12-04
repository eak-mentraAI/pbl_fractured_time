import { describe, expect, it } from 'vitest';
import { applyEffects, raisesRipples } from '../../src/core/effects';
import { evaluate } from '../../src/core/conditions';
import { newSession, start, step, type RunOptions } from '../../src/core/engine';
import { resolveEndingId } from '../../src/core/endings';
import { toastsFor } from '../../src/core/toasts';
import { resolveQte, extractDifficulty } from '../../src/core/qteRules';
import { characters } from '../../src/content/characters';
import { puzzles } from '../../src/content/science';
import { qtes } from '../../src/content/qte';
import { records } from '../../src/content/journal';
import { secretPage } from '../../src/content/secret';
import type { ContentPack, StoryNode } from '../../src/content/schema';
import { pack } from '../../src/content/index';
import { ls, n, add, set, is } from '../../src/content/dsl';

const OPTS: RunOptions = { timersOff: false, classroomMode: false, contentNotes: true };
const NO_NOTES: RunOptions = { ...OPTS, contentNotes: false };

/** A tiny fixture story that exercises every node kind. */
function fixture(): ContentPack {
  const nodes: StoryNode[] = [
    { kind: 'scene', id: 'A', chapter: 'x', stage: { bg: 'u01_paper' }, lines: ls('A', [n('Hello.')]), next: 'NOTE' },
    { kind: 'contentNote', id: 'NOTE', chapter: 'x', stage: { bg: 'u01_paper' }, next: 'H' },
    { kind: 'scene', id: 'H', chapter: 'x', stage: { bg: 'u01_paper' }, lines: ls('H', [n('Soft.'), n('Hard.', { hard: true })]), next: 'CH' },
    {
      kind: 'choice',
      id: 'CH',
      chapter: 'x',
      stage: { bg: 'u01_paper' },
      prompt: 'Pick',
      timerMs: 12000,
      timeoutOptionId: 'CH_hidden',
      options: [
        { id: 'CH_A_ellis', slot: 'A', label: 'Ellis A', showWhen: { character: 'ellis' }, effects: [add('suspicion', 1)], to: 'Q' },
        { id: 'CH_A', slot: 'A', label: 'A', effects: [add('timeline_risk', 25)], lines: ls('CH.A', [n('You chose A.')]), to: 'Q' },
        { id: 'CH_hidden', slot: 'A', label: 'Hesitate', hidden: true, effects: [set('courier_plan', 'leave_alone')], to: 'Q' },
      ],
    },
    {
      kind: 'qte',
      id: 'Q',
      chapter: 'x',
      stage: { bg: 'u01_paper' },
      qteId: 'C2_STREETS',
      prompt: 'Go',
      onSuccess: { to: 'SCI' },
      onFail: { effects: [add('suspicion', 10)], to: 'SCI' },
    },
    { kind: 'science', id: 'SCI', chapter: 'x', stage: { bg: 'u01_paper' }, puzzleId: 'CHEM_INK', onCorrect: { to: 'R' }, onWrong: { to: 'R' } },
    { kind: 'resolve', id: 'R', chapter: 'x', compute: 'shelter', next: [{ when: is('shelter_available', true), to: 'RE' }, { to: 'RE' }] },
    { kind: 'resolve', id: 'RE', chapter: 'x', compute: 'ending', next: 'END' },
    { kind: 'ending', id: 'END', chapter: 'x', stage: { bg: 'u01_paper' }, lines: [] },
  ];
  const map = Object.fromEntries(nodes.map((x) => [x.id, x]));
  return {
    nodes: map,
    order: nodes.map((x) => x.id),
    startNode: { full: 'A', fullSkipTutorial: 'A', demo: 'A' },
    titleNode: '__TITLE__',
    puzzles,
    qtes,
    characters,
    records,
    secretPage,
    contentVersion: 'test',
  };
}

describe('effects', () => {
  it('clamps after each effect and never lowers Time Ripples', () => {
    const s = newSession(pack, 'rowan', 'full');
    applyEffects([add('family_trust', 5), add('supplies', -9), add('timeline_risk', 30), add('timeline_risk', -10)], s);
    expect(s.state.family_trust).toBe(2);
    expect(s.state.supplies).toBe(0);
    expect(s.state.timeline_risk).toBe(30);
  });
  it('exposeDevice raises ripples 15, suspicion 10 and marks the device', () => {
    const s = newSession(pack, 'rowan', 'full');
    const ch = applyEffects([{ macro: 'exposeDevice' }], s);
    expect([s.state.timeline_risk, s.state.suspicion, s.state.device_exposed]).toEqual([15, 20, true]);
    expect(toastsFor(ch)).toContain('🌀 Someone saw the device.');
  });
  it('qte mods accumulate and conditional effects branch', () => {
    const s = newSession(pack, 'rowan', 'full');
    applyEffects([{ qteMod: 'C3_ESCAPE', stageDelta: -1 }, { qteMod: 'C3_ESCAPE', windowAddMs: 500 }], s);
    expect(s.state.qte_mods.C3_ESCAPE).toEqual({ stageDelta: -1, windowAddMs: 500 });
    applyEffects([{ when: is('supplies', 1), then: [add('supplies', 1)], else: [add('supplies', -1)] }], s);
    expect(s.state.supplies).toBe(2);
  });
  it('setting the ending twice is a bug', () => {
    const s = newSession(pack, 'rowan', 'full');
    applyEffects([set('ending', 'stuck')], s);
    expect(() => applyEffects([set('ending', 'observer')], s)).toThrow();
  });
  it('derives the 🌀 marker from effects', () => {
    expect(raisesRipples([add('timeline_risk', 10)])).toBe(true);
    expect(raisesRipples([{ macro: 'exposeDevice' }])).toBe(true);
    expect(raisesRipples([add('suspicion', 10)])).toBe(false);
  });
});

describe('engine on a fixture story', () => {
  it('walks every node kind end to end with no browser', () => {
    const p = fixture();
    let r = start(p, 'rowan', 'full', OPTS);
    expect(r.request.kind).toBe('lines');
    r = step(p, r.session, { type: 'advanced' }, OPTS);
    expect(r.request.kind).toBe('contentNote');
    r = step(p, r.session, { type: 'answeredPrompt', yes: false }, OPTS); // skip the hardest part
    expect(r.request.kind === 'lines' && r.request.lines.map((l) => l.text)).toEqual(['Soft.']);
    r = step(p, r.session, { type: 'advanced' }, OPTS);
    expect(r.request.kind === 'choice' && r.request.options.map((o) => [o.id, o.ripple])).toEqual([['CH_A', true]]);
    r = step(p, r.session, { type: 'chose', optionId: 'CH_A', timedOut: false, atMs: 5 }, OPTS);
    expect(r.request.kind).toBe('lines'); // option lines
    r = step(p, r.session, { type: 'advanced' }, OPTS);
    expect(r.request.kind).toBe('qte');
    r = step(p, r.session, { type: 'qteResult', success: false }, OPTS);
    expect(r.session.state.suspicion).toBe(20);
    expect(r.request.kind).toBe('scienceCue');
    r = step(p, r.session, { type: 'opened' }, OPTS);
    r = step(p, r.session, { type: 'answered', answerId: 'B' }, OPTS);
    expect(r.request.kind).toBe('scienceResult');
    r = step(p, r.session, { type: 'advanced' }, OPTS);
    expect(r.request.kind).toBe('ending');
    r = step(p, r.session, { type: 'advanced' }, OPTS);
    expect(r.request.kind).toBe('end');
  });
  it('character variants replace a slot and timeouts pick the hidden option', () => {
    const p = fixture();
    let r = start(p, 'ellis', 'full', NO_NOTES);
    r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    expect(r.request.kind === 'choice' && r.request.options.map((o) => o.id)).toEqual(['CH_A_ellis']);
    r = step(p, r.session, { type: 'chose', optionId: '', timedOut: true, atMs: 12000 }, NO_NOTES);
    expect(r.session.state.courier_plan).toBe('leave_alone');
    expect(r.session.logs.choiceLog[0]).toMatchObject({ optionId: 'CH_hidden', timedOut: true });
  });
  it('rejects events that do not fit the request', () => {
    const p = fixture();
    const r = start(p, 'rowan', 'full', NO_NOTES);
    expect(() => step(p, r.session, { type: 'opened' }, NO_NOTES)).toThrow();
  });
  it('offers a second chance to Ellis on a stealth QTE', () => {
    const p = fixture();
    let r = start(p, 'ellis', 'full', NO_NOTES);
    r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    r = step(p, r.session, { type: 'chose', optionId: 'CH_A_ellis', timedOut: false, atMs: 1 }, NO_NOTES);
    r = step(p, r.session, { type: 'qteResult', success: false }, NO_NOTES);
    expect(r.request.kind).toBe('offerRecovery');
    r = step(p, r.session, { type: 'recoveryAnswer', use: true }, NO_NOTES);
    expect(r.session.state.recoveries_left).toBe(0);
    expect(r.request.kind === 'qte' && r.request.spec.inputs).toBe(3); // retry is one step easier
    r = step(p, r.session, { type: 'qteResult', success: true }, NO_NOTES);
    expect(r.session.logs.qteLog.at(-1)).toMatchObject({ result: 'success', usedRecovery: true, attempt: 2 });
  });
});

describe('science tries', () => {
  const toPuzzle = (who: 'rowan' | 'morgan' | 'ellis') => {
    const p = fixture();
    let r = start(p, who, 'full', NO_NOTES);
    r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    const opt = who === 'ellis' ? 'CH_A_ellis' : 'CH_A';
    r = step(p, r.session, { type: 'chose', optionId: opt, timedOut: false, atMs: 1 }, NO_NOTES);
    if (r.request.kind === 'lines') r = step(p, r.session, { type: 'advanced' }, NO_NOTES);
    r = step(p, r.session, { type: 'qteResult', success: true }, NO_NOTES);
    r = step(p, r.session, { type: 'opened' }, NO_NOTES);
    return { p, r };
  };
  it("Rowan sees one wrong answer crossed out", () => {
    const { r } = toPuzzle('rowan');
    expect(r.request.kind === 'science' && r.request.puzzle.answers.find((a) => a.slot === 'X')?.eliminated).toBe(true);
  });
  it('two wrong answers apply ✗ once and still unlock the note', () => {
    const t = toPuzzle('morgan');
    const p = t.p;
    let r = t.r;
    r = step(p, r.session, { type: 'answered', answerId: 'A' }, NO_NOTES);
    expect(r.request.kind === 'science' && r.request.attempt).toBe(2);
    const before = r.session.state.suspicion;
    r = step(p, r.session, { type: 'answered', answerId: 'X' }, NO_NOTES);
    expect(r.session.state.suspicion).toBe(before + 5);
    expect(r.session.state.science_notes).toContain('chemical_change');
    expect(r.request.kind === 'scienceResult' && r.request.star).toBe(false);
  });
  it("Ellis's second try counts as a first try (bonus and star)", () => {
    const t = toPuzzle('ellis');
    const p = t.p;
    let r = t.r;
    r = step(p, r.session, { type: 'answered', answerId: 'A' }, NO_NOTES);
    const sus = r.session.state.suspicion;
    r = step(p, r.session, { type: 'answered', answerId: 'B' }, NO_NOTES);
    expect(r.request.kind === 'scienceResult' && r.request.star).toBe(true);
    expect(r.session.state.suspicion).toBe(sus - 5); // decoy-message bonus
  });
  it('hints are free and saved', () => {
    const t = toPuzzle('morgan');
    const p = t.p;
    let r = t.r;
    r = step(p, r.session, { type: 'hintRequested' }, NO_NOTES);
    r = step(p, r.session, { type: 'hintRequested' }, NO_NOTES);
    r = step(p, r.session, { type: 'hintRequested' }, NO_NOTES);
    expect(r.session.interaction?.hintsShown).toBe(2);
  });
});

describe('QTE rules', () => {
  it('applies character multipliers and mods', () => {
    const s = newSession(pack, 'rowan', 'full');
    expect(resolveQte(pack, s, 'C1_SNEAK', 1).totalMs).toBe(18750);
    applyEffects([{ qteMod: 'C1_SNEAK', windowAddMs: 2000 }], s);
    expect(resolveQte(pack, s, 'C1_SNEAK', 1).totalMs).toBe(21250);
    const m = newSession(pack, 'morgan', 'full');
    expect(resolveQte(pack, m, 'C1_CANNON', 1).totalMs).toBe(12500);
  });
  it('S_EXTRACT difficulty follows the formula and clamps 1–4', () => {
    const s = newSession(pack, 'rowan', 'full');
    s.state.final_choice = 'hide';
    s.state.device_integrity = 30;
    expect(extractDifficulty(s)).toBe(4);
    s.state.final_choice = 'leave';
    s.state.intel = true;
    s.state.device_integrity = 90;
    expect(extractDifficulty(s)).toBe(1);
  });
});

describe('endings and toasts', () => {
  it('resolves in priority order Stranded > Stuck > Protector > Observer', () => {
    const s = newSession(pack, 'rowan', 'full');
    s.state.extraction_result = 'fail';
    s.state.timeline_risk = 80;
    expect(resolveEndingId(s)).toBe('stranded');
    s.state.extraction_result = 'success';
    expect(resolveEndingId(s)).toBe('stuck');
    s.state.timeline_risk = 10;
    s.state.companion_saved = true;
    expect(resolveEndingId(s)).toBe('protector');
    s.state.companion_saved = false;
    expect(resolveEndingId(s)).toBe('observer');
  });
  it('adds changes up into one toast per kind and only shows band crossings', () => {
    const s = newSession(pack, 'rowan', 'full');
    s.state.suspicion = 35;
    const ch = applyEffects([add('family_trust', 1), add('family_trust', 1), add('suspicion', 10), add('supplies', 1)], s);
    expect(toastsFor(ch)).toEqual(['Josefa will remember that.', '👁 Eyes on You: watched.', '🎒 Field Kit +1']);
    const quiet = applyEffects([add('suspicion', 5)], s);
    expect(toastsFor(quiet)).toEqual([]);
  });
  it('conditions read logs', () => {
    const s = newSession(pack, 'rowan', 'full');
    s.logs.qteLog.push({ qteId: 'S_TRICK', attempt: 1, result: 'success', usedRecovery: false, usedLabBoost: false });
    expect(evaluate({ qte: 'S_TRICK', result: 'success' }, s)).toBe(true);
    expect(evaluate({ any: [{ chose: 'X' }, { not: { mode: 'demo' } }] }, s)).toBe(true);
  });
});
