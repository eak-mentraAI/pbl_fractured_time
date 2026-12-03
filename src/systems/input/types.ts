// Contract for the input system (TECH_SPEC §7). Nothing outside systems/input knows about keys or buttons.
export type Action =
  | 'NAV_UP' | 'NAV_DOWN' | 'NAV_LEFT' | 'NAV_RIGHT'
  | 'CONFIRM' | 'EVADE' | 'INTERACT' | 'DEVICE' | 'PAUSE' | 'READ_ALOUD';
export type Device = 'gamepad' | 'keyboard' | 'touch';
export type ActionEvent = { action: Action; down: boolean; t: number; device: Device };
export type GlyphSet = 'xbox' | 'playstation' | 'keyboard' | 'touch';
/** Button index per action for the standard gamepad mapping (remappable). */
export type GamepadMapping = Partial<Record<Action, number>>;

export interface InputHub {
  /** Receive every edge-triggered action (down and up). Returns an unsubscribe function. */
  subscribe(fn: (e: ActionEvent) => void): () => void;
  /** On-screen touch controls call this. */
  touch(action: Action, down: boolean): void;
  /** Is the action held right now (for stealth "hold to move" and hold-to-confirm)? */
  isHeld(action: Action): boolean;
  glyphs(): GlyphSet;
  onGlyphsChange(fn: (g: GlyphSet) => void): () => void;
  /** Gamepad connect / disconnect (disconnect should pause the game). */
  onConnectionChange(fn: (connected: boolean, id: string) => void): () => void;
  setMapping(m: GamepadMapping): void;
  getMapping(): GamepadMapping;
  /**
   * For the remap screen: resolves with the next gamepad button index pressed.
   * Only one capture is armed at a time: starting a new one cancels (rejects) the old one.
   */
  captureNextButton(): Promise<number>;
  /** Disarms a pending capture (its promise rejects). Safe to call when none is armed. */
  cancelCapture(): void;
  destroy(): void;
}
