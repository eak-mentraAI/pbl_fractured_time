import 'fake-indexeddb/auto';
import { openDB } from 'idb';
import { describe, expect, it } from 'vitest';
import { initialRunState, type Session } from '../../src/core/state';
import { createMemorySaveStore, defaultProfile, migrate, openSaveStore, openSaveStoreOrMemory, SCHEMA_VERSION } from '../../src/storage';

let dbCounter = 0;
const freshName = () => `test-saves-${++dbCounter}`;

const makeSession = (nodeId: string): Session => ({
  state: { ...initialRunState('morgan', 'full', 1), suspicion: 25, historical_records: ['r1'], qte_mods: { C1_CANNON: { windowAddMs: 200 } } },
  nodeId,
  phase: { p: 'puzzle' },
  interaction: { kind: 'puzzle', attempt: 2, hintsShown: 1, eliminated: ['b'], answers: ['a'] },
  skipHard: false,
  labBoostUsed: true,
  noticesShown: ['n1'],
  pendingNotices: [],
  logs: {
    choiceLog: [{ choiceId: 'c1', optionId: 'o1', timedOut: false, atMs: 1200 }],
    qteLog: [],
    puzzleLog: [],
    visitedNodes: ['start', nodeId],
  },
});

describe('save store', () => {
  it('save then load returns an identical session', async () => {
    const store = await openSaveStore(freshName(), { contentVersion: 'abc', now: () => 1000 });
    const s = makeSession('s1_arrive');
    await store.save(1, s, 'Gonzales');
    const rec = await store.load(1);
    expect(rec).not.toBeNull();
    expect(rec!.session).toEqual(s);
    expect(rec!.schemaVersion).toBe(SCHEMA_VERSION);
    expect(rec!.contentVersion).toBe('abc');
    expect(rec!.timestamp).toBe(1000);
    expect(rec!.label).toBe('Gonzales');
    expect(await store.load(2)).toBeNull();
    expect(await store.list()).toEqual([{ slot: 1, label: 'Gonzales', character: 'morgan', nodeId: 's1_arrive', timestamp: 1000 }]);
  });

  it('falls back to the backup when the current record is corrupt', async () => {
    const name = freshName();
    const store = await openSaveStore(name);
    await store.save(2, makeSession('first'), 'one');
    await store.save(2, makeSession('second'), 'two');
    expect((await store.load(2))!.session.nodeId).toBe('second');

    const db = await openDB(name, 1);
    const entry = await db.get('runs', 2);
    expect(entry.backup.session.nodeId).toBe('first');
    await db.put('runs', { ...entry, current: { ...entry.current, session: { nodeId: 42 } } }, 2);
    db.close();

    const rec = await store.load(2);
    expect(rec!.session.nodeId).toBe('first');
    expect(rec!.label).toBe('one');
  });

  it('returns saves from another content version unchanged', async () => {
    const name = freshName();
    await (await openSaveStore(name, { contentVersion: 'old' })).save(3, makeSession('x'), 'x');
    const rec = await (await openSaveStore(name, { contentVersion: 'new' })).load(3);
    expect(rec!.contentVersion).toBe('old');
  });

  it('export then import roundtrips, and the import is re-stamped with the time it was imported', async () => {
    const store = await openSaveStore(freshName(), { now: () => 5_000 });
    const s = makeSession('s2_alamo');
    await store.save('san_jacinto', s, 'San Jacinto');
    const json = await store.exportSlot('san_jacinto');
    const other = await openSaveStore(freshName(), { now: () => 9_000 });
    await other.importSlot(1, json);
    const a = await store.load('san_jacinto');
    const b = await other.load(1);
    expect(b).toEqual({ ...a, timestamp: 9_000 });
    // A file stamped far in the future can't pin Continue to itself.
    const future = JSON.stringify({ record: { ...a, timestamp: 99_999_999_999_999 } });
    await other.importSlot(3, future);
    expect((await other.load(3))!.timestamp).toBe(9_000);
    await expect(other.importSlot(2, '{not json')).rejects.toThrow();
    await expect(other.importSlot(2, JSON.stringify({ record: { schemaVersion: 99 } }))).rejects.toThrow();
    expect(await other.load(2)).toBeNull();
  });

  it('profile roundtrips, and defaults when empty', async () => {
    const store = await openSaveStore(freshName(), { classBuild: true });
    const empty = await store.loadProfile();
    expect(empty.settings.classroomMode).toBe(true);
    expect(empty.settings.contentNotes).toBe(true);
    const p = defaultProfile(false, true);
    expect(p.settings.reducedMotion).toBe(true);
    expect(p.settings.classroomMode).toBe(false);
    p.tutorialCompleted = true;
    p.endingsSeen = ['morgan:home', 'ellis:stuck'];
    p.seenDialogueIds = ['b', 'a', 'a'];
    p.controllerMapping = { confirm: 0 };
    await store.saveProfile(p);
    expect(await store.loadProfile()).toEqual({ ...p, endingsSeen: ['ellis:stuck', 'morgan:home'], seenDialogueIds: ['a', 'b'] });
  });

  it('remove clears a slot', async () => {
    const store = await openSaveStore(freshName());
    await store.save('checkpoint', makeSession('cp'), 'cp');
    await store.remove('checkpoint');
    expect(await store.load('checkpoint')).toBeNull();
  });

  it('migrate rejects missing and future versions', () => {
    expect(() => migrate({})).toThrow();
    expect(() => migrate({ schemaVersion: SCHEMA_VERSION + 1 })).toThrow();
    expect(migrate({ schemaVersion: 1 })).toEqual({ schemaVersion: 1 });
  });
});

describe('backup, fallback store', () => {
  it('loadBackup returns only the previous good record', async () => {
    const store = await openSaveStore(freshName());
    expect(await store.loadBackup(1)).toBeNull();
    await store.save(1, makeSession('first'), 'one');
    expect(await store.loadBackup(1)).toBeNull();
    await store.save(1, makeSession('second'), 'two');
    expect((await store.loadBackup(1))!.session.nodeId).toBe('first');
    expect(store.persistent).toBe(true);
  });

  it('the memory store behaves like the real one, without lasting', async () => {
    const store = createMemorySaveStore({ contentVersion: 'm', now: () => 7 });
    expect(store.persistent).toBe(false);
    const s = makeSession('mem');
    await store.save(2, s, 'mem');
    await store.save(2, makeSession('mem2'), 'mem2');
    expect((await store.load(2))!.session.nodeId).toBe('mem2');
    expect((await store.loadBackup(2))!.session).toEqual(s);
    expect(await store.list()).toEqual([{ slot: 2, label: 'mem2', character: 'morgan', nodeId: 'mem2', timestamp: 7 }]);
    const p = defaultProfile(false);
    p.tutorialCompleted = true;
    await store.saveProfile(p);
    expect((await store.loadProfile()).tutorialCompleted).toBe(true);
    await store.remove(2);
    expect(await store.load(2)).toBeNull();
  });

  it('openSaveStoreOrMemory falls back to memory when IndexedDB will not open', async () => {
    const g = globalThis as { indexedDB?: unknown };
    const real = g.indexedDB;
    g.indexedDB = {
      open() {
        throw new Error('IndexedDB is disabled');
      },
    };
    try {
      await expect(openSaveStore(freshName())).rejects.toThrow();
      const store = await openSaveStoreOrMemory(freshName(), { classBuild: true });
      expect(store.persistent).toBe(false);
      expect((await store.loadProfile()).settings.classroomMode).toBe(true);
      await store.save(1, makeSession('x'), 'x');
      expect((await store.load(1))!.label).toBe('x');
    } finally {
      g.indexedDB = real;
    }
    expect((await openSaveStoreOrMemory(freshName())).persistent).toBe(true);
  });
});
