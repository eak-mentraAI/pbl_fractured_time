// Real-content playthroughs with scripted legal inputs (no state set by hand).
import { describe, expect, it } from 'vitest';
import { CLASSROOM, NORMAL, play } from './play';
import { pack } from '../../src/content/index';
import { resume, step } from '../../src/core/engine';
import { checkStructure } from '../../src/core/structure';

const ending = (r: ReturnType<typeof play>) => r.result.session.state.ending;
const visited = (r: ReturnType<typeof play>) => r.result.session.logs.visitedNodes;

describe('real content', () => {
  it('passes the static structure checks', () => {
    expect(checkStructure(pack, null)).toEqual([]);
  });

  it('short game: End here gives Home Early and never enters Part 2', () => {
    const r = play('rowan', 'full', {});
    expect(ending(r)).toBe('home_early');
    expect(visited(r)).toContain('HISTORY_3');
    expect(visited(r).some((v) => v.startsWith('M1') || v.startsWith('S1'))).toBe(false);
    expect(r.result.session.state.historical_records).toContain('san_jacinto');
  });

  it('too many Time Ripples after the Alamo → Stuck at the checkpoint, with history cards', () => {
    const r = play('morgan', 'full', { choices: { P0_COVER: 'P0_COVER_Y', C3_COURIER: 'C3_COURIER_B' }, answers: { CHEM_WOUNDS: ['B'] } });
    expect(r.result.session.state.timeline_risk).toBe(60);
    expect(ending(r)).toBe('stuck');
    expect(visited(r)).toContain('HISTORY_1');
  });

  it('Keep going is hidden at 40+ Time Ripples', () => {
    const r = play('ellis', 'full', { choices: { C3_COURIER: 'C3_COURIER_B' }, qte: { P0_HIDE: [false] }, recovery: false });
    const cp = r.trail.find((q) => q.kind === 'choice' && q.id === 'CHECKPOINT');
    expect(cp && cp.kind === 'choice' && cp.options.map((o) => o.id)).toEqual(['CHECKPOINT_A']);
  });

  it('full game reaches Protector with Jonah as companion', () => {
    const r = play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B' } }, CLASSROOM);
    expect(ending(r)).toBe('protector');
    expect(r.result.session.state.companion).toBe('courier');
  });

  it('Stranded via giving the compass away, Observer via leaving', () => {
    expect(ending(play('morgan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_Y' } }))).toBe('stranded');
    expect(ending(play('ellis', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' } }))).toBe('observer');
  });

  it('S_EXTRACT: lab boost first, then fail → Stranded', () => {
    const r = play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' }, qte: { S_EXTRACT: [false, false] } });
    const ex = r.result.session.logs.qteLog.filter((q) => q.qteId === 'S_EXTRACT');
    // The lab boost is announced by the script's scene lines (or the generic notice if a node has none).
    const boosted = (q: (typeof r.trail)[number]) =>
      (q.kind === 'notice' && /boosting/i.test(q.text)) || (q.kind === 'lines' && q.lines.some((l) => /boosting/i.test(l.text)));
    expect(r.trail.some(boosted)).toBe(true);
    expect(ex.at(-1)).toMatchObject({ result: 'fail', usedLabBoost: true });
    expect(ending(r)).toBe('stranded');
  });

  it('Classroom mode auto-succeeds the final escape', () => {
    const r = play('rowan', 'full', { choices: { CHECKPOINT: 'CHECKPOINT_B', C6_FINAL: 'C6_FINAL_B' }, qte: { S_EXTRACT: [false, false, false] } }, CLASSROOM);
    expect(ending(r)).toBe('observer');
    expect(r.trail.some((q) => q.kind === 'qte' && q.spec.id === 'S_EXTRACT')).toBe(false);
  });

  it('demo skips Béxar, the montage and the camp, and reaches an ending', () => {
    const r = play('morgan', 'demo', {});
    const chapters = new Set(visited(r).map((v) => pack.nodes[v]?.chapter));
    expect(chapters.has('c2')).toBe(false);
    expect(chapters.has('m')).toBe(false);
    expect(visited(r)).not.toContain('C5_CLAIM');
    expect(['observer', 'protector']).toContain(ending(r));
  });

  it('a reload mid-puzzle keeps tries and hints', () => {
    const run = play('morgan', 'full', {
      answers: { CHEM_POWDER: ['A'] },
      stopAt: (r) => r.request.kind === 'science' && r.request.puzzle.id === 'CHEM_POWDER' && r.request.attempt === 2,
    });
    let r = step(pack, run.result.session, { type: 'hintRequested' }, NORMAL);
    r = step(pack, r.session, { type: 'hintRequested' }, NORMAL);
    const saved = JSON.parse(JSON.stringify(r.session));
    const back = resume(pack, saved, NORMAL);
    expect(back.request.kind === 'science' && [back.request.attempt, back.request.hintsShown]).toEqual([2, 2]);
    expect(back.request.kind === 'science' && back.request.puzzle.answers.find((a) => a.slot === 'A')?.eliminated).toBe(true);
  });

  it('resume rebuilds the same request from a saved session', () => {
    const run = play('ellis', 'full', {});
    const atEnd = run.result.session;
    const again = resume(pack, atEnd, NORMAL);
    expect(again.request).toEqual(run.result.request);
    expect(() => step(pack, atEnd, { type: 'advanced' }, NORMAL)).toThrow();
  });
});
