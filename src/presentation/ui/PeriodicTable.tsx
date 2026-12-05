// The whole periodic table (D23): a pop-up from any chemistry puzzle. The puzzle's elements are lit up;
// tap (or move to) a square to see it bigger with its name.
import { createPortal } from 'preact/compat';
import { useRef, useState } from 'preact/hooks';
import { ELEMENTS, type Element } from '../../content/periodic';
import type { Speech } from '../../systems/speech/index';
import { SpeakButton } from './common';
import { useLayer } from './focus';
import { PERIODIC } from './text';

export function PeriodicTable(p: { lit: string[]; onClose: () => void; speech: Speech; speechAvailable: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pick, setPick] = useState<Element>(ELEMENTS.find((e) => e.symbol === p.lit[0]) ?? ELEMENTS[0]!);
  useLayer(ref, { z: 12, onBack: p.onClose });
  const say = (e: Element) => `${e.name}. Symbol ${e.symbol.split('').join(' ')}. Number ${e.number}.`;
  const [zoom, setZoom] = useState(1);
  // Drawn at the top of the page so it covers the HUD (the puzzle screen sits below it).
  return createPortal(
    <div class="modal-backdrop periodic-wrap" ref={ref} data-testid="periodic" role="dialog" aria-label={PERIODIC.title}>
      <div class="paper-panel modal periodic">
        <div class="modal-head">
          <h2 class="display">{PERIODIC.title}</h2>
          <button class="close-btn" data-testid="periodic-close" onClick={p.onClose}>
            ✕ {PERIODIC.close}
          </button>
        </div>
        <div class="periodic-body">
          <div class="periodic-top">
            <div class="periodic-pick" data-testid="periodic-pick" aria-live="polite">
              <span class="pick-number">{pick.number}</span>
              <span class="pick-symbol">{pick.symbol}</span>
              <span class="pick-name">{pick.name}</span>
              <SpeakButton speech={p.speech} available={p.speechAvailable} text={say(pick)} small />
            </div>
            <p class="periodic-note">{PERIODIC.note}</p>
            <div class="periodic-zoom">
              <button class="close-btn" aria-label={PERIODIC.zoomOut} data-testid="periodic-zoom-out" onClick={() => setZoom((z) => Math.max(1, z - 0.5))}>
                −
              </button>
              <button class="close-btn" aria-label={PERIODIC.zoomIn} data-testid="periodic-zoom-in" onClick={() => setZoom((z) => Math.min(3, z + 0.5))}>
                +
              </button>
            </div>
          </div>
          <div class="periodic-scroll">
            <div class="periodic-grid" style={{ '--pt-zoom': String(zoom) }}>
              {ELEMENTS.map((e) => (
                <button
                  key={e.number}
                  class={`pt-cell${p.lit.includes(e.symbol) ? ' lit' : ''}${pick === e ? ' picked' : ''}`}
                  style={{ gridRow: e.row, gridColumn: e.col }}
                  data-testid={`pt-${e.symbol}`}
                  aria-label={`${e.number} ${e.symbol} ${e.name}`}
                  onClick={() => setPick(e)}
                  onFocus={() => setPick(e)}
                >
                  <span class="pt-num">{e.number}</span>
                  <span class="pt-sym">{e.symbol}</span>
                </button>
              ))}
              <span class="pt-gap" style={{ gridRow: 6, gridColumn: 3 }} aria-hidden="true">
                57–71
              </span>
              <span class="pt-gap" style={{ gridRow: 7, gridColumn: 3 }} aria-hidden="true">
                89–103
              </span>
            </div>
          </div>
          <p class="known">{PERIODIC.known}</p>
        </div>
      </div>
    </div>,
    document.body,
  );
}
