// FIX-4: small rules mismatches (GAME_STATE §4, §5 S2, §5d, §7). Every run is legal play through play.ts.
import { describe, expect, it } from 'vitest';
import { CLASSROOM, NORMAL, play, type Script } from './play';
import { pack } from '../../src/content/index';
import { resume, step } from '../../src/core/engine';
import { parseRecord } from '../../src/storage/index';
import type { CharacterId } from '../../src/content/schema';

type Run = ReturnType<typeof play>;
const endingReq = (r: Run) => {
  const e = r.trail.find((q) => q.kind === 'ending');
  if (!e || e.kind !== 'ending') throw new Error('no ending');
  return e;
};
const KEEP_GOING = { CHECKPOINT: 'CHECKPOINT_B' };

describe('§7 ending screen buttons, by ending', () => {
  const cases: { name: string; who: CharacterId; script: Script; ending: string; buttons: string[] }[] = [
    { name: 'Home Early', who: 'rowan', script: {}, ending: 'home_early', buttons: ['home'] },
    {
      name: 'Stuck at the checkpoint',
      who: 'morgan',
      script: { choices: { P0_COVER: 'P0_COVER_Y', C3_COURIER: 'C3_COURIER_B' }, answers: { CHEM_WOUNDS: ['B'] } },
      ending: 'stuck',
      buttons: ['home'],
    },
    {
      // truth 25 + reveal 25 = 50 at C5_RIPPLE_CHECK (under 55), then hide +15 = 65 at S2_RESOLVE_ENDING.
      name: 'Stuck at S2_RESOLVE_ENDING',
      who: 'ellis',
      script: { choices: { ...KEEP_GOING, P0_COVER: 'P0_COVER_Y', C5_CLAIM: 'C5_CLAIM_Y', C6_FINAL: 'C6_FINAL_X' } },
      ending: 'stuck',
      buttons: ['home'],
    },
    { name: 'Stranded via C6 Y', who: 'morgan', script: { choices: { ...KEEP_GOING, C6_FINAL: 'C6_FINAL_Y' } }, ending: 'stranded', buttons: ['replaySanJacinto', 'home'] },
    { name: 'Protector', who: 'rowan', script: { choices: KEEP_GOING }, ending: 'protector', buttons: ['replaySanJacinto', 'home'] },
    { name: 'Observer', who: 'ellis', script: { choices: { ...KEEP_GOING, C6_FINAL: 'C6_FINAL_B' } }, ending: 'observer', buttons: ['replaySanJacinto', 'home'] },
  ];
  for (const c of cases)
    it(c.name, () => {
      const r = play(c.who, 'full', c.script);
      const e = endingReq(r);
      expect(e.ending).toBe(c.ending);
      expect(e.recap.buttons).toEqual(c.buttons);
      if (c.name.includes('S2_RESOLVE')) expect(r.result.session.state.return_window).toBe(true);
    });
  it('Stranded in Classroom mode (C6 Y) still offers Replay from San Jacinto', () => {
    const e = endingReq(play('rowan', 'full', { choices: { ...KEEP_GOING, C6_FINAL: 'C6_FINAL_Y' } }, CLASSROOM));
    expect([e.ending, e.recap.buttons]).toEqual(['stranded', ['replaySanJacinto', 'home']]);
  });
});

describe('§5 S2 S_EXTRACT retry ladder', () => {
  // Ellis, C6 X (hide: escape +1), no intel (C5 X, S_RECON ✗), Device Power 70 after C6.
  const script: Script = {
    choices: { ...KEEP_GOING, C5_CLAIM: 'C5_CLAIM_X', C6_FINAL: 'C6_FINAL_X' },
    qte: { S_RECON: [false], S_EXTRACT: [false, false, false] },
    recovery: false,
  };
  it('lab boost at difficulty 1, then the recovery at max(1, formula − 1) = 2', () => {
    const r = play('ellis', 'full', script);
    const st = r.result.session.state;
    expect([st.intel, st.final_choice, st.device_integrity]).toEqual([false, 'hide', 70]);
    const tries = r.trail.flatMap((q) => (q.kind === 'qte' && q.spec.id === 'S_EXTRACT' ? [q.spec.difficulty] : []));
    expect(tries).toEqual([3, 1, 2]);
  });
  it('every failed try is in qteLog with its own flags (fail, boost fail, recovery fail)', () => {
    const r = play('ellis', 'full', script);
    const rows = r.result.session.logs.qteLog.filter((q) => q.qteId === 'S_EXTRACT');
    expect(rows).toEqual([
      { qteId: 'S_EXTRACT', attempt: 1, result: 'fail', usedRecovery: false, usedLabBoost: false },
      { qteId: 'S_EXTRACT', attempt: 2, result: 'fail', usedRecovery: false, usedLabBoost: true },
      { qteId: 'S_EXTRACT', attempt: 3, result: 'fail', usedRecovery: true, usedLabBoost: false },
    ]);
    expect(r.result.session.state.ending).toBe('stranded');
  });
  it('a declined second chance logs the failed try once, and a used one keeps it', () => {
    const declined = play('ellis', 'full', { qte: { P0_HIDE: [false] }, recovery: false });
    expect(declined.result.session.logs.qteLog.filter((q) => q.qteId === 'P0_HIDE')).toEqual([
      { qteId: 'P0_HIDE', attempt: 1, result: 'fail', usedRecovery: false, usedLabBoost: false },
    ]);
    const used = play('ellis', 'full', { qte: { P0_HIDE: [false, true] }, recovery: true });
    expect(used.result.session.logs.qteLog.filter((q) => q.qteId === 'P0_HIDE').map((q) => [q.attempt, q.result, q.usedRecovery])).toEqual([
      [1, 'fail', false],
      [2, 'success', true],
    ]);
    // The final result is what counts: nobody saw the compass, so it is not a Stuck ripple source.
    expect(used.result.session.state.device_exposed).toBe(false);
  });
});

describe('§4 science result lines read the state before the answer', () => {
  it('CHEM_BATTERY ✗ with exactly 1 kit item shows the "had supplies" line', () => {
    const r = play('morgan', 'demo', { answers: { CHEM_BATTERY: ['wrong', 'wrong'] } });
    const atPuzzle = r.steps.find((x) => x.request.kind === 'science' && x.request.puzzle.id === 'CHEM_BATTERY')!;
    expect(atPuzzle.session.state.supplies).toBe(1);
    const i = r.trail.findIndex((q) => q.kind === 'scienceResult' && q.puzzleId === 'CHEM_BATTERY');
    const after = r.trail[i + 1]!;
    expect(after.kind === 'lines' && after.lines.map((l) => l.id)).toContain('CHEM_BATTERY.fail.01');
    expect(after.kind === 'lines' && after.lines.map((l) => l.id)).not.toContain('CHEM_BATTERY.fail.02');
    expect(r.steps[i]!.session.state.supplies).toBe(0); // the ✗ effect spent it
  });
});

describe('§5d character window multipliers reach the short windows', () => {
  const qteSpec = (r: Run, id: string) => {
    const q = r.trail.find((x) => x.kind === 'qte' && x.spec.id === id);
    if (!q || q.kind !== 'qte') throw new Error(`${id} not played`);
    return q.spec;
  };
  it("Rowan's stealth reaction window is 600 × 1.25 = 750 ms", () => {
    expect(qteSpec(play('rowan', 'full', { choices: { C1_HELP: 'C1_HELP_X' } }), 'C1_SNEAK').pressTargetMs).toBe(750);
    expect(qteSpec(play('morgan', 'full', { choices: { C1_HELP: 'C1_HELP_X' } }), 'C1_SNEAK').pressTargetMs).toBe(600);
  });
  it("Morgan's crossing hit zone is 400 × 1.25 = 500 ms", () => {
    expect(qteSpec(play('morgan', 'full', { choices: { ...KEEP_GOING, C4_AID: 'C4_AID_B' } }), 'C4_CROSSING').pressTargetMs).toBe(500);
    expect(qteSpec(play('ellis', 'full', { choices: { ...KEEP_GOING, C4_AID: 'C4_AID_B' } }), 'C4_CROSSING').pressTargetMs).toBe(400);
  });
});

describe('§4 named 🌀 toasts replace the generic one (one toast per scene)', () => {
  /** 🌀 toasts from the step that answers trail[i] up to the next decision. */
  const rippleToastsAfter = (r: Run, i: number) => {
    const out: string[] = [];
    for (let k = i + 1; k < r.steps.length; k++) {
      out.push(...r.steps[k]!.toasts.filter((t) => t.startsWith('🌀')));
      const q = r.trail[k]!;
      if (q.kind === 'choice' || q.kind === 'science' || q.kind === 'qte' || q.kind === 'scienceCue') break;
    }
    return out;
  };
  const atChoice = (r: Run, id: string) => r.trail.findIndex((q) => q.kind === 'choice' && q.id === id);
  const cases: { at: string; who: CharacterId; script: Script; toast: string }[] = [
    { at: 'P0_COVER', who: 'rowan', script: { choices: { P0_COVER: 'P0_COVER_Y' } }, toast: '🌀 Time ripples. Someone will remember what you said.' },
    { at: 'C3_COURIER', who: 'ellis', script: { choices: { C3_COURIER: 'C3_COURIER_B' } }, toast: '🌀 Time ripples. Jonah will remember that.' },
    {
      at: 'C4_AID',
      who: 'rowan',
      script: { choices: { ...KEEP_GOING, C2_FAMILY: 'C2_FAMILY_Y', C4_AID: 'C4_AID_X' } },
      toast: '🌀 Time ripples. You led them with knowledge from the future.',
    },
    { at: 'C6_FINAL', who: 'morgan', script: { choices: { ...KEEP_GOING, C6_FINAL: 'C6_FINAL_X' } }, toast: '🌀 Time ripples. They saw the device.' },
  ];
  for (const c of cases)
    it(`${c.at} 🌀 option`, () => {
      const r = play(c.who, 'full', c.script);
      expect(rippleToastsAfter(r, atChoice(r, c.at))).toEqual([c.toast]);
    });
  it('CHEM_WOUNDS 🌀 answer', () => {
    const r = play('morgan', 'full', { answers: { CHEM_WOUNDS: ['B'] } });
    const i = r.trail.findIndex((q) => q.kind === 'science' && q.puzzle.id === 'CHEM_WOUNDS');
    expect(rippleToastsAfter(r, i)).toEqual(['🌀 Time ripples. That idea is about thirty years early.']);
  });
  it('a 🌀 choice with no named toast still gets the generic one', () => {
    const r = play('rowan', 'full', { choices: { ...KEEP_GOING, C5_CLAIM: 'C5_CLAIM_Y' } });
    expect(rippleToastsAfter(r, atChoice(r, 'C5_CLAIM'))).toEqual(['🌀 Time ripples.']);
  });
});

describe('saves made before FIX-4 still load', () => {
  const record = (session: unknown) => ({ schemaVersion: 1, contentVersion: 'x', timestamp: 1, label: 'old', session });

  it('a puzzle result saved without stateBefore resumes and goes on', () => {
    const run = play('morgan', 'demo', {
      answers: { CHEM_BATTERY: ['A', 'X'] },
      stopAt: (r) => r.request.kind === 'scienceResult' && r.request.puzzleId === 'CHEM_BATTERY',
    });
    const old = JSON.parse(JSON.stringify(run.result.session));
    delete old.interaction.stateBefore; // the old save format
    const parsed = parseRecord(record(old));
    expect(parsed).not.toBeNull();
    const back = resume(pack, parsed!.session, NORMAL);
    expect(back.request.kind).toBe('scienceResult');
    const next = step(pack, back.session, { type: 'advanced' }, NORMAL);
    expect(next.request.kind === 'lines' && next.request.lines.length).toBeGreaterThan(0);
  });

  it('a second-chance offer saved without the failed row logs it once on decline', () => {
    const run = play('ellis', 'full', { qte: { P0_HIDE: [false] }, stopAt: (r) => r.request.kind === 'offerRecovery' });
    const old = JSON.parse(JSON.stringify(run.result.session));
    old.logs.qteLog.pop(); // old saves logged the fail only on decline
    const back = resume(pack, parseRecord(record(old))!.session, NORMAL);
    const next = step(pack, back.session, { type: 'recoveryAnswer', use: false }, NORMAL);
    expect(next.session.logs.qteLog.filter((q) => q.qteId === 'P0_HIDE')).toEqual([
      { qteId: 'P0_HIDE', attempt: 1, result: 'fail', usedRecovery: false, usedLabBoost: false },
    ]);
    expect(next.session.state.device_exposed).toBe(true);
  });
});
