// Phaser lives only here. One game, one persistent StageScene, logical 1536 × 1024, FIT and centred.
import * as Phaser from 'phaser';
import { STAGE_H, STAGE_W, StageScene } from './StageScene';
import type { Stage, StageView } from './types';

export type { Stage, StageView, StageCast, StageFx, StageTransition } from './types';

export function createStage(parent: HTMLElement, reducedMotion: boolean): Stage {
  const scene = new StageScene(reducedMotion);
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: STAGE_W,
    height: STAGE_H,
    transparent: true,
    banner: false,
    scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
    // All input is DOM + systems/input; Phaser listens to nothing.
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    audio: { noAudio: true },
    render: { antialias: true, powerPreference: 'low-power' },
    scene: [scene],
  });
  return {
    show: (v: StageView) => scene.request(v),
    setReducedMotion: (on) => scene.setReduced(on),
    destroy: () => game.destroy(true),
  };
}
