// Updates reach an installed game (FIX-5, review 05-F1): install the current build, change one byte of
// one picture, rebuild, then after a cold start the game serves the new picture — not the old cached
// one. Before the fix, pictures had `revision: null` and the old copy was served forever.
// This rebuilds dist/ in place (the preview server serves it from disk) and puts everything back after.
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { gameReady } from './helpers';

const ROOT = join(import.meta.dirname, '..', '..');
const PICTURE = 'assets/u01_paper.webp';

const rebuild = () =>
  execSync('npx vite build --mode e2e', { cwd: ROOT, stdio: 'ignore', env: { ...process.env, VITE_E2E: '1' } });

/** Size of the picture as the page gets it (through the service worker's cache). */
const pictureSize = (page: Page) =>
  page.evaluate(async (u) => (await (await fetch(u)).arrayBuffer()).byteLength, PICTURE);

test('a changed picture reaches an installed game after a cold start', async ({ context, browserName }) => {
  test.skip(browserName !== 'chromium', 'rebuilds dist/ in place; one browser is enough');
  test.setTimeout(240_000);
  const src = join(ROOT, 'public', PICTURE);
  const original = readFileSync(src);

  let page = await context.newPage();
  await page.goto('./');
  await expect(page.getByText('Ready to play offline')).toBeVisible({ timeout: 90_000 });
  expect(await pictureSize(page)).toBe(original.length);

  try {
    writeFileSync(src, Buffer.concat([original, Buffer.from([0])]));
    rebuild();

    // The open game finds the new worker; it waits (never swaps mid-run).
    await page.reload();
    await gameReady(page);
    await expect
      .poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting), {
        message: 'the new version is downloaded and waits',
        timeout: 90_000,
      })
      .toBe(true);
    expect(await pictureSize(page), 'mid-run the old picture is still served').toBe(original.length);

    // Next launch: open the game fresh. (The old page is closed afterwards: closing the only page
    // first lets Chromium throw the waiting worker away and fetch it again, which tests nothing.)
    const old = page;
    page = await context.newPage();
    await page.goto('./');
    await old.close();
    // The waiting version is swapped in now, before any run, and the page reloads onto it once.
    await expect
      .poll(async () => {
        try {
          await gameReady(page);
          return await pictureSize(page);
        } catch {
          return -1; // the page reloaded onto the new version mid-check
        }
      }, { message: 'after a cold start the new picture is served', timeout: 60_000 })
      .toBe(original.length + 1);
    await expect(page.getByText('Ready to play offline')).toBeVisible({ timeout: 90_000 });
  } finally {
    writeFileSync(src, original);
    rebuild();
  }
});
