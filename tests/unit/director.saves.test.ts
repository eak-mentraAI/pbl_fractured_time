// FIX-2: never lose or break a saved game. Drives the real Director on a fake browser (director.fakes.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { pack } from '../../src/content/index';
import type { StepResult } from '../../src/core/engine';
import type { Session } from '../../src/core/state';
import { SYSTEM } from '../../src/presentation/ui/text';
import { createMemorySaveStore, openSaveStoreOrMemory } from '../../src/storage/index';
import type { SaveRecord, SaveStore, SlotId } from '../../src/storage/types';
import { play } from '../narrative/play';
import {
  createFakeBrowser,
  makeDirector,
  startJourney,
  type FakeBrowser,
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

const at = (character: 'rowan' | 'morgan' | 'ellis', nodeId: string): Session =>
  play(character, 'full', { stopAt: (r) => r.session.nodeId === nodeId }).result.session;
const early = (character: 'rowan' | 'morgan' | 'ellis'): Session =>
  play(character, 'full', { stopAt: (r) => r.session.nodeId.startsWith('C1') }).result.session;

async function snapshot(saves: SaveStore): Promise<Map<SlotId, SaveRecord | null>> {
  const out = new Map<SlotId, SaveRecord | null>();
  for (const s of [1, 2, 3, 'checkpoint', 'san_jacinto'] as SlotId[]) out.set(s, await saves.load(s));
  return out;
}

function toastLog(hh: Harness): string[] {
  const seen: string[] = [];
  hh.d.ui.subscribe(() => {
    for (const t of hh.d.ui.get().toasts)
      if (!seen.includes(`${t.id}:${t.text}`)) seen.push(`${t.id}:${t.text}`);
  });
  return seen;
}

describe('loading the shared checkpoint / San Jacinto saves', () => {
  it('(a) uses an empty slot and leaves an older journey alone', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    const older = early('rowan');
    await saves.save(2, older, 'Rowan · older journey');
    b.jump(1000);
    await saves.save('checkpoint', at('rowan', 'CHECKPOINT'), 'Rowan · checkpoint');
    const before = await saves.load(2);

    h = makeDirector(b, { saves });
    await h.d.boot();
    h.d.continueGame();
    await b.advance(200);

    expect(h.d.ui.get().screen).toBe('play');
    expect(h.d.debugState().slot).toBe(1);
    expect(await saves.load(2)).toEqual(before);
    // The new journey now owns slot 1.
    expect((await saves.load(1))?.session.nodeId).toBe('CHECKPOINT');
    expect(await saves.load(3)).toBeNull();
  });

  it('(b) with every slot full, asks first and writes nothing before yes', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    for (const s of [2, 1, 3] as const) {
      await saves.save(s, early('morgan'), `Morgan ${s}`);
      b.jump(1000);
    }
    await saves.save('checkpoint', at('rowan', 'CHECKPOINT'), 'Rowan · checkpoint');
    const before = await snapshot(saves);

    h = makeDirector(b, { saves });
    await h.d.boot();
    h.d.continueGame();
    await b.advance(500);

    expect(h.d.ui.get().screen).toBe('overwrite');
    expect(h.d.ui.get().overwriteLabel).toContain('Morgan 2'); // the oldest journey is the one offered
    expect(await snapshot(saves)).toEqual(before);

    h.d.confirmOverwrite(true);
    await b.advance(200);
    expect(h.d.ui.get().screen).toBe('play');
    expect(h.d.debugState().slot).toBe(2);
    expect((await saves.load(2))?.session.state.character_id).toBe('rowan');
    expect(await saves.load(1)).toEqual(before.get(1));
    expect(await saves.load(3)).toEqual(before.get(3));
  });

  it('(b) saying no goes back to the title with every save unchanged', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    for (const s of [1, 2, 3] as const) await saves.save(s, early('ellis'), `Ellis ${s}`);
    b.jump(1000);
    await saves.save('san_jacinto', at('rowan', 'S2_ENTRY'), 'Rowan · San Jacinto');
    const before = await snapshot(saves);
    h = makeDirector(b, { saves });
    await h.d.boot();
    h.d.continueGame();
    await b.advance(200);
    expect(h.d.ui.get().screen).toBe('overwrite');
    h.d.confirmOverwrite(false);
    await b.advance(200);
    expect(h.d.ui.get().screen).toBe('title');
    expect(await snapshot(saves)).toEqual(before);
  });

  it('(c) loading a checkpoint save does not rewrite the shared slot or say "Checkpoint saved"', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    await saves.save('checkpoint', at('rowan', 'CHECKPOINT'), 'Rowan · checkpoint');
    await saves.save(3, at('ellis', 'CHECKPOINT'), 'Ellis · at the checkpoint');
    const cp = await saves.load('checkpoint');
    b.jump(5000);

    h = makeDirector(b, { saves });
    const toasts = toastLog(h);
    await h.d.boot();
    h.d.continueGame(); // newest: the checkpoint save
    await b.advance(4000);
    expect(h.d.debugState().nodeId).toBe('CHECKPOINT');
    expect(await saves.load('checkpoint')).toEqual(cp);

    // Same for a regular save resting at CHECKPOINT.
    h.dispose();
    h = makeDirector(b, { saves });
    const toasts2 = toastLog(h);
    await h.d.boot();
    await (h.d as unknown as { loadSlot(s: SlotId): Promise<void> }).loadSlot(3);
    await b.advance(4000);
    expect(h.d.debugState().nodeId).toBe('CHECKPOINT');
    expect(await saves.load('checkpoint')).toEqual(cp);
    expect([...toasts, ...toasts2].some((t) => t.endsWith(SYSTEM.checkpointSaved))).toBe(false);
  });

  it('(c) moving into CHECKPOINT by playing still writes the shared save once', async () => {
    // The step just before CHECKPOINT, reached by legal play.
    let last: StepResult | undefined;
    play('rowan', 'full', {
      stopAt: (r) => {
        if (r.session.nodeId === 'CHECKPOINT') return true;
        last = r;
        return false;
      },
    });
    expect(last).toBeDefined();
    const saves = createMemorySaveStore({ now: () => b.now });
    await saves.save(1, last!.session, 'Rowan · before');
    h = makeDirector(b, { saves });
    const toasts = toastLog(h);
    await h.d.boot();
    h.d.continueGame();
    await b.advance(100);
    // Walk on with A until play moves into CHECKPOINT.
    for (let i = 0; i < 40 && h.d.debugState().nodeId !== 'CHECKPOINT'; i++) {
      b.keyDown('Enter');
      await b.advance(50);
      b.keyUp('Enter');
      await b.advance(500);
    }
    expect(h.d.debugState().nodeId).toBe('CHECKPOINT');
    await b.advance(200);
    expect((await saves.load('checkpoint'))?.session.nodeId).toBe('CHECKPOINT');
    expect(toasts.filter((t) => t.endsWith(SYSTEM.checkpointSaved))).toHaveLength(1);
  });
});

describe('a save that will not resume', () => {
  const broken = (s: Session): Session => ({
    ...s,
    state: { character_id: s.state.character_id } as Session['state'],
  });

  it('(d) a bad phase restarts the chapter', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    const s = early('morgan');
    await saves.save(1, { ...s, phase: { p: 'nonsense' } } as unknown as Session, 'odd');
    h = makeDirector(b, { saves });
    await h.d.boot();
    h.d.continueGame();
    await b.advance(100);
    expect(h.d.ui.get().screen).toBe('play');
    expect(h.d.debugState().nodeId?.startsWith('C1')).toBe(true);
  });

  it('(d) falls back to the backup', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    const good = early('ellis');
    await saves.save(1, good, 'good');
    await saves.save(1, broken(good), 'broken'); // passes the loose schema, current = broken, backup = good
    expect((await saves.load(1))?.label).toBe('broken');
    h = makeDirector(b, { saves });
    await h.d.boot();
    h.d.continueGame();
    await b.advance(100);
    expect(h.d.ui.get().screen).toBe('play');
    expect(h.d.debugState().state?.character_id).toBe('ellis');
    expect(h.d.debugState().state?.historical_records).toEqual(good.state.historical_records);
  });

  it('(d) with no usable copy: message, title stays usable, Continue skips it', async () => {
    const saves = createMemorySaveStore({ now: () => b.now });
    await saves.save(2, early('rowan'), 'Rowan · fine');
    b.jump(1000);
    await saves.save(1, broken(early('morgan')), 'Morgan · broken');
    h = makeDirector(b, { saves });
    const toasts = toastLog(h);
    await h.d.boot();
    h.d.continueGame(); // newest is the broken one
    await b.advance(100);
    expect(h.d.ui.get().screen).toBe('title');
    expect(h.d.ui.get().message).toBe('That save could not be loaded.');
    expect(toasts.some((t) => t.endsWith('That save could not be loaded.'))).toBe(true);
    expect(h.d.ui.get().continueLabel).not.toBeNull();

    h.d.continueGame(); // now skips slot 1
    await b.advance(100);
    expect(h.d.ui.get().screen).toBe('play');
    expect(h.d.debugState().slot).toBe(2);
    expect(h.d.debugState().state?.character_id).toBe('rowan');
  });
});

describe('storage that will not open, and profile writes', () => {
  it('(e) the game boots on in-memory saves and says so', async () => {
    // No IndexedDB in node: openDB throws, so this is the "open rejects" case.
    const saves = await openSaveStoreOrMemory('nope', { now: () => b.now });
    expect(saves.persistent).toBe(false);
    h = makeDirector(b, { saves });
    const toasts = toastLog(h);
    await h.d.boot();
    expect(h.d.ui.get().screen).toBe('title');
    expect(h.d.ui.get().message).toMatch(/Saving is not working/);
    expect(toasts.some((t) => /Saving is not working/.test(t))).toBe(true);
    await startJourney(h);
    expect(h.d.ui.get().screen).toBe('play');
  });

  it('(e) list and load failures do not stop the title screen', async () => {
    const saves = createMemorySaveStore();
    const failing: SaveStore = {
      ...saves,
      persistent: true,
      list: () => Promise.reject(new Error('gone')),
      load: () => Promise.reject(new Error('gone')),
    };
    h = makeDirector(b, { saves: failing });
    await h.d.boot();
    expect(h.d.ui.get().screen).toBe('title');
    await (h.d as unknown as { loadSlot(s: SlotId): Promise<void> }).loadSlot(1);
    expect(h.d.ui.get().screen).toBe('title');
    expect(h.d.ui.get().message).toBe('That save could not be loaded.');
  });

  it('(f) a profile change is written at once when the page is hidden', async () => {
    const saves = createMemorySaveStore();
    h = makeDirector(b, { saves });
    await h.d.boot();
    h.d.setSetting('textSize', 1.5);
    h.d.markSeen('TUT_INTRO.1');
    b.setHidden(true);
    await b.flush(); // no time passes: the 400 ms debounce never fires
    const p = await saves.loadProfile();
    expect(p.settings.textSize).toBe(1.5);
    expect(p.seenDialogueIds).toContain('TUT_INTRO.1');
  });
});

describe('fixtures', () => {
  it('the content pack is the real one', () => {
    expect(pack.nodes.CHECKPOINT).toBeDefined();
    expect(pack.nodes.S2_ENTRY).toBeDefined();
  });
});
