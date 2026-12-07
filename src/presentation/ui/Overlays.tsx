// Modal overlays: the shell, Compass screen, Pause, Controller lost.
import type { ComponentChildren } from 'preact';
import { useRef } from 'preact/hooks';
import { Glyph } from './common';
import { useLayer } from './focus';
import type { UiActions, UiModel } from './model';
import { starCount } from '../../core/endings';
import { COMPASS, STARS, SYSTEM, TITLE, eyesWord, ripplesWord } from './text';

export function Modal(props: {
  m: UiModel;
  z: number;
  title: string;
  onClose: () => void;
  /** B / Esc; defaults to onClose (Settings uses it to close an open "?" explanation first). */
  onBack?: () => void;
  testid: string;
  children: ComponentChildren;
  class?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useLayer(ref, { z: props.z, onBack: props.onBack ?? props.onClose });
  return (
    <div class="modal-backdrop" style={{ zIndex: 50 + props.z }} ref={ref}>
      <div class={`modal paper-panel ${props.class ?? ''}`} role="dialog" aria-modal="true" aria-label={props.title} data-testid={props.testid}>
        <header class="modal-head">
          <h2 class="display">{props.title}</h2>
          <button class="close-btn" aria-label="Close" data-testid={`${props.testid}-close`} onClick={props.onClose}>
            <Glyph action="EVADE" glyphs={props.m.glyphs} mapping={props.m.mapping} slot="B" /> ✕
          </button>
        </header>
        <div class="modal-body">{props.children}</div>
      </div>
    </div>
  );
}

export function CompassScreen({ m, a, z }: { m: UiModel; a: UiActions; z: number }) {
  const st = m.session?.state;
  return (
    <Modal m={m} z={z} title={COMPASS.heading} onClose={() => a.closeOverlay()} testid="compass" class="lab-screen compass-screen">
      {!st ? (
        <p>—</p>
      ) : (
        <dl class="meters">
          <div class="meter">
            <dt>{COMPASS.eyes.label}</dt>
            <dd data-testid="meter-eyes">{eyesWord(st.suspicion)}</dd>
            <p class="help">{COMPASS.eyes.help}</p>
          </div>
          <div class="meter">
            <dt>{COMPASS.ripples.label}</dt>
            <dd data-testid="meter-ripples">{ripplesWord(st.timeline_risk)}</dd>
            <p class="help">{COMPASS.ripples.help}</p>
          </div>
          <div class="meter">
            <dt>{COMPASS.power.label}</dt>
            <dd data-testid="meter-power">
              {st.device_integrity}%
              <span class="power-bar">
                <span style={{ width: `${st.device_integrity}%` }} />
              </span>
            </dd>
            <p class="help">{COMPASS.power.help}</p>
          </div>
          <div class="meter">
            <dt>{COMPASS.kit.label}</dt>
            <dd data-testid="meter-kit">{st.supplies} / 3</dd>
            <p class="help">{COMPASS.kit.help}</p>
          </div>
          <div class="meter wide">
            <dt>{STARS.label}</dt>
            <dd data-testid="meter-stars">{starCount(m.session!)}</dd>
            <p class="help">{STARS.help}</p>
          </div>
        </dl>
      )}
    </Modal>
  );
}

export function PauseMenu({ m, a, z }: { m: UiModel; a: UiActions; z: number }) {
  return (
    <Modal m={m} z={z} title={SYSTEM.paused} onClose={() => a.closeOverlay()} testid="pause" class="pause-menu">
      <div class="menu-col">
        <button class="menu-btn big" data-autofocus data-testid="pause-resume" onClick={() => a.closeOverlay()}>
          {SYSTEM.resume}
        </button>
        <button class="menu-btn" data-testid="pause-notes" onClick={() => a.openOverlay('fieldNotes')}>
          {TITLE.fieldNotes}
        </button>
        <button class="menu-btn" data-testid="pause-settings" onClick={() => a.openOverlay('settings')}>
          {TITLE.settings}
        </button>
        <button class="menu-btn" data-testid="pause-quit" onClick={() => a.saveAndQuit()}>
          {SYSTEM.saveQuit}
        </button>
        <SkipTip m={m} />
      </div>
    </Modal>
  );
}

export function ControllerLost({ m, a }: { m: UiModel; a: UiActions }) {
  return (
    <Modal m={m} z={100} title={SYSTEM.paused} onClose={() => a.closeOverlay()} testid="controller-lost">
      <p class="question">{SYSTEM.controllerLost}</p>
      <button class="menu-btn big" data-autofocus onClick={() => a.closeOverlay()}>
        {SYSTEM.resume}
      </button>
    </Modal>
  );
}

/**
 * "Hold B to fast-forward…" with the button of the device in use (04-F13): the key or pad glyph,
 * or the on-screen ⏩ button on touch. The words stay the script's.
 */
function SkipTip({ m }: { m: UiModel }) {
  const [before, after] = SYSTEM.skipSeen.split(' B ');
  if (after === undefined) return <p class="tip">{SYSTEM.skipSeen}</p>;
  return (
    <p class="tip" data-testid="skip-tip">
      {before}{' '}
      {m.glyphs === 'touch' ? <span aria-label="Fast-forward">⏩</span> : <Glyph action="EVADE" glyphs={m.glyphs} mapping={m.mapping} slot="B" />}{' '}
      {after}
    </p>
  );
}
