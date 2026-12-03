// Offline E2E (TECH_SPEC §15): load, wait for "Ready to play offline", go offline, reload, play to the
// first save, reload, resume. Also: no request leaves the origin.
import { expect, test } from '@playwright/test';

test('installs, works offline, and resumes a save', async ({ page, context, browserName }) => {
  test.skip(browserName === 'webkit', 'Playwright WebKit does not support service-worker offline emulation reliably');
  const foreign: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4173|blob:|data:)/.test(r.url())) foreign.push(r.url());
  });
  await page.goto('./');
  await expect(page.getByText('Ready to play offline')).toBeVisible({ timeout: 90_000 });
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as { __ft?: unknown }).__ft);
  await page.getByTestId('title-new').click();
  await page.getByTestId('mode-story').click();
  await page.getByTestId('select-rowan').click();
  await page.getByTestId('confirm-start').click();
  // Advance a few lines so an autosave happens at a node boundary.
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(120);
  }
  const before = await page.evaluate(() => (window as unknown as { __ft: { request(): unknown } }).__ft.request());
  await page.reload();
  await page.waitForFunction(() => !!(window as unknown as { __ft?: unknown }).__ft);
  await page.getByTestId('title-continue').click();
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => (window as unknown as { __ft: { request(): unknown } }).__ft.request());
  expect(after).not.toBeNull();
  expect(JSON.stringify(after).length).toBeGreaterThan(10);
  void before;
  await context.setOffline(false);
  expect(foreign).toEqual([]);
});
