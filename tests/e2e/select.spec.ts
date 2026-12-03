// Regression (reported by the owner, 3 Dec 2026): on an iPad in Safari, the character cards showed
// only the tops of the girls' heads. The picture must keep at least half of each card, even on a
// short iPad screen with the biggest text, so the faces stay in view.
import { expect, test } from '@playwright/test';

for (const [name, width, height, ts] of [
  ['iPad in Safari', 1133, 620, '1'],
  ['short iPad, big text', 1080, 600, '1.3'],
] as const) {
  test(`character pictures keep half the card: ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('./');
    await page.getByTestId('title-new').click();
    await page.getByTestId('mode-story').click();
    await expect(page.getByTestId('select-rowan')).toBeVisible();
    await page.evaluate((t) => document.documentElement.style.setProperty('--ts', t), ts);
    for (const who of ['rowan', 'morgan', 'ellis']) {
      const panel = page.getByTestId(`select-${who}`);
      const art = panel.locator('.select-art');
      await expect.poll(async () => {
        const [p, a] = [await panel.boundingBox(), await art.boundingBox()];
        return p && a ? a.height / p.height : 0;
      }).toBeGreaterThanOrEqual(0.48);
    }
  });
}
