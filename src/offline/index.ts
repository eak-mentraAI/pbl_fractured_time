// Registers the service worker and reports offline readiness (TECH_SPEC §13).
import { Workbox } from 'workbox-window';

export { CSP } from './csp';

export type OfflineStatus = { state: 'unsupported' | 'downloading' | 'ready' | 'error'; progress?: number };
type VerifyResult = { type: 'VERIFY_RESULT'; ok: boolean; missing: string[]; total: number };

const UPDATE_KEY = 'ft.updateWaiting';

const storageGet = (k: string): string | null => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const storageSet = (k: string, v: string | null): void => {
  try {
    if (v === null) localStorage.removeItem(k);
    else localStorage.setItem(k, v);
  } catch {
    // Private mode etc.: the update simply waits until the browser swaps it.
  }
};

/**
 * Call once at cold start, before any run begins. Reports 'downloading' with a
 * 0..1 progress while files are being cached and 'ready' only after the worker
 * confirms every precached URL is in the cache.
 */
export function registerOffline(onStatus: (s: OfflineStatus) => void, swUrl = './sw.js'): void {
  // No service worker in dev: it would cache stale modules during development.
  if (import.meta.env.DEV || typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !('caches' in globalThis)) {
    onStatus({ state: 'unsupported' });
    return;
  }

  const wb = new Workbox(swUrl);
  let verifying = false;
  let tries = 0;

  const check = async (): Promise<void> => {
    if (verifying) return;
    verifying = true;
    try {
      const r = (await wb.messageSW({ type: 'VERIFY' })) as VerifyResult;
      if (r.ok) {
        onStatus({ state: 'ready', progress: 1 });
      } else {
        onStatus({ state: 'downloading', progress: r.total ? (r.total - r.missing.length) / r.total : 0 });
        if (++tries < 30) setTimeout(() => void ((verifying = false), check()), 2000);
        else onStatus({ state: 'error' });
        return;
      }
    } catch {
      onStatus({ state: 'error' });
    }
    verifying = false;
  };

  // A new version waits. Remember it; it is activated at the next cold start.
  wb.addEventListener('waiting', () => storageSet(UPDATE_KEY, '1'));
  wb.addEventListener('activated', () => void check());
  wb.addEventListener('controlling', () => void check());

  onStatus({ state: 'downloading', progress: 0 });
  wb.register()
    .then(async (reg) => {
      if (!reg) return onStatus({ state: 'error' });
      if (reg.waiting) {
        if (storageGet(UPDATE_KEY)) {
          // Cold start with an update from last time: swap now, before any run.
          storageSet(UPDATE_KEY, null);
          // Old cached chunks are removed when it activates, so reload once
          // onto the new version (still at cold start, before any run).
          navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
          reg.waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
          return;
        } else {
          storageSet(UPDATE_KEY, '1');
        }
      }
      if (reg.active) await check();
    })
    .catch(() => onStatus({ state: 'error' }));
}
