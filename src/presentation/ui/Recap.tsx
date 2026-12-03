// The ending / recap screen (script 08 RECAP SCREEN), built from request.recap.
import { useEffect, useRef } from 'preact/hooks';
import type { Request } from '../../core/engine';
import type { Speech } from '../../systems/speech/index';
import { AssetImg, Glyph, SpeakButton } from './common';
import { useLayer } from './focus';
import { REVEAL_MS, type UiActions, type UiModel } from './model';
import { EMBLEM, EMBLEM_ART, RECAP } from './text';

export function Recap({ req, m, a, speech }: { req: Extract<Request, { kind: 'ending' }>; m: UiModel; a: UiActions; speech: Speech }) {
  const ref = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const openedAt = useRef(performance.now());
  const r = req.recap;
  const endings = new Set(m.profile.endingsSeen).size;
  const ch = m.session?.state.character_id ?? m.character;
  const readText = [r.card, r.sub, RECAP.why, r.why, ...r.keyChoices].join('. ');
  // Read to me works here like everywhere else; the first A press moves focus to the first button.
  useLayer(ref, {
    z: 1,
    autoFocus: false,
    handler: (e) => {
      if (e.down && e.action === 'READ_ALOUD') return speech.speak(readText), true;
      // A presses still arriving from the last line don't act on the recap (03-F6).
      if (e.action === 'CONFIRM' && performance.now() - openedAt.current < REVEAL_MS) return true;
      return false;
    },
  });
  // Open at the top with the ending's name in view (04-F6).
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0;
    title.current?.focus({ preventScroll: true });
  }, []);
  const buttons = r.buttons.filter((b) => b !== 'replaySanJacinto' || m.hasSanJacinto);
  return (
    <div class="screen recap-screen" ref={ref} data-testid="ending" data-ending={r.ending}>
      <div class="recap paper-panel" ref={panel}>
        <p class="recap-heading">{RECAP.heading}</p>
        <div class="recap-card">
          <AssetImg id={EMBLEM_ART[ch]} alt={EMBLEM[ch]} class="recap-emblem" />
          <div>
            <h2 class="display" ref={title} tabIndex={-1} data-testid="recap-title">
              {r.card}
            </h2>
            <p class="card-sub">{r.sub}</p>
          </div>
          <SpeakButton speech={speech} available={m.speechAvailable} text={readText} />
        </div>
        <section>
          <h3>{RECAP.why}</h3>
          <p>{r.why}</p>
        </section>
        {r.keyChoices.length > 0 && (
          <section>
            <h3>{RECAP.keyChoices}</h3>
            <ul class="recap-list">
              {r.keyChoices.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          </section>
        )}
        {r.rippleSources.length > 0 && (
          <section>
            <h3>{RECAP.ripples}</h3>
            <ul class="recap-list">
              {r.rippleSources.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          </section>
        )}
        {r.science.length > 0 && (
          <section>
            <h3>{RECAP.science}</h3>
            <ul class="recap-list">
              {r.science.map((k, i) => (
                <li key={i}>{k}</li>
              ))}
            </ul>
          </section>
        )}
        <p class="recap-counts">{RECAP.counts(r.counts.records, r.counts.notes, endings)}</p>
        <p class="closing">{RECAP.closing}</p>
        <div class="row">
          {buttons.map((b, i) => (
            <button
              key={b}
              class={`menu-btn${i === 0 ? ' big' : ''}`}
              data-testid={b === 'home' ? 'recap-home' : 'recap-replay'}
              data-autofocus={i === 0 ? true : undefined}
              onClick={() => a.recapButton(b)}
            >
              {i === 0 && <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" />}{' '}
              {b === 'home' ? RECAP.home : RECAP.replay}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
