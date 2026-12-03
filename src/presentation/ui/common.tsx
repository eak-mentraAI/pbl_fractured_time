// Small shared pieces: asset URLs, button glyphs, SVG marks, read-aloud button.
import { ASSETS } from '../../content/generated/assets';
import { glyphLabel } from '../../systems/input/index';
import type { Action, GamepadMapping, GlyphSet } from '../../systems/input/types';
import type { Speech } from '../../systems/speech/index';
import { helpLabel } from './text';

type AssetInfo = { url: string; w: number; h: number; kind: string };
export const assetInfo = (id: string | undefined): AssetInfo | undefined =>
  id ? (ASSETS as Record<string, AssetInfo>)[id] : undefined;
export const assetUrl = (id: string | undefined): string | undefined => assetInfo(id)?.url;

export function AssetImg(props: { id: string | undefined; alt?: string; class?: string }) {
  const url = assetUrl(props.id);
  if (!url) return null;
  return <img src={url} alt={props.alt ?? ''} class={props.class} draggable={false} />;
}

/** Face-button positions per slot (A/B/X/Y) map to these semantic actions. */
export const SLOT_ACTION: Record<string, Action> = { A: 'CONFIRM', B: 'EVADE', X: 'INTERACT', Y: 'DEVICE' };

/** A button glyph in the current glyph set. Touch shows none: the button itself is the control (TECH_SPEC §7). */
export function Glyph(props: { action: Action; glyphs: GlyphSet; mapping?: GamepadMapping; slot?: string }) {
  if (props.glyphs === 'touch') return null;
  const label = glyphLabel(props.action, props.glyphs, props.mapping);
  const text = label || props.slot || '';
  if (!text) return null;
  const cls = `glyph glyph-${props.glyphs} glyph-${props.slot ?? props.action.toLowerCase()}`;
  return (
    <span class={cls} aria-hidden="true">
      {text}
    </span>
  );
}

export function RippleMark() {
  return (
    <span class="ripple-mark" title="Causes Time Ripples" aria-label="Causes Time Ripples">
      <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
        <path
          d="M12 12m-1.5 0a1.5 1.5 0 1 0 3 0a4 4 0 1 0 -8 0a6.5 6.5 0 1 0 13 0a9 9 0 1 0 -18 0"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
        />
      </svg>
    </span>
  );
}

export function Star() {
  return (
    <span class="star" aria-label="First try">
      <svg viewBox="0 0 24 24" width="1em" height="1em" aria-hidden="true">
        <path d="M12 2l3 6.9 7.5.7-5.7 5 1.7 7.4L12 18l-6.5 4 1.7-7.4-5.7-5 7.5-.7z" fill="currentColor" />
      </svg>
    </span>
  );
}

export function SpeakButton(props: { speech: Speech; available: boolean; text: string; testid?: string; small?: boolean }) {
  if (!props.available) return null;
  return (
    <button
      type="button"
      class={`speak-btn${props.small ? ' small' : ''}`}
      aria-label="Read to me"
      data-testid={props.testid}
      onClick={(e) => {
        e.stopPropagation();
        props.speech.speak(props.text);
      }}
    >
      🔊
    </button>
  );
}


/**
 * A small "?" next to a setting's name. It opens or closes a short explanation right under the setting
 * (an inline disclosure, not a pop-up); the screen keeps which one is open, so B / Esc can close it.
 */
export function HelpButton(props: { label: string; open: boolean; onToggle: () => void; controls: string; testid: string }) {
  return (
    <button
      type="button"
      class={`help-btn${props.open ? ' open' : ''}`}
      aria-label={helpLabel(props.label)}
      aria-expanded={props.open}
      aria-controls={props.controls}
      data-testid={props.testid}
      onClick={(e) => {
        e.stopPropagation();
        props.onToggle();
      }}
    >
      <span class="help-dot" aria-hidden="true">
        ?
      </span>
    </button>
  );
}

/** The explanation a HelpButton opens. */
export function HelpText(props: { id: string; text: string; open: boolean }) {
  return (
    <p class="setting-help" id={props.id} data-testid={props.id} hidden={!props.open}>
      {props.text}
    </p>
  );
}
