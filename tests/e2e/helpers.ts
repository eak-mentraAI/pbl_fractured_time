// Shared bits for the e2e specs. The game exposes window.__ft only in VITE_E2E / dev builds.
import { expect, type BrowserContext, type Page } from '@playwright/test';

export type Req = { kind: string; [k: string]: unknown };
export type FtState = {
  screen: string;
  nodeId: string | null;
  state: unknown;
  profile: { endingsSeen: string[]; secretPageSeen?: string[]; goldPageSeen?: string[] };
};
declare global {
  interface Window {
    __ft?: { state(): FtState; request(): Req | null; setSetting(k: string, v: unknown): void };
  }
}

/** Requests that stay on the preview server (or are local blobs / data URLs). */
export const ORIGIN = /^(http:\/\/localhost:4173\/|blob:|data:)/;

/**
 * Collects every request that leaves the origin, on the whole browser context, so requests a
 * service worker makes are seen too (Chromium reports them; WebKit reports page requests only).
 */
export function watchRequests(context: BrowserContext): string[] {
  const foreign: string[] = [];
  context.on('request', (r) => {
    if (!ORIGIN.test(r.url())) foreign.push(`${r.serviceWorker() ? '[sw] ' : ''}${r.url()}`);
  });
  return foreign;
}

export async function gameReady(page: Page): Promise<void> {
  await page.waitForFunction(() => !!window.__ft && window.__ft.state().screen !== 'boot', null, { timeout: 30_000 });
}

export async function newRun(page: Page, who: 'rowan' | 'morgan' | 'ellis', mode: 'story' | 'demo'): Promise<void> {
  await page.getByTestId('title-new').click();
  await page.getByTestId(`mode-${mode}`).click();
  await page.getByTestId(`select-${who}`).click();
  await page.getByTestId('confirm-start').click();
}

export function noForeign(foreign: string[]): void {
  expect(foreign, 'no request may leave the origin').toEqual([]);
}
