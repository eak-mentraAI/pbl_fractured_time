// The ending / recap screen (script 08 RECAP SCREEN), built from request.recap.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ContentPack } from '../../content/schema';
import type { Request } from '../../core/engine';
import type { Speech } from '../../systems/speech/index';
import { AssetImg, Glyph, SpeakButton } from './common';
import { useLayer } from './focus';
import { REVEAL_MS, type UiActions, type UiModel } from './model';
import { EMBLEM, EMBLEM_ART, RECAP, SECRET } from './text';

type RecapProps = { req: Extract<Request, { kind: 'ending' }>; m: UiModel; a: UiActions; speech: Speech; pack: ContentPack };

/** D22: players who earned it see the secret journal page first, then the recap. */
export function Recap(props: RecapProps) {
  const [page, setPage] = useState(props.req.recap.secretPage);
  if (page) return <SecretScreen {...props} onDone={() => setPage(false)} />;
  return <RecapBody {...props} />;
}

/** The journal page itself: the campfire sketch taped in, the title, the quote, a fact and the badge. */
export function SecretPageView({ pack, name, stars, gold }: { pack: ContentPack; name: string; stars?: number; gold?: boolean }) {
  const sp = pack.secretPage;
  return (
    <article class={`secret-page${gold ? ' gold' : ''}`} data-testid="secret-page-view">
      <figure class="secret-sketch">
        <AssetImg id={sp.art} alt={sp.title} class="secret-art" />
        <span class="tape tape-a" aria-hidden="true" />
        <span class="tape tape-b" aria-hidden="true" />
      </figure>
      <div class="secret-words">
        <h3 class="display">{sp.title}</h3>
        <p class="secret-quote">"{sp.quote}"</p>
        <p class="secret-by">{SECRET.sketchedBy(name)}</p>
        <p class="secret-fact">
          <span class="label fact">{SECRET.fact}</span> {sp.fact}
        </p>
        <p class="secret-badge" data-testid="secret-badge">
          <span aria-hidden="true">🏅</span> {sp.badge}
          {stars !== undefined && <span class="secret-stars"> · {SECRET.stars(stars)}</span>}
        </p>
        {gold && (
          <p class="secret-badge gold-badge" data-testid="gold-badge">
            <span aria-hidden="true">🏆</span> {sp.goldBadge}
            <span class="secret-stars"> · {sp.goldLine}</span>
          </p>
        )}
      </div>
    </article>
  );
}

function SecretScreen({ req, m, pack, speech, onDone }: RecapProps & { onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const openedAt = useRef(performance.now());
  const sp = pack.secretPage;
  const ch = m.session?.state.character_id ?? m.character;
  const name = pack.characters[ch].name;
  const gold = req.recap.goldPage;
  const found = gold ? SECRET.foundGold : SECRET.found;
  const readText = [found, sp.title, sp.quote, SECRET.sketchedBy(name), sp.fact, sp.badge, ...(gold ? [sp.goldBadge, sp.goldLine] : [])].join('. ');
  useLayer(ref, {
    z: 1,
    handler: (e) => {
      if (e.down && e.action === 'READ_ALOUD') return speech.speak(readText), true;
      // A presses still arriving from the last line don't skip the page.
      if (e.action === 'CONFIRM' && performance.now() - openedAt.current < REVEAL_MS) return true;
      return false;
    },
  });
  return (
    <div class="screen recap-screen secret-screen" ref={ref} data-testid="secret-page" data-ending={req.ending}>
      <div class="secret-panel paper-panel">
        <div class="secret-head">
          <p class="recap-heading">{found}</p>
          <SpeakButton speech={speech} available={m.speechAvailable} text={readText} />
        </div>
        <SecretPageView pack={pack} name={name} stars={req.recap.stars} gold={gold} />
        <div class="row">
          <button
            class="menu-btn big"
            data-testid="secret-continue"
            data-autofocus
            onClick={() => performance.now() - openedAt.current >= REVEAL_MS && onDone()}
          >
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> {SECRET.next}
          </button>
        </div>
      </div>
    </div>
  );
}

function RecapBody({ req, m, a, speech, pack }: RecapProps) {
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
        {r.secretPage && (
          <p class="secret-badge recap-badge">
            <span aria-hidden="true">🏅</span> {pack.secretPage.badge} · {pack.secretPage.title}
          </p>
        )}
        {r.goldPage && (
          <p class="secret-badge recap-badge">
            <span aria-hidden="true">🏆</span> {pack.secretPage.goldBadge}
          </p>
        )}
        {r.secretPage && !r.goldPage && (
          <p class="secret-hint" data-testid="gold-hint">
            {pack.secretPage.goldHint}
          </p>
        )}
        {r.secretHint && (
          <p class="secret-hint" data-testid="secret-hint">
            {pack.secretPage.hint}
          </p>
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
