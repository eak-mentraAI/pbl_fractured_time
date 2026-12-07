// D23: every chemistry puzzle has a button for the whole periodic table. The puzzle's elements are lit up,
// and the Close button can be pressed (it once sat under the HUD compass).
import { expect, test } from '@playwright/test';
import { gameReady, newRun } from './helpers';

test('the periodic table opens from the first chemistry puzzle and closes again', async ({ page }) => {
  await page.goto('./');
  await gameReady(page);
  await newRun(page, 'rowan', 'story');
  for (let k = 0; k < 60 && !(await page.getByTestId('science').count()); k++) {
    const cue = page.getByTestId('science-cue');
    // The cue pulses (never "stable"), so click its middle directly, like the phone test does.
    if (await cue.count()) {
      const box = (await cue.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    } else await page.keyboard.press('Enter');
    await page.waitForTimeout(200);
  }
  await page.getByTestId('periodic-open').click();
  await expect(page.locator('.pt-cell')).toHaveCount(118);
  await expect(page.getByTestId('pt-Fe')).toHaveClass(/lit/);
  await expect(page.getByTestId('pt-Au')).not.toHaveClass(/lit/);
  await page.getByTestId('pt-Na').click();
  await expect(page.getByTestId('periodic-pick')).toContainText('Sodium');
  await page.getByTestId('periodic-close').click();
  await expect(page.getByTestId('periodic')).toHaveCount(0);
  await expect(page.getByTestId('answer-A')).toBeVisible();
});
