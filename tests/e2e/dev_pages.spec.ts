// Dev-only test pages (FIX-9; WP-03, WP-07, review 03-F10), served by the Vite dev server on :5174.
// - stage: 50 scene changes leave no tweens or timer events behind
// - input: keyboard and touch both reach the page as actions, with glyphs
// - qte: every QTE in the game can be won with the keyboard; a sequence can be won by touch
import { expect, test, type Page } from '@playwright/test';

const DEV = 'http://localhost:5174/dev/';

type Counts = { tweens: number; timers: number; layers: number };
type View = {
  phase: string;
  expect?: string;
  watcherLooking?: boolean;
  zone?: { marker: number; from: number; to: number };
};
declare global {
  interface Window {
    __stageDev?: { ready(): boolean; show(v: unknown): void; views(n: number): unknown[]; counts(): Counts };
    __inputDev?: { events(): { action: string; down: boolean; device: string }[]; glyphs(): string };
    __qteDev?: {
      ids(): string[];
      start(id: string, s?: { timerMultiplier?: number; holdToConfirm?: boolean; autoSucceed?: boolean }): void;
      view(): View | null;
      outcome(): boolean | null;
    };
  }
}

test.describe('dev pages', () => {
  test.skip(({ browserName }) => browserName !== 'chromium', 'logic checks; one browser is enough');

  test('stage: 50 scene changes return tweens and timers to the baseline', async ({ page }) => {
    await page.goto(`${DEV}stage.html`);
    await page.waitForFunction(() => window.__stageDev?.ready());
    const plain = { bg: 'u01_paper', cast: [], fx: [], camera: 'still', transition: 'cut' };
    await page.evaluate((v) => window.__stageDev!.show(v), plain);
    await page.waitForTimeout(1500);
    const baseline = await page.evaluate(() => window.__stageDev!.counts());

    // 50 changes, many cut short mid-transition, with looping camera moves, vortex and lantern.
    const views = await page.evaluate(() => window.__stageDev!.views(50));
    let peak = 0;
    for (const [i, v] of views.entries()) {
      await page.evaluate((x) => window.__stageDev!.show(x), v);
      await page.waitForTimeout(i % 5 === 0 ? 900 : 120);
      peak = Math.max(peak, (await page.evaluate(() => window.__stageDev!.counts())).tweens);
    }
    expect(peak, 'the views really started looping tweens').toBeGreaterThan(baseline.tweens);

    await page.evaluate((v) => window.__stageDev!.show({ ...v, bg: 'u01_paper', transition: 'cut' }), plain);
    await page.evaluate((v) => window.__stageDev!.show(v), { ...plain, bg: 'p01_research_site' });
    await page.evaluate((v) => window.__stageDev!.show(v), plain);
    await page.waitForTimeout(2500);
    const after = await page.evaluate(() => window.__stageDev!.counts());
    expect({ tweens: after.tweens, timers: after.timers }).toEqual({ tweens: baseline.tweens, timers: baseline.timers });
  });

  test('input: keyboard and touch both arrive as actions', async ({ page }) => {
    await page.goto(`${DEV}input.html`);
    await page.waitForFunction(() => !!window.__inputDev);
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Enter');
    const btn = page.locator('[data-testid=touch-pad] [data-action=EVADE]');
    await btn.dispatchEvent('pointerdown');
    await btn.dispatchEvent('pointerup');
    const events = await page.evaluate(() => window.__inputDev!.events());
    expect(events).toEqual(
      expect.arrayContaining([
        { action: 'NAV_UP', down: true, device: 'keyboard' },
        { action: 'CONFIRM', down: true, device: 'keyboard' },
        { action: 'EVADE', down: true, device: 'touch' },
        { action: 'EVADE', down: false, device: 'touch' },
      ]),
    );
    await expect(page.locator('tr[data-action=CONFIRM]')).toContainText('Enter');
  });

  const KEY: Record<string, string> = {
    NAV_UP: 'ArrowUp',
    NAV_DOWN: 'ArrowDown',
    NAV_LEFT: 'ArrowLeft',
    NAV_RIGHT: 'ArrowRight',
    CONFIRM: 'Enter',
    INTERACT: 'e',
  };

  /** Plays the running QTE by reading its view and pressing real keys (or touch buttons). */
  async function play(page: Page, via: 'keyboard' | 'touch'): Promise<boolean | null> {
    let holding = false;
    const press = async (action: string) => {
      if (via === 'keyboard') return page.keyboard.press(KEY[action]!);
      const b = page.locator(`[data-testid=touch-pad] [data-action=${action}]`);
      await b.dispatchEvent('pointerdown');
      await b.dispatchEvent('pointerup');
    };
    for (let i = 0; i < 3000; i++) {
      const out = await page.evaluate(() => window.__qteDev!.outcome());
      if (out !== null) {
        if (holding) await page.keyboard.up('ArrowRight');
        return out;
      }
      const v = await page.evaluate(() => window.__qteDev!.view());
      if (!v || v.phase !== 'running') {
        await page.waitForTimeout(20);
        continue;
      }
      if (v.watcherLooking !== undefined) {
        // Stealth: move while they look away, freeze when they look.
        if (!v.watcherLooking && !holding) await page.keyboard.down('ArrowRight');
        if (v.watcherLooking && holding) await page.keyboard.up('ArrowRight');
        holding = !v.watcherLooking;
        await page.waitForTimeout(10);
      } else if (v.zone) {
        const mid = (v.zone.from + v.zone.to) / 2;
        const half = (v.zone.to - v.zone.from) / 2;
        if (Math.abs(v.zone.marker - mid) < half * 0.6) await press('CONFIRM');
      } else if (v.expect) {
        await press(v.expect);
      }
    }
    return null;
  }

  test('qte: every QTE in the game can be won with the keyboard', async ({ page }) => {
    test.setTimeout(300_000);
    await page.goto(`${DEV}qte.html`);
    await page.waitForFunction(() => !!window.__qteDev);
    const ids = await page.evaluate(() => window.__qteDev!.ids());
    expect(ids.length).toBeGreaterThan(5);
    const results: Record<string, boolean | null> = {};
    for (const id of ids) {
      await page.evaluate((x) => window.__qteDev!.start(x, { timerMultiplier: 2, autoSucceed: false, holdToConfirm: false }), id);
      results[id] = await play(page, 'keyboard');
    }
    expect(results).toEqual(Object.fromEntries(ids.map((id) => [id, true])));
  });

  test('qte: a sequence can be won by touch alone', async ({ page }) => {
    await page.goto(`${DEV}qte.html`);
    await page.waitForFunction(() => !!window.__qteDev);
    await page.evaluate(() => window.__qteDev!.start('TUT_PRACTICE', { timerMultiplier: 2, autoSucceed: false }));
    expect(await play(page, 'touch')).toBe(true);
  });
});
