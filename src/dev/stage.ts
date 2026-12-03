// Dev-only stage test page: drives the real StageScene through many scene changes and reports how
// many tweens and timer events are alive, so a test can prove layers clean up after themselves
// (review 03-F10). Open /dev/stage.html on the dev server.
import * as Phaser from 'phaser';
import { ASSETS } from '../content/generated/assets';
import { STAGE_H, STAGE_W, StageScene } from '../presentation/stage/StageScene';
import type { StageView } from '../presentation/stage/types';
import { baseStyle, devOnly, el } from './common';

devOnly();
baseStyle();

const holder = el('div', { style: 'width: 768px; height: 512px;' });
const counts = el('p', { 'data-testid': 'counts' }, '');
document.body.append(el('h1', {}, 'Stage test page'), counts, holder);

const scene = new StageScene(false);
let ready = false;
new Phaser.Game({
  type: Phaser.AUTO,
  parent: holder,
  width: STAGE_W,
  height: STAGE_H,
  transparent: true,
  banner: false,
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  input: { keyboard: false, mouse: false, touch: false, gamepad: false },
  audio: { noAudio: true },
  // Picture URLs are relative to the site root ('assets/…'); this page lives in /dev/.
  loader: { baseURL: '/' },
  scene: [scene],
  callbacks: { postBoot: () => void (ready = true) },
});

const ids = Object.keys(ASSETS);
const of = (kind: string) => ids.filter((id) => (ASSETS as Record<string, { kind: string }>)[id]!.kind === kind);

/** A varied list of views: every camera move, every effect, every transition, prop cards and cast. */
function views(n: number): StageView[] {
  const scenes = of('scene');
  const fgs = of('fg');
  const props = of('prop');
  const cast = [...of('cutout'), ...of('portrait')];
  const cams = ['still', 'pan_left', 'pan_right', 'push_in'] as const;
  const fxs = [[], ['smoke'], ['vortex'], ['lantern'], ['echo_tint'], ['spin'], ['vortex', 'lantern']] as const;
  const trs = ['ink', 'page', 'skip_flash', 'cut'] as const;
  const out: StageView[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      bg: scenes[i % Math.max(1, scenes.length)] ?? 'none',
      fg: i % 3 === 0 ? fgs[i % Math.max(1, fgs.length)] : undefined,
      camera: cams[i % cams.length],
      cast: cast.length ? [{ asset: cast[i % cast.length]!, at: 'right', as: i % 2 ? 'figure' : 'card' }] : [],
      propCard: i % 4 === 1 ? props[i % Math.max(1, props.length)] : undefined,
      fx: [...fxs[i % fxs.length]!],
      transition: trs[i % trs.length],
    });
  }
  return out;
}

setInterval(() => {
  if (ready) counts.textContent = JSON.stringify(scene.debugCounts());
}, 250);

(window as unknown as { __stageDev: unknown }).__stageDev = {
  ready: () => ready && scene.sys.isActive(),
  show: (v: StageView) => scene.request(v),
  views,
  counts: () => scene.debugCounts(),
};
