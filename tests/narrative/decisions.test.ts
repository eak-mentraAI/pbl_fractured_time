// The user's answers to the build-review questions (TODO.md §0, 3 Dec 2026), proved by legal play.
import { describe, expect, it } from 'vitest';
import { NORMAL, play } from './play';
import { holdPrompt } from '../../src/presentation/ui/present';

const shown = (r: ReturnType<typeof play>) =>
  r.trail.flatMap((q) => (q.kind === 'lines' || q.kind === 'card' ? q.lines.map((l) => l.text) : []));

describe('user decisions D1–D20', () => {
  it('D1: a warning card comes before the history cards; Skip hides both killing sentences', () => {
    const keep = play('rowan', 'full', {}, NORMAL);
    expect(keep.result.session.logs.visitedNodes).toContain('HISTORY_NOTE');
    expect(shown(keep).some((t) => t.includes('killed at Goliad'))).toBe(true);
    const skip = play('rowan', 'full', { prompts: { HISTORY_NOTE: false } }, NORMAL);
    expect(shown(skip).some((t) => t.includes('killed at Goliad'))).toBe(false);
    expect(shown(skip).some((t) => t.includes('trying to surrender'))).toBe(false);
    expect(shown(skip)).toContain("That's how it ended. You still learned it.");
  });

  it('D2/D3: forced home at 40+ — no offer to stay and no praise', () => {
    const r = play('ellis', 'full', { choices: { C3_COURIER: 'C3_COURIER_B' }, qte: { P0_HIDE: [false] } });
    const t = shown(r);
    expect(r.result.session.state.timeline_risk).toBeGreaterThanOrEqual(40);
    expect(t.some((x) => x.includes('Or you can stay'))).toBe(false);
    expect(t).toContain('We can bring you home right now.');
    expect(t.some((x) => x.includes('brave, and it was smart'))).toBe(false);
    const calm = shown(play('ellis', 'full', {}));
    expect(calm.some((x) => x.includes('brave, and it was smart'))).toBe(true);
  });

  it('D4: Morgan\'s 🌀 bandage answer raises Jonah\'s trust by one step, not two', () => {
    const base = play('morgan', 'full', { choices: { C1_HELP: 'C1_HELP_B', C3_LETTER: 'C3_LETTER_B', C3_COURIER: 'C3_COURIER_Y' }, stopAt: (r) => r.session.nodeId === 'CHEM_WOUNDS' && r.request.kind === 'scienceCue' });
    const before = base.result.session.state.courier_trust;
    const r = play('morgan', 'full', {
      choices: { C1_HELP: 'C1_HELP_B', C3_LETTER: 'C3_LETTER_B', C3_COURIER: 'C3_COURIER_Y' },
      answers: { CHEM_WOUNDS: ['B'] },
      stopAt: (x) => x.request.kind === 'scienceResult' && x.session.nodeId === 'CHEM_WOUNDS',
    });
    expect(r.result.session.state.courier_trust - before).toBe(1);
  });

  it('D13: the window line is said once when the escape fails', () => {
    const r = play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' }, qte: { S_EXTRACT: [false, false] } });
    expect(shown(r).filter((t) => t === 'The window flickers shut. But the compass still blinks.')).toHaveLength(1);
  });

  it('D14: the Alamo "siege is over" line shows only after skipping; the survivor setup is its own line', () => {
    expect(shown(play('rowan', 'full', {})).includes('The siege is over. The Alamo has fallen.')).toBe(false);
    expect(shown(play('rowan', 'full', { prompts: { CONTENT_NOTE_C3: false } }))).toContain('The siege is over. The Alamo has fallen.');
    const r = play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' } });
    expect(shown(r)).toContain('Wait. Someone is hiding in the river reeds.');
    expect(r.trail.some((q) => q.kind === 'prompt' && q.prompt === 'Listen to the hidden survivor?')).toBe(true);
    expect(shown(play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' } }))).not.toContain('Wait. Someone is hiding in the river reeds.');
  });

  it('D9: hold-to-confirm keeps the first word of the prompt', () => {
    expect(holdPrompt('Push! Tap left, right, left, right.')).toBe('Push! Hold to fill the bar.');
    expect(holdPrompt('Heave! Tap left, right, left, right.')).toBe('Heave! Hold to fill the bar.');
  });
});

describe('D10: tips match the device in use', () => {
  it('passes touch and keyboard wording through the engine and picks it per device', async () => {
    const { deviceText } = await import('../../src/presentation/ui/present');
    const r = play('rowan', 'full', { stopAt: (x) => x.request.kind === 'lines' && x.request.lines.some((l) => l.style === 'toast') });
    const tip = r.result.request.kind === 'lines' ? r.result.request.lines.find((l) => l.style === 'toast')! : null;
    expect(tip?.text).toBe('Move with the left stick or D-pad.');
    expect(deviceText(tip!, 'touch')).toBe('Tap the arrows on the screen to move.');
    expect(deviceText(tip!, 'keyboard')).toBe('Move with the arrow keys.');
    expect(deviceText(tip!, 'xbox')).toBe('Move with the left stick or D-pad.');
    const q = play('rowan', 'full', { stopAt: (x) => x.request.kind === 'qte' });
    const req = q.result.request;
    expect(req.kind === 'qte' && deviceText({ text: req.prompt, byDevice: req.promptByDevice }, 'touch')).toBe('Tap each arrow as it lights up!');
  });
});

describe('D21: 🌀 shows after a ripple choice, not on the button', () => {
  // Every time Time Ripples go up, the same step brings a 🌀 toast (or, for a puzzle, the 🌀 result).
  const runs = [
    play('rowan', 'full', { choices: { P0_COVER: 'P0_COVER_Y', C3_COURIER: 'C3_COURIER_B' }, answers: { CHEM_WOUNDS: ['B'] } }),
    play('ellis', 'full', { choices: { C1_HELP: 'C1_HELP_B', C2_FAMILY: 'C2_FAMILY_Y', CHECKPOINT: 'CHECKPOINT_B', C4_AID: 'C4_AID_X', C5_CLAIM: 'C5_CLAIM_Y', C6_FINAL: 'C6_FINAL_X' } }),
    play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_X' }, answers: { CHEM_WOUNDS: ['B'] } }),
    play('rowan', 'full', { qte: { P0_HIDE: [false] } }),
  ];
  it('each rise in Time Ripples is followed straight away by a 🌀 message', () => {
    let rises = 0;
    for (const r of runs) {
      for (let i = 1; i < r.steps.length; i++) {
        const before = r.steps[i - 1]!.session.state.timeline_risk;
        const now = r.steps[i]!;
        if (now.session.state.timeline_risk <= before) continue;
        rises++;
        const puzzleRipple = now.request.kind === 'scienceResult' && now.request.result === 'ripple';
        expect(puzzleRipple || now.toasts.some((t) => t.startsWith('🌀')), `${now.session.nodeId}`).toBe(true);
      }
    }
    expect(rises).toBeGreaterThanOrEqual(7);
  });
});

describe('D22: the secret journal page', async () => {
  const { pack } = await import('../../src/content/index');
  const recapOf = (r: ReturnType<typeof play>) => {
    const e = [...r.trail].reverse().find((q) => q.kind === 'ending');
    return e?.kind === 'ending' ? e.recap : null;
  };
  const pick = (id: string, v: 'correct' | 'wrong') => {
    const pz = pack.puzzles[id as keyof typeof pack.puzzles];
    // The counting screen (D23) takes 'right' / 'wrong'.
    if (!('answers' in pz)) return v === 'correct' ? 'right' : 'wrong';
    return (['A', 'B', 'X'] as const).find((k) => pz.answers[k].verdict === v)!;
  };
  const right = (id: string) => pick(id, 'correct');
  const wrong = (id: string) => pick(id, 'wrong');
  // Miss the first try on some puzzles: a wrong answer, then the right one.
  const miss = (...ids: string[]) => Object.fromEntries(ids.map((id) => [id, [wrong(id), right(id)]]));

  it.each(['rowan', 'morgan', 'ellis'] as const)('%s earns it with every first try right and a good Part 2 ending', (c) => {
    const r = play(c, 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' } });
    const recap = recapOf(r)!;
    expect(['observer', 'protector']).toContain(recap.ending);
    expect(recap.stars).toBeGreaterThanOrEqual(pack.secretPage.starsNeeded);
    expect(recap.secretPage).toBe(true);
    expect(recap.secretHint).toBe(false);
  });

  it('needs 4 stars: missing first tries takes it away and shows the hint', () => {
    const four = recapOf(play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' }, answers: miss('CHEM_POWDER', 'CHEM_INK') }))!;
    const three = recapOf(play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' }, answers: miss('CHEM_POWDER', 'CHEM_INK', 'CHEM_WATER') }))!;
    expect(four.stars).toBe(4);
    expect(four.secretPage).toBe(true);
    expect(three.stars).toBe(3);
    expect(three.secretPage).toBe(false);
    expect(three.secretHint).toBe(true);
  });

  it('the 🌀 bandage answer and the practice puzzle give no star', () => {
    const r = recapOf(play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' }, answers: { CHEM_WOUNDS: ['B'] } }))!;
    const all = recapOf(play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' } }))!;
    expect(r.stars).toBe(all.stars - 1);
  });

  it('Part 1 only (End here) never earns it, but shows the hint', () => {
    const recap = recapOf(play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_A' } }))!;
    expect(recap.ending).toBe('home_early');
    expect(recap.secretPage).toBe(false);
    expect(recap.secretHint).toBe(true);
  });

  // D24: gold = a ⭐ on every question met, and never caught.
  const KEEP = { CHECKPOINT: 'CHECKPOINT_B' };
  it.each(['rowan', 'morgan', 'ellis'] as const)('D24: %s earns gold with every ⭐ and never caught (story and demo)', (c) => {
    expect(recapOf(play(c, 'full', { choices: KEEP }))!.goldPage).toBe(true);
    expect(recapOf(play(c, 'demo', {}))!.goldPage).toBe(true);
  });

  it('D24: one missed ⭐ keeps the page but not the gold', () => {
    const r = recapOf(play('morgan', 'full', { choices: KEEP, answers: miss('CHEM_INK') }))!;
    expect([r.secretPage, r.goldPage]).toEqual([true, false]);
  });

  it('D24: letting someone see the compass keeps the page but not the gold', () => {
    const run = play('morgan', 'full', { choices: KEEP, qte: { P0_HIDE: [false, false, false] } });
    expect(run.result.session.state.device_exposed).toBe(true);
    const r = recapOf(run)!;
    expect([r.secretPage, r.goldPage]).toEqual([true, false]);
  });

  it("D24: Captain Reed's questions count as caught, even if nobody saw the compass", async () => {
    const { wasCaught } = await import('../../src/core/endings');
    const fail = [false, false, false, false];
    const reed = play('morgan', 'full', {
      choices: {
        P0_COVER: 'P0_COVER_X', C1_HELP: 'C1_HELP_Y', C2_FAMILY: 'C2_FAMILY_A', C3_LETTER: 'C3_LETTER_A',
        C3_COURIER: 'C3_COURIER_A', CHECKPOINT: 'CHECKPOINT_B', C4_AID: 'C4_AID_A_morgan', M3_ROAD: 'M3_ROAD_B',
      },
      answers: { CHEM_POWDER: ['A', 'B'], CHEM_INK: ['A', 'X'], CHEM_WOUNDS: ['B'], PHYS_SOUND: ['A', 'X'], CHEM_WATER: ['A', 'B'] },
      qte: { C1_SNEAK: fail, C2_STREETS: fail, C3_ESCAPE: fail, C4_WAGON: fail, C4_CROSSING: fail },
      stopAt: (x) => x.session.nodeId === 'S1_INTERROGATION',
    });
    expect(reed.result.session.nodeId).toBe('S1_INTERROGATION');
    expect(reed.result.session.state.device_exposed).toBe(false);
    expect(wasCaught(reed.result.session)).toBe(true);
    expect(wasCaught(play('morgan', 'full', { choices: KEEP }).result.session)).toBe(false);
  });

  it('D24: a right answer says how it helped and counts the ⭐s; a wrong one does not', () => {
    const results = (x: ReturnType<typeof play>) => x.trail.flatMap((q) => (q.kind === 'scienceResult' && !q.practice ? [q] : []));
    const good = results(play('morgan', 'full', { choices: KEEP }));
    expect(good.map((q) => q.starsSoFar)).toEqual(good.map((_, i) => i + 1));
    expect(good.every((q) => !!q.helped)).toBe(true);
    const bad = results(play('morgan', 'full', { choices: KEEP, answers: { CHEM_BATTERY: ['wrong', 'wrong'] } })).find((q) => q.puzzleId === 'CHEM_BATTERY')!;
    expect(bad.helped).toBeUndefined();
  });

  it('the demo follows the same rule: every first try right earns it, one miss shows the hint', () => {
    const all = recapOf(play('morgan', 'demo', {}))!;
    expect(all.secretPage).toBe(true);
    const one = recapOf(play('morgan', 'demo', { answers: miss('CHEM_BATTERY') }))!;
    expect(one.stars).toBe(all.stars - 1);
    expect(one.secretPage).toBe(all.stars - 1 >= pack.secretPage.starsNeeded);
  });
});
