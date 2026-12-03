// Scripted full runs with the keyboard (TECH_SPEC §15): one per character, auto-succeed on.
// The test reads the current engine request through the VITE_E2E-only window.__ft hook to decide
// which key to press, and drives the game only with real key presses.
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 900_000 });

type Req = { kind: string; [k: string]: unknown };
declare global {
  interface Window {
    __ft?: { state(): { screen: string; profile: { endingsSeen: string[] } }; request(): Req | null; setSetting(k: string, v: unknown): void };
  }
}

async function req(page: Page): Promise<{ screen: string; r: Req | null; line: string | null }> {
  return page.evaluate(() => ({
    screen: window.__ft!.state().screen,
    r: window.__ft!.request(),
    line: document.querySelector('[data-testid=dialogue]')?.getAttribute('data-line-id') ?? null,
  }));
}

const KEY: Record<string, string> = { A: '1', B: '2', X: '3', Y: '4' };

async function playToEnd(page: Page, prefer: Record<string, string>) {
  const offRequests: string[] = [];
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4173|blob:|data:)/.test(r.url())) offRequests.push(r.url());
  });
  let last = '';
  let same = 0;
  for (let i = 0; i < 3000; i++) {
    const { screen, r, line } = await req(page);
    const sig = JSON.stringify([screen, line, r]);
    same = sig === last ? same + 1 : 0;
    last = sig;
    if (same > 60) throw new Error(`stuck on ${sig.slice(0, 300)}`);
    if (screen === 'title' && i > 5) break;
    if (!r) {
      await page.keyboard.press('Enter');
      continue;
    }
    switch (r.kind) {
      case 'choice': {
        const opts = r.options as { id: string; slot: string }[];
        const want = opts.find((o) => o.id === prefer[r.id as string]) ?? opts[0]!;
        await page.keyboard.press(KEY[want.slot]!);
        break;
      }
      case 'scienceCue':
        await page.keyboard.press('e');
        break;
      case 'science': {
        const p = r.puzzle as { answers: { slot: string; eliminated: boolean }[] };
        const free = p.answers.filter((a) => !a.eliminated);
        await page.keyboard.press(KEY[free[0]!.slot]!);
        break;
      }
      case 'qte':
        await page.waitForTimeout(250); // auto-succeed animation
        break;
      case 'lines':
        // A completes the typed line, A again advances.
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        break;
      default:
        await page.keyboard.press('Enter');
        await page.waitForTimeout(30);
    }
  }
  expect(offRequests, 'no request may leave the origin').toEqual([]);
}

for (const who of ['rowan', 'morgan', 'ellis'] as const) {
  test(`full story run as ${who} (keyboard, auto-succeed)`, async ({ page }) => {
    await page.goto('./');
    await page.waitForFunction(() => !!window.__ft);
    await page.evaluate(() => window.__ft!.setSetting('autoSucceedQte', true));
    await page.getByTestId('title-new').click();
    await page.getByTestId('mode-story').click();
    await page.getByTestId(`select-${who}`).click();
    await page.getByTestId('confirm-start').click();
    await playToEnd(page, { CHECKPOINT: 'CHECKPOINT_B' });
    const ends = await page.evaluate(() => window.__ft!.state().profile.endingsSeen);
    expect(ends.some((e) => e.startsWith(who))).toBe(true);
  });
}

test('demo run reaches an ending', async ({ page }) => {
  await page.goto('./');
  await page.waitForFunction(() => !!window.__ft);
  await page.evaluate(() => window.__ft!.setSetting('autoSucceedQte', true));
  await page.getByTestId('title-new').click();
  await page.getByTestId('mode-demo').click();
  await page.getByTestId('select-morgan').click();
  await page.getByTestId('confirm-start').click();
  await playToEnd(page, {});
});
