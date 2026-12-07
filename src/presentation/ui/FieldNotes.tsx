// Field Notes: People (trust words, memorial), Archive x / 11, Science Notebook x / 7, Glossaries.
// Shows the current run when one is loaded, plus progress across runs from the profile.
import { useState } from 'preact/hooks';
import type { Session } from '../../core/state';
import type { CharacterId, ContentPack, Line, PuzzleId, StoryNode } from '../../content/schema';
import { Star } from './common';
import { Modal } from './Overlays';
import type { UiActions, UiModel } from './model';
import { leadIn } from './present';
import { SecretPageView } from './Recap';
import { ARCHIVE, HISTORY_GLOSSARY, NOTEBOOK, PEOPLE, SECRET, SYSTEM, TITLE, trustWord } from './text';

type Tab = 'people' | 'archive' | 'notebook' | 'glossary';
const TABS: { id: Tab; label: string }[] = [
  { id: 'people', label: 'People' },
  { id: 'archive', label: 'Archive' },
  { id: 'notebook', label: 'Science Notebook' },
  { id: 'glossary', label: 'Glossary' },
];

function nodeLines(n: StoryNode): Line[] {
  const out: Line[] = [];
  const add = (ls?: Line[]) => ls && out.push(...ls);
  switch (n.kind) {
    case 'scene':
    case 'ending':
      add(n.lines);
      break;
    case 'card':
      add(n.body);
      break;
    case 'choice':
      add(n.leadIn);
      for (const o of n.options) add(o.lines);
      break;
    case 'prompt':
      add(n.yes.lines);
      add(n.no.lines);
      break;
    case 'qte':
      add(n.leadIn);
      add(n.onSuccess.lines);
      add(n.onFail.lines);
      break;
    case 'science':
      add(n.leadIn);
      add(n.onCorrect.lines);
      add(n.onRipple?.lines);
      add(n.onWrong.lines);
      break;
    default:
      break;
  }
  return out;
}

/** Cast members whose lines were in nodes this run visited. */
function metCast(pack: ContentPack, s: Session): Set<string> {
  const met = new Set<string>();
  for (const id of new Set(s.logs.visitedNodes)) {
    const n = pack.nodes[id];
    if (!n) continue;
    for (const l of nodeLines(n)) if (typeof l.speaker === 'string') met.add(l.speaker);
  }
  const comp = s.state.companion;
  if (comp === 'courier') met.add('JONAH');
  if (comp === 'tomas') met.add('TOMAS');
  if (comp === 'will') met.add('WILL');
  return met;
}

export function FieldNotes({ m, a, pack, z }: { m: UiModel; a: UiActions; pack: ContentPack; z: number }) {
  const s = m.session;
  const [tab, setTab] = useState<Tab>(s ? 'people' : 'archive');
  return (
    <Modal m={m} z={z} title={TITLE.fieldNotes} onClose={() => a.closeOverlay()} testid="field-notes" class="field-notes">
      <div class="tabs" role="tablist">
        {TABS.filter((t) => t.id !== 'people' || s).map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            class={`tab${tab === t.id ? ' on' : ''}`}
            data-testid={`notes-tab-${t.id}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div class="tab-body">
        {tab === 'people' && s && <People pack={pack} s={s} />}
        {tab === 'archive' && <Archive m={m} pack={pack} />}
        {tab === 'notebook' && <Notebook m={m} pack={pack} />}
        {tab === 'glossary' && <Glossary pack={pack} />}
      </div>
    </Modal>
  );
}

function People({ pack, s }: { pack: ContentPack; s: Session }) {
  const met = metCast(pack, s);
  const st = s.state;
  const trevino = met.has('JOSEFA') || met.has('TOMAS');
  const jonah = met.has('JONAH');
  const lost = st.courier_fate === 'lost';
  const listened = s.logs.choiceLog.some((c) => c.optionId === 'C3_LETTER_A');
  return (
    <div class="people">
      {trevino && (
        <article class="person">
          <h3>{PEOPLE.trevino.name}</h3>
          <p class="about">{PEOPLE.trevino.about}</p>
          <p>
            <b>{trustWord(st.family_trust)}</b> · <em>{PEOPLE.trevino.quotes[st.family_trust + 2]}</em>
          </p>
          {st.shelter_available && <p class="note">{PEOPLE.trevino.shelter}</p>}
        </article>
      )}
      {jonah && !lost && (
        <article class="person">
          <h3>{PEOPLE.jonah.name}</h3>
          <p class="about">{PEOPLE.jonah.about}</p>
          <p>
            <b>{trustWord(st.courier_trust)}</b> · <em>{PEOPLE.jonah.quotes[st.courier_trust + 2]}</em>
          </p>
          {st.courier_fate === 'safe' && <p class="note">{PEOPLE.jonah.safe}</p>}
          {st.courier_fate === 'injured' && <p class="note">{PEOPLE.jonah.injured}</p>}
        </article>
      )}
      {lost && (
        <article class="person memorial" data-testid="memorial">
          <h3>{PEOPLE.memorial.heading}</h3>
          <p>
            <b>{PEOPLE.memorial.line}</b>
          </p>
          {listened && <p>{PEOPLE.memorial.letter}</p>}
          <p class="about">{PEOPLE.memorial.note}</p>
        </article>
      )}
      <h3>Others</h3>
      <ul class="others">
        {PEOPLE.others
          .filter((o) => o.key === 'VEGA' || met.has(o.key) || (o.key === 'LUCY' && met.has('ISAAC')))
          .map((o) => (
            <li key={o.key}>
              <b>{o.name}:</b> {o.line}
            </li>
          ))}
      </ul>
    </div>
  );
}

function Archive({ m, pack }: { m: UiModel; pack: ContentPack }) {
  const s = m.session;
  const have = new Set(s ? s.state.historical_records : m.profile.recordsSeen);
  const ever = new Set(m.profile.recordsSeen);
  const isRowan = (s?.state.character_id ?? m.character) === 'rowan';
  // D22: the secret page stays in the journal once earned (sketched by this girl if she earned it).
  const earned = (m.profile.secretPageSeen ?? []) as CharacterId[];
  const me = (s?.state.character_id ?? m.character) as CharacterId | undefined;
  const golds = (m.profile.goldPageSeen ?? []) as CharacterId[]; // D24
  const secretBy = me && earned.includes(me) ? me : (golds[0] ?? earned[0]);
  return (
    <div class="archive">
      <h3 data-testid="archive-count">{ARCHIVE.heading(have.size)}</h3>
      {secretBy && (
        <section class="archive-secret" data-testid="archive-secret">
          <h4>{SECRET.journal}</h4>
          <SecretPageView pack={pack} name={pack.characters[secretBy].name} gold={golds.includes(secretBy)} />
        </section>
      )}
      {s && <p class="progress">Found in any journey: {new Set([...ever, ...have]).size} / 11</p>}
      <p class="key">{ARCHIVE.key}</p>
      {Object.values(pack.records).map((r) => {
        const open = have.has(r.id);
        const rec = r as typeof r & { where?: string };
        if (!open) {
          return (
            <article key={r.id} class="record locked">
              <h4>{r.rowanOnly && !isRowan ? ARCHIVE.rowanOnly : '🔒'}</h4>
            </article>
          );
        }
        return (
          <article key={r.id} class="record">
            <h4>{r.title}</h4>
            {rec.where && <p class="where">{rec.where}</p>}
            {r.fact.map((f, i) => {
              // "Still debated:", "Bigger picture:", "Based on fact:" keep their own words as the label.
              const { lead, rest } = leadIn(f);
              return (
                <p key={`f${i}`} data-testid="record-paragraph">
                  {lead ? <span class="label lead">{lead}</span> : <span class="label fact">{SYSTEM.fact}</span>} {rest}
                </p>
              );
            })}
            {r.dramatized?.map((d, i) => (
              <p key={`d${i}`}>
                <span class="label dram">{SYSTEM.dramatized}</span> {d}
              </p>
            ))}
          </article>
        );
      })}
    </div>
  );
}

function Notebook({ m, pack }: { m: UiModel; pack: ContentPack }) {
  const s = m.session;
  // Only notes still in the game count (D23 renamed five; older saves may hold the old names).
  const known = new Set(Object.values(pack.puzzles).map((p) => p.note as string));
  const have = new Set((s ? s.state.science_notes : m.profile.notesSeen).filter((n) => known.has(n)));
  const ever = new Set(m.profile.notesSeen.filter((n) => known.has(n)));
  const stars = new Set(
    (s?.logs.puzzleLog ?? []).filter((p) => p.firstTry && p.result === 'correct').map((p) => p.puzzleId),
  );
  return (
    <div class="notebook">
      <h3 data-testid="notebook-count">{NOTEBOOK.heading(have.size)}</h3>
      <p class="key">{NOTEBOOK.sub}</p>
      {s && <p class="progress">Found in any journey: {new Set([...ever, ...have]).size} / 7</p>}
      {(Object.keys(pack.puzzles) as PuzzleId[]).map((id) => {
        const pz = pack.puzzles[id];
        if (!have.has(pz.note)) {
          return (
            <article key={id} class="note-card locked">
              <p>{NOTEBOOK.locked}</p>
            </article>
          );
        }
        return (
          <article key={id} class="note-card">
            <h4>
              {pz.title} {stars.has(id) && <Star />}
            </h4>
            <p>
              <b>{pz.noteWord}</b>: {pz.noteCard}
            </p>
            {pz.moreTerms?.map((x) => (
              <p key={x.word}>
                <b>{x.word}</b>: {x.card}
              </p>
            ))}
            <p class="known">{pz.known}</p>
            {pz.tryAtHome && (
              <div class="try-home">
                <b>{NOTEBOOK.tryAtHome}:</b> {pz.tryAtHome}
              </div>
            )}
          </article>
        );
      })}
    </div>
  );
}

function Glossary({ pack }: { pack: ContentPack }) {
  return (
    <div class="glossary">
      <h3>Science Glossary</h3>
      <dl>
        {Object.values(pack.puzzles).flatMap((pz) =>
          [{ word: pz.noteWord, card: pz.noteCard }, ...(pz.moreTerms ?? [])].map((x) => (
            <div key={x.word}>
              <dt>{x.word}</dt>
              <dd>{x.card.split('. ')[0]?.replace(/\.$/, '')}.</dd>
            </div>
          )),
        )}
      </dl>
      <h3>History Glossary</h3>
      <dl>
        {HISTORY_GLOSSARY.map((g) => (
          <div key={g.term}>
            <dt>{g.term}</dt>
            <dd>{g.meaning}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
