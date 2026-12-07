// Title, New Journey (mode), Character select, Confirm, Skip training, Overwrite.
import type { ComponentChildren } from 'preact';
import { useRef, useState } from 'preact/hooks';
import { CHARACTERS, type CharacterId, type ContentPack } from '../../content/schema';
import { AssetImg, Glyph, HelpButton, HelpText } from './common';
import { useLayer } from './focus';
import { GuideViewer } from './Guide';
import { Modal } from './Overlays';
import type { UiActions, UiModel } from './model';
import { CONFIRM, MODE, PANELS, SELECT, SETTING_HELP, SKIP_TUTORIAL, SYSTEM, TITLE } from './text';

type P = { m: UiModel; a: UiActions; pack: ContentPack };

export function Title({ m, a }: P) {
  const ref = useRef<HTMLDivElement>(null);
  const s = m.profile.settings;
  const endings = new Set(m.profile.endingsSeen).size;
  const [about, setAbout] = useState(false);
  const [guide, setGuide] = useState(false);
  // Which "?" explanation is open on the title (B / Esc closes it).
  const [help, setHelp] = useState<string | null>(null);
  const toggleHelp = (id: string) => setHelp((cur) => (cur === id ? null : id));
  useLayer(ref, { z: 5, onBack: help ? () => setHelp(null) : undefined });
  return (
    <div class="screen title-screen" ref={ref} data-testid="title">
      {about && (
        <Modal
          m={m}
          z={10}
          title={TITLE.aboutLabel}
          onClose={() => setAbout(false)}
          testid="about"
          class="about-modal"
        >
          <p class="about-text">{TITLE.about}</p>
        </Modal>
      )}
      {guide && <GuideViewer m={m} onClose={() => setGuide(false)} />}
      <div class="title-logo">
        <h1 class="logo">{TITLE.logo}</h1>
        <p class="tagline">{TITLE.tagline}</p>
      </div>
      <div class="title-menu paper-panel">
        <button class="menu-btn big" data-testid="title-new" data-autofocus onClick={() => a.newJourney()}>
          {TITLE.newJourney}
        </button>
        {m.continueLabel && (
          <button class="menu-btn" data-testid="title-continue" onClick={() => a.continueGame()}>
            {m.continueLabel}
          </button>
        )}
        <button class="menu-btn half" data-testid="title-notes" onClick={() => a.openOverlay('fieldNotes')}>
          {TITLE.fieldNotes}
        </button>
        <button class="menu-btn half" data-testid="title-settings" onClick={() => a.openOverlay('settings')}>
          {TITLE.settings}
        </button>
        <div class="toggle-row" role="group" aria-label={TITLE.timers}>
          <span class="toggle-label">{TITLE.timers}:</span>
          <HelpButton
            label={TITLE.timers}
            open={help === 'help-timers'}
            onToggle={() => toggleHelp('help-timers')}
            controls="help-timers-text"
            testid="help-timers"
          />
          <span class="toggle-segs">
            <button
              class={`seg${s.timerPreset === 'normal' ? ' on' : ''}`}
              aria-pressed={s.timerPreset === 'normal'}
              data-testid="timers-normal"
              onClick={() => a.setSetting('timerPreset', 'normal')}
            >
              {TITLE.timersNormal}
            </button>
            <button
              class={`seg${s.timerPreset === 'relaxed' ? ' on' : ''}`}
              aria-pressed={s.timerPreset === 'relaxed'}
              data-testid="timers-relaxed"
              onClick={() => a.setSetting('timerPreset', 'relaxed')}
            >
              {TITLE.timersRelaxed}
            </button>
          </span>
        </div>
        <HelpText id="help-timers-text" text={SETTING_HELP.timers} open={help === 'help-timers'} />
        <div class="toggle-row" role="group" aria-label={TITLE.classroom}>
          <span class="toggle-label">{TITLE.classroom}:</span>
          <HelpButton
            label={TITLE.classroom}
            open={help === 'help-classroom'}
            onToggle={() => toggleHelp('help-classroom')}
            controls="help-classroom-text"
            testid="help-classroom"
          />
          <span class="toggle-segs">
            <button
              class={`seg${s.classroomMode ? ' on' : ''}`}
              aria-pressed={s.classroomMode}
              data-testid="classroom-on"
              onClick={() => a.setSetting('classroomMode', true)}
            >
              {TITLE.on}
            </button>
            <button
              class={`seg${!s.classroomMode ? ' on' : ''}`}
              aria-pressed={!s.classroomMode}
              data-testid="classroom-off"
              onClick={() => a.setSetting('classroomMode', false)}
            >
              {TITLE.off}
            </button>
          </span>
        </div>
        <HelpText id="help-classroom-text" text={SETTING_HELP.classroom} open={help === 'help-classroom'} />
        {m.message && (
          <p class="message title-message" role="status" data-testid="title-message">
            {m.message}
          </p>
        )}
        <p class="endings-count" data-testid="endings-count">
          {TITLE.endingsFound(endings)}
        </p>
      </div>
      <div class="title-foot">
        <button
          class="info-btn"
          aria-label={TITLE.aboutLabel}
          title={TITLE.aboutLabel}
          data-testid="title-info"
          onClick={() => setAbout(true)}
        >
          <span class="info-dot" aria-hidden="true">
            i
          </span>
        </button>
        <button class="guide-link" data-testid="title-guide" onClick={() => setGuide(true)}>
          {TITLE.guide}
        </button>
        {!m.gamepadConnected && (
          <span class="controller-prompt">
            🎮 {m.glyphs === 'touch' || m.glyphs === 'keyboard' ? TITLE.controllerOptional : TITLE.controller}
          </span>
        )}
        <OfflineBadge m={m} />
      </div>
    </div>
  );
}

function OfflineBadge({ m }: { m: UiModel }) {
  const o = m.offline;
  if (o.state === 'ready')
    return (
      <span class="offline-badge ready" data-testid="offline-badge">
        {TITLE.offlineReady}
      </span>
    );
  if (o.state === 'downloading')
    return (
      <span class="offline-badge" data-testid="offline-badge">
        {TITLE.offlineDownloading(Math.round((o.progress ?? 0) * 100))}
      </span>
    );
  if (o.state === 'error' && o.retry)
    return (
      <button
        type="button"
        class="offline-badge"
        data-testid="offline-retry"
        data-focus
        onClick={() => o.retry?.()}
      >
        {TITLE.offlineDownloading(Math.round((o.progress ?? 0) * 100))} · {TITLE.offlineRetry}
      </button>
    );
  return null;
}

export function ModePick({ m, a }: P) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, { z: 5, onBack: () => a.back() });
  return (
    <div class="screen center-screen" ref={ref}>
      <div class="paper-panel mode-panel">
        <h2 class="display">{MODE.heading}</h2>
        <button
          class="menu-btn big"
          data-testid="mode-story"
          data-autofocus
          onClick={() => a.chooseMode('full')}
        >
          <span class="menu-main">{MODE.story}</span>
          <span class="menu-sub">({MODE.storySub})</span>
        </button>
        <button class="menu-btn big" data-testid="mode-demo" onClick={() => a.chooseMode('demo')}>
          <span class="menu-main">{MODE.demo}</span>
          <span class="menu-sub">({MODE.demoSub})</span>
        </button>
        <button class="menu-btn ghost" onClick={() => a.back()}>
          <Glyph action="EVADE" glyphs={m.glyphs} mapping={m.mapping} slot="B" /> {CONFIRM.no}
        </button>
      </div>
    </div>
  );
}

export function CharacterSelect({ m, a, pack }: P) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, { z: 5, onBack: () => a.back() });
  return (
    <div class="screen select-screen" ref={ref} data-testid="select">
      <div class="select-top">
        {/* Touch has no B button, so Back is on screen too (TECH_SPEC §7). Same words as the mode screen. */}
        <button class="menu-btn select-back" data-testid="select-back" onClick={() => a.back()}>
          <Glyph action="EVADE" glyphs={m.glyphs} mapping={m.mapping} slot="B" /> {CONFIRM.no}
        </button>
        <header class="select-head">
          <h2 class="display">{SELECT.heading}</h2>
          <p>{SELECT.sub}</p>
        </header>
      </div>
      <div class="select-panels">
        {CHARACTERS.map((c: CharacterId) => {
          const p = PANELS[c];
          return (
            <button
              key={c}
              class="select-panel"
              data-testid={`select-${c}`}
              data-autofocus={c === m.character ? true : undefined}
              onClick={() => a.chooseCharacter(c)}
            >
              <AssetImg id={pack.characters[c].selectArt} class="select-art" alt="" />
              <span class="select-text">
                <strong class="name-line">{p.nameLine}</strong>
                <span class="age-job">{p.ageJob}</span>
                <span>{p.about}</span>
                <span>
                  <b>Science:</b> {p.science}
                </span>
                <span>
                  <b>Edge:</b> {p.edge}
                </span>
                <em class="quote">{p.quote}</em>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function YesNo(props: {
  m: UiModel;
  question: ComponentChildren;
  yes: string;
  no: string;
  onYes: () => void;
  onNo: () => void;
  testYes?: string;
  testNo?: string;
  z?: number;
  testid?: string;
}) {
  const { m } = props;
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, {
    z: props.z ?? 5,
    onBack: props.onNo,
    handler: (e) => {
      if (!e.down) return false;
      if (e.action === 'CONFIRM' && !document.activeElement?.closest('.yesno')) {
        props.onYes();
        return true;
      }
      return false;
    },
  });
  return (
    <div class="screen center-screen" ref={ref} data-testid={props.testid}>
      <div class="paper-panel yesno">
        <p class="question">{props.question}</p>
        <div class="row">
          <button class="menu-btn big" data-testid={props.testYes} data-autofocus onClick={props.onYes}>
            <Glyph action="CONFIRM" glyphs={m.glyphs} mapping={m.mapping} slot="A" /> {props.yes}
          </button>
          <button class="menu-btn" data-testid={props.testNo} onClick={props.onNo}>
            <Glyph action="EVADE" glyphs={m.glyphs} mapping={m.mapping} slot="B" /> {props.no}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ConfirmCharacter({ m, a, pack }: P) {
  const name = pack.characters[m.character].name;
  return (
    <YesNo
      m={m}
      question={
        <>
          {CONFIRM.prompt} <strong>{name}</strong>?
        </>
      }
      yes={CONFIRM.yes}
      no={CONFIRM.no}
      onYes={() => a.confirmCharacter(true)}
      onNo={() => a.confirmCharacter(false)}
      testYes="confirm-start"
      testNo="confirm-back"
      testid="confirm"
    />
  );
}

export function SkipTraining({ m, a }: P) {
  return (
    <YesNo
      m={m}
      question={SKIP_TUTORIAL.prompt}
      yes={SKIP_TUTORIAL.yes}
      no={SKIP_TUTORIAL.no}
      onYes={() => a.skipTutorial(true)}
      onNo={() => a.skipTutorial(false)}
      testYes="skip-tutorial"
      testNo="play-tutorial"
    />
  );
}

export function Overwrite({ m, a }: P) {
  return (
    <YesNo
      m={m}
      question={
        <>
          {m.overwriteLabel}
          <br />
          {SYSTEM.overwrite}
        </>
      }
      yes={SYSTEM.yes}
      no={SYSTEM.no}
      onYes={() => a.confirmOverwrite(true)}
      onNo={() => a.confirmOverwrite(false)}
      testYes="overwrite-yes"
      testNo="overwrite-no"
    />
  );
}
