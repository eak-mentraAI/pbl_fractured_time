// QTE overlay, drawn from QteView snapshots: big glyphs, a time bar, the one-line prompt, 3-2-1.
// The Director runs the QteRun and feeds it input; this only draws and offers on-screen touch controls.
import { useEffect, useState } from 'preact/hooks';
import { glyphLabel } from '../../systems/input/index';
import type { Action, GamepadMapping, GlyphSet, InputHub } from '../../systems/input/types';
import type { QteView } from '../../systems/qte/types';
import type { Store } from './model';

const ARROW: Record<string, string> = { NAV_UP: '↑', NAV_DOWN: '↓', NAV_LEFT: '←', NAV_RIGHT: '→' };
const big = (a: Action | undefined, g: GlyphSet, map: GamepadMapping) => {
  if (!a) return '';
  if (ARROW[a]) return ARROW[a]!;
  return glyphLabel(a, g, map) || (a === 'CONFIRM' ? 'A' : a);
};

function TouchKey({ action, label, input }: { action: Action; label: string; input: InputHub }) {
  return (
    <button
      type="button"
      class={`qte-key key-${action.toLowerCase()}`}
      aria-label={label}
      data-testid={`qte-key-${action}`}
      onPointerDown={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
        input.touch(action, true);
      }}
      onPointerUp={() => input.touch(action, false)}
      onPointerCancel={() => input.touch(action, false)}
    >
      {label}
    </button>
  );
}

export function QteOverlay(props: { store: Store<QteView | null>; input: InputHub; glyphs: GlyphSet; mapping: GamepadMapping }) {
  const [v, setV] = useState(props.store.get());
  useEffect(() => props.store.subscribe(() => setV(props.store.get())), []);
  if (!v) return null;
  const { glyphs, mapping, input } = props;
  const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
  return (
    <div class={`qte phase-${v.phase}`} data-testid="qte" data-phase={v.phase} data-pattern={v.pattern}>
      <p class="qte-prompt">{v.prompt}</p>
      {v.stage && (
        <p class="qte-stage">
          {v.stage.index + 1} / {v.stage.count}
        </p>
      )}
      {v.phase === 'leadIn' && <div class="qte-countdown" aria-live="assertive">{v.countdown}</div>}
      {v.phase === 'success' && <div class="qte-result ok">✓ Success</div>}
      {v.phase === 'fail' && <div class="qte-result bad">✗ Missed</div>}
      {v.phase === 'running' && (
        <div class="qte-center">
          {v.sequence ? (
            <div class="qte-seq">
              {v.sequence.map((s, i) => (
                <span key={i} class={`qte-glyph ${s.state}`}>
                  {ARROW[s.arrow]}
                </span>
              ))}
            </div>
          ) : (
            v.expect && <span class="qte-glyph current huge">{big(v.expect, glyphs, mapping)}</span>
          )}
          {v.watcherLooking !== undefined && (
            <div class={`qte-watcher ${v.watcherLooking ? 'looking' : 'away'}`}>
              {v.watcherLooking ? '👁 Freeze!' : '🚶 Move!'}
            </div>
          )}
          {v.hold && <div class="qte-holdtip">Hold to fill the bar</div>}
          {v.zone && (
            <div class="qte-zone">
              <div class="zone" style={{ left: pct(v.zone.from), width: pct(v.zone.to - v.zone.from) }} />
              <div class="marker" style={{ left: pct(v.zone.marker) }} />
            </div>
          )}
        </div>
      )}
      <div class="qte-bars">
        <div class="timer-bar" aria-label="Time left">
          <div class="timer-fill" style={{ transform: `scaleX(${Math.max(0, Math.min(1, v.timeLeft))})` }} />
        </div>
        <div class="progress-bar" aria-label="Progress">
          <div class="progress-fill" style={{ width: pct(v.progress) }} />
        </div>
      </div>
      <div class="qte-pad" aria-label="Touch controls">
        <div class="dpad">
          <TouchKey action="NAV_UP" label="↑" input={input} />
          <TouchKey action="NAV_LEFT" label="←" input={input} />
          <TouchKey action="NAV_RIGHT" label="→" input={input} />
          <TouchKey action="NAV_DOWN" label="↓" input={input} />
        </div>
        <TouchKey action="CONFIRM" label="A" input={input} />
      </div>
    </div>
  );
}
