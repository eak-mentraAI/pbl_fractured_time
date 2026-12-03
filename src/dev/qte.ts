// Dev-only QTE test page (WP-07): play any of the game's QTEs with controller, keyboard or touch,
// with the accessibility settings. Open /dev/qte.html on the dev server.
import type { ResolvedQteSpec } from '../core/qteRules';
import { qtes } from '../content/qte';
import type { QteId } from '../content/schema';
import { ALL_ACTIONS } from '../systems/input/mapping';
import { createInputHub, glyphLabel } from '../systems/input';
import { runQte, type QteRun, type QteSettings } from '../systems/qte';
import { baseStyle, devOnly, el, touchPad } from './common';

devOnly();
baseStyle();

const hub = createInputHub();
const clock = { now: () => performance.now() };

const pick = el('select', { 'data-testid': 'qte-pick' });
for (const id of Object.keys(qtes)) pick.append(el('option', { value: id }, `${id} (${qtes[id as QteId].pattern})`));
const mult = el('select', { 'data-testid': 'timer-mult' });
for (const m of ['1', '1.5', '2']) mult.append(el('option', { value: m }, `time ×${m}`));
const hold = el('input', { type: 'checkbox', 'data-testid': 'hold' });
const auto = el('input', { type: 'checkbox', 'data-testid': 'auto' });
const start = el('button', { type: 'button', 'data-testid': 'start' }, 'Start');
const pause = el('button', { type: 'button', 'data-testid': 'pause' }, 'Pause');
const resume = el('button', { type: 'button', 'data-testid': 'resume' }, 'Resume');
const out = el('div', { class: 'log', 'data-testid': 'view' });
const result = el('p', { 'data-testid': 'result' }, '');
const timeBar = el('div', { class: 'bar' }, el('span', {}));
const zoneBar = el('div', { class: 'bar' }, el('span', {}), el('i', {}));

document.body.append(
  el('h1', {}, 'QTE test page'),
  el('p', {}, pick, ' ', mult, ' ', el('label', {}, hold, ' hold to confirm'), ' ', el('label', {}, auto, ' auto-succeed'), ' ', start, ' ', pause, ' ', resume),
  el('p', {}, 'time'),
  timeBar,
  el('p', {}, 'zone (timed press)'),
  zoneBar,
  result,
  out,
  touchPad(hub, ALL_ACTIONS),
);

let run: QteRun | undefined;
let outcome: boolean | null = null;

function settings(): QteSettings {
  return { timerMultiplier: Number(mult.value), holdToConfirm: hold.checked, autoSucceed: auto.checked };
}

/** The spec as the engine would resolve it on a first try, with no character or lab changes. */
function resolved(id: QteId): ResolvedQteSpec {
  const spec = qtes[id];
  const r = { ...spec, attempt: 1 } as ResolvedQteSpec;
  if (spec.pattern === 'staged') r.difficulty = Math.max(0, (spec.stages ?? 3) - 1);
  return r;
}

function begin(id: QteId) {
  pick.value = id;
  outcome = null;
  result.textContent = 'running…';
  const r = runQte(resolved(id), settings(), clock);
  run = r;
  void r.result.then((ok) => {
    if (run !== r) return;
    outcome = ok;
    result.textContent = ok ? 'SUCCESS' : 'FAIL';
  });
}

hub.subscribe((e) => run?.input(e.action, e.down, e.t));
start.addEventListener('click', () => begin(pick.value as QteId));
pause.addEventListener('click', () => run?.pause());
resume.addEventListener('click', () => run?.resume());

function frame() {
  if (run) {
    run.tick();
    const v = run.view();
    const g = hub.glyphs();
    out.textContent = JSON.stringify(
      { ...v, expectGlyph: v.expect ? glyphLabel(v.expect, g, hub.getMapping()) || '(icon)' : undefined, glyphs: g },
      null,
      1,
    );
    (timeBar.firstChild as HTMLElement).style.width = `${Math.round(v.timeLeft * 100)}%`;
    const zs = zoneBar.children;
    if (v.zone) {
      (zs[0] as HTMLElement).style.left = `${v.zone.from * 100}%`;
      (zs[0] as HTMLElement).style.width = `${(v.zone.to - v.zone.from) * 100}%`;
      (zs[1] as HTMLElement).style.left = `${v.zone.marker * 100}%`;
    }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

(window as unknown as { __qteDev: unknown }).__qteDev = {
  ids: () => Object.keys(qtes),
  start: (id: QteId, s?: Partial<QteSettings>) => {
    if (s?.timerMultiplier) mult.value = String(s.timerMultiplier);
    if (s?.holdToConfirm !== undefined) hold.checked = s.holdToConfirm;
    if (s?.autoSucceed !== undefined) auto.checked = s.autoSucceed;
    begin(id);
  },
  view: () => run?.view() ?? null,
  outcome: () => outcome,
};
