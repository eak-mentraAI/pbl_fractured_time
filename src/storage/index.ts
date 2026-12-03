// IndexedDB saves (TECH_SPEC §11, ARCHITECTURE §7). Contract in ./types.ts.
import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import { z } from 'zod';
import type { Session } from '../core/state';
import type { Profile, SaveRecord, SaveStore, Settings, SlotId, SlotSummary } from './types';

export type * from './types';

/** Current save record format. Bump and add a step to MIGRATIONS when it changes. */
export const SCHEMA_VERSION = 1;
export const PROFILE_SCHEMA_VERSION = 1;
export const SLOTS: readonly SlotId[] = [1, 2, 3, 'san_jacinto', 'checkpoint'];

type RunEntry = { current: SaveRecord; backup?: SaveRecord };

interface SaveDB extends DBSchema {
  runs: { key: SlotId; value: RunEntry };
  profile: { key: 'profile'; value: Profile };
}

// --- Validation -----------------------------------------------------------

// Checks the shape the shell depends on; RunState itself is checked loosely
// (an object with a known character) so content changes don't brick saves.
const sessionSchema = z.looseObject({
  nodeId: z.string().min(1),
  state: z.looseObject({ character_id: z.enum(['rowan', 'morgan', 'ellis']) }),
  phase: z.looseObject({ p: z.string() }),
  logs: z.looseObject({
    choiceLog: z.array(z.unknown()),
    qteLog: z.array(z.unknown()),
    puzzleLog: z.array(z.unknown()),
    visitedNodes: z.array(z.string()),
  }),
});

const recordSchema = z.object({
  schemaVersion: z.number().int().positive(),
  contentVersion: z.string(),
  timestamp: z.number().finite(),
  label: z.string(),
  session: sessionSchema,
});

const slotSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal('san_jacinto'), z.literal('checkpoint')]);

/** Parses and migrates a record. Returns null when it is unusable. */
export function parseRecord(raw: unknown): SaveRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  let migrated: unknown;
  try {
    migrated = migrate(raw as { schemaVersion?: unknown });
  } catch {
    return null;
  }
  const r = recordSchema.safeParse(migrated);
  return r.success ? (r.data as unknown as SaveRecord) : null;
}

// --- Migrations -----------------------------------------------------------

/** Each step takes a record at version `n` and returns one at `n + 1`. */
const MIGRATIONS: Record<number, (r: Record<string, unknown>) => Record<string, unknown>> = {
  // 1: (r) => ({ ...r, schemaVersion: 2, ... }),
};

/** Brings a stored record up to SCHEMA_VERSION. Throws on unknown or future versions. */
export function migrate(record: { schemaVersion?: unknown }): unknown {
  let r = { ...(record as Record<string, unknown>) };
  const start = r.schemaVersion;
  if (typeof start !== 'number' || !Number.isInteger(start) || start < 1) throw new Error('save has no schemaVersion');
  let v: number = start;
  if (v > SCHEMA_VERSION) throw new Error(`save is from a newer version (${v})`);
  while (v < SCHEMA_VERSION) {
    const step = MIGRATIONS[v];
    if (!step) throw new Error(`no migration from schemaVersion ${v}`);
    r = step(r);
    v = r.schemaVersion as number;
  }
  return r;
}

// --- Profile --------------------------------------------------------------

export function defaultProfile(classBuild: boolean, prefersReducedMotion = false): Profile {
  const settings: Settings = {
    timerPreset: 'normal',
    classroomMode: classBuild,
    contentNotes: classBuild,
    timerMultiplier: 1,
    holdToConfirm: false,
    autoSucceedQte: false,
    textSize: 1,
    highContrast: false,
    reducedMotion: prefersReducedMotion,
    readToMe: false,
    volumes: { music: 0.8, sfx: 0.8, ambience: 0.6 },
  };
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    tutorialCompleted: false,
    settings,
    controllerMapping: {},
    seenDialogueIds: [],
    endingsSeen: [],
    recordsSeen: [],
    notesSeen: [],
  };
}

const profileSchema = z.looseObject({
  schemaVersion: z.number().int().positive(),
  tutorialCompleted: z.boolean(),
  settings: z.looseObject({ classroomMode: z.boolean(), reducedMotion: z.boolean() }),
  controllerMapping: z.record(z.string(), z.number()),
  seenDialogueIds: z.array(z.string()),
  endingsSeen: z.array(z.string()),
  recordsSeen: z.array(z.string()),
  notesSeen: z.array(z.string()),
});

// --- Store ----------------------------------------------------------------

export type SaveStoreOptions = {
  /** Hash of the content pack; stamped on every save. */
  contentVersion?: string;
  /** Used when no profile is stored yet. */
  classBuild?: boolean;
  prefersReducedMotion?: boolean;
  /** Clock for timestamps (tests). */
  now?: () => number;
};

const sortedUnique = (xs: string[]): string[] => [...new Set(xs)].sort();
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

async function requestPersist(): Promise<void> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
    await storage?.persist?.();
  } catch {
    // Not supported or refused; saves still work.
  }
}

export async function openSaveStore(dbName = 'fractured-time', opts: SaveStoreOptions = {}): Promise<SaveStore> {
  const contentVersion = opts.contentVersion ?? 'dev';
  const now = opts.now ?? (() => Date.now());
  const db: IDBPDatabase<SaveDB> = await openDB<SaveDB>(dbName, 1, {
    upgrade(d) {
      if (!d.objectStoreNames.contains('runs')) d.createObjectStore('runs');
      if (!d.objectStoreNames.contains('profile')) d.createObjectStore('profile');
    },
  });
  let persistAsked = false;

  /** Write `record` as current, verify it, then demote the old current to backup. */
  async function writeRecord(slot: SlotId, record: SaveRecord): Promise<void> {
    const plain = clone(record); // drops undefined, proves it is JSON-safe
    if (!parseRecord(plain)) throw new Error('refusing to save an invalid record');
    const prev = await db.get('runs', slot);
    const prevGood = prev ? (parseRecord(prev.current) ?? parseRecord(prev.backup)) : null;

    // Step 1: write new current while keeping the old backup (and old current
    // as backup if the backup slot is empty), so one good copy always exists.
    const tx = db.transaction('runs', 'readwrite');
    await tx.store.put({ current: plain, backup: prevGood ?? undefined }, slot);
    await tx.done;

    // Step 2: re-read and verify what landed on disk.
    const stored = await db.get('runs', slot);
    if (!stored || !parseRecord(stored.current)) {
      if (prev) await db.put('runs', prev, slot);
      throw new Error('save did not verify; previous save kept');
    }
    // Step 3: previous good record is now the backup (done in step 1 atomically).
    if (!persistAsked) {
      persistAsked = true;
      void requestPersist();
    }
  }

  const store: SaveStore = {
    async loadProfile() {
      const raw = await db.get('profile', 'profile');
      const parsed = profileSchema.safeParse(raw);
      if (parsed.success) return parsed.data as unknown as Profile;
      return defaultProfile(opts.classBuild ?? false, opts.prefersReducedMotion ?? false);
    },

    async saveProfile(p) {
      const plain = clone({
        ...p,
        seenDialogueIds: sortedUnique(p.seenDialogueIds),
        endingsSeen: sortedUnique(p.endingsSeen),
        recordsSeen: sortedUnique(p.recordsSeen),
        notesSeen: sortedUnique(p.notesSeen),
      });
      if (!profileSchema.safeParse(plain).success) throw new Error('refusing to save an invalid profile');
      await db.put('profile', plain, 'profile');
    },

    async save(slot, session: Session, label) {
      await writeRecord(slot, { schemaVersion: SCHEMA_VERSION, contentVersion, timestamp: now(), session, label });
    },

    async load(slot) {
      const entry = await db.get('runs', slot);
      if (!entry) return null;
      // contentVersion mismatch is returned as-is; the app decides what to do.
      return parseRecord(entry.current) ?? parseRecord(entry.backup);
    },

    async list() {
      const out: SlotSummary[] = [];
      for (const slot of SLOTS) {
        const rec = await store.load(slot);
        if (!rec) continue;
        out.push({ slot, label: rec.label, character: rec.session.state.character_id, nodeId: rec.session.nodeId, timestamp: rec.timestamp });
      }
      return out;
    },

    async remove(slot) {
      await db.delete('runs', slot);
    },

    async exportSlot(slot) {
      const rec = await store.load(slot);
      if (!rec) throw new Error(`slot ${String(slot)} is empty`);
      return JSON.stringify({ format: 'fractured-time-save', slot, record: rec }, null, 2);
    },

    async importSlot(slot, json) {
      slotSchema.parse(slot);
      let data: unknown;
      try {
        data = JSON.parse(json);
      } catch {
        throw new Error('That file is not a save file.');
      }
      // Accept the export wrapper or a bare record.
      const raw = data && typeof data === 'object' && 'record' in data ? (data as { record: unknown }).record : data;
      const rec = parseRecord(raw);
      if (!rec) throw new Error('That save file is damaged or from a newer version.');
      await writeRecord(slot, rec);
    },
  };
  return store;
}
