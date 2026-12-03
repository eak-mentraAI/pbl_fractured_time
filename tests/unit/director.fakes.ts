// A small fake browser for driving the real Director in node: one clock for performance.now,
// window timers and requestAnimationFrame; a fake window the real input hub listens to; document
// visibility; the portrait media query; fake stage / audio / speech; a stand-in for the play screens.
import { vi } from 'vitest';
import { Director } from '../../src/app/Director';
import { pack } from '../../src/content/index';
import type { Event, Request } from '../../src/core/engine';
import type { Session } from '../../src/core/state';
import { pushLayer } from '../../src/presentation/ui/focus';
import { createMemorySaveStore, defaultProfile } from '../../src/storage/index';
import type { Profile, SaveStore } from '../../src/storage/types';
import { createInputHub } from '../../src/systems/input/index';
import type { Action, ActionEvent, InputHub } from '../../src/systems/input/types';

type Listener = (e: unknown) => void;

export type FakePad = {
  index: number;
  id: string;
  connected: boolean;
  buttons: { pressed: boolean; value: number }[];
  axes: number[];
};

export function createFakeBrowser() {
  let t = 1000;
  let tid = 1;
  let timers: { at: number; fn: () => void; id: number }[] = [];
  let rafs: { id: number; fn: (t: number) => void }[] = [];
  let rafId = 1;
  const winListeners: Record<string, Listener[]> = {};
  const docListeners: Record<string, Listener[]> = {};
  let visibility: 'visible' | 'hidden' = 'visible';
  const mqlListeners: Listener[] = [];
  const mql = { matches: false, addEventListener: (_: string, f: Listener) => mqlListeners.push(f) };
  let pads: FakePad[] = [];

  const raf = (fn: (t: number) => void) => {
    const id = rafId++;
    rafs.push({ id, fn });
    return id;
  };
  const caf = (id: number) => {
    rafs = rafs.filter((r) => r.id !== id);
  };

  const win = {
    setTimeout: (fn: () => void, ms = 0) => {
      const id = tid++;
      timers.push({ at: t + ms, fn, id });
      return id;
    },
    clearTimeout: (id: number) => {
      timers = timers.filter((x) => x.id !== id);
    },
    setInterval: () => 0,
    clearInterval: () => {},
    addEventListener: (type: string, f: Listener) => (winListeners[type] ??= []).push(f),
    removeEventListener: (type: string, f: Listener) => {
      winListeners[type] = (winListeners[type] ?? []).filter((x) => x !== f);
    },
    matchMedia: () => mql,
    navigator: { maxTouchPoints: 0, getGamepads: () => pads },
    requestAnimationFrame: raf,
    cancelAnimationFrame: caf,
    performance: { now: () => t },
  };
  const doc = {
    addEventListener: (type: string, f: Listener) => (docListeners[type] ??= []).push(f),
    get visibilityState() {
      return visibility;
    },
    documentElement: { style: { setProperty() {} }, classList: { toggle() {}, add() {}, remove() {} } },
    activeElement: null,
    createElement: () => ({ click() {} }),
  };

  const g = globalThis as Record<string, unknown>;
  const saved = {
    window: g.window,
    document: g.document,
    requestAnimationFrame: g.requestAnimationFrame,
    cancelAnimationFrame: g.cancelAnimationFrame,
  };
  g.window = win;
  g.document = doc;
  g.requestAnimationFrame = raf;
  g.cancelAnimationFrame = caf;
  const nowSpy = vi.spyOn(performance, 'now').mockImplementation(() => t);

  const flush = async () => {
    for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
  };

  /** Runs one animation frame (every callback queued so far). */
  const frame = () => {
    const due = rafs;
    rafs = [];
    for (const r of due) r.fn(t);
  };

  /** Moves the clock forward in frames of `step` ms, running due timers, frames and promises. */
  const advance = async (ms: number, step = 16) => {
    const end = t + ms;
    while (t < end) {
      t = Math.min(end, t + step);
      for (;;) {
        timers.sort((a, b) => a.at - b.at);
        const next = timers[0];
        if (!next || next.at > t) break;
        timers.shift();
        next.fn();
      }
      frame();
      await flush();
    }
  };

  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
    const ev = { code, key: code, repeat, target: null, preventDefault() {} };
    for (const f of [...(winListeners[type] ?? [])]) f(ev);
  };

  return {
    win,
    get now() {
      return t;
    },
    flush,
    frame,
    advance,
    /** Moves the clock without running frames or timers (a stalled page). */
    jump(ms: number) {
      t += ms;
    },
    keyDown: (code: string, repeat = false) => key('keydown', code, repeat),
    keyUp: (code: string) => key('keyup', code),
    setHidden(h: boolean) {
      visibility = h ? 'hidden' : 'visible';
      for (const f of docListeners.visibilitychange ?? []) f({});
    },
    setPortrait(p: boolean) {
      mql.matches = p;
      for (const f of mqlListeners) f({});
    },
    setPads(p: FakePad[]) {
      pads = p;
    },
    restore() {
      nowSpy.mockRestore();
      Object.assign(g, saved);
    },
  };
}

export type FakeBrowser = ReturnType<typeof createFakeBrowser>;

export const fakeStage = { show() {}, setReducedMotion() {}, destroy() {} };
export const fakeAudio = {
  play() {},
  loop() {},
  stopLoops() {},
  setVolumes() {},
  unlock() {},
  register() {},
};
export const fakeSpeech = {
  available: false,
  onAvailability: () => () => {},
  speak(_t: string, done?: () => void) {
    done?.();
  },
  cancel() {},
  speaking: () => false,
  unlock() {},
};

export type Harness = {
  d: Director;
  saves: SaveStore;
  input: InputHub;
  b: FakeBrowser;
  /** Action events the Director passed on to the play screen stand-in. */
  delivered: ActionEvent[];
  choiceLog: () => Session['logs']['choiceLog'];
  request: () => Request | null;
  dispose: () => void;
};

/** Builds the real Director on the fake browser, with the real input hub listening to the fake window. */
export function makeDirector(
  b: FakeBrowser,
  opts: { saves?: SaveStore; profile?: Profile; input?: InputHub } = {},
): Harness {
  const saves = opts.saves ?? createMemorySaveStore({ now: () => b.now });
  const input = opts.input ?? createInputHub({ win: b.win as unknown as Window });
  const d = new Director({
    pack,
    saves,
    input,
    stage: fakeStage as never,
    audio: fakeAudio as never,
    speech: fakeSpeech as never,
    profile: opts.profile ?? defaultProfile(false),
  });
  const delivered: ActionEvent[] = [];
  const removeLayer = pushLayer({ isConnected: true }, (e) => {
    delivered.push(e);
    screenStandIn(d, e);
    return true;
  });
  return {
    d,
    saves,
    input,
    b,
    delivered,
    choiceLog: () => d.ui.get().session?.logs.choiceLog ?? [],
    request: () => d.debugRequest(),
    dispose: () => {
      removeLayer();
      input.destroy();
    },
  };
}

const SLOT_OF: Partial<Record<Action, string>> = { CONFIRM: 'A', EVADE: 'B', INTERACT: 'X', DEVICE: 'Y' };
let linesSeq = -1;
let lineIndex = 0;

/**
 * Stands in for the play screens' input handlers (Dialogue, Card, Notice, ChoiceCards, yes/no):
 * the same keys do the same things. It has no reveal guard of its own, so it shows what the
 * Director lets through.
 */
function screenStandIn(d: Director, e: ActionEvent): void {
  if (!e.down) return;
  const m = d.ui.get();
  const req = m.request;
  if (!req || m.screen !== 'play' || m.overlays.length) return;
  const send = (ev: Event) => d.send(ev);
  switch (req.kind) {
    case 'lines': {
      if (e.action !== 'CONFIRM') return;
      if (linesSeq !== m.seq) {
        linesSeq = m.seq;
        lineIndex = 0;
      }
      const box = req.lines.filter(
        (l) => l.style !== 'toast' && l.style !== 'stamp' && l.style !== 'dateLine',
      );
      lineIndex++;
      if (lineIndex >= box.length) send({ type: 'advanced' });
      return;
    }
    case 'card':
    case 'notice':
    case 'scienceResult':
      if (e.action === 'CONFIRM') send({ type: 'advanced' });
      return;
    case 'choice': {
      const o = req.options.find((x) => x.slot === SLOT_OF[e.action]);
      if (o) send({ type: 'chose', optionId: o.id, timedOut: false, atMs: 0 });
      return;
    }
    case 'prompt':
    case 'contentNote':
      if (e.action === 'CONFIRM' || e.action === 'EVADE')
        send({ type: 'answeredPrompt', yes: e.action === 'CONFIRM' });
      return;
    case 'offerRecovery':
      if (e.action === 'CONFIRM' || e.action === 'EVADE')
        send({ type: 'recoveryAnswer', use: e.action === 'CONFIRM' });
      return;
    default:
      return;
  }
}

/** Title → New Journey → full → character → yes (→ overwrite yes if all slots are full). */
export async function startJourney(
  h: Harness,
  character: 'rowan' | 'morgan' | 'ellis' = 'rowan',
): Promise<void> {
  h.d.newJourney();
  h.d.chooseMode('full');
  h.d.chooseCharacter(character);
  h.d.confirmCharacter(true);
  await h.b.flush();
  if (h.d.ui.get().screen === 'skipTutorial') {
    h.d.skipTutorial(false);
    await h.b.flush();
  }
}
