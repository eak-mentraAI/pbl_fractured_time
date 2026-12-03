// Story screens other than dialogue, science and QTEs: Card, ContentNote, ChoiceCards, Prompt,
// OfferRecovery and Notice.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Request, ResolvedOption } from '../../core/engine';
import type { CharacterId } from '../../content/schema';
import type { Action } from '../../systems/input/types';
import type { Speech } from '../../systems/speech/index';
import { AssetImg, Glyph, RippleMark, SLOT_ACTION, SpeakButton } from './common';
import { useLayer } from './focus';
import { REVEAL_MS, type ChoiceClock, type Store, type UiActions, type UiModel } from './model';
import { EMBLEM, EMBLEM_ART, SYSTEM } from './text';

type Base = { m: UiModel; a: UiActions; speech: Speech; paused: boolean };

// ------------------------------------------------------------------ Card

export function Card({ req, m, a, speech }: Base & { req: Extract<Request, { kind: 'card' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const text = [req.title, req.subtitle, req.dateLine, ...req.lines.map((l) => l.text)].filter(Boolean).join('. ');
  useEffect(() => {
    a.uiSound('chapter.card');
    for (const l of req.lines) a.markSeen(l.id);
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(text);
  }, []);
  const go = () => {
    speech.cancel();
    a.send({ type: 'advanced' });
  };
  useLayer(ref, {
    z: 1,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'CONFIRM') return go(), true;
      if (e.action === 'READ_ALOUD') return speech.speak(text), true;
      if (e.action === 'DEVICE') return a.openOverlay('compass'), true;
      return false;
    },
  });
  return (
    <div class="card-wrap" ref={ref}>
      <div class="story-card paper-panel" data-testid="card" onClick={go} role="button" tabIndex={-1}>
        {req.dateLine && <p class="card-date">{req.dateLine}</p>}
        <h2 class="card-title display">{req.title}</h2>
        {req.subtitle && <p class="card-sub">{req.subtitle}</p>}
        {req.lines.map((l) => (
          <p key={l.id} class={`card-line ${l.style}`}>
            {l.name && <b>{l.name}: </b>}
            {l.text}
          </p>
        ))}
        <div class="card-controls">
          <SpeakButton speech={speech} available={m.speechAvailable} text={text} />
          <button class="menu-btn" data-testid="card-continue" data-autofocus onClick={(e) => (e.stopPropagation(), go())}>
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> ▶
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ yes/no in play (content note, prompt, recovery)

function PlayYesNo(props: Base & { text: string; yes: string; no: string; onAnswer: (yes: boolean) => void; testid: string; lab?: boolean }) {
  const { m, speech } = props;
  const ref = useRef<HTMLDivElement>(null);
  const done = useRef(false);
  // Taps during the reveal are ignored (the Director already drops A/B/X/Y presses then).
  const shown = useRef(false);
  const answer = (y: boolean) => {
    if (done.current || !shown.current) return;
    done.current = true;
    speech.cancel();
    props.onAnswer(y);
  };
  useEffect(() => {
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(props.text);
    const t = window.setTimeout(() => (shown.current = true), REVEAL_MS);
    return () => window.clearTimeout(t);
  }, []);
  useLayer(ref, {
    z: 1,
    autoFocus: false,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'CONFIRM') return answer(true), true;
      if (e.action === 'EVADE') return answer(false), true;
      if (e.action === 'READ_ALOUD') return speech.speak(props.text), true;
      return false;
    },
  });
  return (
    <div class="center-wrap" ref={ref}>
      <div class={`paper-panel yesno play-yesno${props.lab ? ' lab-screen' : ''}`} data-testid={props.testid}>
        <p class="question">
          {props.text} <SpeakButton speech={speech} available={m.speechAvailable} text={props.text} small />
        </p>
        <div class="row">
          <button class="menu-btn big" data-testid={`${props.testid}-yes`} onClick={() => answer(true)}>
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> {props.yes}
          </button>
          <button class="menu-btn" data-testid={`${props.testid}-no`} onClick={() => answer(false)}>
            <Glyph action="EVADE" glyphs={m.glyphs} mapping={m.mapping} slot="B" /> {props.no}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ContentNote(p: Base) {
  return (
    <PlayYesNo
      {...p}
      text={SYSTEM.contentNote}
      yes={SYSTEM.contentContinue}
      no={SYSTEM.contentSkip}
      testid="content-note"
      onAnswer={(yes) => p.a.send({ type: 'answeredPrompt', yes })}
    />
  );
}

export function Prompt(p: Base & { req: Extract<Request, { kind: 'prompt' }> }) {
  return (
    <PlayYesNo
      {...p}
      text={p.req.prompt}
      yes={p.req.yesLabel}
      no={p.req.noLabel}
      testid="prompt"
      onAnswer={(yes) => p.a.send({ type: 'answeredPrompt', yes })}
    />
  );
}

export function OfferRecovery(p: Base) {
  return (
    <PlayYesNo
      {...p}
      text={SYSTEM.secondChance}
      yes={SYSTEM.yes}
      no={SYSTEM.no}
      testid="recovery"
      onAnswer={(use) => p.a.send({ type: 'recoveryAnswer', use })}
    />
  );
}

export function Notice({ req, m, a, speech }: Base & { req: Extract<Request, { kind: 'notice' }> }) {
  const ref = useRef<HTMLDivElement>(null);
  const go = () => {
    speech.cancel();
    a.send({ type: 'advanced' });
  };
  useEffect(() => {
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(req.text);
  }, []);
  useLayer(ref, {
    z: 1,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'CONFIRM') return go(), true;
      if (e.action === 'READ_ALOUD') return speech.speak(req.text), true;
      return false;
    },
  });
  return (
    <div class="center-wrap" ref={ref}>
      <div class="lab-screen notice" data-testid="notice" onClick={go} role="button" tabIndex={-1}>
        <div class="speaker">✉ Lab team</div>
        <p class="line-text">{req.text}</p>
        <div class="card-controls">
          <SpeakButton speech={speech} available={m.speechAvailable} text={req.text} />
          <button class="menu-btn" data-testid="notice-continue" data-autofocus onClick={(e) => (e.stopPropagation(), go())}>
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> ▶
          </button>
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ ChoiceCards

const ACTION_SLOT: Partial<Record<Action, string>> = { CONFIRM: 'A', EVADE: 'B', INTERACT: 'X', DEVICE: 'Y' };

export function ChoiceCards({ req, m, a, speech, clock }: Base & { req: Extract<Request, { kind: 'choice' }>; clock: Store<ChoiceClock | null> }) {
  const ref = useRef<HTMLDivElement>(null);
  // The Director keeps the timer (it pauses for overlays, portrait, a hidden page and Read-to-me) and
  // sends the time-out itself; this screen only draws it.
  const [c, setC] = useState<ChoiceClock | null>(clock.get());
  useEffect(() => clock.subscribe(() => setC(clock.get())), []);
  const total = c?.totalMs ?? null;
  const elapsed = c?.elapsedMs ?? 0;
  const done = useRef(false);
  const readText = [req.prompt, ...req.options.map((o) => `${o.slot}. ${o.label}`)].join(' ');

  const choose = (o: ResolvedOption) => {
    // Nothing counts until the options are fully shown.
    if (done.current || !clock.get()?.shown) return;
    done.current = true;
    speech.cancel();
    a.send({ type: 'chose', optionId: o.id, timedOut: false, atMs: Math.round(clock.get()?.elapsedMs ?? 0) });
  };

  useEffect(() => {
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(readText);
  }, []);

  useLayer(ref, {
    z: 1,
    autoFocus: false,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'READ_ALOUD') return speech.speak(readText), true;
      const slot = ACTION_SLOT[e.action];
      if (slot) {
        const o = req.options.find((x) => x.slot === slot);
        if (o) choose(o);
        return true;
      }
      return false;
    },
  });

  const left = total === null ? 1 : Math.max(0, 1 - elapsed / total);
  return (
    <div class="choice-wrap" ref={ref} data-testid="choice">
      <div class="choice-prompt paper-panel">
        <p class="question">{req.prompt}</p>
        <SpeakButton speech={speech} available={m.speechAvailable} text={readText} small />
      </div>
      {total !== null && (
        <div class="timer-bar" role="progressbar" aria-label="Time left" aria-valuenow={Math.round(left * 100)} data-testid="choice-timer">
          <div class="timer-fill" style={{ transform: `scaleX(${left})` }} />
        </div>
      )}
      <div class={`choice-grid n${req.options.length}`}>
        {req.options.map((o) => (
          <button
            key={o.id}
            class={`choice-card slot-${o.slot}${o.emblem ? ' has-emblem' : ''}`}
            data-testid={`choice-${o.slot}`}
            onClick={() => choose(o)}
          >
            <Glyph action={SLOT_ACTION[o.slot]!} glyphs={m.glyphs} mapping={m.mapping} slot={o.slot} />
            <span class="choice-label">
              {o.label}
              {o.ripple && <RippleMark />}
              {o.hint && <span class="choice-hint"> [{o.hint}]</span>}
            </span>
            {o.emblem && <EmblemBadge c={o.emblem} />}
          </button>
        ))}
      </div>
    </div>
  );
}

export function EmblemBadge({ c }: { c: CharacterId }) {
  return (
    <span class="emblem-badge" title={c}>
      <AssetImg id={EMBLEM_ART[c]} alt={EMBLEM[c]} />
    </span>
  );
}
