// Contract for saves (TECH_SPEC §11, ARCHITECTURE §7).
import type { Session } from '../core/state';
import type { CharacterId } from '../content/schema';

export type SlotId = 1 | 2 | 3 | 'san_jacinto' | 'checkpoint';
export type SaveRecord = { schemaVersion: number; contentVersion: string; timestamp: number; session: Session; label: string };
export type Settings = {
  timerPreset: 'normal' | 'relaxed';
  classroomMode: boolean;
  contentNotes: boolean;
  timerMultiplier: 1 | 1.5 | 2;
  holdToConfirm: boolean;
  autoSucceedQte: boolean;
  textSize: 1 | 1.25 | 1.5;
  highContrast: boolean;
  reducedMotion: boolean;
  readToMe: boolean;
  volumes: { music: number; sfx: number; ambience: number };
};
export type Profile = {
  schemaVersion: number;
  tutorialCompleted: boolean;
  settings: Settings;
  controllerMapping: Record<string, number>;
  seenDialogueIds: string[];
  endingsSeen: string[]; // `${character}:${ending}`
  recordsSeen: string[];
  notesSeen: string[];
  /** D22: characters who earned the secret journal page (optional: older profiles don't have it). */
  secretPageSeen?: string[];
  /** D24: characters who earned the gold version. */
  goldPageSeen?: string[];
};
export type SlotSummary = { slot: SlotId; label: string; character: CharacterId; nodeId: string; timestamp: number };

export interface SaveStore {
  loadProfile(): Promise<Profile>;
  saveProfile(p: Profile): Promise<void>;
  /** Atomic write: write, verify it parses, then demote the previous record to backup. */
  save(slot: SlotId, session: Session, label: string): Promise<void>;
  /** Falls back to the backup if the current record fails validation. Null if empty. */
  load(slot: SlotId): Promise<SaveRecord | null>;
  /** The previous good record only (used when the current one loads but can't be resumed). Null if none. */
  loadBackup(slot: SlotId): Promise<SaveRecord | null>;
  list(): Promise<SlotSummary[]>;
  remove(slot: SlotId): Promise<void>;
  exportSlot(slot: SlotId): Promise<string>; // JSON text
  /** Imported records are re-stamped with the current time. */
  importSlot(slot: SlotId, json: string): Promise<void>;
  /** False for the in-memory fallback used when IndexedDB can't open: nothing survives a reload. */
  readonly persistent: boolean;
}
