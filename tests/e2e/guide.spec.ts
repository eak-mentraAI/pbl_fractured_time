// The companion guide (owner's request, 7 Dec 2026): a link on the title screen opens every page,
// the PDF can be saved, and the pop-up closes with Escape or its close button.
import { expect, test } from '@playwright/test';
import { gameReady } from './helpers';

test('the guide link fits on a small phone title screen', async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto('./');
  await gameReady(page);
  await expect(page.getByTestId('title-guide')).toBeInViewport({ ratio: 1 });
  if (process.env.PT_SHOTS) await page.screenshot({ path: `${process.env.PT_SHOTS}/title-667.png` });
  await page.getByTestId('title-guide').click();
  await expect(page.getByTestId('guide-close')).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('guide-pdf')).toBeInViewport({ ratio: 1 });
  if (process.env.PT_SHOTS) await page.screenshot({ path: `${process.env.PT_SHOTS}/guide-667.png` });
});

test('the title links to the "How we made this game" guide', async ({ page }) => {
  await page.goto('./');
  await gameReady(page);
  await page.getByTestId('title-guide').click();
  const guide = page.getByTestId('guide');
  await expect(guide).toBeVisible();
  if (process.env.PT_SHOTS)
    await page.screenshot({ path: `${process.env.PT_SHOTS}/guide-${page.viewportSize()!.width}.png` });
  const pages = guide.locator('img.guide-page');
  await expect(pages).toHaveCount(9);
  for (let k = 1; k <= 9; k++) {
    const img = page.getByTestId(`guide-page-${k}`);
    await img.scrollIntoViewIfNeeded();
    await expect
      .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth))
      .toBeGreaterThan(1000);
  }
  const href = await page.getByTestId('guide-pdf').getAttribute('href');
  const pdf = await page.request.get(href!);
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
  await page.waitForTimeout(300); // let the pop-up take over the keyboard
  await page.keyboard.press('Escape');
  await expect(guide).toHaveCount(0);
  await page.getByTestId('title-guide').click();
  await page.getByTestId('guide-close').click();
  await expect(guide).toHaveCount(0);
});
