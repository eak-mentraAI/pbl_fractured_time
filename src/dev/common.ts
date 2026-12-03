// Shared bits for the dev-only test pages (dev/*.html, served by `npm run dev` only).
// ft-dev-test-page: tools/check_build.mjs fails the build if this marker reaches dist/.
import type { Action, InputHub } from '../systems/input';

export const DEV_MARKER = 'ft-dev-test-page';

/** Stops the page outside the dev server, so it can never run in a shipped build. */
export function devOnly(): void {
  if (!import.meta.env.DEV) {
    document.body.textContent = 'This test page only runs on the dev server (npm run dev).';
    throw new Error('dev test page outside dev server');
  }
}

export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, string> = {},
  ...children: (Node | string)[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  for (const c of children) e.append(c);
  return e;
}

export function baseStyle(): void {
  const style = el('style');
  style.textContent = `
    body { font: 18px/1.4 system-ui, sans-serif; margin: 16px; background: #efe4cc; color: #2b1d0e; }
    h1 { font-size: 22px; margin: 0 0 8px; }
    table { border-collapse: collapse; margin: 8px 0; }
    td, th { border: 1px solid #c9b48a; padding: 4px 10px; text-align: left; }
    .on { background: #2e7d32; color: #fff; }
    .pad { display: grid; grid-template-columns: repeat(5, 72px); gap: 8px; margin: 12px 0; touch-action: none; }
    .pad button { min-height: 64px; font-size: 16px; user-select: none; -webkit-user-select: none; }
    .log { font-family: ui-monospace, monospace; font-size: 14px; white-space: pre; max-height: 260px; overflow: auto;
           background: #fffaf0; border: 1px solid #c9b48a; padding: 8px; }
    .bar { height: 14px; background: #ddd; width: 360px; position: relative; margin: 4px 0; }
    .bar > span { position: absolute; top: 0; bottom: 0; background: #3f6fa8; }
    .bar > i { position: absolute; top: -3px; bottom: -3px; width: 4px; background: #b71c1c; }
  `;
  document.head.append(style);
}

/** On-screen touch buttons for every action (pointer down/up → hub.touch). */
export function touchPad(hub: InputHub, actions: readonly Action[]): HTMLElement {
  const pad = el('div', { class: 'pad', 'data-testid': 'touch-pad' });
  for (const a of actions) {
    const b = el('button', { type: 'button', 'data-action': a }, a.replace('NAV_', ''));
    const up = () => hub.touch(a, false);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hub.touch(a, true);
    });
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('pointerleave', up);
    pad.append(b);
  }
  return pad;
}
