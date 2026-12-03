// What the stage draws. The Director turns a content StageSpec into this (CURRENT, EPILOGUE, T1/T2/COMPANION resolved).
export type StageFx = 'smoke' | 'vortex' | 'echo_tint' | 'lantern' | 'spin';
export type StageTransition = 'ink' | 'page' | 'skip_flash' | 'cut';
export type StageCast = { asset: string; at: 'left' | 'center' | 'right'; as: 'figure' | 'card' };

export type StageView = {
  bg: string;
  fg?: string;
  camera?: 'still' | 'pan_left' | 'pan_right' | 'push_in';
  cast: StageCast[];
  propCard?: string;
  fx: StageFx[];
  transition?: StageTransition;
};

export interface Stage {
  show(view: StageView): void;
  setReducedMotion(on: boolean): void;
  destroy(): void;
}
