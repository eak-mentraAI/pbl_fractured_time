// FIX-3: buttons and timers only act when the player means it. Drives the real Director and the real
// input hub on a fake browser with a fake clock (director.fakes.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Request } from '../../src/core/engine';
import type { Session } from '../../src/core/state';
import { REVEAL_MS } from '../../src/presentation/ui/model';
import { createMemorySaveStore } from '../../src/storage/index';
import { createInputHub } from '../../src/systems/input/index';
import { play } from '../narrative/play';
import {
  createFakeBrowser,
  makeDirector,
  startJourney,
  type FakeBrowser,
  type FakePad,
  type Harness,
} from './director.fakes';

let b: FakeBrowser;
let h: Harness | undefined;
beforeEach(() => {
  b = createFakeBrowser();
});
afterEach(() => {
  h?.dispose();
  h = undefined;
  b.restore();
});

/** Boots a Director with `session` in slot 1 and continues it. */
async function loaded(session: Session): Promise<Harness> {
  const saves = createMemorySaveStore({ now: () => b.now });
  await saves.save(1, session, 'test');
  const hh = makeDirector(b, { saves });
  await hh.d.boot();
  hh.d.continueGame();
  await b.advance(32);
  return hh;
}

const stopAtChoice = (id: string) => (r: { request: Request }) =>
  r.request.kind === 'choice' && r.request.id === id;
const c1Help = () => play('morgan', 'full', { stopAt: stopAtChoice('C1_HELP') }).result.session;
const c1Sneak = () =>
  play('morgan', 'full', {
    choices: { C1_HELP: 'C1_HELP_X' },
    stopAt: (r) => r.request.kind === 'qte' && r.request.spec.id === 'C1_SNEAK',
  }).result.session;

async function tap(code: string, holdMs = 35, gapMs = 35) {
  b.keyDown(code);
  await b.advance(holdMs);
  b.keyUp(code);
  await b.advance(gapMs);
}

describe('mashing and holding A', () => {
  it('Enter every 70 ms through the tutorial never selects a choice', async () => {
    h = makeDirector(b);
    await h.d.boot();
    await startJourney(h, 'rowan');
    let n = 0;
    while (h.request()?.kind !== 'choice' && n++ < 2000) await tap('Enter');
    expect(h.request()).toMatchObject({ kind: 'choice', id: 'TUT_CONTROLS' });
    // Keep mashing for a human reaction time after the cards appear.
    for (let i = 0; i < 6; i++) await tap('Enter');
    expect(h.choiceLog()).toEqual([]);
    expect(h.request()).toMatchObject({ kind: 'choice', id: 'TUT_CONTROLS' });

    // A fresh press once the cards are shown still answers straight away.
    await b.advance(REVEAL_MS);
    await tap('Enter');
    expect(h.choiceLog()).toHaveLength(1);
    expect(h.choiceLog()[0]).toMatchObject({ choiceId: 'TUT_CONTROLS', timedOut: false });
  });

  it('at CHECKPOINT a held A does nothing until released and pressed again', async () => {
    h = await loaded(
      play('rowan', 'full', { stopAt: (r) => r.session.nodeId === 'CHECKPOINT' }).result.session,
    );
    // Walk the lead-in with A; the press that brings up the choice stays held.
    for (let i = 0; i < 50 && h.request()?.kind !== 'choice'; i++) {
      b.keyDown('Enter');
      await b.advance(40);
      if (h.request()?.kind === 'choice') break;
      b.keyUp('Enter');
      await b.advance(40);
    }
    expect(h.request()).toMatchObject({ kind: 'choice', id: 'CHECKPOINT' });
    // Held for two seconds, with the keyboard's auto-repeat.
    for (let i = 0; i < 60; i++) {
      b.keyDown('Enter', true);
      await b.advance(33);
    }
    expect(h.choiceLog().filter((c) => c.choiceId === 'CHECKPOINT')).toEqual([]);
    b.keyUp('Enter');
    await b.advance(50);
    expect(h.choiceLog().filter((c) => c.choiceId === 'CHECKPOINT')).toEqual([]);
    b.keyDown('Enter');
    await b.advance(16);
    expect(h.choiceLog().find((c) => c.choiceId === 'CHECKPOINT')).toMatchObject({
      optionId: 'CHECKPOINT_A',
    });
  });

  it('a yes/no prompt ignores A during its reveal too', async () => {
    // Any prompt / content note reached by play will do; find the first one.
    const r = play('rowan', 'full', {
      stopAt: (x) => x.request.kind === 'prompt' || x.request.kind === 'contentNote',
    }).result;
    expect(['prompt', 'contentNote']).toContain(r.request.kind);
    h = await loaded(r.session);
    const node = h.d.debugState().nodeId;
    // The request just appeared (loaded): an A within the reveal is ignored.
    await tap('Enter', 20, 20);
    expect(h.d.debugState().nodeId).toBe(node);
    expect(h.request()?.kind).toBe(r.request.kind);
  });
});

describe('QTE held keys', () => {
  it('pause during C1_SNEAK with forward held, release, resume: the character is not moving', async () => {
    h = await loaded(c1Sneak());
    expect(h.request()).toMatchObject({ kind: 'qte' });
    await b.advance(1900); // 3-2-1
    b.keyDown('ArrowRight');
    await b.advance(200);
    const moved = h.d.qte.get()!.progress;
    expect(moved).toBeGreaterThan(0);
    await tap('KeyP', 20, 20); // pause
    expect(h.d.ui.get().overlays).toEqual(['pause']);
    b.keyUp('ArrowRight'); // let go while the menu is open
    await b.advance(3000);
    await tap('KeyP', 20, 20); // resume
    expect(h.d.ui.get().overlays).toEqual([]);
    const after = h.d.qte.get()!.progress;
    await b.advance(1500);
    const v = h.d.qte.get()!;
    expect(v.progress).toBe(after);
    expect(v.phase).toBe('running');
  });

  it('a key still held through pause must be pressed again after resume', async () => {
    h = await loaded(c1Sneak());
    await b.advance(1900);
    b.keyDown('ArrowRight');
    await b.advance(100);
    await tap('KeyP', 20, 20);
    await tap('KeyP', 20, 20); // resume, ArrowRight never released
    const p = h.d.qte.get()!.progress;
    await b.advance(500);
    expect(h.d.qte.get()!.progress).toBe(p);
  });
});

describe('controller remap capture', () => {
  const makePad = (): FakePad => ({
    index: 0,
    id: 'Xbox Wireless Controller',
    connected: true,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    axes: [0, 0, 0, 0],
  });
  async function press(pad: FakePad, i: number) {
    pad.buttons[i] = { pressed: true, value: 1 };
    await b.advance(32);
    pad.buttons[i] = { pressed: false, value: 0 };
    await b.advance(32);
  }

  it('open remap, close Settings, press a pad button: mapping unchanged', async () => {
    const pad = makePad();
    b.setPads([pad]);
    const input = createInputHub({ win: b.win as unknown as Window });
    h = makeDirector(b, { input });
    await h.d.boot();
    await b.advance(32);
    const before = input.getMapping();
    h.d.openOverlay('settings');
    h.d.remap('CONFIRM');
    expect(h.d.ui.get().remapping).toBe('CONFIRM');
    h.d.closeOverlay();
    expect(h.d.ui.get().remapping).toBeNull();
    await press(pad, 3);
    expect(input.getMapping()).toEqual(before);
    expect(h.d.ui.get().profile.controllerMapping).toEqual({});
  });

  it('Esc cancels a capture, and a second Change replaces the first', async () => {
    const pad = makePad();
    b.setPads([pad]);
    const input = createInputHub({ win: b.win as unknown as Window });
    h = makeDirector(b, { input });
    await h.d.boot();
    await b.advance(32);
    const before = input.getMapping();
    h.d.openOverlay('settings');
    h.d.remap('CONFIRM');
    await tap('Escape', 20, 20);
    expect(h.d.ui.get().remapping).toBeNull();
    expect(h.d.ui.get().overlays).toEqual(['settings']); // Esc only cancelled the capture
    await press(pad, 3);
    expect(input.getMapping()).toEqual(before);

    h.d.remap('CONFIRM');
    h.d.remap('INTERACT');
    await press(pad, 5);
    expect(input.getMapping().INTERACT).toBe(5);
    expect(input.getMapping().CONFIRM).toBe(before.CONFIRM);
    expect(h.d.ui.get().remapping).toBeNull();
  });
});

describe('the choice timer', () => {
  it('hide for 60 s mid-choice: the timer shows the same time left', async () => {
    h = await loaded(c1Help());
    expect(h.request()).toMatchObject({ kind: 'choice', id: 'C1_HELP' });
    await b.advance(2000);
    const before = h.d.choice.get()!;
    expect(before.elapsedMs).toBeGreaterThan(1000);
    b.setHidden(true);
    await b.advance(60_000);
    b.setHidden(false);
    await b.advance(100);
    expect(h.d.ui.get().overlays).toEqual(['pause']); // back to a paused game, not a running timer
    expect(h.d.choice.get()!.elapsedMs).toBe(before.elapsedMs);
    expect(h.choiceLog().filter((c) => c.choiceId === 'C1_HELP')).toEqual([]);
    h.d.closeOverlay();
    await b.advance(500);
    expect(h.d.choice.get()!.elapsedMs).toBeGreaterThan(before.elapsedMs);
  });

  it('a stalled page moves the timer one capped frame, not the whole gap', async () => {
    h = await loaded(c1Help());
    await b.advance(1000);
    const e = h.d.choice.get()!.elapsedMs;
    b.jump(60_000);
    b.frame();
    expect(h.d.choice.get()!.elapsedMs - e).toBeLessThanOrEqual(100);
    expect(h.choiceLog().filter((c) => c.choiceId === 'C1_HELP')).toEqual([]);
  });

  it('portrait: no timeout fires and no option can be chosen; the QTE restarts on return', async () => {
    h = await loaded(c1Help());
    const total = h.d.choice.get()!.totalMs!;
    b.setPortrait(true);
    expect(h.d.ui.get().portrait).toBe(true);
    await b.advance(total + 5000);
    await tap('Enter');
    await tap('KeyE');
    expect(h.choiceLog().filter((c) => c.choiceId === 'C1_HELP')).toEqual([]);
    expect(h.request()).toMatchObject({ kind: 'choice', id: 'C1_HELP' });
    b.setPortrait(false);
    await b.advance(REVEAL_MS);
    await tap('Enter');
    expect(h.choiceLog().filter((c) => c.choiceId === 'C1_HELP')).toHaveLength(1);

    h.dispose();
    h = await loaded(c1Sneak());
    await b.advance(2500);
    expect(h.d.qte.get()?.phase).toBe('running');
    b.setPortrait(true);
    expect(h.d.qte.get()).toBeNull();
    await b.advance(30_000);
    b.setPortrait(false);
    await b.advance(16);
    expect(h.d.qte.get()).toMatchObject({ phase: 'leadIn', countdown: 3 });
  });

  it('a timed-out choice is logged with the real time (atMs > 0)', async () => {
    h = await loaded(c1Help());
    const total = h.d.choice.get()!.totalMs!;
    await b.advance(total + REVEAL_MS + 500);
    const entry = h.choiceLog().find((c) => c.choiceId === 'C1_HELP');
    expect(entry).toMatchObject({ timedOut: true });
    expect(entry!.atMs).toBeGreaterThan(0);
    expect(Math.abs(entry!.atMs - total)).toBeLessThanOrEqual(100);
  });

  it('a chosen option is logged with the Director clock time', async () => {
    h = await loaded(c1Help());
    await b.advance(REVEAL_MS + 1000);
    await tap('Enter');
    const entry = h.choiceLog().find((c) => c.choiceId === 'C1_HELP');
    expect(entry?.atMs).toBeGreaterThan(900);
  });

  it('changing the timer length mid-choice keeps the time counted and applies the new length', async () => {
    h = await loaded(c1Help());
    await b.advance(2000);
    const c = h.d.choice.get()!;
    h.d.setSetting('timerMultiplier', 2);
    const d2 = h.d.choice.get()!;
    expect(d2.totalMs).toBe(c.totalMs! * 2);
    expect(d2.elapsedMs).toBe(c.elapsedMs);
    await b.advance(c.totalMs! - c.elapsedMs + 500); // past the old length
    expect(h.choiceLog().filter((c) => c.choiceId === 'C1_HELP')).toEqual([]);
    h.d.setSetting('timerPreset', 'relaxed'); // timers off
    expect(h.d.choice.get()!.totalMs).toBeNull();
    await b.advance(60_000);
    expect(h.choiceLog().filter((c) => c.choiceId === 'C1_HELP')).toEqual([]);
  });
});
