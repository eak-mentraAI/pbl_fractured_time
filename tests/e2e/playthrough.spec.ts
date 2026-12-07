// Scripted runs with the keyboard (TECH_SPEC §15, WP-12, WP-20, FIX-9): a full story run and a demo run
// for each girl, on WebKit (the iPad's engine), auto-succeed QTEs and reduced motion for speed.
// The test reads the current engine request through the VITE_E2E-only window.__ft hook to decide
// which key to press, and drives the game only with real key presses. Each run must reach an ending
// screen and record it in the profile; running out of steps is a failure.
import { expect, test, type Page } from '@playwright/test';
import { gameReady, newRun, noForeign, watchRequests, type Req } from './helpers';
import { pack } from '../../src/content/index';

test.describe.configure({ timeout: 900_000 });

async function req(page: Page): Promise<{ screen: string; r: Req | null; line: string | null }> {
  return page.evaluate(() => ({
    screen: window.__ft!.state().screen,
    r: window.__ft!.request(),
    line: document.querySelector('[data-testid=dialogue]')?.getAttribute('data-line-id') ?? null,
  }));
}

const KEY: Record<string, string> = { A: '1', B: '2', X: '3', Y: '4' };

/** On the ending screen, move focus to the "home" button with the arrow keys and press it. */
let sawSecretPage = false;
let sawGold = false;

async function homeFromEnding(page: Page) {
  // D22: a run that earned the secret journal page sees it first; Continue goes on to the recap.
  if (await page.getByTestId('secret-page').count()) {
    sawSecretPage = true;
    sawGold = (await page.getByTestId('gold-badge').count()) > 0;
    // The whole page fits: Continue can be reached on an iPad and on a small phone.
    const size = page.viewportSize()!;
    for (const v of [{ width: 667, height: 375 }, size]) {
      await page.setViewportSize(v);
      await expect(page.getByTestId('secret-continue')).toBeInViewport({ ratio: 1 });
      await expect(page.locator('.secret-head .recap-heading')).toBeInViewport({ ratio: 1 });
      if (process.env.PT_SHOTS) await page.screenshot({ path: `${process.env.PT_SHOTS}/secret-${v.width}.png` });
    }
    await page.waitForTimeout(500);
    await page.keyboard.press('Enter');
    await page.getByTestId('recap-title').waitFor();
  }
  const focused = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.dataset.testid ?? '');
  if (!(await focused()).startsWith('recap-')) await page.keyboard.press('Enter'); // first A focuses the buttons
  for (let i = 0; i < 6 && (await focused()) !== 'recap-home'; i++) await page.keyboard.press(i < 3 ? 'ArrowDown' : 'ArrowRight');
  if ((await focused()) === 'recap-home') await page.keyboard.press('Enter');
}

/**
 * Plays until an ending screen is shown and the game is back at the title. Returns the ending.
 * Throws if it gets stuck or runs out of steps before reaching an ending.
 */
async function playToEnd(page: Page, prefer: Record<string, string>, maxSteps = 3000): Promise<string> {
  let last = '';
  let since = Date.now();
  let ending: string | null = null;
  for (let i = 0; i < maxSteps; i++) {
    const { screen, r, line } = await req(page);
    const sig = JSON.stringify([screen, line, r]);
    if (sig !== last) since = Date.now();
    else {
      // Choices and answers ignore presses until they are fully shown (and a held key must be
      // released first), so give the same screen a moment before pressing again.
      if (Date.now() - since > 20_000) throw new Error(`stuck on ${sig.slice(0, 300)}`);
      await page.waitForTimeout(100);
    }
    if (process.env.PT_DEBUG && sig !== last) console.log(i, sig.slice(0, 160));
    last = sig;
    if (r?.kind === 'ending') ending = r.ending as string;
    if (screen === 'title' && i > 5) {
      if (!ending) throw new Error('back at the title without reaching an ending');
      return ending;
    }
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
      case 'scienceResult':
        if (process.env.PT_SHOTS && r.star && (await page.getByTestId('science-helped').count())) {
          await page.screenshot({ path: `${process.env.PT_SHOTS}/result.png` });
          await page.getByTestId('hud-compass').click();
          await page.getByTestId('meter-stars').scrollIntoViewIfNeeded();
          await page.screenshot({ path: `${process.env.PT_SHOTS}/compass.png` });
          await page.getByTestId('compass-close').click();
        }
        await page.keyboard.press('Enter');
        break;
      case 'scienceCue':
        await page.keyboard.press('e');
        break;
      case 'science': {
        const p = r.puzzle as {
          id: string;
          answers: { slot: string; eliminated: boolean }[];
          tally?: { answer: number[]; filled: number[] };
        };
        if (p.tally) {
          // The counting screen (D23), by keyboard: Right / Left pick a box, Up / Down change it, Enter checks.
          // prefer.__right fills in the right counts; otherwise every box stays at 0 (wrong).
          if (prefer.__right) {
            const open = p.tally.answer.map((_, i) => i).filter((i) => !p.tally!.filled.includes(Math.floor(i / 2)));
            const current = () => page.evaluate(() => [...document.querySelectorAll('.tally-box')].findIndex((x) => x.classList.contains('current')));
            for (const i of open) {
              for (let n = 0; n < 8 && (await current()) !== i; n++) await page.keyboard.press('ArrowRight');
              const now = Number(await page.getByTestId(`tally-${i}`).innerText());
              const by = p.tally.answer[i]! - now;
              for (let n = 0; n < Math.abs(by); n++) await page.keyboard.press(by > 0 ? 'ArrowUp' : 'ArrowDown');
            }
          }
          await page.waitForTimeout(300); // Check ignores presses until the puzzle has been on screen a moment
          await page.keyboard.press('Enter');
          break;
        }
        const free = p.answers.filter((a) => !a.eliminated);
        // prefer.__right: always pick the right answer (to earn the secret page).
        const pz = pack.puzzles[p.id as keyof typeof pack.puzzles];
        const want =
          prefer.__right && 'answers' in pz ? free.find((a) => pz.answers[a.slot as 'A' | 'B' | 'X'].verdict === 'correct') : undefined;
        await page.keyboard.press(KEY[(want ?? free[0]!).slot]!);
        break;
      }
      case 'qte':
        await page.waitForTimeout(250); // auto-succeed animation
        break;
      case 'ending':
        await homeFromEnding(page);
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
  throw new Error(`ran out of steps (${maxSteps}) before reaching an ending`);
}

async function start(page: Page, who: 'rowan' | 'morgan' | 'ellis', mode: 'story' | 'demo') {
  await page.goto('./');
  await gameReady(page);
  await page.evaluate(() => {
    window.__ft!.setSetting('autoSucceedQte', true);
    window.__ft!.setSetting('reducedMotion', true);
  });
  await newRun(page, who, mode);
}

const FULL_ENDINGS = ['home_early', 'observer', 'protector', 'stranded', 'stuck'];

for (const who of ['rowan', 'morgan', 'ellis'] as const) {
  for (const mode of ['story', 'demo'] as const) {
    test(`${mode} run as ${who} reaches an ending (keyboard, auto-succeed)`, async ({ page, context, browserName }) => {
      test.skip(browserName !== (process.env.PT_BROWSER ?? 'webkit'), 'full runs are long; they run on WebKit, the iPad engine');
      const foreign = watchRequests(context);
      await start(page, who, mode);
      const ending = await playToEnd(page, mode === 'story' ? { CHECKPOINT: 'CHECKPOINT_B' } : {});
      expect(FULL_ENDINGS).toContain(ending);
      const seen = await page.evaluate(() => window.__ft!.state().profile.endingsSeen);
      expect(seen).toContain(`${who}:${ending}`);
      noForeign(foreign);
    });
  }
}

// D22: getting every science answer right on the first try earns the secret journal page; it shows
// before the recap and stays in the journal afterwards.
test('a run with every first try right shows the secret journal page, then keeps it in the journal', async ({ page, browserName }) => {
  test.skip(browserName !== (process.env.PT_BROWSER ?? 'webkit'), 'full runs are long; they run on WebKit, the iPad engine');
  await start(page, 'morgan', 'demo');
  sawSecretPage = false;
  await playToEnd(page, { __right: '1' });
  expect(sawSecretPage).toBe(true);
  const earned = await page.evaluate(() => window.__ft!.state().profile.secretPageSeen);
  expect(earned).toContain('morgan');
  // D24: every ⭐ and never caught, so the page is gold.
  expect(sawGold).toBe(true);
  expect(await page.evaluate(() => window.__ft!.state().profile.goldPageSeen)).toContain('morgan');
  // It stays in the journal: Field Notes → Archive shows the page.
  await page.getByTestId('title-notes').click();
  await page.getByTestId('notes-tab-archive').click();
  await expect(page.getByTestId('archive-secret')).toBeVisible();
  await expect(page.getByTestId('archive-secret')).toContainText(pack.secretPage.title);
  await expect(page.getByTestId('archive-secret').getByTestId('gold-badge')).toBeVisible();
});

test('proof the test can fail: a run capped at 10 steps does not count as finished', async ({ page, browserName }) => {
  test.skip(browserName !== 'chromium', 'one browser is enough to show the test is not vacuous');
  test.fail(true, 'expected to fail: 10 steps cannot reach an ending');
  await start(page, 'rowan', 'demo');
  await playToEnd(page, {}, 10);
});
