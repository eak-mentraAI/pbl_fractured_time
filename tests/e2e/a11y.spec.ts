// Accessibility pass (FIX-7; WP-08/13 evidence for 05-F10). Plays a real keyboard run to the
// checkpoint and visits title, character select, dialogue, a choice, a science question and result,
// a QTE, the recap, Field Notes and Settings in four modes: default, high contrast, text ×1.5 and both.
//   - high contrast: every visible text node reaches 7:1 against a solid background
//   - Normal text size: no text node under 20 px
//   - every button is at least 56 × 56
//   - text ×1.5: the character art stays visible
//   - on open, the recap title and the science verdict are inside the viewport (and focused)
//   - keyboard only can scroll to the last line of the longest Archive record
//   - touch only can go back from character select and fast-forward read lines
// It also checks the FIX-6 presentation fixes that this run passes through (warn-only feedback,
// the right answer after two wrong tries, the physics mark, staged prompts one at a time, Archive labels).
// The game is driven only with real key presses and taps; window.__ft is read to know what is on screen
// and to change settings, exactly as a player would in Settings.
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 900_000 });

type Req = { kind: string; [k: string]: unknown };
type Snap = { screen: string; nodeId: string | null; r: Req | null };
type Mode = { name: string; hc: boolean; ts: number };

const MODES: Mode[] = [
  { name: 'default', hc: false, ts: 1 },
  { name: 'high contrast', hc: true, ts: 1 },
  { name: 'text x1.5', hc: false, ts: 1.5 },
  { name: 'high contrast + text x1.5', hc: true, ts: 1.5 },
];
const DEFAULT = MODES[0]!;
const BOTH = MODES[3]!;
const KEY: Record<string, string> = { A: '1', B: '2', X: '3', Y: '4' };
const C3_PROMPTS = ['Over the rubble!', 'Across the ditch!', 'Into the tall grass!'];

const snap = (page: Page): Promise<Snap> =>
  page.evaluate(() => {
    const ft = (window as unknown as { __ft: { state(): { screen: string; nodeId: string | null }; request(): Req | null } }).__ft;
    const s = ft.state();
    return { screen: s.screen, nodeId: s.nodeId, r: ft.request() };
  });

const setSetting = (page: Page, k: string, v: unknown) =>
  page.evaluate(([k, v]) => (window as unknown as { __ft: { setSetting(k: string, v: unknown): void } }).__ft.setSetting(k as string, v), [k, v] as const);

async function frames(page: Page, n = 3) {
  await page.evaluate((n) => new Promise<void>((res) => {
    let i = 0;
    const f = () => (++i >= n ? res() : requestAnimationFrame(f));
    requestAnimationFrame(f);
  }), n);
}

async function setMode(page: Page, m: Mode) {
  await setSetting(page, 'highContrast', m.hc);
  await setSetting(page, 'textSize', m.ts);
  await frames(page);
}

/** Runs in the page: every problem with text size, contrast and button size on the current screen. */
function auditPage({ hc, normal }: { hc: boolean; normal: boolean }): string[] {
  type C = { r: number; g: number; b: number; a: number };
  const out = new Set<string>();
  const parse = (c: string): C | null => {
    const m = c.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const p = m[1]!.split(/[\s,/]+/).filter(Boolean).map(Number);
    return { r: p[0]!, g: p[1]!, b: p[2]!, a: p[3] ?? 1 };
  };
  const over = (f: C, b: C): C => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
  const lum = (c: C) => {
    const ch = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  };
  const ratio = (a: C, b: C) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number];
    return (x + 0.05) / (y + 0.05);
  };
  const ui = document.getElementById('ui')!;
  const name = (el: Element) => `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : ''}`;
  const opacity = (el: Element | null) => {
    let o = 1;
    for (let e = el; e && e !== ui; e = e.parentElement) o *= parseFloat(getComputedStyle(e).opacity);
    return o;
  };
  /** The solid colour behind an element, or a reason why there is none. */
  const background = (el: Element): C | string => {
    const layers: C[] = [];
    for (let e: Element | null = el; e && e !== ui; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage !== 'none') return `picture or gradient behind (${name(e)})`;
      const c = parse(cs.backgroundColor);
      if (c && c.a > 0) {
        layers.push(c);
        if (c.a >= 0.999) {
          let bg = layers.pop()!;
          while (layers.length) bg = over(layers.pop()!, bg);
          return bg;
        }
      }
    }
    return 'no solid background (text over the picture)';
  };
  const walker = document.createTreeWalker(ui, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = (n.textContent ?? '').trim();
    if (!text) continue;
    const el = n.parentElement!;
    const range = document.createRange();
    range.selectNodeContents(n);
    if (!range.getClientRects().length) continue; // not displayed
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') continue;
    const fg = parse(cs.color);
    if (!fg) continue;
    const alpha = fg.a * opacity(el);
    if (alpha < 0.01) continue; // the not-yet-typed part of a line
    const label = `"${text.slice(0, 30)}" in ${name(el)}`;
    if (normal && parseFloat(cs.fontSize) < 19.5) out.add(`text ${parseFloat(cs.fontSize).toFixed(1)}px < 20px: ${label}`);
    if (hc) {
      const bg = background(el);
      if (typeof bg === 'string') out.add(`contrast: ${bg}: ${label}`);
      else {
        const r = ratio(over({ ...fg, a: alpha }, bg), bg);
        if (r < 7) out.add(`contrast ${r.toFixed(2)}:1 < 7:1: ${label}`);
      }
    }
  }
  for (const b of ui.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') continue;
    if (r.width < 55.5 || r.height < 55.5) out.add(`button ${Math.round(r.width)}×${Math.round(r.height)} < 56×56: ${name(b)} "${(b.textContent ?? '').trim().slice(0, 20)}"`);
  }
  return [...out];
}

const problems: string[] = [];
async function audit(page: Page, screen: string, m: Mode) {
  // Measure the settled screen: let entry animations and colour transitions finish (up to 2 s).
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
  const issues = await page.evaluate(auditPage, { hc: m.hc, normal: m.ts === 1 });
  problems.push(...issues.map((i) => `${screen} [${m.name}] ${i}`));
}
async function auditAll(page: Page, screen: string) {
  for (const m of MODES) {
    await setMode(page, m);
    await audit(page, screen, m);
  }
  await setMode(page, DEFAULT);
}

/** Is the element inside the viewport and not under the HUD? */
const inView = (page: Page, testid: string) =>
  page.getByTestId(testid).evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hud = document.querySelector('.hud')?.getBoundingClientRect();
    const underHud = !!hud && r.top < hud.bottom && r.bottom > hud.top && r.left < hud.right && r.right > hud.left;
    return { visible: r.top >= 0 && r.bottom <= innerHeight && r.height > 0, underHud, focused: document.activeElement === el };
  });

/** Answer screens ignore presses until they are fully shown, so press again until the result appears. */
async function pressUntilVisible(page: Page, key: string, testid: string) {
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press(key);
    if (await page.getByTestId(testid).isVisible()) return;
    await page.waitForTimeout(400);
    if (await page.getByTestId(testid).isVisible()) return;
  }
  await expect(page.getByTestId(testid)).toBeVisible();
}

async function pressUntilFocused(page: Page, testid: string, keys: string[]) {
  for (let i = 0; i < 30; i++) {
    const at = await page.evaluate(() => document.activeElement?.getAttribute('data-testid') ?? '');
    if (at === testid) return;
    await page.keyboard.press(keys[i % keys.length]!);
  }
  throw new Error(`keyboard could not reach ${testid}`);
}

test('readable and reachable: screens × modes, keyboard run to the checkpoint', async ({ page }) => {
  problems.length = 0;
  await page.goto('./');
  await page.waitForFunction(() => {
    const ft = (window as unknown as { __ft?: { state(): { screen: string } } }).__ft;
    return !!ft && ft.state().screen === 'title';
  });
  await setSetting(page, 'timerPreset', 'relaxed'); // no choice times out while we measure
  await setSetting(page, 'autoSucceedQte', false);

  // ---- character select (+ art at ×1.5)
  await page.getByTestId('title-new').click();
  await page.getByTestId('mode-story').click();
  await expect(page.getByTestId('select')).toBeVisible();
  await auditAll(page, 'select');
  for (const m of [MODES[2]!, BOTH]) {
    await setMode(page, m);
    const arts = await page.locator('.select-art').evaluateAll((els) =>
      els.map((e) => {
        const r = e.getBoundingClientRect();
        return { h: Math.round(r.height), top: Math.round(r.top), bottom: Math.round(r.bottom) };
      }),
    );
    expect(arts).toHaveLength(3);
    for (const a of arts) {
      expect(a.h, `character art height at ${m.name}`).toBeGreaterThanOrEqual(120);
      expect(a.top).toBeGreaterThanOrEqual(0);
      expect(a.bottom).toBeLessThanOrEqual(820);
    }
  }
  await setMode(page, DEFAULT);
  await page.getByTestId('select-morgan').click();
  await page.getByTestId('confirm-start').click();

  // ---- the run
  const seen = new Set<string>();
  const c3Prompts: string[] = [];
  let ended = false;
  let last = '';
  let same = 0;
  for (let i = 0; i < 4000 && !ended; i++) {
    const { screen, nodeId, r } = await snap(page);
    const sig = JSON.stringify([screen, nodeId, r]);
    same = sig === last ? same + 1 : 0;
    last = sig;
    if (same > 80) throw new Error(`stuck on ${sig.slice(0, 300)}`);
    if (screen !== 'play' || !r) {
      await page.keyboard.press('Enter');
      continue;
    }
    switch (r.kind) {
      case 'lines': {
        if (!seen.has('dialogue') && (await page.getByTestId('dialogue').isVisible())) {
          seen.add('dialogue');
          await auditAll(page, 'dialogue');
        }
        await page.keyboard.press('Enter');
        await page.waitForTimeout(40);
        if ((await snap(page)).r?.kind === 'lines') await page.keyboard.press('Enter');
        break;
      }
      case 'choice': {
        await page.locator('.choice-card').first().waitFor();
        if (!seen.has('choice')) {
          seen.add('choice');
          await auditAll(page, 'choice');
        }
        const opts = r.options as { id: string; slot: string }[];
        const want = r.id === 'CHECKPOINT' ? (opts.find((o) => o.id === 'CHECKPOINT_A') ?? opts[0]!) : opts[0]!;
        if (r.id === 'CHECKPOINT') await setMode(page, BOTH); // the recap must open at the top at ×1.5 too
        await page.keyboard.press(KEY[want.slot]!);
        await page.waitForTimeout(120);
        break;
      }
      case 'scienceCue':
        await page.keyboard.press('e');
        break;
      case 'science': {
        const pz = r.puzzle as { id: string; answers: { slot: string; eliminated: boolean }[] };
        await expect(page.getByTestId('science')).toBeVisible();
        if (pz.id === 'PHYS_SOUND') {
          const title = await page.locator('.science-title').innerText();
          expect(title, 'physics puzzle shows the lever mark').toContain('⚙');
          expect(title).not.toContain('🧪');
        }
        if (pz.id === 'CHEM_INDICATOR' && !seen.has('science')) {
          seen.add('science');
          await auditAll(page, 'science question');
          // A wrong answer says why (D23: H₂O is a compound).
          await pressUntilVisible(page, KEY.B!, 'feedback');
          await expect(page.getByTestId('feedback')).toContainText("Here's why");
          await expect(page.getByTestId('feedback')).toContainText('compound');
          await auditAll(page, 'science feedback');
          // Second wrong try opens the result: open it at high contrast + ×1.5.
          await setMode(page, BOTH);
          await pressUntilVisible(page, KEY.X!, 'science-result');
          await frames(page);
          const v = await inView(page, 'science-verdict');
          expect(v, 'science verdict in view, focused and clear of the HUD on open').toEqual({ visible: true, underHud: false, focused: true });
          await expect(page.getByTestId('science-correct')).toContainText('Fe — iron.');
          await expect(page.getByTestId('science-correct')).toContainText('✓');
          await auditAll(page, 'science result');
          break;
        }
        if ((r.puzzle as { tally?: unknown }).tally) {
          // The counting screen (D23): Check with the boxes as they are.
          if (!seen.has('tally')) {
            seen.add('tally');
            await auditAll(page, 'counting screen');
          }
          await page.keyboard.press('Enter');
          await page.waitForTimeout(150);
          break;
        }
        const free = pz.answers.filter((a) => !a.eliminated);
        await page.keyboard.press(KEY[free[0]!.slot]!);
        await page.waitForTimeout(80);
        break;
      }
      case 'scienceResult': {
        await expect(page.getByTestId('science-result')).toBeVisible();
        const v = await inView(page, 'science-verdict');
        expect(v, `science verdict in view on open (${r.puzzleId})`).toMatchObject({ visible: true, underHud: false });
        if (r.puzzleId === 'PHYS_SOUND') {
          await expect(page.locator('.note-card .stamp')).not.toContainText('🧪');
          await setSetting(page, 'autoSucceedQte', false); // play the staged escape by hand
        }
        await page.keyboard.press('Enter');
        break;
      }
      case 'qte': {
        const spec = r.spec as { id: string };
        if (!seen.has('qte')) {
          seen.add('qte');
          await expect(page.getByTestId('qte')).toBeVisible();
          // 3-2-1 starts fully visible.
          const cd = page.locator('.qte-countdown');
          if (await cd.count()) expect(Number(await cd.evaluate((e) => getComputedStyle(e).opacity))).toBe(1);
          // The practice waits up to 2 s per arrow: measure one mode per arrow, then press it.
          for (const m of MODES) {
            await page.locator('.qte-seq .qte-glyph.current').waitFor({ timeout: 10_000 });
            await setMode(page, m);
            await audit(page, 'qte', m);
            const arrow = await page.locator('.qte-seq .qte-glyph.current').textContent();
            if (m !== MODES[2]) await page.keyboard.press({ '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' }[arrow ?? ''] ?? 'ArrowUp');
            await page.waitForTimeout(150);
          }
          await setMode(page, DEFAULT);
          await expect(page.getByTestId('qte')).toBeHidden({ timeout: 30_000 }); // the practice can't fail
          await setSetting(page, 'autoSucceedQte', true);
          break;
        }
        if (spec.id === 'C3_ESCAPE') {
          await playStaged(page, c3Prompts);
          await setSetting(page, 'autoSucceedQte', true);
          break;
        }
        await page.waitForTimeout(250);
        break;
      }
      case 'ending': {
        await expect(page.getByTestId('ending')).toBeVisible();
        await frames(page);
        const v = await inView(page, 'recap-title');
        expect(v, 'recap title in view and focused on open (text ×1.5)').toMatchObject({ visible: true, focused: true });
        await auditAll(page, 'recap');
        ended = true;
        break;
      }
      default:
        await page.keyboard.press('Enter');
        await page.waitForTimeout(30);
    }
  }
  expect(ended, 'the run reached an ending').toBe(true);
  expect(seen).toEqual(new Set(['dialogue', 'choice', 'science', 'qte']));

  // Staged QTE: one script prompt at a time, in order, never joined.
  expect(c3Prompts.length, `C3_ESCAPE prompts seen: ${c3Prompts.join(' | ')}`).toBeGreaterThanOrEqual(2);
  // Each try starts again at the first prompt; within a try the prompts follow the script order.
  for (let i = 1; i < c3Prompts.length; i++) {
    const [prev, cur] = [C3_PROMPTS.indexOf(c3Prompts[i - 1]!), C3_PROMPTS.indexOf(c3Prompts[i]!)];
    expect(prev, `script prompt: ${c3Prompts[i - 1]}`).toBeGreaterThanOrEqual(0);
    expect(cur, `script prompt: ${c3Prompts[i]}`).toBeGreaterThanOrEqual(0);
    expect(cur > prev || cur === 0, `order: ${c3Prompts.join(' | ')}`).toBe(true);
  }

  // ---- back on the title: title, Settings and Field Notes
  await page.getByTestId('recap-home').click();
  await expect(page.getByTestId('title')).toBeVisible();
  await auditAll(page, 'title');
  // A setting's "?" by keyboard: Enter opens its explanation (measured in every mode), Esc closes it.
  await page.keyboard.press('ArrowDown'); // keyboard focus mode
  await pressUntilFocused(page, 'help-timers', ['ArrowDown', 'ArrowLeft']);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('help-timers')).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#help-timers-text')).toContainText('Normal gives you 12 seconds to choose.');
  await auditAll(page, 'title, Timers help open');
  await page.keyboard.press('Escape');
  await expect(page.locator('#help-timers-text')).toBeHidden();
  await expect(page.getByTestId('title')).toBeVisible();
  await page.getByTestId('title-settings').click();
  await expect(page.getByTestId('settings')).toBeVisible();
  await auditAll(page, 'settings');
  await page.getByTestId('settings-close').click();

  // Field Notes by keyboard only: reach the Archive and scroll to the last line of the longest record.
  for (const m of [DEFAULT, MODES[2]!]) {
    await setMode(page, m);
    await page.keyboard.press('ArrowDown'); // keyboard focus mode
    await pressUntilFocused(page, 'title-notes', ['ArrowDown']);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('field-notes')).toBeVisible();
    await pressUntilFocused(page, 'notes-tab-archive', ['ArrowDown', 'ArrowLeft', 'ArrowLeft', 'ArrowLeft']);
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('archive-count')).toBeVisible();
    const target = await page.locator('.record:not(.locked)').evaluateAll((els) => {
      let best = -1;
      let len = -1;
      els.forEach((e, i) => {
        if ((e.textContent ?? '').length > len) [best, len] = [i, (e.textContent ?? '').length];
      });
      return best;
    });
    expect(target, 'at least one Archive record found').toBeGreaterThanOrEqual(0);
    const lastLine = page.locator('.record:not(.locked)').nth(target).locator('p').last();
    const readable = () =>
      lastLine.evaluate((p) => {
        const body = p.closest('.modal-body')!.getBoundingClientRect();
        const r = p.getBoundingClientRect();
        return r.bottom <= body.bottom + 1 && r.top >= body.top - 1;
      });
    let ok = await readable();
    for (let i = 0; i < 60 && !ok; i++) {
      await page.keyboard.press('ArrowDown');
      await page.waitForTimeout(60);
      ok = await readable();
    }
    expect(ok, `keyboard reaches the last line of the longest Archive record (${m.name})`).toBe(true);
    if (m === DEFAULT) {
      // Lead-in paragraphs are not labelled "✔ Fact".
      const paras = await page.getByTestId('record-paragraph').evaluateAll((ps) =>
        ps.map((p) => ({ fact: !!p.querySelector('.label.fact'), lead: p.querySelector('.label.lead')?.textContent ?? null, text: p.textContent ?? '' })),
      );
      for (const p of paras) if (p.fact) expect(p.text).not.toMatch(/Still debated:|Bigger picture:|Based on fact:/);
      expect(paras.some((p) => p.lead)).toBe(true);
      await auditAll(page, 'field notes');
    }
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('field-notes')).toBeHidden();
  }
  await setMode(page, DEFAULT);

  expect(problems, problems.join('\n')).toEqual([]);
});

/** Play a staged QTE with the keyboard from what is drawn, recording the prompt shown at each moment. */
async function playStaged(page: Page, prompts: string[]) {
  const t0 = Date.now();
  while (Date.now() - t0 < 30_000) {
    const v = await page.evaluate(() => {
      const q = document.querySelector('[data-testid=qte]');
      if (!q) return null;
      const zone = q.querySelector('.qte-zone .zone') as HTMLElement | null;
      const marker = q.querySelector('.qte-zone .marker') as HTMLElement | null;
      const big = q.querySelector('.qte-glyph.huge') as HTMLElement | null;
      return {
        phase: q.getAttribute('data-phase'),
        prompt: q.querySelector('[data-testid=qte-prompt]')?.textContent ?? '',
        arrow: q.querySelector('.qte-seq .qte-glyph.current')?.textContent ?? null,
        zone: zone && marker ? { from: parseFloat(zone.style.left), w: parseFloat(zone.style.width), at: parseFloat(marker.style.left) } : null,
        glyphFits: big ? big.scrollWidth <= big.clientWidth + 1 : true,
      };
    });
    if (!v) return;
    expect(v.glyphFits, 'the key name fits its box').toBe(true);
    if (v.phase === 'running' && prompts[prompts.length - 1] !== v.prompt) prompts.push(v.prompt);
    if (v.phase === 'running' && v.arrow) {
      const key = { '↑': 'ArrowUp', '↓': 'ArrowDown', '←': 'ArrowLeft', '→': 'ArrowRight' }[v.arrow];
      if (key) await page.keyboard.press(key);
      await page.waitForTimeout(150);
    } else if (v.phase === 'running' && v.zone) {
      if (v.zone.at > v.zone.from + 2 && v.zone.at < v.zone.from + v.zone.w - 2) {
        await page.keyboard.press('Enter');
        await page.waitForTimeout(200);
      }
    } else await page.waitForTimeout(50);
  }
}

test.describe('touch only', () => {
  test.use({ hasTouch: true });

  test('back from character select, no button letters, and fast-forward', async ({ page }) => {
    await page.goto('./');
    await page.waitForFunction(() => {
      const ft = (window as unknown as { __ft?: { state(): { screen: string } } }).__ft;
      return !!ft && ft.state().screen === 'title';
    });
    await page.getByTestId('title-new').tap();
    await page.getByTestId('mode-story').tap();
    await expect(page.getByTestId('select')).toBeVisible();
    await expect(page.locator('#ui .glyph'), 'no A/B/X/Y letters on touch').toHaveCount(0);
    await page.getByTestId('select-back').tap();
    await expect(page.getByTestId('mode-story')).toBeVisible();

    // Read a few lines, leave, come back: those lines can now be fast-forwarded with the ⏩ button.
    await page.getByTestId('mode-story').tap();
    await page.getByTestId('select-rowan').tap();
    await page.getByTestId('confirm-start').tap();
    const lineId = () => page.getByTestId('dialogue').getAttribute('data-line-id');
    await expect(page.getByTestId('dialogue')).toBeVisible();
    const first = await lineId();
    for (let i = 0; i < 2; i++) {
      await page.getByTestId('dialogue').tap();
      await page.getByTestId('dialogue').tap();
      await page.waitForTimeout(100);
    }
    await page.getByTestId('hud-pause').tap();
    await expect(page.getByTestId('skip-tip')).toContainText('⏩');
    await page.getByTestId('pause-quit').tap();
    await page.getByTestId('title-continue').tap();
    await expect(page.getByTestId('dialogue')).toBeVisible();
    expect(await lineId()).toBe(first);
    const ff = page.getByTestId('fast-forward');
    await expect(ff).toBeVisible();
    const box = (await ff.boundingBox())!;
    expect(box.width).toBeGreaterThanOrEqual(56);
    await ff.dispatchEvent('pointerdown', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    await page.waitForTimeout(700);
    await ff.dispatchEvent('pointerup', { pointerId: 7, pointerType: 'touch', isPrimary: true });
    expect(await lineId(), 'holding ⏩ skipped read lines').not.toBe(first);
  });
});
