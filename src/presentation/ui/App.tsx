// Root of the DOM overlay. Renders the current screen, the current request, the HUD, overlays and toasts.
import { useEffect, useState } from 'preact/hooks';
import type { Request } from '../../core/engine';
import { AssetImg } from './common';
import { Dialogue } from './Dialogue';
import { FieldNotes } from './FieldNotes';
import { CharacterSelect, ConfirmCharacter, ModePick, Overwrite, SkipTraining, Title } from './Menus';
import type { AppDeps, UiActions, UiModel } from './model';
import { CompassScreen, ControllerLost, PauseMenu } from './Overlays';
import { Card, ChoiceCards, ContentNote, Notice, OfferRecovery, Prompt } from './Play';
import { QteOverlay } from './Qte';
import { Recap } from './Recap';
import { ScienceCue, SciencePuzzle, ScienceResult } from './Science';
import { SettingsScreen } from './Settings';
import { TITLE } from './text';

export function App(deps: AppDeps) {
  const { store, actions: a, pack } = deps;
  const [m, setM] = useState<UiModel>(store.get());
  useEffect(() => store.subscribe(() => setM(store.get())), []);
  const p = { m, a, pack };
  let screen;
  switch (m.screen) {
    case 'title':
      screen = <Title {...p} />;
      break;
    case 'mode':
      screen = <ModePick {...p} />;
      break;
    case 'select':
      screen = <CharacterSelect {...p} />;
      break;
    case 'confirm':
      screen = <ConfirmCharacter {...p} />;
      break;
    case 'skipTutorial':
      screen = <SkipTraining {...p} />;
      break;
    case 'overwrite':
      screen = <Overwrite {...p} />;
      break;
    case 'play':
      screen = <PlayScreen deps={deps} m={m} />;
      break;
    default:
      screen = <div class="screen center-screen boot">…</div>;
  }
  return (
    <div class={`app screen-${m.screen}`}>
      {screen}
      {m.overlays.map((o, i) => {
        const z = 10 + i;
        if (o === 'pause') return <PauseMenu key={o} m={m} a={a} z={z} />;
        if (o === 'settings') return <SettingsScreen key={o} m={m} a={a} z={z} />;
        if (o === 'compass') return <CompassScreen key={o} m={m} a={a} z={z} />;
        if (o === 'fieldNotes') return <FieldNotes key={o} m={m} a={a} pack={pack} z={z} />;
        return <ControllerLost key={o} m={m} a={a} />;
      })}
      <Toasts m={m} />
      <div class="rotate-card" role="alert">
        <div class="paper-panel">
          <p class="display">↻</p>
          <p>Turn your iPad sideways</p>
        </div>
      </div>
    </div>
  );
}

function Toasts({ m }: { m: UiModel }) {
  return (
    <>
      <div class="toasts" aria-live="polite" data-testid="toasts">
        {m.toasts.map((t) => (
          <div key={t.id} class="toast">
            {t.text}
          </div>
        ))}
      </div>
      {m.dateBanner && (
        <div key={m.dateBanner.id} class="date-banner" data-testid="date-banner">
          {m.dateBanner.text}
        </div>
      )}
    </>
  );
}

function Hud({ m, a }: { m: UiModel; a: UiActions }) {
  const power = m.session?.state.device_integrity ?? 100;
  return (
    <div class="hud">
      <button class="hud-btn" aria-label="Pause" data-testid="hud-pause" onClick={() => a.openOverlay('pause')}>
        ❚❚
      </button>
      <button class="hud-btn journal" aria-label={TITLE.fieldNotes} data-testid="hud-notes" onClick={() => a.openOverlay('fieldNotes')}>
        📓
        {m.stamp && (
          <span key={m.stamp.id} class="journal-stamp" data-testid="journal-stamp">
            {m.stamp.text}
          </span>
        )}
      </button>
      <button class="hud-btn compass" aria-label="Chrono-compass" data-testid="hud-compass" onClick={() => a.openOverlay('compass')}>
        <AssetImg id={power < 40 ? 'u13_hud_compass_low' : 'u12_hud_compass_strong'} alt="" />
      </button>
    </div>
  );
}

function PlayScreen({ deps, m }: { deps: AppDeps; m: UiModel }) {
  const { actions: a, input } = deps;
  const req = m.request;
  // Portrait counts as an overlay: the rotate card covers the game and everything underneath waits.
  const paused = m.overlays.length > 0 || m.portrait;
  const body = req ? renderRequest(req, deps, m, paused) : null;
  const showHud = req && req.kind !== 'ending' && req.kind !== 'end';
  return (
    <div class={`play kind-${req?.kind ?? 'none'}`} key={m.seq}>
      {showHud && <Hud m={m} a={a} />}
      {body}
      {req?.kind === 'qte' && <QteOverlay store={deps.qteStore} input={input} glyphs={m.glyphs} mapping={m.mapping} prompts={req.stagePrompts} />}
    </div>
  );
}

function renderRequest(req: Request, deps: AppDeps, m: UiModel, paused: boolean) {
  const { actions: a, speech, input, pack } = deps;
  const base = { m, a, speech, paused };
  switch (req.kind) {
    case 'lines':
      return <Dialogue lines={req.lines} m={m} a={a} speech={speech} input={input} paused={paused} />;
    case 'card':
      return <Card req={req} {...base} />;
    case 'contentNote':
      return <ContentNote {...base} />;
    case 'choice':
      return <ChoiceCards req={req} {...base} clock={deps.choiceStore} />;
    case 'prompt':
      return <Prompt req={req} {...base} />;
    case 'scienceCue':
      return <ScienceCue req={req} {...base} />;
    case 'science':
      return <SciencePuzzle req={req} {...base} />;
    case 'scienceResult':
      return <ScienceResult req={req} {...base} />;
    case 'offerRecovery':
      return <OfferRecovery {...base} />;
    case 'notice':
      return <Notice req={req} {...base} />;
    case 'ending':
      return <Recap req={req} m={m} a={a} speech={speech} pack={pack} />;
    case 'qte':
    case 'end':
      return null;
  }
}
