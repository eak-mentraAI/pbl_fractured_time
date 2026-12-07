// Science moments: the glowing cue, the puzzle (never timed) and the result with its notebook card.
import { Fragment } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Request } from '../../core/engine';
import type { Speech } from '../../systems/speech/index';
import { AssetImg, Glyph, RippleMark, SLOT_ACTION, SpeakButton, Star } from './common';
import { useLayer } from './focus';
import { REVEAL_MS, type UiActions, type UiModel } from './model';
import { disciplineMark } from './present';
import { PeriodicTable } from './PeriodicTable';
import { NOTEBOOK, PERIODIC, STARS, SYSTEM, TALLY } from './text';

type Base = { m: UiModel; a: UiActions; speech: Speech };

const CUE_ICON: Record<string, string> = {
  chemistry: 'u09_icon_flask',
  physics: 'u11_icon_physics',
  biology: 'u10_icon_biology',
};

export function ScienceCue({ req, m, a }: Base & { req: Extract<Request, { kind: 'scienceCue' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const open = () => {
    if (done.current) return;
    done.current = true;
    a.send({ type: 'opened' });
  };
  useLayer(ref, {
    z: 1,
    autoFocus: false,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'INTERACT') return open(), true;
      if (e.action === 'DEVICE') return a.openOverlay('compass'), true;
      return e.action === 'CONFIRM';
    },
  });
  return (
    <div class="cue-wrap" ref={ref}>
      <button class="science-cue" data-testid="science-cue" aria-label="Open the science puzzle" onClick={open}>
        <AssetImg id={CUE_ICON[req.discipline] ?? 'u09_icon_flask'} alt="" />
        <span class="cue-label">
          <Glyph action="INTERACT" glyphs={m.glyphs} mapping={m.mapping} slot="X" />
        </span>
      </button>
    </div>
  );
}

export function SciencePuzzle({ req, m, a, speech }: Base & { req: Extract<Request, { kind: 'science' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  // Taps on an answer only count once the question has been on screen for REVEAL_MS (03-F6).
  const shownAt = useRef(0);
  const tableBtn = useRef<HTMLButtonElement>(null);
  const [table, setTable] = useState(false);
  const pz = req.puzzle;
  const t = pz.tally;
  // The counting screen's boxes (D23): left, right per row. Rowan's row is filled in; a wrong check keeps its numbers.
  const startCounts = () => (t ? t.answer.map((n, i) => (t.filled.includes(Math.floor(i / 2)) ? n : (t.last?.[i] ?? 0))) : []);
  const [counts, setCounts] = useState<number[]>(startCounts);
  const [cell, setCell] = useState(0);
  const locked = (i: number) => !!t?.filled.includes(Math.floor(i / 2));
  const readAll = [
    pz.setup ?? '',
    pz.question,
    t ? t.equation : '',
    ...pz.answers.filter((x) => !x.eliminated).map((x) => `${x.slot}. ${x.text}`),
  ]
    .filter(Boolean)
    .join(' ');
  useEffect(() => {
    busy.current = false;
    shownAt.current = performance.now();
    setCounts(startCounts());
    const first = counts.findIndex((_, i) => !locked(i));
    setCell(Math.max(0, first));
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(readAll);
  }, [req]);
  const answer = (slot: 'A' | 'B' | 'X') => {
    const ans = pz.answers.find((x) => x.slot === slot);
    if (!ans || ans.eliminated || busy.current) return;
    busy.current = true;
    speech.cancel();
    a.send({ type: 'answered', answerId: slot });
  };
  const check = () => {
    if (!t || busy.current || performance.now() - shownAt.current < REVEAL_MS) return;
    busy.current = true;
    speech.cancel();
    a.send({ type: 'tallied', counts });
  };
  const bump = (i: number, by: number) => {
    if (locked(i)) return;
    setCounts((c) => c.map((n, k) => (k === i ? Math.max(0, Math.min(20, n + by)) : n)));
  };
  const moveCell = (by: number) => {
    if (!t) return;
    let i = cell;
    for (let k = 0; k < counts.length; k++) {
      i = (i + by + counts.length) % counts.length;
      if (!locked(i)) break;
    }
    setCell(i);
  };
  const hint = () => {
    if (req.hintsShown >= 2 || busy.current) return;
    busy.current = true;
    a.send({ type: 'hintRequested' });
  };
  useLayer(ref, {
    z: 1,
    autoFocus: false,
    active: !table,
    handler: (e) => {
      if (!e.down) return false;
      // A on the focused 📋 button opens the table instead of answering.
      if (e.action === 'CONFIRM' && document.activeElement === tableBtn.current) return setTable(true), true;
      if (t) {
        if (e.action === 'CONFIRM') return check(), true;
        if (e.action === 'NAV_LEFT') return moveCell(-1), true;
        if (e.action === 'NAV_RIGHT') return moveCell(1), true;
        if (e.action === 'NAV_UP') return bump(cell, 1), true;
        if (e.action === 'NAV_DOWN') return bump(cell, -1), true;
        if (e.action === 'INTERACT') return setTable(true), true;
      } else {
        if (e.action === 'CONFIRM') return answer('A'), true;
        if (e.action === 'EVADE') return answer('B'), true;
        if (e.action === 'INTERACT') return answer('X'), true;
      }
      if (e.action === 'DEVICE') return hint(), true;
      if (e.action === 'READ_ALOUD') return speech.speak(readAll), true;
      return false;
    },
  });
  const fb = req.feedback;
  const wrongCell = new Map((fb?.cells ?? []).map((c) => [c.index, c.hint]));
  const box = (i: number, side: string) => {
    const row = t!.rows[Math.floor(i / 2)]!;
    return (
      <div class={`tally-box${i === cell ? ' current' : ''}${wrongCell.has(i) && counts[i] === t!.last?.[i] ? ' wrong' : ''}${locked(i) ? ' locked' : ''}`}>
        <button class="tally-step" aria-label={TALLY.less(row.name, side)} disabled={locked(i)} onClick={() => (setCell(i), bump(i, -1))}>
          −
        </button>
        <output class="tally-count" data-testid={`tally-${i}`} onClick={() => !locked(i) && setCell(i)}>
          {counts[i]}
        </output>
        <button class="tally-step" aria-label={TALLY.more(row.name, side)} disabled={locked(i)} data-testid={`tally-${i}-plus`} onClick={() => (setCell(i), bump(i, 1))}>
          +
        </button>
      </div>
    );
  };
  return (
    <div class="science-wrap" ref={ref} data-testid="science">
      <div class="science paper-panel">
        <div class="science-picture">
          <AssetImg id={pz.picture} alt={pz.title} />
        </div>
        <div class="science-main">
          <h2 class="display science-title">
            <span class="discipline-mark" aria-hidden="true">{disciplineMark(pz.discipline)}</span> {pz.title}
          </h2>
          {pz.setup && (
            <p class="setup" data-testid="science-setup">
              {pz.setup}
            </p>
          )}
          <p class="question">
            {pz.question} <SpeakButton speech={speech} available={m.speechAvailable} text={[pz.setup, pz.question].filter(Boolean).join(' ')} small />
          </p>
          {fb && (fb.why || fb.warn) && (
            <div class="feedback" data-testid="feedback">
              {fb.why && (
                <p>
                  <b>Here's why:</b> {fb.why}
                </p>
              )}
              {fb.warn && <p class="warn">⚠️ {fb.warn}</p>}
            </div>
          )}
          {t ? (
            <div class="tally" data-testid="tally">
              <p class="equation" data-testid="equation">
                {t.equation}
              </p>
              <div class="tally-grid" role="group">
                <span class="tally-head">{TALLY.element}</span>
                <span class="tally-head">{TALLY.reactants}</span>
                <span class="tally-head">{TALLY.products}</span>
                {t.rows.map((r, k) => (
                  <Fragment key={r.symbol}>
                    <span class="tally-el">
                      <b>{r.symbol}</b> {r.name}
                      {t.filled.includes(k) && <small class="tally-filled"> · {TALLY.filled}</small>}
                    </span>
                    {box(k * 2, 'left')}
                    {box(k * 2 + 1, 'right')}
                  </Fragment>
                ))}
              </div>
              {fb?.cells && fb.cells.length > 0 && (
                <div class="feedback" data-testid="feedback">
                  {fb.cells.map((c) => (
                    <p key={c.index}>
                      <b>Here's why:</b> {c.hint}
                    </p>
                  ))}
                </div>
              )}
              <p class="tally-keys">{TALLY.keys}</p>
              <button class="menu-btn big tally-check" data-testid="tally-check" onClick={check}>
                <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> {TALLY.check}
              </button>
            </div>
          ) : (
            <div class="answers">
              {pz.answers.map((x) => (
                <div key={x.slot} class="answer-row">
                  <button
                    class={`answer-card${x.eliminated ? ' eliminated' : ''}`}
                    data-testid={`answer-${x.slot}`}
                    disabled={x.eliminated}
                    aria-disabled={x.eliminated}
                    onClick={() => performance.now() - shownAt.current >= REVEAL_MS && answer(x.slot)}
                  >
                    <Glyph action={SLOT_ACTION[x.slot]!} glyphs={m.glyphs} mapping={m.mapping} slot={x.slot} />
                    <span class="answer-text">{x.text}</span>
                    {x.eliminated && (
                      <span class="cross" aria-label="Crossed out">
                        ✖
                      </span>
                    )}
                  </button>
                  <SpeakButton speech={speech} available={m.speechAvailable} text={x.text} small />
                </div>
              ))}
            </div>
          )}
          <div class="hints">
            <div class="science-tools">
              <button class="menu-btn hint-btn" data-testid="hint" disabled={req.hintsShown >= 2} onClick={hint}>
                <Glyph action="DEVICE" glyphs={m.glyphs} mapping={m.mapping} slot="Y" /> {SYSTEM.hint}
              </button>
              {pz.discipline === 'chemistry' && (
                <button class="menu-btn" data-testid="periodic-open" ref={tableBtn} onClick={() => setTable(true)}>
                  {t && <Glyph action="INTERACT" glyphs={m.glyphs} mapping={m.mapping} slot="X" />} 📋 {PERIODIC.button}
                </button>
              )}
            </div>
            {pz.hints.map((h, i) => (
              <p key={i} class="lab-screen hint" data-testid={`hint-${i + 1}`}>
                ✉ {h} <SpeakButton speech={speech} available={m.speechAvailable} text={h} small />
              </p>
            ))}
          </div>
        </div>
      </div>
      {table && <PeriodicTable lit={pz.elements} onClose={() => setTable(false)} speech={speech} speechAvailable={m.speechAvailable} />}
    </div>
  );
}

const RESULT_WORD = { correct: ['✓', 'Right'], ripple: ['✓', 'Right'], wrong: ['✗', 'Wrong'] } as const;

export function ScienceResult({ req, m, a, speech }: Base & { req: Extract<Request, { kind: 'scienceResult' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const head = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  const [icon, word] = RESULT_WORD[req.result];
  const showCorrect = req.result === 'wrong';
  const note = [`${req.noteWord}: ${req.noteCard}`, ...req.moreTerms.map((x) => `${x.word}: ${x.card}`), req.known].join(' ');
  const all = [word, req.helped, showCorrect ? `✓ ${req.correctText}` : '', req.explain, req.warn, note, req.tryAtHome].filter(Boolean).join(' ');
  useEffect(() => {
    // Open at the top with the verdict in view; focus the verdict without scrolling to the button.
    if (panel.current) panel.current.scrollTop = 0;
    head.current?.focus({ preventScroll: true });
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(all);
  }, []);
  const go = () => {
    if (done.current) return;
    done.current = true;
    speech.cancel();
    a.send({ type: 'advanced' });
  };
  useLayer(ref, {
    z: 1,
    autoFocus: false,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'CONFIRM') return go(), true;
      if (e.action === 'READ_ALOUD') return speech.speak(all), true;
      return false;
    },
  });
  return (
    <div class="science-wrap" ref={ref} data-testid="science-result">
      <div class="science paper-panel result" ref={panel}>
        <div class={`result-head ${req.result}`} data-testid="science-verdict" ref={head} tabIndex={-1}>
          <span class="result-icon">{icon}</span> <span class="result-word">{word}</span>
          {req.result === 'ripple' && <RippleMark />}
          {req.star && <Star />}
          {req.star && !req.practice && (
            <span class="stars-so-far" data-testid="stars-so-far">
              {STARS.soFar(req.starsSoFar)}
            </span>
          )}
        </div>
        {req.helped && (
          <p class="helped" data-testid="science-helped">
            {req.helped}
          </p>
        )}
        {showCorrect && (
          <div class="answer-card correct-answer" data-testid="science-correct">
            <span class="result-icon ok" aria-hidden="true">
              ✓
            </span>
            <span class="answer-text">{req.correctText}</span>
          </div>
        )}
        {req.explain && <p class="explain">{req.explain}</p>}
        {req.warn && req.result === 'wrong' && <p class="warn">⚠️ {req.warn}</p>}
        <div class="note-card">
          <span class="stamp">{disciplineMark(req.discipline)} Science Notebook</span>
          <p>
            <b>{req.noteWord}</b>: {req.noteCard}
          </p>
          {req.moreTerms.map((x) => (
            <p key={x.word}>
              <b>{x.word}</b>: {x.card}
            </p>
          ))}
          <p class="known">{req.known}</p>
          <SpeakButton speech={speech} available={m.speechAvailable} text={note} small />
        </div>
        {req.tryAtHome && (
          <div class="try-home">
            <b>{NOTEBOOK.tryAtHome}:</b> {req.tryAtHome}
          </div>
        )}
        <div class="card-controls">
          <button class="menu-btn big" data-testid="science-continue" onClick={go}>
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> ▶
          </button>
        </div>
      </div>
    </div>
  );
}
