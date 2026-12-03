// Boot: storage → input → stage → ui → Director. Then register the offline worker.
import '@fontsource/atkinson-hyperlegible/400.css';
import '@fontsource/atkinson-hyperlegible/700.css';
import '@fontsource/atkinson-hyperlegible/400-italic.css';
import '@fontsource/caveat-brush/400.css';
import '../presentation/theme/base.css';
import '../presentation/theme/screens.css';
import '../presentation/theme/play.css';

import { h, render } from 'preact';
import { pack } from '../content/index';
import { ASSETS } from '../content/generated/assets';
import { registerOffline } from '../offline/index';
import { createStage } from '../presentation/stage/index';
import { App } from '../presentation/ui/App';
import { defaultProfile, openSaveStoreOrMemory } from '../storage/index';
import type { Settings } from '../storage/types';
import { createAudio } from '../systems/audio/index';
import { createInputHub } from '../systems/input/index';
import { createSpeech } from '../systems/speech/index';
import { Director } from './Director';

const CLASS_BUILD = ['1', 'true', 'yes'].includes(String(import.meta.env.VITE_CLASS_BUILD ?? '').toLowerCase());

function setThemeAssets(): void {
  const root = document.documentElement;
  const url = (id: keyof typeof ASSETS) => `url("${ASSETS[id].url}")`;
  root.style.setProperty('--paper-url', url('u01_paper'));
  root.style.setProperty('--wash-url', url('u02_wash_stains'));
  root.style.setProperty('--torn-url', url('u03_torn_edges'));
  root.style.setProperty('--banner-url', url('u04_brush_banner'));
}

/** Enter on a focused button: the input hub turns it into CONFIRM, so stop the browser's own click. */
function stopNativeEnter(): void {
  window.addEventListener(
    'keydown',
    (e) => {
      const t = e.target as HTMLElement | null;
      if ((e.key === 'Enter' || e.key === ' ') && t?.closest('button, [role="button"]')) e.preventDefault();
    },
    true,
  );
  // Mouse / touch hides the controller focus ring; keys and pads bring it back (focus.ts).
  window.addEventListener('pointerdown', () => document.documentElement.classList.remove('kb-nav'), true);
}

async function boot(): Promise<void> {
  setThemeAssets();
  stopNativeEnter();
  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  // 1. storage (falls back to saves that last until reload, and the Director tells the player)
  const saves = await openSaveStoreOrMemory('fractured-time', { contentVersion: pack.contentVersion, classBuild: CLASS_BUILD, prefersReducedMotion });
  const profile = await saves.loadProfile().catch((err: unknown) => {
    console.error('[boot] profile could not be read', err);
    return defaultProfile(CLASS_BUILD, prefersReducedMotion);
  });
  // 2. input
  const input = createInputHub();
  // 3. stage
  const stage = createStage(document.getElementById('stage')!, profile.settings.reducedMotion);
  // 4. services + ui
  const audio = createAudio();
  const speech = createSpeech();
  const director = new Director({ pack, saves, input, stage, audio, speech, profile });

  const unlock = () => {
    audio.unlock();
    speech.unlock();
  };
  window.addEventListener('pointerdown', unlock, { passive: true });
  document.getElementById('ui')!.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) audio.play('ui.confirm');
  });

  render(
    h(App, { store: director.ui, qteStore: director.qte, choiceStore: director.choice, actions: director, pack, input, speech }),
    document.getElementById('ui')!,
  );
  await director.boot();

  registerOffline((s) => director.setOffline(s));

  if (import.meta.env.DEV || import.meta.env.VITE_E2E) {
    (window as unknown as { __ft: unknown }).__ft = {
      state: () => director.debugState(),
      request: () => director.debugRequest(),
      setSetting: <K extends keyof Settings>(k: K, v: Settings[K]) => director.setSetting(k, v),
    };
  }
}

void boot().catch((err) => {
  console.error(err);
  document.getElementById('ui')!.textContent = 'Something went wrong while starting. Please reload.';
});
