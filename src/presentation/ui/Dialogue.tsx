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
import { deviceText, emphasis, plainText, revealSpans, type Span } from './present';

const CPS = 40;
const FF_MS = 90;

type Props = { lines: ResolvedLine[]; m: UiModel; a: UiActions; speech: Speech; input: InputHub; paused: boolean };

const inBox = (l: ResolvedLine) => l.style !== 'toast' && l.style !== 'stamp' && l.style !== 'dateLine';

/** Script *italics* as <em>; everything else as plain text. */
function Spans({ spans }: { spans: Span[] }) {
  return <>{spans.map((x, i) => (x.em ? <em key={i}>{x.text}</em> : x.text))}</>;
}

export function Dialogue({ lines, m, a, speech, input, paused }: Props) {
  const [i, setI] = useState(0);
  const [shown, setShown] = useState(0);
  const sent = useRef(false);
  const ref = useRef<HTMLDivElement>(null);
  // Lines already read before this request (so holding B does not skip a line seen for the first time now).
  const seenBefore = useMemo(() => new Set(m.profile.seenDialogueIds), []);
  const line = lines[i];
  const reduced = m.profile.settings.reducedMotion;
  const text = line ? deviceText(line, m.glyphs) : '';
  const spans = useMemo(() => emphasis(text), [text]);
  const plain = useMemo(() => plainText(text), [text]);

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
      const t = deviceText(l, m.glyphs);
      if (l.style === 'toast') a.toast(t);
      else if (l.style === 'stamp') a.stamp(t);
      else a.dateBanner(t);
      a.markSeen(l.id);
      setI(i + 1);
      return;
    }
    setShown(0);
    a.markSeen(l.id);
    if (m.profile.settings.readToMe && m.speechAvailable) speech.speak(plainText(deviceText(l, m.glyphs)));
  }, [i]);

  // Typewriter. A new line always starts from its first letter; a pause resumes where it stopped.
  // (The count is read from a ref: the state value seen here can still belong to the previous line.)
  const shownRef = useRef(0);
  shownRef.current = shown;
  const typedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!line || !inBox(line) || paused) return;
    const key = `${i}|${line.id}|${text}`;
    const from = typedKey.current === key ? shownRef.current : 0;
    typedKey.current = key;
    const len = plain.length;
    if (from >= len) return;
    if (reduced) {
      setShown(len);
      return;
    }
    const t0 = performance.now() - (from / CPS) * 1000;
    let raf = 0;
    const tick = () => {
      // A pressed mid-line already finished it: stop typing instead of writing an older count back.
      if (shownRef.current >= len) return;
      const n = Math.min(len, Math.floor(((performance.now() - t0) / 1000) * CPS));
      setShown(n);
      if (n < len) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [i, paused, text]);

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
    if (shown < plain.length) {
      shownRef.current = plain.length;
      setShown(plain.length);
    } else {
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
          if (line) speech.speak(plain);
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
  const done = shown >= plain.length;
  const { shown: seen, hidden } = revealSpans(spans, shown);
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
            <span>
              <Spans spans={seen} />
            </span>
            <span class="unrevealed" aria-hidden="true">
              <Spans spans={hidden} />
            </span>
          </p>
        </div>
        <div class="dialogue-controls">
          <SpeakButton speech={speech} available={m.speechAvailable} text={plain} testid="speak-line" />
          {m.glyphs === 'touch' && <FastForward input={input} />}
          <span class={`advance-hint${done ? ' ready' : ''}`} aria-hidden="true">
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> ▶
          </span>
        </div>
      </div>
    </div>
  );
}

/** Touch has no B button: hold this to fast-forward lines already read (icon only, like the hold-B tip). */
function FastForward({ input }: { input: InputHub }) {
  const up = () => input.touch('EVADE', false);
  useEffect(() => up, []); // never leave B "held" when the box goes away
  return (
    <button
      type="button"
      class="ff-btn"
      aria-label="Fast-forward"
      data-testid="fast-forward"
      onClick={(e) => e.stopPropagation()}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        input.touch('EVADE', true);
        try {
          (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        } catch {
          // a synthetic or already-ended pointer: holding still works without capture
        }
      }}
      onPointerUp={up}
      onPointerCancel={up}
      onLostPointerCapture={up}
    >
      ⏩
    </button>
  );
}
