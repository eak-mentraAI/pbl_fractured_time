// The one persistent Phaser scene (ARCHITECTURE §6). It renders a StageView and knows nothing about the story.
// Textures load on demand per view; textures no longer used are released.
import * as Phaser from 'phaser';
import { ASSETS } from '../../content/generated/assets';
import type { StageCast, StageView } from './types';

export const STAGE_W = 1536;
export const STAGE_H = 1024;
const RECENT_BGS = 3;
const MAX_TRAVEL = 0.06; // camera travel ≤ 6%

type AssetInfo = { url: string; w: number; h: number; kind: string };
const info = (id: string): AssetInfo | undefined => (ASSETS as Record<string, AssetInfo>)[id];

const CAST_X: Record<StageCast['at'], number> = { left: 0.2, center: 0.5, right: 0.8 };

function keysFor(v: StageView): string[] {
  const k = [v.bg];
  if (v.fg) k.push(v.fg);
  if (v.propCard) k.push(v.propCard);
  for (const c of v.cast) k.push(c.asset);
  return k.filter((x) => !!info(x));
}

export class StageScene extends Phaser.Scene {
  private layer?: Phaser.GameObjects.Container;
  private currentKey = '';
  private current?: StageView;
  private queued?: StageView;
  private loading = false;
  private ready = false;
  private reduced: boolean;
  private recentBgs: string[] = [];
  private loaded = new Set<string>();
  private dying = new Set<Phaser.GameObjects.Container>();
  /** Tweens, timer events and clean-up owned by each layer: all stopped when the layer is destroyed. */
  private owned = new Map<
    Phaser.GameObjects.Container,
    { tweens: Phaser.Tweens.Tween[]; timers: Phaser.Time.TimerEvent[]; cleanup: (() => void)[] }
  >();

  constructor(reducedMotion: boolean) {
    super({ key: 'stage' });
    this.reduced = reducedMotion;
  }

  create(): void {
    this.makeFxTextures();
    this.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      // A missing picture must not stop the story; it is simply not drawn.
      console.warn(`[stage] could not load ${file.key}`);
    });
    this.ready = true;
    this.pump();
  }

  setReduced(on: boolean): void {
    if (this.reduced === on) return;
    this.reduced = on;
    // Rebuild the current view without a transition so camera and effects follow the setting.
    if (this.current) {
      this.currentKey = '';
      this.request({ ...this.current, transition: 'cut' });
    }
  }

  request(view: StageView): void {
    this.queued = view;
    if (this.ready && !this.loading) this.pump();
  }

  private pump(): void {
    const view = this.queued;
    if (!view) return;
    this.queued = undefined;
    const { transition: _t, ...rest } = view;
    const key = JSON.stringify(rest);
    if (key === this.currentKey) return;
    const need = keysFor(view).filter((k) => !this.textures.exists(k));
    if (!need.length) {
      this.build(view, key);
      return;
    }
    this.loading = true;
    for (const k of need) {
      this.load.image(k, info(k)!.url);
      this.loaded.add(k);
    }
    this.load.once(Phaser.Loader.Events.COMPLETE, () => {
      this.loading = false;
      if (this.queued) {
        // A newer view arrived while loading: show that one instead.
        this.pump();
        return;
      }
      this.build(view, key);
    });
    this.load.start();
  }

  // ------------------------------------------------------------------ ownership (review 03-F10)

  private own(layer: Phaser.GameObjects.Container) {
    let o = this.owned.get(layer);
    if (!o) {
      o = { tweens: [], timers: [], cleanup: [] };
      this.owned.set(layer, o);
      layer.once(Phaser.GameObjects.Events.DESTROY, () => this.disown(layer));
    }
    return o;
  }

  /** A tween that belongs to a layer: removed when the layer goes, even if it loops forever. */
  private tween(layer: Phaser.GameObjects.Container, config: Phaser.Types.Tweens.TweenBuilderConfig): Phaser.Tweens.Tween {
    const t = this.tweens.add(config);
    const o = this.own(layer);
    o.tweens = o.tweens.filter((x) => !x.isDestroyed());
    o.tweens.push(t);
    return t;
  }

  private timer(layer: Phaser.GameObjects.Container, config: Phaser.Types.Time.TimerEventConfig): Phaser.Time.TimerEvent {
    const e = this.time.addEvent(config);
    this.own(layer).timers.push(e);
    return e;
  }

  private disown(layer: Phaser.GameObjects.Container): void {
    const o = this.owned.get(layer);
    if (!o) return;
    this.owned.delete(layer);
    for (const t of o.tweens) {
      // remove() is safe mid-frame (the manager drops it next frame) and leaves it to be collected.
      if (!t.isDestroyed()) t.remove();
    }
    if (o.timers.length) this.time.removeEvent(o.timers);
    for (const fn of o.cleanup) fn();
  }

  /** Live tweens and timer events, for the dev stage test page (src/dev/stage.ts). */
  debugCounts(): { tweens: number; timers: number; layers: number } {
    const clock = this.time as unknown as { _active: unknown[]; _pendingInsertion: unknown[] };
    return {
      tweens: this.tweens.getTweens().length,
      timers: clock._active.length + clock._pendingInsertion.length,
      layers: this.owned.size,
    };
  }

  // ------------------------------------------------------------------ build

  private build(view: StageView, key: string): void {
    // A transition still running is cut short: drop the layers it was fading out.
    for (const d of this.dying) d.destroy(true);
    this.dying.clear();
    const prev = this.layer;
    if (prev) this.dying.add(prev);
    const prevView = this.current;
    this.currentKey = key;
    this.current = view;
    if (!this.recentBgs.includes(view.bg)) this.recentBgs.unshift(view.bg);
    this.recentBgs = this.recentBgs.slice(0, RECENT_BGS);

    const layer = this.add.container(0, 0);
    this.layer = layer;
    const world = this.add.container(STAGE_W / 2, STAGE_H / 2);
    layer.add(world);
    this.addImageCover(world, view.bg);
    for (const c of view.cast) this.addCast(world, c);

    let fgC: Phaser.GameObjects.Container | undefined;
    if (view.fg && this.textures.exists(view.fg)) {
      fgC = this.add.container(STAGE_W / 2, STAGE_H / 2);
      this.addImageCover(fgC, view.fg);
      layer.add(fgC);
    }
    this.addFx(layer, world, view);
    if (view.propCard) this.addPropCard(layer, view.propCard);
    if (!this.reduced) this.addCamera(layer, world, fgC, view);

    const sameBg = prevView?.bg === view.bg;
    const t = !prev ? 'cut' : this.reduced ? 'fade' : sameBg ? 'quick' : (view.transition ?? 'ink');
    this.transition(layer, prev, t);
  }

  private addImageCover(parent: Phaser.GameObjects.Container, id: string): void {
    if (!this.textures.exists(id)) return;
    const img = this.add.image(0, 0, id);
    const s = Math.max(STAGE_W / img.width, STAGE_H / img.height);
    img.setScale(s);
    parent.add(img);
  }

  private addCast(world: Phaser.GameObjects.Container, c: StageCast): void {
    if (!this.textures.exists(c.asset)) return;
    const x = CAST_X[c.at] * STAGE_W - STAGE_W / 2;
    if (c.as === 'card') {
      const card = this.paperCard(c.asset, 300, c.at === 'right' ? 3 : -3);
      card.setPosition(x, -STAGE_H * 0.08);
      world.add(card);
      return;
    }
    const img = this.add.image(x, STAGE_H / 2 + 24, c.asset).setOrigin(0.5, 1);
    const kind = info(c.asset)?.kind;
    const targetH = kind === 'group' ? 760 : 880;
    img.setScale(targetH / img.height);
    world.add(img);
  }

  /** Portraits, props and painted icons stay on their paper and show as slightly rotated cards. */
  private paperCard(id: string, maxSize: number, angle: number): Phaser.GameObjects.Container {
    const img = this.add.image(0, 0, id);
    const s = Math.min(maxSize / img.width, maxSize / img.height);
    img.setScale(s);
    const w = img.width * s;
    const h = img.height * s;
    const shadow = this.add.rectangle(10, 14, w + 20, h + 20, 0x2b1d0e, 0.28);
    const paper = this.add.rectangle(0, 0, w + 20, h + 20, 0xf4ead2, 1).setStrokeStyle(2, 0xc9b48a);
    const card = this.add.container(0, 0, [shadow, paper, img]);
    card.setAngle(angle);
    return card;
  }

  private addPropCard(layer: Phaser.GameObjects.Container, id: string): void {
    if (!this.textures.exists(id)) return;
    const card = this.paperCard(id, 520, 3);
    card.setPosition(STAGE_W * 0.7, STAGE_H * 0.38);
    layer.add(card);
    if (!this.reduced) {
      card.setAlpha(0).setY(STAGE_H * 0.42);
      this.tween(layer, { targets: card, alpha: 1, y: STAGE_H * 0.38, duration: 450, ease: 'Cubic.Out' });
    }
  }

  // ------------------------------------------------------------------ camera + fx

  private addCamera(
    layer: Phaser.GameObjects.Container,
    world: Phaser.GameObjects.Container,
    fg: Phaser.GameObjects.Container | undefined,
    v: StageView,
  ): void {
    const cam = v.camera ?? 'still';
    if (v.fx.includes('spin')) {
      world.setScale(1.08);
      this.tween(layer, { targets: world, angle: { from: -1.5, to: 1.5 }, duration: 5000, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
      return;
    }
    if (cam === 'still') return;
    if (cam === 'push_in') {
      this.tween(layer, { targets: world, scale: { from: 1, to: 1 + MAX_TRAVEL }, duration: 22000, ease: 'Sine.InOut' });
      if (fg) this.tween(layer, { targets: fg, scale: { from: 1.02, to: 1.02 + MAX_TRAVEL * 1.3 }, duration: 22000, ease: 'Sine.InOut' });
      return;
    }
    const dir = cam === 'pan_left' ? 1 : -1;
    const dx = (STAGE_W * MAX_TRAVEL) / 2;
    world.setScale(1 + MAX_TRAVEL);
    this.tween(layer, {
      targets: world,
      x: { from: STAGE_W / 2 - dir * dx, to: STAGE_W / 2 + dir * dx },
      duration: 24000,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.InOut',
    });
    if (fg) {
      fg.setScale(1 + MAX_TRAVEL * 1.4);
      this.tween(layer, {
        targets: fg,
        x: { from: STAGE_W / 2 - dir * dx * 1.3, to: STAGE_W / 2 + dir * dx * 1.3 },
        duration: 24000,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.InOut',
      });
    }
  }

  private makeFxTextures(): void {
    const radial = (key: string, inner: string, outer: string) => {
      if (this.textures.exists(key)) return;
      const c = this.textures.createCanvas(key, 256, 256);
      if (!c) return;
      const ctx = c.getContext();
      const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
      g.addColorStop(0, inner);
      g.addColorStop(1, outer);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 256, 256);
      c.refresh();
    };
    radial('fx_soft', 'rgba(255,255,255,0.9)', 'rgba(255,255,255,0)');
    radial('fx_glow', 'rgba(140,200,255,1)', 'rgba(40,90,255,0)');
  }

  private addFx(layer: Phaser.GameObjects.Container, world: Phaser.GameObjects.Container, v: StageView): void {
    for (const fx of v.fx) {
      if (fx === 'smoke') {
        if (this.reduced) {
          layer.add(this.add.rectangle(STAGE_W / 2, STAGE_H / 2, STAGE_W, STAGE_H, 0xd8d2c4, 0.18));
          continue;
        }
        const em = this.add.particles(0, 0, 'fx_soft', {
          x: { min: -100, max: STAGE_W + 100 },
          y: { min: STAGE_H * 0.55, max: STAGE_H + 60 },
          lifespan: 12000,
          speedX: { min: 8, max: 30 },
          speedY: { min: -26, max: -8 },
          scale: { start: 1.2, end: 3.2 },
          alpha: { start: 0.22, end: 0 },
          tint: 0xe6e0d4,
          frequency: 260,
        });
        em.fastForward(8000);
        layer.add(em);
      } else if (fx === 'vortex') {
        const glow = this.add.image(STAGE_W / 2, STAGE_H * 0.45, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD);
        glow.setScale(3).setAlpha(0.55);
        layer.add(glow);
        if (!this.reduced) {
          this.tween(layer, { targets: glow, scale: 3.8, alpha: 0.85, duration: 1400, yoyo: true, repeat: -1, ease: 'Sine.InOut' });
        }
      } else if (fx === 'lantern') {
        const warm = this.add.rectangle(STAGE_W / 2, STAGE_H / 2, STAGE_W, STAGE_H, 0xffa040, 0.12);
        warm.setBlendMode(Phaser.BlendModes.ADD);
        layer.add(warm);
        if (!this.reduced) {
          this.timer(layer, {
            delay: 140,
            loop: true,
            callback: () => warm.active && warm.setAlpha(0.08 + Math.random() * 0.1),
          });
        }
      } else if (fx === 'echo_tint') {
        layer.add(this.add.rectangle(STAGE_W / 2, STAGE_H / 2, STAGE_W, STAGE_H, 0x3f6fa8, 0.28));
      } else if (fx === 'spin') {
        const glow = this.add.image(STAGE_W / 2, STAGE_H / 2, 'fx_glow').setBlendMode(Phaser.BlendModes.ADD);
        glow.setScale(6).setAlpha(0.35);
        layer.add(glow);
        void world;
      }
    }
  }

  // ------------------------------------------------------------------ transitions

  private transition(
    layer: Phaser.GameObjects.Container,
    prev: Phaser.GameObjects.Container | undefined,
    t: 'cut' | 'fade' | 'quick' | 'ink' | 'page' | 'skip_flash',
  ): void {
    const done = () => {
      if (prev) {
        this.dying.delete(prev);
        prev.destroy(true);
      }
      if (!this.dying.size) this.release();
    };
    switch (t) {
      case 'cut':
        done();
        return;
      case 'fade':
      case 'quick':
        layer.setAlpha(0);
        this.tween(layer, { targets: layer, alpha: 1, duration: t === 'fade' ? 200 : 300, onComplete: done });
        return;
      case 'page': {
        layer.setPosition(STAGE_W, 0).setAngle(2);
        this.tween(layer, { targets: layer, x: 0, angle: 0, duration: 750, ease: 'Cubic.Out', onComplete: done });
        return;
      }
      case 'skip_flash': {
        layer.setVisible(false);
        const flash = this.add.rectangle(STAGE_W / 2, STAGE_H / 2, STAGE_W, STAGE_H, 0x6fb6ff, 0);
        // Cut short (the layer is replaced mid-flash): the flash must not stay on screen.
        this.own(layer).cleanup.push(() => flash.active && flash.destroy());
        this.tween(layer, {
          targets: flash,
          alpha: 0.95,
          duration: 180,
          onComplete: () => {
            layer.setVisible(true);
            this.children.bringToTop(flash);
            this.tween(layer, { targets: flash, alpha: 0, duration: 520, onComplete: () => (flash.destroy(), done()) });
          },
        });
        return;
      }
      case 'ink': {
        // Ink wipe: a few blots grow from the middle until they cover the stage.
        const g = this.make.graphics({}, false);
        this.own(layer).cleanup.push(() => g.active && g.destroy());
        const blots = [
          [0.5, 0.5, 1],
          [0.3, 0.4, 0.7],
          [0.7, 0.6, 0.75],
          [0.45, 0.7, 0.6],
          [0.62, 0.32, 0.65],
        ] as const;
        const state = { r: 0 };
        const draw = () => {
          g.clear();
          g.fillStyle(0xffffff, 1);
          for (const [bx, by, k] of blots) g.fillCircle(bx * STAGE_W, by * STAGE_H, state.r * k);
        };
        draw();
        layer.setMask(g.createGeometryMask());
        this.tween(layer, {
          targets: state,
          r: 1300,
          duration: 800,
          ease: 'Quad.In',
          onUpdate: draw,
          onComplete: () => {
            if (layer.active) layer.clearMask(true);
            g.destroy();
            done();
          },
        });
        return;
      }
    }
  }

  /** Release textures no longer needed: keep the current view's and the last few backgrounds. */
  private release(): void {
    const keep = new Set([...(this.current ? keysFor(this.current) : []), ...this.recentBgs]);
    if (this.queued) for (const k of keysFor(this.queued)) keep.add(k);
    for (const k of [...this.loaded]) {
      if (keep.has(k) || !this.textures.exists(k)) continue;
      if (this.loading) continue;
      this.textures.remove(k);
      this.loaded.delete(k);
    }
  }
}
