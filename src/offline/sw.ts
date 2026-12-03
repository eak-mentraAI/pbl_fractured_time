/// <reference lib="webworker" />
// Service worker (TECH_SPEC §13, ARCHITECTURE §8). Built by vite-plugin-pwa (injectManifest).
import { cleanupOutdatedCaches, getCacheKeyForURL, precacheAndRoute } from 'workbox-precaching';
import type { PrecacheEntry } from 'workbox-precaching';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: Array<PrecacheEntry | string> };

const manifest = self.__WB_MANIFEST;

cleanupOutdatedCaches();
// Serves every precached file from cache. No other routes are registered, so
// nothing is fetched from the network by this worker after install.
precacheAndRoute(manifest);

const urlOf = (e: PrecacheEntry | string): string => (typeof e === 'string' ? e : e.url);

/** Checks every precached URL is actually stored in Cache Storage. */
async function verify(): Promise<{ ok: boolean; missing: string[]; total: number }> {
  const missing: string[] = [];
  for (const entry of manifest) {
    const url = new URL(urlOf(entry), self.registration.scope).href;
    const key = getCacheKeyForURL(url) ?? url;
    const hit = await caches.match(key);
    if (!hit) missing.push(urlOf(entry));
  }
  return { ok: missing.length === 0, missing, total: manifest.length };
}

type InMsg = { type: 'VERIFY' } | { type: 'ACTIVATE_UPDATE' };

self.addEventListener('message', (event: ExtendableMessageEvent) => {
  const data = event.data as InMsg | undefined;
  if (!data) return;
  if (data.type === 'VERIFY') {
    const port = event.ports[0];
    const reply = (msg: unknown) => (port ? port.postMessage(msg) : (event.source as Client | null)?.postMessage(msg));
    event.waitUntil(
      verify().then(
        (r) => reply({ type: 'VERIFY_RESULT', ...r }),
        () => reply({ type: 'VERIFY_RESULT', ok: false, missing: [], total: manifest.length }),
      ),
    );
  } else if (data.type === 'ACTIVATE_UPDATE') {
    // Only the page decides when (next cold start, never mid-run).
    void self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});
