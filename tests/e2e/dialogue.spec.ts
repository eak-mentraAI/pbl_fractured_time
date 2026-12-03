// Regression (reported by the owner, 3 Dec 2026): after advancing, the next speaker's line must type
// out on its own — it used to stay blank until another key press.
import { expect, test } from '@playwright/test';

test('each new dialogue line types out by itself after one advance', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('title-new').click();
  await page.getByTestId('mode-story').click();
  await page.getByTestId('select-rowan').click();
  await page.getByTestId('confirm-start').click();
  const box = page.getByTestId('dialogue');
  const visible = box.locator('p.line-text > span:not(.unrevealed)');
  await expect(box).toBeVisible();
  for (let k = 0; k < 4; k++) {
    const before = await box.getAttribute('data-line-id');
    // A finishes the line if it is still typing, A again moves to the next line.
    for (let tries = 0; tries < 3 && (await box.getAttribute('data-line-id')) === before; tries++) {
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
    }
    await expect(box).not.toHaveAttribute('data-line-id', before ?? '');
    // With no further key press, the new line's words appear on screen.
    await expect.poll(async () => (await visible.innerText()).trim().length, { timeout: 4000 }).toBeGreaterThan(5);
  }
});

test('the title shows a small info button that opens the credits', async ({ page }) => {
  await page.goto('./');
  await page.getByTestId('title-info').click();
  await expect(page.getByTestId('about')).toContainText('Nimitz 7th Grade PBL by Ana Sophia Guerra, Jude Saafan, and Grace Kerr');
  await page.waitForTimeout(300); // let the pop-up take over the keyboard
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('about')).toHaveCount(0);
  // The close button works too.
  await page.getByTestId('title-info').click();
  await page.getByTestId('about-close').click();
  await expect(page.getByTestId('about')).toHaveCount(0);
});

test('a keyboard player sees keyboard wording in the tutorial tip', async ({ page }) => {
  await page.goto('./');
  await page.keyboard.press('ArrowDown'); // the game now knows a keyboard is in use
  await page.getByTestId('title-new').click();
  await page.getByTestId('mode-story').click();
  await page.getByTestId('select-rowan').click();
  await page.getByTestId('confirm-start').click();
  await expect(page.getByTestId('dialogue')).toBeVisible();
  for (let k = 0; k < 20 && !(await page.getByText('Move with the arrow keys.').count()); k++) {
    await page.keyboard.press('Enter');
    await page.waitForTimeout(250);
  }
  await expect(page.getByText('Move with the arrow keys.')).toBeVisible();
  await expect(page.getByText('Move with the left stick or D-pad.')).toHaveCount(0);
});
