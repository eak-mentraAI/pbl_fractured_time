// Pure input helpers (TECH_SPEC §7): key map, gamepad mapping, deadzone, edge detection, glyphs.
// No DOM access here, so everything can be unit-tested without a browser.
import type { Action, GamepadMapping, GlyphSet } from './types';

export const ALL_ACTIONS: readonly Action[] = [
  'NAV_UP',
  'NAV_DOWN',
  'NAV_LEFT',
  'NAV_RIGHT',
  'CONFIRM',
  'EVADE',
  'INTERACT',
  'DEVICE',
  'PAUSE',
  'READ_ALOUD',
];

export const STICK_DEADZONE = 0.35;
/** Analog buttons count as pressed above this value. */
export const BUTTON_THRESHOLD = 0.5;
/** Home / Xbox / PS (16) and Share / View / Create (8) belong to iPadOS. Never mapped. */
export const RESERVED_BUTTONS: readonly number[] = [8, 16];

export const DEFAULT_GAMEPAD_MAPPING: Readonly<Record<Action, number>> = {
  CONFIRM: 0,
  EVADE: 1,
  INTERACT: 2,
  DEVICE: 3,
  READ_ALOUD: 4,
  PAUSE: 9,
  NAV_UP: 12,
  NAV_DOWN: 13,
  NAV_LEFT: 14,
  NAV_RIGHT: 15,
};

/** Keyboard map by `KeyboardEvent.code` (layout independent). */
const CODE_MAP: Readonly<Record<string, Action>> = {
  ArrowUp: 'NAV_UP',
  ArrowDown: 'NAV_DOWN',
  ArrowLeft: 'NAV_LEFT',
  ArrowRight: 'NAV_RIGHT',
  KeyW: 'NAV_UP',
  KeyS: 'NAV_DOWN',
  KeyA: 'NAV_LEFT',
  KeyD: 'NAV_RIGHT',
  Enter: 'CONFIRM',
  NumpadEnter: 'CONFIRM',
  Space: 'CONFIRM',
  Digit1: 'CONFIRM',
  Numpad1: 'CONFIRM',
  Escape: 'EVADE',
  Digit2: 'EVADE',
  Numpad2: 'EVADE',
  KeyE: 'INTERACT',
  Digit3: 'INTERACT',
  Numpad3: 'INTERACT',
  KeyQ: 'DEVICE',
  Digit4: 'DEVICE',
  Numpad4: 'DEVICE',
  KeyR: 'READ_ALOUD',
  KeyP: 'PAUSE',
};

/** Fallback by `KeyboardEvent.key`, for keyboards that report no `code`. */
const KEY_MAP: Readonly<Record<string, Action>> = {
  ArrowUp: 'NAV_UP',
  ArrowDown: 'NAV_DOWN',
  ArrowLeft: 'NAV_LEFT',
  ArrowRight: 'NAV_RIGHT',
  w: 'NAV_UP',
  s: 'NAV_DOWN',
  a: 'NAV_LEFT',
  d: 'NAV_RIGHT',
  Enter: 'CONFIRM',
  ' ': 'CONFIRM',
  '1': 'CONFIRM',
  Escape: 'EVADE',
  '2': 'EVADE',
  e: 'INTERACT',
  '3': 'INTERACT',
  q: 'DEVICE',
  '4': 'DEVICE',
  r: 'READ_ALOUD',
  p: 'PAUSE',
};

/** Which action a key press means, or undefined if the key is not used. */
export function keyToAction(code: string | undefined, key: string | undefined): Action | undefined {
  if (code && CODE_MAP[code]) return CODE_MAP[code];
  if (key === undefined) return undefined;
  return KEY_MAP[key] ?? KEY_MAP[key.toLowerCase()];
}

/** Drops reserved buttons and bad indices, then fills gaps from the default mapping. */
export function sanitizeMapping(m: GamepadMapping): Record<Action, number> {
  const out: Record<Action, number> = { ...DEFAULT_GAMEPAD_MAPPING };
  for (const a of ALL_ACTIONS) {
    const b = m[a];
    if (b === undefined || !Number.isInteger(b) || b < 0 || RESERVED_BUTTONS.includes(b)) continue;
    out[a] = b;
  }
  return out;
}

export function isButtonPressed(b: { pressed: boolean; value: number } | undefined): boolean {
  return !!b && (b.pressed || b.value > BUTTON_THRESHOLD);
}

/** Left stick → NAV actions. Each axis must pass the deadzone on its own. */
export function stickToNav(x: number, y: number, deadzone = STICK_DEADZONE): Action[] {
  const out: Action[] = [];
  if (x <= -deadzone) out.push('NAV_LEFT');
  else if (x >= deadzone) out.push('NAV_RIGHT');
  if (y <= -deadzone) out.push('NAV_UP');
  else if (y >= deadzone) out.push('NAV_DOWN');
  return out;
}

/** Actions held on one gamepad this frame. */
export function padActions(
  pressed: readonly boolean[],
  axes: readonly number[],
  mapping: Readonly<Record<Action, number>>,
  deadzone = STICK_DEADZONE,
): Set<Action> {
  const held = new Set<Action>();
  for (const a of ALL_ACTIONS) {
    const b = mapping[a];
    if (RESERVED_BUTTONS.includes(b)) continue;
    if (pressed[b]) held.add(a);
  }
  for (const a of stickToNav(axes[0] ?? 0, axes[1] ?? 0, deadzone)) held.add(a);
  return held;
}

/** Edge detection between two frames. */
export function diffHeld(
  prev: ReadonlySet<Action>,
  next: ReadonlySet<Action>,
): { down: Action[]; up: Action[] } {
  const down: Action[] = [];
  const up: Action[] = [];
  for (const a of ALL_ACTIONS) {
    if (next.has(a) && !prev.has(a)) down.push(a);
    else if (!next.has(a) && prev.has(a)) up.push(a);
  }
  return { down, up };
}

/** Buttons that went down this frame (reserved buttons excluded). */
export function newlyPressed(prev: readonly boolean[], next: readonly boolean[]): number[] {
  const out: number[] = [];
  next.forEach((p, i) => {
    if (p && !prev[i] && !RESERVED_BUTTONS.includes(i)) out.push(i);
  });
  return out;
}

export function glyphsForGamepad(id: string): 'xbox' | 'playstation' {
  return /dualshock|dualsense|054c|playstation/i.test(id) ? 'playstation' : 'xbox';
}

const ARROWS: Partial<Record<Action, string>> = { NAV_UP: '↑', NAV_DOWN: '↓', NAV_LEFT: '←', NAV_RIGHT: '→' };

const XBOX_BUTTONS = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'View',
  'Menu',
  'LS',
  'RS',
  '↑',
  '↓',
  '←',
  '→',
];
const PS_BUTTONS = [
  '✕',
  '○',
  '□',
  '△',
  'L1',
  'R1',
  'L2',
  'R2',
  'Create',
  'Options',
  'L3',
  'R3',
  '↑',
  '↓',
  '←',
  '→',
];

const KEY_CAPS: Record<Action, string> = {
  NAV_UP: '↑',
  NAV_DOWN: '↓',
  NAV_LEFT: '←',
  NAV_RIGHT: '→',
  CONFIRM: 'Enter',
  EVADE: 'Esc',
  INTERACT: 'E',
  DEVICE: 'Q',
  READ_ALOUD: 'R',
  PAUSE: 'P',
};

/**
 * The label to draw for an action. Gamepad labels follow the (re)mapping;
 * touch shows no glyph (the on-screen button is the glyph).
 */
export function glyphLabel(
  action: Action,
  glyphSet: GlyphSet,
  mapping: GamepadMapping = DEFAULT_GAMEPAD_MAPPING,
): string {
  if (glyphSet === 'touch') return '';
  if (glyphSet === 'keyboard') return KEY_CAPS[action];
  const b = sanitizeMapping(mapping)[action];
  const table = glyphSet === 'playstation' ? PS_BUTTONS : XBOX_BUTTONS;
  return table[b] ?? ARROWS[action] ?? `#${b}`;
}
