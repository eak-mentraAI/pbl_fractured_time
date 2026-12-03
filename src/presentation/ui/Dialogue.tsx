// DialogueBox: speaker name, portrait card, typewriter at ~40 cps. A completes the line, then advances.
// Lab/Vega lines use the compass-screen style; narration has no portrait.
// Toast lines become toasts, stamp lines a journal stamp, dateLine a date banner (none of them wait for A).
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { ResolvedLine } from '../../core/state';
import type { InputHub } from '../../systems/input/types';
import type { Speech } from '../../systems/speech/index';
import { AssetImg, Glyph, SpeakButton, assetInfo } from './common';
import { useLayer } from './focus';
import type { UiActions, UiModel } from './model';

const CPS = 40;
const FF_MS = 90;

type Props = { lines: ResolvedLine[]; m: UiModel; a: UiActions; speech: Speech; input: InputHub; paused: boolean };

const inBox = (l: ResolvedLine) => l.style !== 'toast' && l.style !== 'stamp' && l.style !== 'dateLine';

export function Dialogue({ lines, m, a, speech, input, paused }: Props) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);
  const sent = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  // Lines already read before this request (so holding B does not skip a line seen for the first time now).
  const seenBefore = useMemo(() => new Set(m.profile.seenDialogueIds), []);
  const line = lines[i];
  const reduced = m.profile.settings.reducedMotion;

  // Walk past non-box lines; send 'advanced' once all lines are done.
  useEffect(() => {
    if (i >= lines.length) {
      if (!sent.current) {
        sent.current = true;
        a.send({ type: 'advanced' });
      }
      return;
    }
    const l = lines[i]!;
    if (!inBox(l)) {
      if (l.style === 'toast') a.toast(l.text);
      else if (l.style === 'stamp') a.stamp(l.text);
      else a.dateBanner(l.text);
      a.markSeen(l.id);
      setI(i + 1);
      return;
    }
    setShown(0);
    a.markSeen(l.id);
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(l.text);
  }, [i]);

  // Typewriter.
  useEffect(() => {
    if (!line || !inBox(line) || paused) return;
    const len = line.text.length;
    if (shown >= len) return;
    if (reduced) {
      setShown(len);
      return;
    }
    const t0 = performance.now() - (shown / CPS) * 1000;
    let raf = 0;
    const tick = () => {
      const n = Math.min(len, Math.floor(((performance.now() - t0) / 1000) * CPS));
      setShown(n);
      if (n < len) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, paused, line && line.text]);

  // Hold B fast-forwards lines already seen.
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      const l = lines[i];
      if (l && input.isHeld('EVADE') && seenBefore.has(l.id)) {
        a.uiSound('skip');
        setI((x) => x + 1);
      }
    }, FF_MS);
    return () => window.clearInterval(id);
  }, [i, paused]);

  const advance = () => {
    if (!line) return;
    if (shown < line.text.length) setShown(line.text.length);
    else {
      speech.cancel();
      setI(i + 1);
    }
  };

  useLayer(ref, {
    z: 1,
    autoFocus: false,
    handler: (e) => {
      if (!e.down) return e.action === 'EVADE';
      switch (e.action) {
        case 'CONFIRM':
          advance();
          return true;
        case 'DEVICE':
          a.openOverlay('compass');
          return true;
        case 'READ_ALOUD':
          if (line) speech.speak(line.text);
          return true;
        case 'EVADE':
          return true; // held for fast-forward
        default:
          return true;
      }
    },
  });

  if (!line || !inBox(line)) return <div ref={ref} class="dialogue-wrap empty" />;
  const isLab = line.style === 'lab';
  const isNarr = line.style === 'narration';
  const hasPortrait = !!line.portrait && !!assetInfo(line.portrait);
  const done = shown >= line.text.length;
  return (
    <div ref={ref} class="dialogue-wrap">
      <div
        class={`dialogue ${isLab ? 'lab-screen' : isNarr ? 'narration' : 'speech'}${hasPortrait ? ' with-portrait' : ''}`}
        data-testid="dialogue"
        data-line-id={line.id}
        role="button"
        tabIndex={-1}
        aria-live="polite"
        onClick={advance}
      >
        {hasPortrait && (
          <div class="portrait-card">
            <AssetImg id={line.portrait} alt={line.name} />
          </div>
        )}
        <div class="dialogue-body">
          {line.name && (
            <div class="speaker">
              {isLab && <span class="lab-icon">✉ </span>}
              {line.name}
            </div>
          )}
          <p class="line-text">
            <span>{line.text.slice(0, shown)}</span>
            <span class="unrevealed" aria-hidden="true">
              {line.text.slice(shown)}
            </span>
          </p>
        </div>
        <div class="dialogue-controls">
          <SpeakButton speech={speech} available={m.speechAvailable} text={line.text} testid="speak-line" />
          <span class={`advance-hint${done ? ' ready' : ''}`} aria-hidden="true">
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> ▶
          </span>
        </div>
      </div>
    </div>
  );
}
