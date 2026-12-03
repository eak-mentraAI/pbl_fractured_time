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
function move(root: HTMLElement, dir: 'NAV_UP' | 'NAV_DOWN' | 'NAV_LEFT' | 'NAV_RIGHT'): void {
  const items = focusables(root);
  if (!items.length) return;
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || !items.includes(cur)) {
    items[0]!.focus();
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
  if (best) {
    best.focus();
    best.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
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
