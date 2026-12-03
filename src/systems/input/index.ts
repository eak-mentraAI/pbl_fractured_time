// Input hub (TECH_SPEC §7): keyboard, gamepad (polled once per frame) and touch → semantic actions.
import {
  ALL_ACTIONS,
  DEFAULT_GAMEPAD_MAPPING,
  diffHeld,
  glyphsForGamepad,
  isButtonPressed,
  keyToAction,
  newlyPressed,
  padActions,
  sanitizeMapping,
} from './mapping';
import type { Action, ActionEvent, Device, GamepadMapping, GlyphSet, InputHub } from './types';

export type { Action, ActionEvent, Device, GamepadMapping, GlyphSet, InputHub } from './types';
export {
  DEFAULT_GAMEPAD_MAPPING,
  RESERVED_BUTTONS,
  STICK_DEADZONE,
  glyphLabel,
  glyphsForGamepad,
  keyToAction,
  stickToNav,
} from './mapping';

export type InputHubOptions = {
  win?: Window;
  /** Timestamp source; defaults to `performance.now()`. */
  now?: () => number;
};

/** Keys whose browser default (scrolling) we block. Enter is left alone so focused DOM buttons still work. */
const PREVENT_DEFAULT_CODES = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space']);

function isEditable(target: EventTarget | null): boolean {
  const el = target as { tagName?: string; isContentEditable?: boolean } | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.isContentEditable === true || /^(INPUT|TEXTAREA|SELECT)$/i.test(el.tagName);
}

export function createInputHub(opts: InputHubOptions = {}): InputHub {
  const win: Window | undefined = opts.win ?? (typeof window !== 'undefined' ? window : undefined);
  const now = opts.now ?? (() => (win?.performance ?? performance).now());

  const listeners = new Set<(e: ActionEvent) => void>();
  const glyphListeners = new Set<(g: GlyphSet) => void>();
  const connListeners = new Set<(connected: boolean, id: string) => void>();

  const heldBy: Record<Device, Set<Action>> = { keyboard: new Set(), gamepad: new Set(), touch: new Set() };
  const keysDown = new Map<string, Action>();
  let mapping = sanitizeMapping(DEFAULT_GAMEPAD_MAPPING);

  const touchCapable = !!win && ((win.navigator?.maxTouchPoints ?? 0) > 0 || 'ontouchstart' in win);
  let glyphs: GlyphSet = touchCapable ? 'touch' : 'keyboard';

  const pads = new Map<number, { id: string; pressed: boolean[] }>();
  let padRaw = new Set<Action>();
  /** Gamepad actions whose down edge was swallowed (remap capture); their up edge is swallowed too. */
  const suppressed = new Set<Action>();
  let captures: { resolve: (b: number) => void; reject: (e: Error) => void }[] = [];
  let rafId: number | undefined;
  let destroyed = false;

  function cancelCaptures(reason: string) {
    const pending = captures;
    captures = [];
    for (const c of pending) c.reject(new Error(reason));
  }

  function emit(e: ActionEvent) {
    for (const fn of [...listeners]) fn(e);
  }

  function setHeld(device: Device, action: Action, down: boolean) {
    const set = heldBy[device];
    if (set.has(action) === down) return;
    if (down) set.add(action);
    else set.delete(action);
    emit({ action, down, t: now(), device });
  }

  function setGlyphs(g: GlyphSet) {
    if (g === glyphs) return;
    glyphs = g;
    for (const fn of [...glyphListeners]) fn(g);
  }

  // ---- keyboard ----
  function onKeyDown(ev: Event) {
    const e = ev as KeyboardEvent;
    if (isEditable(e.target)) return;
    const action = keyToAction(e.code, e.key);
    if (!action) return;
    if (PREVENT_DEFAULT_CODES.has(e.code) || e.key === ' ') e.preventDefault?.();
    setGlyphs('keyboard');
    const id = e.code || e.key;
    if (e.repeat || keysDown.has(id)) return;
    keysDown.set(id, action);
    setHeld('keyboard', action, true);
  }

  function onKeyUp(ev: Event) {
    const e = ev as KeyboardEvent;
    const id = e.code || e.key;
    const action = keysDown.get(id);
    if (!action) return;
    keysDown.delete(id);
    if (![...keysDown.values()].includes(action)) setHeld('keyboard', action, false);
  }

  /** Losing focus means we miss key-ups: release everything so nothing sticks. */
  function onBlur() {
    keysDown.clear();
    for (const a of [...heldBy.keyboard]) setHeld('keyboard', a, false);
  }

  function onTouchStart() {
    setGlyphs('touch');
  }

  // ---- gamepad ----
  function poll() {
    const list = win?.navigator?.getGamepads?.() ?? [];
    const seen = new Set<number>();
    const next = new Set<Action>();
    let captured: number | undefined;
    for (const gp of list) {
      if (!gp || gp.connected === false) continue;
      seen.add(gp.index);
      let pad = pads.get(gp.index);
      if (!pad) {
        pad = { id: gp.id, pressed: [] };
        pads.set(gp.index, pad);
        for (const fn of [...connListeners]) fn(true, gp.id);
      }
      const pressed = Array.from(gp.buttons, (b) => isButtonPressed(b));
      const fresh = newlyPressed(pad.pressed, pressed);
      if (fresh.length > 0) {
        setGlyphs(glyphsForGamepad(gp.id));
        if (captured === undefined && captures.length > 0) captured = fresh[0];
      }
      pad.pressed = pressed;
      for (const a of padActions(pressed, gp.axes, mapping)) next.add(a);
    }
    for (const [index, pad] of [...pads]) {
      if (seen.has(index)) continue;
      pads.delete(index);
      for (const fn of [...connListeners]) fn(false, pad.id);
    }
    const capturing = captures.length > 0;
    const { down, up } = diffHeld(padRaw, next);
    padRaw = next;
    for (const a of up) {
      if (suppressed.delete(a)) continue;
      setHeld('gamepad', a, false);
    }
    for (const a of down) {
      if (capturing) suppressed.add(a);
      else setHeld('gamepad', a, true);
    }
    if (captured !== undefined) {
      const done = captures;
      captures = [];
      for (const c of done) c.resolve(captured);
    }
  }

  function frame() {
    if (destroyed) return;
    poll();
    rafId = win?.requestAnimationFrame?.(frame);
  }

  if (win) {
    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
    win.addEventListener('touchstart', onTouchStart, { passive: true });
    if (typeof win.navigator?.getGamepads === 'function' && typeof win.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(frame);
    }
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    touch(action, down) {
      if (down) setGlyphs('touch');
      setHeld('touch', action, down);
    },
    isHeld(action) {
      return heldBy.keyboard.has(action) || heldBy.gamepad.has(action) || heldBy.touch.has(action);
    },
    glyphs: () => glyphs,
    onGlyphsChange(fn) {
      glyphListeners.add(fn);
      return () => glyphListeners.delete(fn);
    },
    onConnectionChange(fn) {
      connListeners.add(fn);
      return () => connListeners.delete(fn);
    },
    setMapping(m) {
      mapping = sanitizeMapping(m);
    },
    getMapping() {
      const out: GamepadMapping = {};
      for (const a of ALL_ACTIONS) out[a] = mapping[a];
      return out;
    },
    captureNextButton() {
      if (destroyed) return Promise.reject(new Error('Input hub destroyed'));
      cancelCaptures('Replaced by a new capture');
      return new Promise<number>((resolve, reject) => captures.push({ resolve, reject }));
    },
    cancelCapture() {
      cancelCaptures('Capture cancelled');
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      if (win) {
        win.removeEventListener('keydown', onKeyDown);
        win.removeEventListener('keyup', onKeyUp);
        win.removeEventListener('blur', onBlur);
        win.removeEventListener('touchstart', onTouchStart);
        if (rafId !== undefined) win.cancelAnimationFrame?.(rafId);
      }
      cancelCaptures('Input hub destroyed');
      listeners.clear();
      glyphListeners.clear();
      connListeners.clear();
    },
  };
}
