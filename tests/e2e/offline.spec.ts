// Offline E2E (TECH_SPEC §15, WP-04, FIX-9): load, wait for "Ready to play offline", go offline,
// reload, play to the first save, reload, resume — and the resumed game is at the saved node with
// the saved state. Requests are watched on the whole browser context, so service-worker fetches
// count too (Chromium reports them; WebKit reports page requests only).
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { gameReady, newRun, noForeign, watchRequests } from './helpers';

type Snap = { nodeId: string | null; state: unknown };

/** The newest save in IndexedDB (fractured-time / runs), read straight from storage. */
async function newestSave(page: Page): Promise<Snap | null> {
  return page.evaluate(
    () =>
      new Promise<Snap | null>((resolve) => {
        const req = indexedDB.open('fractured-time');
        req.onerror = () => resolve(null);
        req.onsuccess = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('runs')) return (db.close(), resolve(null));
          const all = db.transaction('runs').objectStore('runs').getAll();
          all.onerror = () => (db.close(), resolve(null));
          all.onsuccess = () => {
            db.close();
            type Rec = { current?: { timestamp: number; session: { nodeId: string; state: unknown } } };
            const recs = (all.result as Rec[]).map((r) => r.current).filter((r) => !!r);
            recs.sort((a, b) => b!.timestamp - a!.timestamp);
            const top = recs[0];
            resolve(top ? { nodeId: top.session.nodeId, state: top.session.state } : null);
          };
        };
      }),
  );
}

/** The whole claim. `offlineBeforeReady` breaks it on purpose (used by the expected-failure test). */
async function offlineRoundTrip(page: Page, context: BrowserContext, offlineBeforeReady = false) {
  const foreign = watchRequests(context);
  await page.goto('./');
  if (offlineBeforeReady) await context.setOffline(true);
  await expect(page.getByText('Ready to play offline')).toBeVisible({ timeout: offlineBeforeReady ? 5_000 : 90_000 });
  await context.setOffline(true);

  // 1. Cold start with no network.
  await page.reload();
  await gameReady(page);
  expect(await newestSave(page)).toBeNull();

  // 2. Play to the first save.
  await newRun(page, 'rowan', 'story');
  let saved: Snap | null = null;
  for (let i = 0; i < 200 && !saved; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(100);
    saved = await newestSave(page);
  }
  expect(saved, 'a save was written while offline').not.toBeNull();
  expect(saved!.nodeId).toBeTruthy();

  // 3. Reload (still offline) and resume.
  await page.reload();
  await gameReady(page);
  await page.getByTestId('title-continue').click();
  await page.waitForFunction(() => !!window.__ft!.state().nodeId && !!window.__ft!.request(), null, { timeout: 15_000 });
  const resumed = await page.evaluate(() => ({ nodeId: window.__ft!.state().nodeId, state: window.__ft!.state().state }));
  expect(resumed.nodeId).toBe(saved!.nodeId);
  expect(resumed.state).toEqual(saved!.state);

  await context.setOffline(false);
  noForeign(foreign);
}

test('installs, works offline, and resumes a save at the same node and state', async ({ page, context }) => {
  await offlineRoundTrip(page, context);
});

test('proof the test can fail: going offline before "Ready" breaks it', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'one browser is enough to show the test is not vacuous');
  test.fail(true, 'expected to fail: nothing is cached yet, so the offline reload cannot load the game');
  test.setTimeout(60_000);
  await offlineRoundTrip(page, context, true);
});
