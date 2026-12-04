// FIX-8: the walker and the §11 checks. Small fixture stories each plant ONE fault that the validator
// must catch; the clean twin of each fixture must not report it. Then proofs on the real content.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { pack } from '../../src/content/index';
import { characters } from '../../src/content/characters';
import { puzzles } from '../../src/content/science';
import { qtes } from '../../src/content/qte';
import { records } from '../../src/content/journal';
import { secretPage } from '../../src/content/secret';
import { add, gte, is, ls, n, say, set } from '../../src/content/dsl';
import type { ChoiceOption, ContentPack, Effect, EndingId, StoryNode } from '../../src/content/schema';
import { checkArchiveWording, checkGraphFile, checkStructure } from '../../src/core/structure';
import { checkReadability, checkSafetyLines, fkGrade, sentences, syllables } from '../../src/core/readability';
import { runResolve } from '../../src/core/engine';
import {
  CONFIGS,
  RESOLVE_READS,
  abstractMeter,
  estimateMs,
  eventsFor,
  focusJobs,
  liveness,
  meterBounds,
  meterSoundness,
  mergeWalks,
  recordAccess,
  runFocus,
  runNarrativeChecks,
  twentyFivePointOptions,
  walk,
  walkFromJson,
  walkToJson,
  type NarrativeOptions,
  type WalkConfig,
  type WalkResult,
} from '../../src/core/walker';
import { play } from '../narrative/play';

const stage = { bg: 'u01_paper' } as const;
const cfg = (label: string): WalkConfig => CONFIGS().find((c) => c.label === label)!;
const ROWAN_FULL = cfg('rowan/full/timers');
const ROWAN_DEMO = cfg('rowan/demo/timers');

function story(nodes: StoryNode[]): ContentPack {
  return {
    nodes: Object.fromEntries(nodes.map((x) => [x.id, x])),
    order: nodes.map((x) => x.id),
    startNode: { full: 'START', fullSkipTutorial: 'START', demo: 'START' },
    titleNode: '__TITLE__',
    puzzles,
    qtes,
    characters,
    records,
    secretPage,
    contentVersion: 'fixture',
  };
}
const scene = (id: string, next: string, lines = [n(`${id}.`)], onEnter?: Effect[]): StoryNode => ({
  kind: 'scene',
  id,
  chapter: 'x',
  stage,
  lines: ls(id, lines),
  onEnter,
  next,
});
const choice = (id: string, options: Omit<ChoiceOption, 'slot'>[]): StoryNode => ({
  kind: 'choice',
  id,
  chapter: 'x',
  stage,
  prompt: 'Pick',
  timerMs: null,
  timeoutOptionId: options[0]!.id,
  options: options.map((o, i) => ({ ...o, slot: (['A', 'B', 'X', 'Y'] as const)[i]! })),
});
const ending = (id = 'END'): StoryNode => ({ kind: 'ending', id, chapter: 'x', stage, lines: [] });
const epilogue = (next = 'END') => scene('EPI', next, [n('The end.')]);

function check(p: ContentPack, c: WalkConfig, expect: EndingId[] = []) {
  return runNarrativeChecks(p, { configs: [c], expectEndings: { full: expect, demo: expect }, budget: null, requireStuckEverywhere: false });
}
const failuresOf = (r: ReturnType<typeof check>, id: string) => r.checks.get(id)!.failures;

describe('planted faults are caught (and their clean twins are not)', () => {
  it('check 2: an ending no legal run reaches', () => {
    const mk = (planted: boolean) =>
      story([
        scene('START', 'CH'),
        choice('CH', [
          { id: 'CH_A', label: 'A', effects: [set('ending', 'observer')], to: 'EPI' },
          { id: 'CH_B', label: 'B', showWhen: planted ? gte('suspicion', 99) : undefined, effects: [set('ending', 'protector')], to: 'EPI' },
        ]),
        epilogue(),
        ending(),
      ]);
    expect(failuresOf(check(mk(true), ROWAN_FULL, ['observer', 'protector']), '2').join()).toMatch(/not reachable: protector/);
    expect(failuresOf(check(mk(false), ROWAN_FULL, ['observer', 'protector']), '2')).toEqual([]);
  });

  it('check 14: the Time Ripples limit reached with no 25-point 🌀 choice', () => {
    const mk = (planted: boolean) => {
      const rip = (id: string, by: number, next: string) =>
        choice(id, [
          { id: `${id}_A`, label: 'Ripple', effects: [add('timeline_risk', by)], to: next },
          { id: `${id}_B`, label: 'Calm', effects: [], to: next },
        ]);
      return story([
        scene('START', 'R1'),
        rip('R1', planted ? 15 : 25, 'R2'),
        rip('R2', 15, 'R3'),
        rip('R3', 15, 'R4'),
        rip('R4', 15, 'CP'),
        { kind: 'resolve', id: 'CP', chapter: 'x', compute: 'checkpoint', next: [{ when: is('ending', 'stuck'), to: 'EPI' }, { to: 'HOME' }] },
        { kind: 'scene', id: 'HOME', chapter: 'x', stage, lines: ls('HOME', [n('Home.')]), onEnter: [set('ending', 'home_early')], next: 'EPI' },
        epilogue(),
        ending(),
      ]);
    };
    const planted = check(mk(true), ROWAN_FULL, ['stuck']);
    expect(failuresOf(planted, '14').join()).toMatch(/Stuck without any 25-point/);
    expect(failuresOf(planted, '2')).toEqual([]); // Stuck really is reached
    const clean = check(mk(false), ROWAN_FULL, ['stuck']);
    expect(failuresOf(clean, '14')).toEqual([]);
    expect([...twentyFivePointOptions(mk(false))]).toEqual(['R1_A']);
  });

  it('check 4: a line shown only in a state the path key merges away (Tomás in the demo)', () => {
    const mk = (planted: boolean) =>
      story([
        scene('START', 'CH'),
        choice('CH', [
          { id: 'CH_A', label: 'Cannon', effects: [set('gonzales_choice', 'cannon')], to: 'MID' },
          { id: 'CH_B', label: 'Supplies', effects: [set('gonzales_choice', 'supplies')], to: 'MID' },
        ]),
        scene('MID', 'L', [n('You walk on.')]), // gonzales_choice isn't read on the path: B merges into A here
        {
          kind: 'scene',
          id: 'L',
          chapter: 'x',
          stage,
          onEnter: [set('ending', 'observer')],
          lines: ls('L', [n('A boy waves.'), say(planted ? 'TOMAS' : 'JONAH', 'neutral', 'Hello!', { when: is('gonzales_choice', 'supplies') })]),
          next: 'EPI',
        },
        epilogue(),
        ending(),
      ]);
    // the path walk alone never shows the line: the run that shows it was merged away …
    const w = walk(mk(true), ROWAN_DEMO);
    expect(w.shownLines.has('L.02')).toBe(false);
    expect(w.findings.get('4')).toBeUndefined();
    // … the old walker would have stopped here. The focused walk finds it.
    const r = check(mk(true), ROWAN_DEMO, ['observer']);
    expect(failuresOf(r, '4').join()).toMatch(/L\.02 shows someone the player hasn't met \(demo/);
    expect(failuresOf(r, '1')).toEqual([]); // and the line counts as shown
    expect(failuresOf(check(mk(false), ROWAN_DEMO, ['observer']), '4')).toEqual([]);
  });

  it('check 6: a QTE failure that leads to a dead end', () => {
    const mk = (planted: boolean) =>
      story([
        scene('START', 'Q'),
        { kind: 'qte', id: 'Q', chapter: 'x', stage, qteId: 'C2_STREETS', prompt: 'Go', onSuccess: { to: 'OK' }, onFail: { to: 'STUCK' } },
        choice('STUCK', [{ id: 'STUCK_A', label: 'Climb out', showWhen: planted ? gte('suspicion', 99) : undefined, effects: [], to: 'OK' }]),
        { kind: 'scene', id: 'OK', chapter: 'x', stage, lines: ls('OK', [n('Out.')]), onEnter: [set('ending', 'observer')], next: 'EPI' },
        epilogue(),
        ending(),
      ]);
    expect(failuresOf(check(mk(true), ROWAN_FULL, ['observer']), '6').join()).toMatch(/dead end at STUCK/);
    expect(failuresOf(check(mk(false), ROWAN_FULL, ['observer']), '6')).toEqual([]);
    // and statically: a fail branch that can never reach any ending
    const loop = story([
      scene('START', 'Q'),
      { kind: 'qte', id: 'Q', chapter: 'x', stage, qteId: 'C2_STREETS', prompt: 'Go', onSuccess: { to: 'EPI' }, onFail: { to: 'LOOP' } },
      scene('LOOP', 'LOOP'),
      epilogue(),
      ending(),
    ]);
    expect(checkStructure(loop, null).filter((i) => i.check === '6').map((i) => i.msg)).toEqual(['QTE fail goes to LOOP, which can never reach an ending']);
  });

  it('check 13: a C6 option no better than another on any measure', () => {
    const mk = (planted: boolean) =>
      story([
        scene('START', 'C6_FINAL'),
        choice('C6_FINAL', [
          { id: 'C6_FINAL_B', label: 'Leave', effects: [set('final_choice', 'leave'), set('return_window', true)], to: 'S_EXTRACT' },
          {
            id: 'C6_FINAL_Z',
            label: 'Worse',
            effects: [set('final_choice', 'hide'), set('companion_saved', !planted), add('timeline_risk', 15), add('device_integrity', -20), set('return_window', true)],
            to: 'S_EXTRACT',
          },
        ]),
        {
          kind: 'qte',
          id: 'S_EXTRACT',
          chapter: 'x',
          stage,
          qteId: 'S_EXTRACT',
          prompt: 'Run',
          onSuccess: { effects: [set('extraction_result', 'success')], to: 'RE' },
          onFail: { effects: [set('extraction_result', 'fail')], to: 'RE' },
        },
        { kind: 'resolve', id: 'RE', chapter: 'x', compute: 'ending', next: 'EPI' },
        epilogue(),
        ending(),
      ]);
    expect(failuresOf(check(mk(true), ROWAN_FULL), '13').join()).toMatch(/C6_FINAL_B is at least as good as C6_FINAL_Z/);
    expect(failuresOf(check(mk(false), ROWAN_FULL), '13')).toEqual([]);
  });

  it('check 3 / WP-11: an ending with no epilogue line', () => {
    const p = story([scene('START', 'CH'), choice('CH', [{ id: 'CH_A', label: 'A', effects: [set('ending', 'observer')], to: 'END' }]), ending()]);
    expect(failuresOf(check(p, ROWAN_FULL, ['observer']), '3').join()).toMatch(/observer \(END\) reached with no epilogue line/);
  });

  it('T5: an option that raises Time Ripples without a 🌀 marker (via a scene it leads into)', () => {
    const p = story([
      scene('START', 'CH'),
      choice('CH', [{ id: 'CH_A', label: 'Quiet', effects: [], to: 'SNEAKY' }]),
      { kind: 'scene', id: 'SNEAKY', chapter: 'x', stage, lines: ls('S', [n('…')]), onEnter: [add('timeline_risk', 10), set('ending', 'observer')], next: 'EPI' },
      epilogue(),
      ending(),
    ]);
    expect(failuresOf(check(p, ROWAN_FULL, ['observer']), 'T5').join()).toMatch(/CH_A raised Time Ripples without a 🌀 marker/);
  });
});

describe('the walk itself', () => {
  it('the meter classes are proved closed under every change in the content', () => {
    expect(meterSoundness(pack)).toEqual([]);
    const b = meterBounds(pack);
    // at S_EXTRACT only "under 40 or not" matters for Device Power
    expect(b.get('S_EXTRACT')!.device_integrity).toEqual([40]);
    expect(abstractMeter(39, [40])).toBe(abstractMeter(0, [40]));
    expect(abstractMeter(40, [40])).not.toBe(abstractMeter(39, [40]));
    expect(abstractMeter(7, null)).toBe(7);
  });

  it('RESOLVE_READS lists everything each resolve node reads (checked with a recording proxy)', () => {
    const sessions = [
      play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' } }),
      play('morgan', 'demo', {}),
      play('ellis', 'full', { choices: { C3_COURIER: 'C3_COURIER_B' } }),
    ].flatMap((r) => r.steps.filter((_, i) => i % 25 === 0).map((x) => x.session));
    for (const [id, listed] of Object.entries(RESOLVE_READS)) {
      const reads = new Set<string>();
      for (const s of sessions) {
        // applyEffects reads a key's old value just before writing it (for the change list): not a decision
        const a = recordAccess({ ...s, state: { ...s.state, ending: 'unset' } }, (p) => runResolve(pack, p, id, []));
        a.reads.forEach((k) => (!a.writes.has(k) || listed.includes(k)) && reads.add(k));
      }
      expect([...reads].filter((k) => !listed.includes(k)), id).toEqual([]);
    }
  });

  it('liveness keeps what later rules read and drops what nothing reads', () => {
    const live = liveness(pack);
    expect(live.get('C6_FINAL')!.vars).toContain('device_integrity');
    expect(live.get('S_EXTRACT')!.vars).not.toContain('suspicion');
    expect(live.get('C3_COURIER')!.vars).toContain('timeline_risk');
  });

  it('a walk split at P0_COVER and merged equals the whole walk; results survive JSON', () => {
    const whole = walk(pack, ROWAN_DEMO);
    const top = walk(pack, ROWAN_DEMO, { frontierAt: 'P0_COVER' });
    expect(top.frontier.length).toBeGreaterThan(1);
    const parts = [top, ...top.frontier.map((prefix) => walkFromJson(walkToJson(walk(pack, ROWAN_DEMO, { prefix }))))];
    const merged = mergeWalks(parts);
    const same = (r: WalkResult) => [r.visited, r.shownLines, r.records, r.notes, r.stuckAt, r.wrongResults, r.rippleRaised].map((x) => [...x].sort());
    expect(same(merged)).toEqual(same(whole));
    expect(new Set(merged.terminals.map((t) => t.ending))).toEqual(new Set(whole.terminals.map((t) => t.ending)));
    const range = (r: WalkResult) => [Math.min(...r.terminals.map((t) => t.estMs[0])), Math.max(...r.terminals.map((t) => t.estMs[1]))];
    expect(range(merged)).toEqual(range(whole));
  });

  it('estimates and events cover every request kind', () => {
    const r = play('ellis', 'full', { qte: { P0_HIDE: [false] }, choices: { CHECKPOINT: 'CHECKPOINT_B' } });
    for (const q of r.trail) {
      expect(estimateMs(q)).toBeGreaterThanOrEqual(0);
      expect(eventsFor(q, ROWAN_FULL.opts).length > 0 || q.kind === 'end').toBe(true);
    }
  });
});

describe('real content', () => {
  it('the three lines the old walk never saw are shown by legal play', () => {
    const want = ['S2_ENTRY.05', 'PROTECTOR_SCENE.06', 'OBSERVER_SCENE.08'];
    const at = Object.fromEntries(Object.values(pack.nodes).flatMap((nd) => ('lines' in nd ? (nd.lines ?? []).map((l) => [l.id, nd.id]) : [])));
    for (const lineId of want) {
      const seen = ['rowan/demo/timers', 'morgan/demo/timers', 'ellis/demo/timers', 'rowan/full/timers'].some((label) =>
        runFocus(pack, { key: lineId, label, lineId, nodeId: at[lineId]!, kind: 'show' }),
      );
      expect(seen, lineId).toBe(true);
    }
  }, 120_000);

  it("Rowan's demo: the exact-state walk gives the same verdicts as the normal walk", () => {
    const c = cfg('rowan/demo/classroom');
    const opts: NarrativeOptions = { configs: [c], budget: null, requireStuckEverywhere: false };
    const normal = runNarrativeChecks(pack, opts);
    const exact = runNarrativeChecks(pack, { ...opts, walk: { exact: true } });
    expect(exact.results[0]!.states).toBeGreaterThan(normal.results[0]!.states);
    const verdict = (x: typeof normal) => [...x.checks.values()].map((k) => [k.id, k.failures.length === 0]);
    expect(verdict(exact)).toEqual(verdict(normal));
    const same = (r: WalkResult) => [r.visited, r.records, r.notes, r.stuckAt, r.wrongResults, r.rippleRaised, r.written].map((x) => [...x].sort());
    expect(same(normal.results[0]!)).toEqual(same(exact.results[0]!));
    expect(new Set(normal.results[0]!.terminals.map((t) => t.ending))).toEqual(new Set(exact.results[0]!.terminals.map((t) => t.ending)));
    // every line the exact walk shows, the normal walk shows or a focused walk confirms
    const shown = normal.results[0]!.shownLines;
    const jobs = focusJobs(pack, [c], normal.results).filter((j) => j.kind === 'show');
    for (const id of exact.results[0]!.shownLines) if (!shown.has(id)) expect(jobs.some((j) => j.lineId === id), id).toBe(true);
    for (const id of shown) expect(exact.results[0]!.shownLines.has(id), id).toBe(true);
  }, 300_000);
});

describe('static checks: 8, 10, T3', () => {
  const root = join(import.meta.dirname, '..', '..');
  const gameState = readFileSync(join(root, 'docs', 'GAME_STATE.md'), 'utf8');

  it('check 10: only the two locked 16-word sentences are over the limits', () => {
    expect(checkReadability(pack).map((i) => `${i.puzzle}: ${i.msg.split(':')[0]}`)).toEqual([
      'CHEM_INK: sentence of 16 words (max 15)',
      'CHEM_BATTERY: sentence of 16 words (max 15)',
    ]);
    expect(fkGrade('The cat sat on the mat. It was warm.')).toBeLessThan(2);
    expect(fkGrade('Electrochemical considerations notwithstanding, institutional implementation necessitates comprehensive evaluation.')).toBeGreaterThan(12);
    expect(sentences('One. Two words! "Three," she said… Four?')).toHaveLength(4);
    expect(syllables('battery')).toBe(3);
  });

  it('check 10: every unsafe answer carries its exact ⚠️ line from §5c', () => {
    expect(checkSafetyLines(pack, gameState)).toEqual([]);
    const p = structuredClone(pack);
    delete p.puzzles.CHEM_POWDER.answers.A.warn;
    p.puzzles.CHEM_INK.answers.A.warn = 'Never write in water!';
    expect(checkSafetyLines(p, gameState).map((i) => `${i.puzzle} ${i.part}`)).toEqual(['CHEM_POWDER answer A', 'CHEM_INK answer A']);
  });

  it('T3: the §5e wording is in the records, and journal text exists', () => {
    expect(checkArchiveWording(pack, gameState)).toEqual([]);
    const p = structuredClone(pack);
    p.records.goliad.fact = ['Something else.'];
    expect(checkArchiveWording(p, gameState).map((i) => i.msg)).toEqual([expect.stringMatching(/record goliad is missing the §5e wording/)]);
    p.records.alamo.title = ' ';
    expect(checkStructure(p, null).filter((i) => i.check === 'T3').map((i) => i.msg)).toEqual(['record alamo has no title or text']);
  });

  it('check 8: the generated story graph matches the data', () => {
    const dot = readFileSync(join(root, 'docs', 'generated', 'story.dot'), 'utf8');
    expect(checkGraphFile(pack, dot)).toEqual([]);
    const stale = dot.replace(/^\s*"C3_COURIER" -> .*$/gm, '');
    expect(checkGraphFile(pack, stale).map((i) => i.node)).toContain('C3_COURIER');
  });

  it('T1/T2: unknown placeholders and the longest name are checked on every variant', () => {
    const p = structuredClone(pack);
    const line = (p.nodes.P0_INTRO as Extract<StoryNode, { kind: 'scene' }>).lines[0]!;
    line.text = '[companion] '.repeat(14).trim(); // 14 tokens, but up to 28 words once filled in
    line.byCharacter = { rowan: 'Hello [nmae].' };
    const issues = checkStructure(p, null).filter((i) => i.node === 'P0_INTRO');
    expect(issues.some((i) => i.check === 'T2')).toBe(false); // 14 × "your friend" = 28 words: just fits
    expect(issues.some((i) => i.check === 'T1' && /\[nmae\]/.test(i.msg))).toBe(true);
    line.text = '[companion] '.repeat(15).trim();
    expect(checkStructure(p, null).some((i) => i.node === 'P0_INTRO' && i.check === 'T2')).toBe(true);
  });
});
