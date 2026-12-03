// Registers the service worker and reports offline readiness (TECH_SPEC §13).
import { Workbox } from 'workbox-window';

export { CSP } from './csp';

/**
 * 'error' with `retry` set means "not ready to play offline yet, and can try again": the download
 * stalled or the check failed. Calling `retry()` starts a fresh round of checks. The game still plays
 * online meanwhile; the next cold start or coming back online also retries.
 */
export type OfflineStatus = {
  state: 'unsupported' | 'downloading' | 'ready' | 'error';
  progress?: number;
  retry?: () => void;
};
export type VerifyResult = { type: 'VERIFY_RESULT'; ok: boolean; missing: string[]; total: number };

export type VerifierOptions = {
  /** Asks the service worker whether every precached file is stored. */
  verify: () => Promise<VerifyResult>;
  onStatus: (s: OfflineStatus) => void;
  /** How many checks in a row before giving up and offering a retry. */
  maxTries?: number;
  delayMs?: number;
  setTimer?: (fn: () => void, ms: number) => unknown;
};

/**
 * Repeats the "is everything cached?" check while the download runs. After `maxTries` failed checks
 * (or a check that throws) it reports 'error' with a `retry`, and is ready to run again: it never
 * stays stuck in the middle of a check (review 05-F12).
 */
export function createVerifier(o: VerifierOptions): { check: () => Promise<void>; retry: () => void; busy: () => boolean } {
  const maxTries = o.maxTries ?? 30;
  const delayMs = o.delayMs ?? 2000;
  const setTimer = o.setTimer ?? ((fn: () => void, ms: number) => setTimeout(fn, ms));
  let verifying = false;
  let tries = 0;
  const retry = () => {
    if (verifying) return;
    tries = 0;
    o.onStatus({ state: 'downloading', progress: 0 });
    void check();
  };
  const fail = () => {
    verifying = false;
    o.onStatus({ state: 'error', retry });
  };
  const check = async (): Promise<void> => {
    if (verifying) return;
    verifying = true;
    let r: VerifyResult;
    try {
      r = await o.verify();
    } catch {
      return fail();
    }
    if (r.ok) {
      verifying = false;
      tries = 0;
      o.onStatus({ state: 'ready', progress: 1 });
      return;
    }
    if (++tries >= maxTries) return fail();
    o.onStatus({ state: 'downloading', progress: r.total ? (r.total - r.missing.length) / r.total : 0 });
    setTimer(() => {
      verifying = false;
      void check();
    }, delayMs);
  };
  return { check, retry, busy: () => verifying };
}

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
  let last: OfflineStatus['state'] = 'downloading';
  const report = (st: OfflineStatus) => {
    last = st.state;
    onStatus(st);
  };
  const verifier = createVerifier({ verify: () => wb.messageSW({ type: 'VERIFY' }) as Promise<VerifyResult>, onStatus: report });
  const check = verifier.check;
  // Coming back online after a stalled download: try again by itself.
  window.addEventListener('online', () => {
    if (last === 'error' && !verifier.busy()) verifier.retry();
  });

  // An update found during this launch waits: a game in progress is never swapped under the player.
  // An update that was already waiting when this launch registered came from an earlier session, so it
  // is swapped in now, at cold start, before any run. (The old check also needed a localStorage flag
  // that the earlier session did not always write, so an update could wait forever.)
  let swapped = false;
  const swapNow = (sw: ServiceWorker) => {
    if (swapped) return;
    swapped = true;
    // Old cached chunks are removed when it activates, so reload once onto the new version.
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    sw.postMessage({ type: 'ACTIVATE_UPDATE' });
  };
  wb.addEventListener('waiting', (e) => {
    if (e.wasWaitingBeforeRegister && e.sw) swapNow(e.sw);
  });
  wb.addEventListener('activated', () => void check());
  wb.addEventListener('controlling', () => void check());

  report({ state: 'downloading', progress: 0 });
  wb.register()
    .then(async (reg) => {
      // The browser refused the worker (private mode, storage off): no retry here.
      if (!reg) return report({ state: 'error' });
      if (reg.waiting) return swapNow(reg.waiting);
      if (reg.active) await check();
    })
    .catch(() => report({ state: 'error' }));
}
