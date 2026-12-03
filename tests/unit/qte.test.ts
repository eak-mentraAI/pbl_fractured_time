import { describe, expect, it } from 'vitest';
import type { ResolvedQteSpec } from '../../src/core/qteRules';
import { qtes } from '../../src/content/qte';
import type { QteId } from '../../src/content/schema';
import type { Action } from '../../src/systems/input/types';
import { AUTO_SUCCEED_MS, LEAD_IN_MS, runQte } from '../../src/systems/qte';
import { HOLD_FILL_FRACTION, STAGED_FINAL_MS } from '../../src/systems/qte/patterns';
import type { QteRun, QteSettings } from '../../src/systems/qte/types';

const BASE: QteSettings = { timerMultiplier: 1, holdToConfirm: false, autoSucceed: false };
const FRAME = 16;

function spec(id: QteId, attempt = 1): ResolvedQteSpec {
  const s = qtes[id];
  return {
    id,
    pattern: s.pattern,
    category: s.category,
    prompt: s.prompt,
    totalMs: s.totalMs,
    perInputMs: s.perInputMs,
    inputs: s.inputs,
    presses: s.presses,
    stages: s.stages,
    pressTargetMs: s.pressTargetMs,
    attempt,
  };
}

class Harness {
  t = 1000;
  readonly clock = { now: () => this.t };
  readonly run: QteRun;
  settled: boolean | 'pending' = 'pending';
  constructor(s: ResolvedQteSpec, settings: Partial<QteSettings> = {}) {
    this.run = runQte(s, { ...BASE, ...settings }, this.clock);
    void this.run.result.then((v) => (this.settled = v));
  }
  /** Advance time in frames, calling tick() each frame. `each` runs before every tick. */
  advance(ms: number, each?: () => void) {
    const end = this.t + ms;
    while (this.t < end) {
      this.t = Math.min(end, this.t + FRAME);
      each?.();
      this.run.tick();
    }
  }
  press(a: Action) {
    this.run.input(a, true, this.t);
    this.run.input(a, false, this.t);
  }
  down(a: Action) {
    this.run.input(a, true, this.t);
  }
  up(a: Action) {
    this.run.input(a, false, this.t);
  }
  skipLeadIn() {
    this.advance(LEAD_IN_MS);
  }
  get phase() {
    return this.run.view().phase;
  }
  async result() {
    await Promise.resolve();
    await Promise.resolve();
    return this.settled;
  }
}

/** Press every arrow the runner asks for (sequence / staged stages). */
function playArrows(h: Harness, gapMs = 100) {
  for (let guard = 0; guard < 100; guard++) {
    const v = h.run.view();
    if (v.phase !== 'running' || !v.sequence) return;
    h.advance(gapMs);
    h.press(h.run.view().expect as Action);
  }
}

/** Wait for the marker to be inside the zone, then press CONFIRM. */
function hitZone(h: Harness) {
  for (let guard = 0; guard < 1000; guard++) {
    const z = h.run.view().zone;
    if (z && z.marker > z.from + 0.02 && z.marker < z.to - 0.02) {
      h.press('CONFIRM');
      return;
    }
    h.advance(FRAME);
  }
  throw new Error('zone never reached');
}

/** A careful stealth player: moves while the watcher looks away, freezes as soon as it looks. */
function sneak(h: Harness, maxMs: number) {
  let moving = false;
  h.advance(maxMs, () => {
    if (h.phase !== 'running') return;
    const looking = h.run.view().watcherLooking;
    if (looking && moving) {
      h.up('NAV_RIGHT');
      moving = false;
    } else if (!looking && !moving) {
      h.down('NAV_RIGHT');
      moving = true;
    }
  });
}

const ARROWS: Action[] = ['NAV_UP', 'NAV_DOWN', 'NAV_LEFT', 'NAV_RIGHT'];
const wrongArrow = (a: Action) => ARROWS.find((x) => x !== a) as Action;

describe('lead-in and common behaviour', () => {
  it('counts 3-2-1 and ignores inputs before the lead-in ends', async () => {
    const h = new Harness(spec('P0_HIDE'));
    expect(h.run.view()).toMatchObject({ phase: 'leadIn', countdown: 3, timeLeft: 1 });
    h.advance(600);
    expect(h.run.view().countdown).toBe(2);
    h.advance(600);
    expect(h.run.view().countdown).toBe(1);
    h.press(wrongArrow(h.run.view().expect as Action)); // ignored
    h.advance(600);
    expect(h.phase).toBe('running');
    expect(await h.result()).toBe('pending');
  });

  it('shows the prompt and pattern', () => {
    const h = new Harness(spec('C1_CANNON'));
    expect(h.run.view()).toMatchObject({ pattern: 'rhythm', prompt: qtes.C1_CANNON.prompt });
  });

  it('arrow orders are deterministic per id + attempt', () => {
    const arrows = (id: QteId, attempt: number) =>
      new Harness(spec(id, attempt)).run.view().sequence?.map((s) => s.arrow);
    expect(arrows('P0_HIDE', 1)).toEqual(arrows('P0_HIDE', 1));
    expect(arrows('C3_ESCAPE', 2)).toEqual(arrows('C3_ESCAPE', 2));
    const variants = new Set([1, 2, 3, 4].map((a) => JSON.stringify(arrows('P0_HIDE', a))));
    expect(variants.size).toBeGreaterThan(1);
  });

  it('settles only once and ignores input afterwards', async () => {
    const h = new Harness(spec('P0_HIDE'));
    h.skipLeadIn();
    h.press(wrongArrow(h.run.view().expect as Action));
    expect(h.phase).toBe('fail');
    h.advance(5000);
    playArrows(h);
    expect(h.phase).toBe('fail');
    expect(await h.result()).toBe(false);
  });
});

describe('autoSucceed (every pattern)', () => {
  const ids: QteId[] = ['P0_HIDE', 'C1_CANNON', 'C1_SNEAK', 'C2_TRICK', 'C3_ESCAPE'];
  it.each(ids)('%s succeeds after a short animation with no input', async (id) => {
    const h = new Harness(spec(id), { autoSucceed: true });
    expect(h.phase).toBe('running');
    h.advance(AUTO_SUCCEED_MS - 100);
    expect(await h.result()).toBe('pending');
    expect(h.run.view().progress).toBeGreaterThan(0.5);
    h.advance(100);
    expect(h.phase).toBe('success');
    expect(await h.result()).toBe(true);
  });

  it.each(ids)('%s auto-success waits while paused', async (id) => {
    const h = new Harness(spec(id), { autoSucceed: true });
    h.advance(400);
    h.run.pause();
    h.advance(5000);
    expect(h.phase).toBe('paused');
    expect(await h.result()).toBe('pending');
    h.run.resume();
    h.advance(400);
    expect(await h.result()).toBe(true);
  });
});

describe('sequence', () => {
  it('succeeds when every arrow is pressed in its window', async () => {
    const h = new Harness(spec('P0_HIDE'));
    h.skipLeadIn();
    expect(h.run.view().sequence).toHaveLength(4);
    playArrows(h, 1000);
    expect(h.phase).toBe('success');
    expect(h.run.view().progress).toBe(1);
    expect(await h.result()).toBe(true);
  });

  it('fails on a wrong arrow', async () => {
    const h = new Harness(spec('P0_HIDE'));
    h.skipLeadIn();
    h.press(h.run.view().expect as Action);
    h.press(wrongArrow(h.run.view().expect as Action));
    expect(await h.result()).toBe(false);
  });

  it('ignores non-arrow actions', async () => {
    const h = new Harness(spec('P0_HIDE'));
    h.skipLeadIn();
    h.press('CONFIRM');
    h.press('EVADE');
    expect(await h.result()).toBe('pending');
  });

  it('fails when a window runs out', async () => {
    const h = new Harness(spec('P0_HIDE'));
    h.skipLeadIn();
    h.advance(1500 - FRAME);
    expect(h.phase).toBe('running');
    expect(h.run.view().timeLeft).toBeLessThan(0.05);
    h.advance(FRAME);
    expect(await h.result()).toBe(false);
  });

  it('timerMultiplier stretches each window', async () => {
    const h = new Harness(spec('P0_HIDE'), { timerMultiplier: 2 });
    h.skipLeadIn();
    h.advance(2900);
    expect(h.phase).toBe('running');
    h.press(h.run.view().expect as Action);
    playArrows(h, 2900);
    expect(await h.result()).toBe(true);
  });

  it('holdToConfirm has no effect on sequence', async () => {
    const h = new Harness(spec('P0_HIDE'), { holdToConfirm: true });
    h.skipLeadIn();
    playArrows(h, 1000);
    expect(await h.result()).toBe(true);
  });

  it('pause freezes the window and ignores input', async () => {
    const h = new Harness(spec('P0_HIDE'));
    h.skipLeadIn();
    h.advance(1000);
    h.run.pause();
    expect(h.phase).toBe('paused');
    h.advance(10000);
    h.press(wrongArrow(h.run.view().expect as Action)); // ignored while paused
    expect(await h.result()).toBe('pending');
    h.run.resume();
    h.advance(400);
    expect(h.phase).toBe('running');
    h.advance(100);
    expect(await h.result()).toBe(false); // 1000 + 400 + 100 = 1500 ms of window used
  });

  it('pause during the lead-in keeps the countdown', () => {
    const h = new Harness(spec('P0_HIDE'));
    h.advance(700);
    h.run.pause();
    h.advance(5000);
    h.run.resume();
    expect(h.run.view()).toMatchObject({ phase: 'leadIn', countdown: 2 });
  });
});

describe('rhythm', () => {
  const alternate = (h: Harness, n: number, a: Action, b: Action, gap = 100) => {
    for (let i = 0; i < n; i++) {
      h.advance(gap);
      h.press(i % 2 === 0 ? a : b);
    }
  };

  it('succeeds with 20 alternating presses in time', async () => {
    const h = new Harness(spec('C1_CANNON'));
    h.skipLeadIn();
    expect(h.run.view().expect).toBe('NAV_LEFT');
    alternate(h, 19, 'NAV_LEFT', 'NAV_RIGHT');
    expect(h.run.view().progress).toBeCloseTo(19 / 20);
    expect(h.run.view().expect).toBe('NAV_RIGHT');
    alternate(h, 1, 'NAV_RIGHT', 'NAV_LEFT');
    expect(await h.result()).toBe(true);
  });

  it('accepts CONFIRM / INTERACT alternation', async () => {
    const h = new Harness(spec('C1_CANNON'));
    h.skipLeadIn();
    alternate(h, 20, 'CONFIRM', 'INTERACT');
    expect(await h.result()).toBe(true);
  });

  it('pressing the same side twice does not count', async () => {
    const h = new Harness(spec('C1_CANNON'));
    h.skipLeadIn();
    alternate(h, 30, 'NAV_LEFT', 'NAV_LEFT');
    expect(h.run.view().progress).toBeCloseTo(1 / 20);
    expect(await h.result()).toBe('pending');
  });

  it('fails when time runs out', async () => {
    const h = new Harness(spec('C1_CANNON'));
    h.skipLeadIn();
    alternate(h, 19, 'NAV_LEFT', 'NAV_RIGHT');
    h.advance(10000);
    expect(await h.result()).toBe(false);
  });

  it('timerMultiplier stretches the time limit', async () => {
    const h = new Harness(spec('C1_CANNON'), { timerMultiplier: 1.5 });
    h.skipLeadIn();
    alternate(h, 20, 'NAV_LEFT', 'NAV_RIGHT', 700); // 14 s: too slow at ×1, fine at ×1.5 (15 s)
    expect(await h.result()).toBe(true);
    const slow = new Harness(spec('C1_CANNON'));
    slow.skipLeadIn();
    alternate(slow, 20, 'NAV_LEFT', 'NAV_RIGHT', 700);
    expect(await slow.result()).toBe(false);
  });

  it('holdToConfirm: holding CONFIRM fills the bar', async () => {
    const h = new Harness(spec('C1_CANNON'), { holdToConfirm: true });
    h.skipLeadIn();
    expect(h.run.view()).toMatchObject({ hold: true, expect: 'CONFIRM' });
    h.down('CONFIRM');
    h.advance(3000);
    expect(h.run.view().progress).toBeCloseTo(3000 / (10000 * HOLD_FILL_FRACTION), 1);
    h.up('CONFIRM');
    h.advance(1000); // released: no fill
    expect(h.run.view().progress).toBeCloseTo(0.5, 1);
    h.down('CONFIRM');
    h.advance(3000);
    expect(await h.result()).toBe(true);
  });

  it('holdToConfirm: tapping arrows does nothing, and time can run out', async () => {
    const h = new Harness(spec('C1_CANNON'), { holdToConfirm: true });
    h.skipLeadIn();
    alternate(h, 20, 'NAV_LEFT', 'NAV_RIGHT');
    expect(h.run.view().progress).toBe(0);
    h.advance(10000);
    expect(await h.result()).toBe(false);
  });

  it('holdToConfirm × timerMultiplier: fill time scales too', async () => {
    const h = new Harness(spec('C1_CANNON'), { holdToConfirm: true, timerMultiplier: 2 });
    h.skipLeadIn();
    h.down('CONFIRM');
    h.advance(10000 * HOLD_FILL_FRACTION + 100);
    expect(await h.result()).toBe('pending');
    h.advance(10000 * HOLD_FILL_FRACTION);
    expect(await h.result()).toBe(true);
  });

  it('pause stops the clock and the hold fill', async () => {
    const h = new Harness(spec('C1_CANNON'), { holdToConfirm: true });
    h.skipLeadIn();
    h.down('CONFIRM');
    h.advance(2000);
    h.run.pause();
    const before = h.run.view().progress;
    h.advance(20000);
    expect(h.run.view().progress).toBe(before);
    expect(await h.result()).toBe('pending');
    h.run.resume();
    // Held keys are forgotten across a pause (FIX-3): the fill waits for a fresh press.
    h.advance(500);
    expect(h.run.view().progress).toBe(before);
    h.down('CONFIRM');
    h.advance(4100);
    expect(await h.result()).toBe(true);
  });
});

describe('stealth', () => {
  it('succeeds when moving only while the watcher looks away', async () => {
    const h = new Harness(spec('C1_SNEAK'));
    h.skipLeadIn();
    sneak(h, 15000);
    expect(h.phase).toBe('success');
    expect(await h.result()).toBe(true);
  });

  it('CONFIRM also moves', async () => {
    const h = new Harness(spec('C1_SNEAK'));
    h.skipLeadIn();
    h.down('CONFIRM');
    h.advance(500);
    h.up('CONFIRM');
    expect(h.run.view().progress).toBeGreaterThan(0);
  });

  it('fails when still moving after the reaction window', async () => {
    const h = new Harness(spec('C1_SNEAK'));
    h.skipLeadIn();
    h.down('NAV_RIGHT');
    let lookedAt = -1;
    h.advance(15000, () => {
      if (lookedAt < 0 && h.run.view().watcherLooking) lookedAt = h.t;
    });
    expect(lookedAt).toBeGreaterThan(0);
    expect(await h.result()).toBe(false);
  });

  it('releasing inside the reaction window is safe', async () => {
    const h = new Harness(spec('C1_SNEAK'));
    h.skipLeadIn();
    h.down('NAV_RIGHT');
    let releasedAt = -1;
    h.advance(6000, () => {
      if (releasedAt < 0 && h.run.view().watcherLooking) releasedAt = h.t;
      if (releasedAt > 0 && h.t - releasedAt >= 500 && h.run.view().watcherLooking) {
        h.up('NAV_RIGHT');
      }
    });
    expect(releasedAt).toBeGreaterThan(0);
    expect(h.phase).toBe('running');
  });

  it('timerMultiplier widens the reaction window', async () => {
    const play = (m: number) => {
      const h = new Harness(spec('C1_SNEAK'), { timerMultiplier: m });
      h.skipLeadIn();
      h.down('NAV_RIGHT');
      let lookedAt = -1;
      h.advance(6000, () => {
        if (lookedAt < 0 && h.run.view().watcherLooking) lookedAt = h.t;
        if (lookedAt > 0 && h.t - lookedAt >= 1000) h.up('NAV_RIGHT');
      });
      return h.phase;
    };
    expect(play(1)).toBe('fail'); // 1000 ms > 600 ms reaction
    expect(play(2)).toBe('running'); // 1000 ms < 1200 ms reaction
  });

  it('fails when time runs out before the end', async () => {
    const h = new Harness(spec('C1_SNEAK'));
    h.skipLeadIn();
    h.advance(15000 - FRAME);
    expect(h.phase).toBe('running');
    h.advance(FRAME);
    expect(await h.result()).toBe(false);
  });

  it('timerMultiplier stretches the time limit', async () => {
    const h = new Harness(spec('C1_SNEAK'), { timerMultiplier: 2 });
    h.skipLeadIn();
    h.advance(15000);
    expect(h.phase).toBe('running');
    sneak(h, 15000);
    expect(await h.result()).toBe(true);
  });

  it('holdToConfirm has no effect on stealth', async () => {
    const h = new Harness(spec('C1_SNEAK'), { holdToConfirm: true });
    h.skipLeadIn();
    sneak(h, 15000);
    expect(await h.result()).toBe(true);
  });

  it('pause freezes the watcher; a hold across the pause does not move or get caught', async () => {
    const h = new Harness(spec('C1_SNEAK'));
    h.skipLeadIn();
    h.down('NAV_RIGHT');
    h.advance(200);
    h.run.pause();
    const v = h.run.view();
    h.advance(30000);
    expect(h.run.view().progress).toBe(v.progress);
    expect(h.run.view().watcherLooking).toBe(v.watcherLooking);
    expect(await h.result()).toBe('pending');
    h.up('NAV_RIGHT');
    h.run.resume();
    sneak(h, 15000);
    expect(await h.result()).toBe(true);
  });

  it('the watcher pattern is deterministic', () => {
    const trace = () => {
      const h = new Harness(spec('S_RECON'));
      h.skipLeadIn();
      const out: boolean[] = [];
      h.advance(15000, () => out.push(!!h.run.view().watcherLooking));
      return out.join('');
    };
    expect(trace()).toBe(trace());
  });
});

describe('timed_press', () => {
  it('succeeds with one press in the zone (C2_TRICK)', async () => {
    const h = new Harness(spec('C2_TRICK'));
    h.skipLeadIn();
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('needs every press for C4_CROSSING (5)', async () => {
    const h = new Harness(spec('C4_CROSSING'));
    h.skipLeadIn();
    for (let i = 0; i < 4; i++) hitZone(h);
    expect(h.run.view().progress).toBeCloseTo(4 / 5);
    expect(await h.result()).toBe('pending');
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('a press outside the zone fails', async () => {
    const h = new Harness(spec('C2_TRICK'));
    h.skipLeadIn();
    const z = h.run.view().zone;
    expect(z && z.marker < z.from).toBe(true);
    h.press('CONFIRM');
    expect(await h.result()).toBe(false);
  });

  it('other buttons are ignored', async () => {
    const h = new Harness(spec('C2_TRICK'));
    h.skipLeadIn();
    h.press('INTERACT');
    h.press('NAV_LEFT');
    expect(await h.result()).toBe('pending');
  });

  it('fails when time runs out', async () => {
    const h = new Harness(spec('C2_TRICK'));
    h.skipLeadIn();
    h.advance(8000);
    expect(await h.result()).toBe(false);
  });

  it('timerMultiplier widens the zone and the time limit', async () => {
    const width = (m: number) => {
      const z = new Harness(spec('C2_TRICK'), { timerMultiplier: m }).run.view().zone;
      return z ? z.to - z.from : 0;
    };
    expect(width(2)).toBeCloseTo(2 * width(1));
    const h = new Harness(spec('C2_TRICK'), { timerMultiplier: 2 });
    h.skipLeadIn();
    h.advance(12000);
    expect(h.phase).toBe('running');
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('holdToConfirm has no effect on timed_press', async () => {
    const h = new Harness(spec('C2_TRICK'), { holdToConfirm: true });
    h.skipLeadIn();
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('pause freezes the marker and the time limit', async () => {
    const h = new Harness(spec('C2_TRICK'));
    h.skipLeadIn();
    h.advance(300);
    h.run.pause();
    const m = h.run.view().zone?.marker;
    h.advance(20000);
    expect(h.run.view().zone?.marker).toBe(m);
    h.press('CONFIRM'); // ignored while paused
    h.run.resume();
    expect(await h.result()).toBe('pending');
    hitZone(h);
    expect(await h.result()).toBe(true);
  });
});

describe('staged', () => {
  it('runs every stage of arrows, then one timed press', async () => {
    const h = new Harness(spec('C3_ESCAPE'));
    h.skipLeadIn();
    expect(h.run.view().stage).toEqual({ index: 0, count: 3 });
    expect(h.run.view().sequence).toHaveLength(3);
    playArrows(h, 500);
    expect(h.run.view().stage).toEqual({ index: 2, count: 3 });
    expect(h.run.view().zone).toBeDefined();
    expect(h.run.view().sequence).toBeUndefined();
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('uses the resolved stage count (S_EXTRACT difficulty + 1)', async () => {
    const s = { ...spec('S_EXTRACT'), stages: 5, difficulty: 4 };
    const h = new Harness(s);
    h.skipLeadIn();
    expect(h.run.view().stage?.count).toBe(5);
    let seen = 0;
    for (let i = 0; i < 100 && h.run.view().sequence; i++) {
      seen = Math.max(seen, h.run.view().stage?.index ?? 0);
      h.advance(100);
      h.press(h.run.view().expect as Action);
    }
    expect(seen).toBe(4);
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('fails on a wrong arrow in a later stage', async () => {
    const h = new Harness(spec('C3_ESCAPE'));
    h.skipLeadIn();
    for (let i = 0; i < 4; i++) h.press(h.run.view().expect as Action);
    expect(h.run.view().stage?.index).toBe(1);
    h.press(wrongArrow(h.run.view().expect as Action));
    expect(await h.result()).toBe(false);
  });

  it('fails on an arrow timeout', async () => {
    const h = new Harness(spec('C3_ESCAPE'));
    h.skipLeadIn();
    h.advance(1500);
    expect(await h.result()).toBe(false);
  });

  it('fails when the final press misses', async () => {
    const h = new Harness(spec('C3_ESCAPE'));
    h.skipLeadIn();
    playArrows(h, 100);
    h.press('CONFIRM'); // marker starts at the left end, outside the zone
    expect(await h.result()).toBe(false);
  });

  it('fails when the final press never comes', async () => {
    const h = new Harness(spec('C3_ESCAPE'));
    h.skipLeadIn();
    playArrows(h, 100);
    h.advance(STAGED_FINAL_MS);
    expect(await h.result()).toBe(false);
  });

  it('timerMultiplier stretches the arrow windows and the final press', async () => {
    const h = new Harness(spec('C3_ESCAPE'), { timerMultiplier: 1.5 });
    h.skipLeadIn();
    playArrows(h, 2000);
    expect(h.run.view().zone).toBeDefined();
    h.advance(STAGED_FINAL_MS + 200);
    expect(h.phase).toBe('running');
    h.advance(STAGED_FINAL_MS * 0.5);
    expect(await h.result()).toBe(false);

    const ok = new Harness(spec('C3_ESCAPE'), { timerMultiplier: 1.5 });
    ok.skipLeadIn();
    playArrows(ok, 2000);
    hitZone(ok);
    expect(await ok.result()).toBe(true);
  });

  it('holdToConfirm has no effect on staged', async () => {
    const h = new Harness(spec('C3_ESCAPE'), { holdToConfirm: true });
    h.skipLeadIn();
    playArrows(h, 100);
    hitZone(h);
    expect(await h.result()).toBe(true);
  });

  it('pause and resume mid-stage', async () => {
    const h = new Harness(spec('C3_ESCAPE'));
    h.skipLeadIn();
    h.press(h.run.view().expect as Action);
    h.advance(1000);
    h.run.pause();
    h.advance(60000);
    h.run.resume();
    expect(h.phase).toBe('running');
    playArrows(h, 100);
    hitZone(h);
    expect(await h.result()).toBe(true);
  });
});
