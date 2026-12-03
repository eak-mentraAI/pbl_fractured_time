// A small controller-aware focus ring shared by every screen (ARCHITECTURE §6).
// Screens register a "layer" (a root element + an optional action handler). Actions go to the top layer:
// its handler sees them first; anything it does not take gets the default menu behaviour:
// NAV moves focus between buttons, CONFIRM activates the focused one, EVADE calls onBack.
import { useEffect, useRef } from 'preact/hooks';
import type { RefObject } from 'preact';
import type { ActionEvent } from '../../systems/input/types';

export type LayerHandler = (e: ActionEvent) => boolean | void;
type Layer = {
  id: number;
  z: number;
  root: () => HTMLElement | null;
  handler: () => LayerHandler | undefined;
  onBack: () => (() => void) | undefined;
  autoFocus: boolean;
};

const layers: Layer[] = [];
let nextId = 1;

export const FOCUSABLE = 'button:not([disabled]), [data-focus]:not([aria-disabled="true"]), input[type="file"]';

function top(): Layer | undefined {
  let best: Layer | undefined;
  for (const l of layers) {
    // A layer whose element is already gone (unmount cleanup still pending) never takes input.
    if (!l.root()?.isConnected) continue;
    if (!best || l.z > best.z || (l.z === best.z && l.id > best.id)) best = l;
  }
  return best;
}

function focusables(root: HTMLElement): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => {
    if (el.closest('[data-layer-root]') !== root) return false; // skip nested layers
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && !(el as HTMLInputElement).hidden;
  });
}

function focusFirst(l: Layer): void {
  const root = l.root();
  if (!root) return;
  const pref = root.querySelector<HTMLElement>('[data-autofocus]');
  const el = pref ?? focusables(root)[0];
  el?.focus({ preventScroll: false });
}

/** Spatial navigation: the nearest focusable in the pressed direction. */
const canScrollY = (el: HTMLElement): boolean => {
  if (el.scrollHeight <= el.clientHeight + 1) return false;
  const o = getComputedStyle(el).overflowY;
  return o === 'auto' || o === 'scroll';
};

/** The scrolling panel NAV should move: the one around the focus, else the first one in the layer. */
function scrollerFor(root: HTMLElement, from: HTMLElement | null): HTMLElement | null {
  for (let el = from && root.contains(from) ? from : null; el && el !== root.parentElement; el = el.parentElement)
    if (canScrollY(el)) return el;
  for (const el of root.querySelectorAll<HTMLElement>('*')) if (el.closest('[data-layer-root]') === root && canScrollY(el)) return el;
  return null;
}

/** Scroll by most of a page; false when already at that end. */
function scrollPage(sc: HTMLElement, down: boolean): boolean {
  const max = sc.scrollHeight - sc.clientHeight;
  if (down ? sc.scrollTop >= max - 1 : sc.scrollTop <= 1) return false;
  sc.scrollBy?.({ top: (down ? 1 : -1) * Math.max(40, sc.clientHeight * 0.6) });
  if (!sc.scrollBy) sc.scrollTop += (down ? 1 : -1) * Math.max(40, sc.clientHeight * 0.6);
  return true;
}

/** Is `el` on screen inside the scroller, or within `slack` px past its edge in the direction of travel? */
function near(sc: HTMLElement, el: HTMLElement, down: boolean, slack: number): boolean {
  if (!sc.contains(el)) return true;
  const s = sc.getBoundingClientRect();
  const b = el.getBoundingClientRect();
  return down ? b.top < s.bottom + slack && b.bottom > s.top : b.bottom > s.top - slack && b.top < s.bottom;
}

function move(root: HTMLElement, dir: 'NAV_UP' | 'NAV_DOWN' | 'NAV_LEFT' | 'NAV_RIGHT'): void {
  const items = focusables(root);
  const cur = document.activeElement as HTMLElement | null;
  const vertical = dir === 'NAV_UP' || dir === 'NAV_DOWN';
  const down = dir === 'NAV_DOWN';
  // Up/down also scrolls long panels (Field Notes, recap, science, settings) so every line can be read
  // without touch (04-F8): a button within reach gets the focus, otherwise the panel scrolls.
  const sc = vertical ? scrollerFor(root, cur) : null;
  if (!items.length) {
    if (sc) scrollPage(sc, down);
    return;
  }
  if (!cur || !items.includes(cur)) {
    // Focus on a heading inside the layer (recap, science result): scroll. Focus elsewhere: enter the layer.
    if (sc && cur && root.contains(cur) && scrollPage(sc, down)) return;
    (items.find((el) => !sc || near(sc, el, down, 0)) ?? items[0]!).focus();
    return;
  }
  const a = cur.getBoundingClientRect();
  const ax = a.left + a.width / 2;
  const ay = a.top + a.height / 2;
  let best: HTMLElement | undefined;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur) continue;
    const b = el.getBoundingClientRect();
    const bx = b.left + b.width / 2;
    const by = b.top + b.height / 2;
    const dx = bx - ax;
    const dy = by - ay;
    let main: number;
    let cross: number;
    if (dir === 'NAV_UP') [main, cross] = [-dy, dx];
    else if (dir === 'NAV_DOWN') [main, cross] = [dy, dx];
    else if (dir === 'NAV_LEFT') [main, cross] = [-dx, dy];
    else [main, cross] = [dx, dy];
    if (main <= 4) continue;
    const score = main + Math.abs(cross) * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  // From outside the panel (its header) any button in it is reachable; inside, only one within reach.
  const reachable = (el: HTMLElement, s: HTMLElement) =>
    !s.contains(cur) || (s.contains(el) ? near(s, el, down, s.clientHeight * 0.6) : false);
  if (sc && !(best && reachable(best, sc)) && scrollPage(sc, down)) return;
  if (best) {
    best.focus();
    best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  } else if (sc) {
    // A scrolling panel at its end: stay put instead of wrapping (wrapping would jump the text away).
    return;
  } else {
    // Wrap around in reading order.
    const i = items.indexOf(cur);
    const fwd = dir === 'NAV_DOWN' || dir === 'NAV_RIGHT';
    const next = items[(i + (fwd ? 1 : -1) + items.length) % items.length];
    next?.focus();
  }
}

/** Route one input action to the top layer. Returns true if something used it. */
export function dispatchAction(e: ActionEvent): boolean {
  const l = top();
  if (!l) return false;
  if (l.handler()?.(e)) return true;
  if (!e.down) return false;
  const root = l.root();
  if (!root) return false;
  document.documentElement.classList.add('kb-nav');
  switch (e.action) {
    case 'NAV_UP':
    case 'NAV_DOWN':
    case 'NAV_LEFT':
    case 'NAV_RIGHT':
      move(root, e.action);
      return true;
    case 'CONFIRM': {
      const cur = document.activeElement as HTMLElement | null;
      if (cur && root.contains(cur) && cur.matches(FOCUSABLE)) cur.click();
      else focusFirst(l);
      return true;
    }
    case 'EVADE': {
      const back = l.onBack();
      if (back) {
        back();
        return true;
      }
      return false;
    }
    default:
      return false;
  }
}

/**
 * Adds a handler-only layer without Preact (tests stand in for a screen with it). Returns its remover.
 * The root only needs `isConnected`; the layer never takes focus.
 */
export function pushLayer(root: { isConnected: boolean }, handler: LayerHandler, z = 1): () => void {
  const layer: Layer = {
    id: nextId++,
    z,
    root: () => root as HTMLElement,
    handler: () => handler,
    onBack: () => undefined,
    autoFocus: false,
  };
  layers.push(layer);
  return () => {
    const i = layers.indexOf(layer);
    if (i >= 0) layers.splice(i, 1);
  };
}

/**
 * Register the element as an input layer while mounted (and while `active`).
 * z: 1 play screens, 5 title/menus, 10+ overlays, 100 system cards.
 */
export function useLayer(
  ref: RefObject<HTMLElement | null>,
  opts: { z?: number; handler?: LayerHandler; onBack?: () => void; autoFocus?: boolean; active?: boolean } = {},
): void {
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const active = opts.active ?? true;
  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    el?.setAttribute('data-layer-root', '');
    const layer: Layer = {
      id: nextId++,
      z: optsRef.current.z ?? 1,
      root: () => ref.current,
      handler: () => optsRef.current.handler,
      onBack: () => optsRef.current.onBack,
      autoFocus: optsRef.current.autoFocus ?? true,
    };
    layers.push(layer);
    if (layer.autoFocus && top() === layer) {
      // Wait a frame so the buttons exist and have a size.
      requestAnimationFrame(() => {
        if (top() !== layer) return;
        const cur = document.activeElement as HTMLElement | null;
        const root = layer.root();
        if (!root || !cur || !root.contains(cur)) focusFirst(layer);
      });
    }
    return () => {
      const i = layers.indexOf(layer);
      if (i >= 0) layers.splice(i, 1);
      const t = top();
      if (t?.autoFocus) requestAnimationFrame(() => top() === t && focusFirst(t));
    };
  }, [active]);
}
