// iPhone in landscape (WebKit, touch only). Plays by tapping from the title to the first choice and
// through the first science puzzle, and on every screen on the way checks that:
//   - nothing visible is cut off by the screen edge (text inside a scrolling panel may scroll)
//   - the page itself never scrolls sideways
//   - every button is inside the screen, at least 56 × 56, and not covered by something else
//     (the middle of the button is the button, checked with elementFromPoint)
//   - no text is under 17 px (the phone floor; the iPad keeps 20 px, see a11y.spec.ts)
// The game is driven only with taps; window.__ft is read to know what is on screen.
import { devices, expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 300_000 });

type Req = { kind: string; [k: string]: unknown };
type Snap = { screen: string; nodeId: string | null; r: Req | null };

const PHONES = [
  { name: 'iPhone SE', device: devices['iPhone SE landscape']! },
  { name: 'iPhone 15 Pro Max', device: devices['iPhone 15 Pro Max landscape']! },
];

const snap = (page: Page): Promise<Snap> =>
  page.evaluate(() => {
    const ft = (
      window as unknown as {
        __ft: { state(): { screen: string; nodeId: string | null }; request(): Req | null };
      }
    ).__ft;
    const s = ft.state();
    return { screen: s.screen, nodeId: s.nodeId, r: ft.request() };
  });

/** Runs in the page: every layout problem on the current screen. */
function auditPhone(): string[] {
  const out = new Set<string>();
  const ui = document.getElementById('ui')!;
  const W = innerWidth;
  const H = innerHeight;
  const name = (el: Element) =>
    `${el.tagName.toLowerCase()}${typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : ''} "${(el.textContent ?? '').trim().slice(0, 24)}"`;
  /** The nearest scrolling panel around an element, if any. */
  const scroller = (el: Element): Element | null => {
    for (let e = el.parentElement; e && e !== ui; e = e.parentElement) {
      const o = getComputedStyle(e).overflowY;
      if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1) return e;
    }
    return null;
  };
  const shown = (el: Element) => {
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  };
  const outside = (r: DOMRect) => r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1;

  if (document.documentElement.scrollWidth > W + 1)
    out.add(`page scrolls sideways (${document.documentElement.scrollWidth} > ${W})`);

  // Text: inside the screen unless it sits in a scrolling panel; at least 17 px.
  const texts: { el: Element; rects: DOMRect[] }[] = [];
  const walker = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? '').trim();
    if (!text) continue;
    const el = n.parentElement!;
    if (!shown(el)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    const rects = [...range.getClientRects()];
    if (!rects.length) continue;
    if (!el.closest('.toast, .date-banner')) {
      // Text scrolled out of its panel is hidden: keep only the part inside the panel.
      const sc = scroller(el)?.getBoundingClientRect();
      const seen = sc
        ? rects
            .map(
              (q) =>
                new DOMRect(
                  q.left,
                  Math.max(q.top, sc.top),
                  q.width,
                  Math.min(q.bottom, sc.bottom) - Math.max(q.top, sc.top),
                ),
            )
            .filter((q) => q.height > 0)
        : rects;
      texts.push({ el, rects: seen });
    }
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 16.5) out.add(`text ${size.toFixed(1)}px < 17px: ${name(el)}`);
    if (!scroller(el) && rects.some(outside)) out.add(`text cut off by the screen edge: ${name(el)}`);
  }

  // Buttons: in the screen (or scrolled into view in their panel), big enough, on top.
  for (const b of ui.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height || !shown(b)) continue;
    if (r.width < 55.5 || r.height < 55.5)
      out.add(`button ${Math.round(r.width)}×${Math.round(r.height)} < 56×56: ${name(b)}`);
    const sc = scroller(b);
    if (sc) {
      const s = sc.getBoundingClientRect();
      if (r.top < s.top - 1 || r.bottom > s.bottom + 1) continue; // scrolled out of view: reachable by scrolling
    } else if (outside(r)) {
      out.add(`button cut off by the screen edge: ${name(b)}`);
      continue;
    }
    const x = Math.min(Math.max(r.left + r.width / 2, 0), W - 1);
    const y = Math.min(Math.max(r.top + r.height / 2, 0), H - 1);
    const hit = document.elementFromPoint(x, y);
    if (!hit || !(b === hit || b.contains(hit)))
      out.add(`button covered by ${hit ? name(hit) : 'nothing'}: ${name(b)}`);
    // Text spilling out of its button (a button that scrolls, like a character panel, may hold more;
    // badges placed on purpose over the edge, like the journal stamp, are not text spill).
    const bo = getComputedStyle(b).overflowY;
    if (bo !== 'auto' && bo !== 'scroll') {
      for (const t of texts) {
        if (!b.contains(t.el)) continue;
        let placed = false;
        for (let e: Element | null = t.el; e && e !== b; e = e.parentElement)
          if (getComputedStyle(e).position === 'absolute') placed = true;
        if (placed) continue;
        if (
          t.rects.some(
            (q) =>
              q.left < r.left - 2 || q.right > r.right + 2 || q.top < r.top - 2 || q.bottom > r.bottom + 2,
          )
        )
          out.add(`text too big for the button: ${name(b)}`);
      }
    }
    // No button sits on top of text it does not own (the QTE d-pad over the arrows, for example).
    for (const t of texts) {
      if (b.contains(t.el) || t.el.contains(b)) continue;
      // 4 px slack: tilted paper cards (rotate) make their boxes a little larger than what is drawn.
      if (
        t.rects.some(
          (q) => q.left < r.right - 4 && q.right > r.left + 4 && q.top < r.bottom - 4 && q.bottom > r.top + 4,
        )
      )
        out.add(`button on top of text ${name(t.el)}: ${name(b)}`);
    }
    // The date banner and toasts let taps through, but they must not hide a button either.
    for (const t of ui.querySelectorAll('.date-banner, .toast')) {
      const q = t.getBoundingClientRect();
      if (q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top)
        out.add(`button hidden under ${name(t)}: ${name(b)}`);
    }
  }
  return [...out];
}

for (const phone of PHONES) {
  test.describe(`${phone.name} landscape`, () => {
    test.use({
      viewport: phone.device.viewport,
      deviceScaleFactor: phone.device.deviceScaleFactor,
      isMobile: true,
      hasTouch: true,
      userAgent: phone.device.userAgent,
    });

    test('touch only: title to the first choice and a science puzzle', async ({ page, browserName }) => {
      test.skip(browserName !== 'webkit', 'iPhone runs Safari (WebKit)');
      const problems: string[] = [];
      const audit = async (screen: string) => {
        // Let entry animations settle before measuring.
        await page.evaluate(() =>
          Promise.race([
            Promise.all(
              document
                .getAnimations()
                .filter((x) => x.effect?.getTiming().iterations !== Infinity)
                .map((x) => x.finished.catch(() => undefined)),
            ),
            new Promise((res) => setTimeout(res, 2000)),
          ]),
        );
        problems.push(...(await page.evaluate(auditPhone)).map((p) => `${screen}: ${p}`));
      };

      await page.goto('./');
      await page.waitForFunction(() => {
        const ft = (window as unknown as { __ft?: { state(): { screen: string } } }).__ft;
        return !!ft && ft.state().screen === 'title';
      });
      await expect(page.locator('.rotate-card'), 'no "turn sideways" card in landscape').toBeHidden();
      await audit('title');

      await page.getByTestId('title-new').tap();
      await expect(page.getByTestId('mode-story')).toBeVisible();
      await audit('new journey');
      await page.getByTestId('mode-story').tap();
      await expect(page.getByTestId('select')).toBeVisible();
      await audit('character select');
      const art = await page
        .locator('.select-art')
        .evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
      for (const h of art)
        expect(h, 'each girl stays visible on character select').toBeGreaterThanOrEqual(80);
      await page.getByTestId('select-morgan').tap();
      await expect(page.getByTestId('confirm-start')).toBeVisible();
      await audit('confirm');
      await page.getByTestId('confirm-start').tap();

      // ---- the run, by taps only
      const seen = new Set<string>();
      let last = '';
      let same = 0;
      let done = false;
      for (let i = 0; i < 1500 && !done; i++) {
        const { screen, nodeId, r } = await snap(page);
        const sig = JSON.stringify([screen, nodeId, r]);
        same = sig === last ? same + 1 : 0;
        last = sig;
        if (same > 60) throw new Error(`stuck on ${sig.slice(0, 300)}`);
        if (screen !== 'play' || !r) {
          await page.waitForTimeout(100);
          continue;
        }
        switch (r.kind) {
          case 'lines': {
            const d = page.getByTestId('dialogue');
            if (!(await d.isVisible())) {
              await page.waitForTimeout(100);
              break;
            }
            const portrait = (await page.locator('.dialogue.with-portrait').count()) > 0;
            const key = portrait ? 'dialogue with portrait' : 'dialogue';
            if (!seen.has(key)) {
              seen.add(key);
              await audit(key);
            }
            await d.tap({ position: { x: 30, y: 20 } });
            await page.waitForTimeout(60);
            break;
          }
          case 'card':
            await page.getByTestId('card-continue').tap();
            break;
          case 'notice':
            await page.getByTestId('notice-continue').tap();
            break;
          case 'contentNote':
          case 'prompt':
          case 'offerRecovery':
            await page.locator('[data-testid$="-yes"]').first().tap();
            await page.waitForTimeout(200);
            break;
          case 'choice': {
            await page.locator('.choice-card').first().waitFor();
            if (!seen.has('choice')) {
              seen.add('choice');
              await audit('choice');
            }
            const opts = r.options as { id: string; slot: string }[];
            await page.getByTestId(`choice-${opts[0]!.slot}`).tap();
            await page.waitForTimeout(150);
            break;
          }
          case 'qte': {
            // The practice run waits for each arrow: tap it on the on-screen d-pad.
            if (!seen.has('qte')) {
              seen.add('qte');
              await page.locator('.qte-seq .qte-glyph.current').waitFor({ timeout: 10_000 });
              await audit('qte');
            }
            const arrow = await page
              .locator('.qte-seq .qte-glyph.current')
              .textContent({ timeout: 500 })
              .catch(() => null);
            const action = { '↑': 'NAV_UP', '↓': 'NAV_DOWN', '←': 'NAV_LEFT', '→': 'NAV_RIGHT' }[
              arrow?.trim() ?? ''
            ];
            if (action) await page.getByTestId(`qte-key-${action}`).tap();
            await page.waitForTimeout(150);
            break;
          }
          case 'scienceCue': {
            const cue = page.getByTestId('science-cue');
            await audit('science cue');
            // The cue pulses (never "stable"), so tap its middle on the touch screen directly.
            const box = (await cue.boundingBox())!;
            await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
            await page.waitForTimeout(200);
            break;
          }
          case 'science': {
            await expect(page.getByTestId('science')).toBeVisible();
            if (!seen.has('science')) {
              seen.add('science');
              await page.waitForTimeout(800);
              await audit('science question');
            }
            const pz = r.puzzle as { answers: { slot: string; eliminated: boolean }[] };
            const free = pz.answers.filter((a) => !a.eliminated);
            const answer = page.getByTestId(`answer-${free[0]!.slot}`);
            await answer.scrollIntoViewIfNeeded();
            await answer.tap();
            await page.waitForTimeout(150);
            break;
          }
          case 'scienceResult': {
            await expect(page.getByTestId('science-result')).toBeVisible();
            await audit('science result');
            const go = page.getByTestId('science-continue');
            await go.scrollIntoViewIfNeeded();
            await expect(go).toBeInViewport();
            done = true;
            break;
          }
          default:
            await page.waitForTimeout(100);
        }
      }
      expect(done, 'the run reached a science result').toBe(true);
      expect([...seen]).toEqual(
        expect.arrayContaining(['dialogue with portrait', 'choice', 'qte', 'science']),
      );
      expect(problems, problems.join('\n')).toEqual([]);
    });
  });
}
