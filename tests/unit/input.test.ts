import { describe, expect, it } from 'vitest';
import { createInputHub } from '../../src/systems/input';
import {
  DEFAULT_GAMEPAD_MAPPING,
  diffHeld,
  glyphLabel,
  glyphsForGamepad,
  keyToAction,
  newlyPressed,
  padActions,
  sanitizeMapping,
  stickToNav,
} from '../../src/systems/input/mapping';
import type { Action, ActionEvent, GlyphSet } from '../../src/systems/input/types';

describe('pure mapping', () => {
  it.each([
    ['ArrowUp', 'NAV_UP'],
    ['KeyW', 'NAV_UP'],
    ['KeyA', 'NAV_LEFT'],
    ['KeyS', 'NAV_DOWN'],
    ['KeyD', 'NAV_RIGHT'],
    ['ArrowRight', 'NAV_RIGHT'],
    ['Enter', 'CONFIRM'],
    ['Space', 'CONFIRM'],
    ['Digit1', 'CONFIRM'],
    ['Escape', 'EVADE'],
    ['Digit2', 'EVADE'],
    ['KeyE', 'INTERACT'],
    ['Digit3', 'INTERACT'],
    ['KeyQ', 'DEVICE'],
    ['Digit4', 'DEVICE'],
    ['KeyR', 'READ_ALOUD'],
    ['KeyP', 'PAUSE'],
  ])('key code %s → %s', (code, action) => {
    expect(keyToAction(code, undefined)).toBe(action);
  });

  it('falls back to KeyboardEvent.key and ignores unknown keys', () => {
    expect(keyToAction('', 'E')).toBe('INTERACT');
    expect(keyToAction(undefined, ' ')).toBe('CONFIRM');
    expect(keyToAction('KeyZ', 'z')).toBeUndefined();
    expect(keyToAction('Tab', 'Tab')).toBeUndefined();
  });

  it('applies the stick deadzone (0.35)', () => {
    expect(stickToNav(0.34, -0.34)).toEqual([]);
    expect(stickToNav(0.35, 0)).toEqual(['NAV_RIGHT']);
    expect(stickToNav(-0.9, 0)).toEqual(['NAV_LEFT']);
    expect(stickToNav(0, -0.5)).toEqual(['NAV_UP']);
    expect(stickToNav(0.1, 0.8)).toEqual(['NAV_DOWN']);
    expect(stickToNav(0.6, 0.6).sort()).toEqual(['NAV_DOWN', 'NAV_RIGHT']);
  });

  it('maps standard buttons and the stick to actions', () => {
    const pressed: boolean[] = [];
    pressed[0] = true;
    pressed[4] = true;
    pressed[15] = true;
    const held = padActions(pressed, [0, -0.8], DEFAULT_GAMEPAD_MAPPING);
    expect([...held].sort()).toEqual(['CONFIRM', 'NAV_RIGHT', 'NAV_UP', 'READ_ALOUD']);
  });

  it('never maps Home (16) or Share (8), even through remapping', () => {
    const pressed: boolean[] = [];
    pressed[8] = true;
    pressed[16] = true;
    expect(padActions(pressed, [], DEFAULT_GAMEPAD_MAPPING).size).toBe(0);
    const m = sanitizeMapping({ CONFIRM: 16, EVADE: 8, PAUSE: 7 });
    expect(m.CONFIRM).toBe(0);
    expect(m.EVADE).toBe(1);
    expect(m.PAUSE).toBe(7);
    expect(padActions(pressed, [], m).size).toBe(0);
    expect(newlyPressed([], pressed)).toEqual([]);
  });

  it('remapping moves an action to another button', () => {
    const m = sanitizeMapping({ CONFIRM: 1, EVADE: 0 });
    expect([...padActions([true], [], m)]).toEqual(['EVADE']);
    expect([...padActions([false, true], [], m)]).toEqual(['CONFIRM']);
  });

  it('diffHeld reports only edges', () => {
    const a = new Set<Action>(['CONFIRM', 'NAV_UP']);
    const b = new Set<Action>(['NAV_UP', 'EVADE']);
    expect(diffHeld(a, b)).toEqual({ down: ['EVADE'], up: ['CONFIRM'] });
    expect(diffHeld(b, b)).toEqual({ down: [], up: [] });
  });

  it('detects PlayStation pads', () => {
    expect(glyphsForGamepad('DualSense Wireless Controller')).toBe('playstation');
    expect(glyphsForGamepad('054c-0ce6-Wireless Controller')).toBe('playstation');
    expect(glyphsForGamepad('Sony PLAYSTATION(R)3 Controller')).toBe('playstation');
    expect(glyphsForGamepad('Xbox Wireless Controller')).toBe('xbox');
    expect(glyphsForGamepad('8BitDo Pro 2')).toBe('xbox');
  });

  it('glyph labels per set, following the mapping', () => {
    expect(glyphLabel('CONFIRM', 'xbox')).toBe('A');
    expect(glyphLabel('DEVICE', 'xbox')).toBe('Y');
    expect(glyphLabel('CONFIRM', 'playstation')).toBe('✕');
    expect(glyphLabel('EVADE', 'playstation')).toBe('○');
    expect(glyphLabel('INTERACT', 'playstation')).toBe('□');
    expect(glyphLabel('DEVICE', 'playstation')).toBe('△');
    expect(glyphLabel('CONFIRM', 'keyboard')).toBe('Enter');
    expect(glyphLabel('NAV_LEFT', 'keyboard')).toBe('←');
    expect(glyphLabel('CONFIRM', 'touch')).toBe('');
    expect(glyphLabel('CONFIRM', 'xbox', { CONFIRM: 3 })).toBe('Y');
  });
});

// ---- hub with a fake window ----

type Pad = {
  index: number;
  id: string;
  connected: boolean;
  buttons: { pressed: boolean; value: number }[];
  axes: number[];
};

function makePad(index = 0, id = 'Xbox Wireless Controller'): Pad {
  return {
    index,
    id,
    connected: true,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    axes: [0, 0, 0, 0],
  };
}

function fakeWindow() {
  const handlers = new Map<string, Set<(e: unknown) => void>>();
  let raf: ((t: number) => void) | undefined;
  let rafCancelled = false;
  const pads: (Pad | null)[] = [];
  const state = { t: 100 };
  const win = {
    navigator: { maxTouchPoints: 0, getGamepads: () => pads },
    performance: { now: () => state.t },
    addEventListener: (type: string, fn: (e: unknown) => void) => {
      if (!handlers.has(type)) handlers.set(type, new Set());
      handlers.get(type)?.add(fn);
    },
    removeEventListener: (type: string, fn: (e: unknown) => void) => handlers.get(type)?.delete(fn),
    requestAnimationFrame: (fn: (t: number) => void) => {
      raf = fn;
      return 1;
    },
    cancelAnimationFrame: () => {
      rafCancelled = true;
    },
  };
  const dispatch = (type: string, e: Record<string, unknown> = {}) => {
    let prevented = false;
    const ev = { preventDefault: () => (prevented = true), target: null, repeat: false, ...e };
    for (const fn of handlers.get(type) ?? []) fn(ev);
    return prevented;
  };
  return {
    win: win as unknown as Window,
    pads,
    state,
    handlers,
    dispatch,
    key: (type: 'keydown' | 'keyup', code: string, extra: Record<string, unknown> = {}) =>
      dispatch(type, { code, key: '', ...extra }),
    frame: () => {
      const fn = raf;
      raf = undefined;
      fn?.(state.t);
    },
    get rafCancelled() {
      return rafCancelled;
    },
  };
}

function setup() {
  const f = fakeWindow();
  const hub = createInputHub({ win: f.win });
  const events: ActionEvent[] = [];
  hub.subscribe((e) => events.push(e));
  const glyphs: GlyphSet[] = [];
  hub.onGlyphsChange((g) => glyphs.push(g));
  const conns: [boolean, string][] = [];
  hub.onConnectionChange((c, id) => conns.push([c, id]));
  const summary = () => events.map((e) => `${e.device}:${e.action}:${e.down ? 'down' : 'up'}`);
  return { f, hub, events, glyphs, conns, summary };
}

describe('input hub: keyboard', () => {
  it('emits edge-triggered events with timestamps and ignores auto-repeat', () => {
    const { f, hub, events, summary } = setup();
    f.state.t = 250;
    f.key('keydown', 'KeyE');
    f.key('keydown', 'KeyE', { repeat: true });
    f.key('keydown', 'KeyE');
    expect(hub.isHeld('INTERACT')).toBe(true);
    f.state.t = 300;
    f.key('keyup', 'KeyE');
    expect(summary()).toEqual(['keyboard:INTERACT:down', 'keyboard:INTERACT:up']);
    expect(events.map((e) => e.t)).toEqual([250, 300]);
    expect(hub.isHeld('INTERACT')).toBe(false);
  });

  it('two keys for one action: up only when the last one is released', () => {
    const { f, hub, summary } = setup();
    f.key('keydown', 'Enter');
    f.key('keydown', 'Space');
    f.key('keyup', 'Enter');
    expect(hub.isHeld('CONFIRM')).toBe(true);
    f.key('keyup', 'Space');
    expect(summary()).toEqual(['keyboard:CONFIRM:down', 'keyboard:CONFIRM:up']);
  });

  it('switches glyphs to keyboard on a key press', () => {
    const { f, hub, glyphs } = setup();
    hub.touch('CONFIRM', true);
    hub.touch('CONFIRM', false);
    f.key('keydown', 'ArrowUp');
    expect(glyphs).toEqual(['touch', 'keyboard']);
    expect(hub.glyphs()).toBe('keyboard');
  });

  it('blocks page scrolling for arrows and space, not Enter', () => {
    const { f } = setup();
    expect(f.key('keydown', 'ArrowDown')).toBe(true);
    expect(f.key('keydown', 'Space')).toBe(true);
    expect(f.key('keydown', 'Enter')).toBe(false);
  });

  it('ignores typing in text fields and unmapped keys', () => {
    const { f, events } = setup();
    f.key('keydown', 'KeyE', { target: { tagName: 'INPUT' } });
    f.key('keydown', 'KeyZ');
    expect(events).toEqual([]);
  });

  it('releases held keys when the window loses focus', () => {
    const { f, hub, summary } = setup();
    f.key('keydown', 'ArrowRight');
    f.dispatch('blur');
    expect(hub.isHeld('NAV_RIGHT')).toBe(false);
    expect(summary()).toEqual(['keyboard:NAV_RIGHT:down', 'keyboard:NAV_RIGHT:up']);
  });
});

describe('input hub: gamepad', () => {
  it('polls once per frame and emits edges only', () => {
    const { f, hub, summary, conns } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    f.frame();
    expect(conns).toEqual([[true, 'Xbox Wireless Controller']]);
    pad.buttons[0] = { pressed: true, value: 1 };
    f.frame();
    f.frame();
    f.frame();
    expect(hub.isHeld('CONFIRM')).toBe(true);
    pad.buttons[0] = { pressed: false, value: 0 };
    f.frame();
    expect(summary()).toEqual(['gamepad:CONFIRM:down', 'gamepad:CONFIRM:up']);
  });

  it('maps the D-pad, LB, Menu and analog buttons', () => {
    const { f, summary } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    pad.buttons[14] = { pressed: true, value: 1 };
    pad.buttons[4] = { pressed: true, value: 1 };
    pad.buttons[9] = { pressed: true, value: 1 };
    pad.buttons[3] = { pressed: false, value: 0.8 };
    f.frame();
    expect(summary().sort()).toEqual([
      'gamepad:DEVICE:down',
      'gamepad:NAV_LEFT:down',
      'gamepad:PAUSE:down',
      'gamepad:READ_ALOUD:down',
    ]);
  });

  it('applies the stick deadzone', () => {
    const { f, summary } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    pad.axes[0] = 0.3;
    f.frame();
    expect(summary()).toEqual([]);
    pad.axes[0] = 0.5;
    f.frame();
    pad.axes[0] = 0.2;
    f.frame();
    expect(summary()).toEqual(['gamepad:NAV_RIGHT:down', 'gamepad:NAV_RIGHT:up']);
  });

  it('never maps Home or Share', () => {
    const { f, events } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    pad.buttons[16] = { pressed: true, value: 1 };
    pad.buttons[8] = { pressed: true, value: 1 };
    f.frame();
    expect(events).toEqual([]);
  });

  it('picks glyphs from the pad id on a button press', () => {
    const { f, hub } = setup();
    const pad = makePad(0, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)');
    f.pads[0] = pad;
    f.frame();
    expect(hub.glyphs()).toBe('keyboard');
    pad.buttons[1] = { pressed: true, value: 1 };
    f.frame();
    expect(hub.glyphs()).toBe('playstation');
    f.pads[1] = makePad(1);
    (f.pads[1] as Pad).buttons[0] = { pressed: true, value: 1 };
    f.frame();
    expect(hub.glyphs()).toBe('xbox');
  });

  it('reports disconnect and releases that pad’s held actions', () => {
    const { f, hub, conns, summary } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    pad.buttons[0] = { pressed: true, value: 1 };
    f.frame();
    f.pads[0] = null;
    f.frame();
    expect(conns).toEqual([
      [true, 'Xbox Wireless Controller'],
      [false, 'Xbox Wireless Controller'],
    ]);
    expect(hub.isHeld('CONFIRM')).toBe(false);
    expect(summary()).toEqual(['gamepad:CONFIRM:down', 'gamepad:CONFIRM:up']);
  });

  it('remapping changes which button fires an action', () => {
    const { f, hub, summary } = setup();
    hub.setMapping({ CONFIRM: 1, EVADE: 0, PAUSE: 16 });
    expect(hub.getMapping()).toMatchObject({ CONFIRM: 1, EVADE: 0, PAUSE: 9 });
    const pad = makePad();
    f.pads[0] = pad;
    pad.buttons[1] = { pressed: true, value: 1 };
    f.frame();
    expect(summary()).toEqual(['gamepad:CONFIRM:down']);
  });

  it('captureNextButton resolves with the next button and swallows that press', async () => {
    const { f, hub, events } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    f.frame();
    const p = hub.captureNextButton();
    pad.buttons[16] = { pressed: true, value: 1 }; // Home is never captured
    f.frame();
    pad.buttons[2] = { pressed: true, value: 1 };
    f.frame();
    await expect(p).resolves.toBe(2);
    pad.buttons[2] = { pressed: false, value: 0 };
    f.frame();
    expect(events).toEqual([]);
    pad.buttons[2] = { pressed: true, value: 1 };
    f.frame();
    expect(events.map((e) => e.action)).toEqual(['INTERACT']);
  });

  it('cancelCapture disarms the capture: the next press is an ordinary press', async () => {
    const { f, hub, events } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    f.frame();
    const p = hub.captureNextButton();
    hub.cancelCapture();
    await expect(p).rejects.toThrow();
    pad.buttons[3] = { pressed: true, value: 1 };
    f.frame();
    expect(events.map((e) => e.action)).toEqual(['DEVICE']);
    expect(() => hub.cancelCapture()).not.toThrow();
  });

  it('only one capture is armed at a time: a new one rejects the old', async () => {
    const { f, hub } = setup();
    const pad = makePad();
    f.pads[0] = pad;
    f.frame();
    const first = hub.captureNextButton();
    const second = hub.captureNextButton();
    await expect(first).rejects.toThrow();
    pad.buttons[5] = { pressed: true, value: 1 };
    f.frame();
    await expect(second).resolves.toBe(5);
  });
});

describe('input hub: touch and lifecycle', () => {
  it('touch() emits events, holds, and switches glyphs', () => {
    const { hub, summary, glyphs } = setup();
    hub.touch('NAV_RIGHT', true);
    hub.touch('NAV_RIGHT', true);
    expect(hub.isHeld('NAV_RIGHT')).toBe(true);
    hub.touch('NAV_RIGHT', false);
    expect(summary()).toEqual(['touch:NAV_RIGHT:down', 'touch:NAV_RIGHT:up']);
    expect(glyphs).toEqual(['touch']);
  });

  it('a touchstart anywhere switches glyphs to touch', () => {
    const { f, hub } = setup();
    f.dispatch('touchstart');
    expect(hub.glyphs()).toBe('touch');
  });

  it('starts with touch glyphs on a touch device', () => {
    const f = fakeWindow();
    (f.win.navigator as unknown as { maxTouchPoints: number }).maxTouchPoints = 5;
    expect(createInputHub({ win: f.win }).glyphs()).toBe('touch');
  });

  it('unsubscribe stops delivery', () => {
    const { f, hub } = setup();
    const got: ActionEvent[] = [];
    const off = hub.subscribe((e) => got.push(e));
    off();
    f.key('keydown', 'KeyP');
    expect(got).toEqual([]);
  });

  it('destroy removes listeners, stops polling and rejects pending captures', async () => {
    const { f, hub, events } = setup();
    const p = hub.captureNextButton();
    hub.destroy();
    await expect(p).rejects.toThrow();
    expect(f.rafCancelled).toBe(true);
    expect([...f.handlers.values()].every((s) => s.size === 0)).toBe(true);
    f.key('keydown', 'Enter');
    expect(events).toEqual([]);
  });

  it('works without a window (touch only)', () => {
    const hub = createInputHub({ win: undefined, now: () => 5 });
    const got: ActionEvent[] = [];
    hub.subscribe((e) => got.push(e));
    hub.touch('CONFIRM', true);
    expect(got).toEqual([{ action: 'CONFIRM', down: true, t: 5, device: 'touch' }]);
  });
});
