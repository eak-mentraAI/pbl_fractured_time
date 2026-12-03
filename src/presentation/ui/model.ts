// The seam between the Director (app) and the Preact overlay. The UI reads a UiModel snapshot
// and calls UiActions; it never talks to the engine or storage directly.
import type { Event, Request } from '../../core/engine';
import type { Session } from '../../core/state';
import type { CharacterId, ContentPack, RunMode } from '../../content/schema';
import type { Profile, Settings, SlotId, SlotSummary } from '../../storage/types';
import type { OfflineStatus } from '../../offline/index';
import type { Action, GamepadMapping, GlyphSet, InputHub } from '../../systems/input/types';
import type { QteView } from '../../systems/qte/types';
import type { Speech } from '../../systems/speech/index';

export type Screen = 'boot' | 'title' | 'mode' | 'select' | 'confirm' | 'skipTutorial' | 'overwrite' | 'play';
export type Overlay = 'pause' | 'settings' | 'compass' | 'fieldNotes' | 'controllerLost';

export type Toast = { id: number; text: string };

export type UiModel = {
  screen: Screen;
  mode: RunMode;
  character: CharacterId;
  overlays: Overlay[];
  request: Request | null;
  /** Increases with every new request, so screens can reset their local state. */
  seq: number;
  session: Session | null;
  profile: Profile;
  toasts: Toast[];
  stamp: Toast | null;
  dateBanner: Toast | null;
  offline: OfflineStatus;
  glyphs: GlyphSet;
  mapping: GamepadMapping;
  gamepadConnected: boolean;
  /** Label for the Continue button, or null when there is no save. */
  continueLabel: string | null;
  overwriteLabel: string;
  speechAvailable: boolean;
  slots: SlotSummary[];
  message: string | null;
  /** Remap screen: the action waiting for a button press. */
  remapping: Action | null;
  /** The ending screen offers Replay from San Jacinto only if that save exists. */
  hasSanJacinto: boolean;
  /** The iPad is held upright: the rotate card covers the game, timers stop and input is ignored. */
  portrait: boolean;
};

/**
 * Choices, science answers and yes/no prompts ignore A/B/X/Y (and taps) for this long after they
 * appear, so mashing through dialogue can't answer them by accident. The choice timer starts after it.
 */
export const REVEAL_MS = 450;

/** The current choice's timer, kept by the Director on its own clock (null when no choice is up). */
export type ChoiceClock = {
  /** Matches UiModel.seq of the choice this clock belongs to. */
  seq: number;
  /** True once the reveal is over and the options take input. */
  shown: boolean;
  /** Time counted so far (paused while overlays, portrait, a hidden page or Read-to-me hold it). */
  elapsedMs: number;
  /** Full time for this choice with the timer multiplier, or null when untimed. */
  totalMs: number | null;
};

export interface UiActions {
  newJourney(): void;
  chooseMode(m: RunMode): void;
  chooseCharacter(c: CharacterId): void;
  confirmCharacter(yes: boolean): void;
  skipTutorial(skip: boolean): void;
  confirmOverwrite(yes: boolean): void;
  continueGame(): void;
  back(): void;
  openOverlay(o: Overlay): void;
  closeOverlay(): void;
  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void;
  send(ev: Event): void;
  recapButton(b: 'home' | 'replaySanJacinto'): void;
  markSeen(lineId: string): void;
  toast(text: string): void;
  stamp(text: string): void;
  dateBanner(text: string): void;
  saveAndQuit(): void;
  exportSlot(slot: SlotId): void;
  importSlot(slot: SlotId, json: string): void;
  remap(action: Action): void;
  resetMapping(): void;
  clearMessage(): void;
  uiSound(hook: string): void;
}

export type Store<T> = { get(): T; subscribe(fn: () => void): () => void };

export type AppDeps = {
  store: Store<UiModel>;
  qteStore: Store<QteView | null>;
  choiceStore: Store<ChoiceClock | null>;
  actions: UiActions;
  pack: ContentPack;
  input: InputHub;
  speech: Speech;
};

export function createStore<T>(initial: T): Store<T> & { set(v: T): void; update(fn: (v: T) => T): void } {
  let value = initial;
  const subs = new Set<() => void>();
  return {
    get: () => value,
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    set(v) {
      value = v;
      for (const fn of [...subs]) fn();
    },
    update(fn) {
      value = fn(value);
      for (const s of [...subs]) s();
    },
  };
}
