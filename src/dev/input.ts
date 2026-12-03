// Dev-only input test page (WP-03): live actions from keyboard, controller and touch, with the
// glyph each device would show. Open /dev/input.html on the dev server (also on the iPad over the LAN).
import { ALL_ACTIONS } from '../systems/input/mapping';
import { createInputHub, glyphLabel, type ActionEvent, type GlyphSet } from '../systems/input';
import { baseStyle, devOnly, el, touchPad } from './common';

devOnly();
baseStyle();

const hub = createInputHub();
const SETS: GlyphSet[] = ['keyboard', 'xbox', 'playstation', 'touch'];

const glyphNow = el('strong', { 'data-testid': 'glyphs' }, hub.glyphs());
const padNow = el('span', { 'data-testid': 'gamepad' }, 'none');
const rows = new Map<string, HTMLTableRowElement>();
const table = el(
  'table',
  {},
  el('tr', {}, el('th', {}, 'action'), ...SETS.map((g) => el('th', {}, g)), el('th', {}, 'held'), el('th', {}, 'last device')),
);
for (const a of ALL_ACTIONS) {
  const row = el(
    'tr',
    { 'data-action': a },
    el('td', {}, a),
    ...SETS.map((g) => el('td', {}, glyphLabel(a, g, hub.getMapping()) || '(icon)')),
    el('td', { 'data-testid': `held-${a}` }, ''),
    el('td', { 'data-testid': `device-${a}` }, ''),
  );
  rows.set(a, row);
  table.append(row);
}
const log = el('div', { class: 'log', 'data-testid': 'log' });
const events: ActionEvent[] = [];

document.body.append(
  el('h1', {}, 'Input test page'),
  el('p', {}, 'Press keys, controller buttons, or the touch buttons. Glyphs shown now: ', glyphNow, ' · controller: ', padNow),
  table,
  touchPad(hub, ALL_ACTIONS),
  log,
);

hub.subscribe((e) => {
  events.push(e);
  const row = rows.get(e.action)!;
  const held = row.querySelector(`[data-testid=held-${e.action}]`)!;
  held.textContent = hub.isHeld(e.action) ? 'held' : '';
  row.classList.toggle('on', hub.isHeld(e.action));
  row.querySelector(`[data-testid=device-${e.action}]`)!.textContent = e.device;
  const g = hub.glyphs();
  const label = glyphLabel(e.action, g, hub.getMapping()) || '(icon)';
  log.textContent = `${e.t.toFixed(0).padStart(7)}  ${e.device.padEnd(8)} ${e.down ? 'down' : 'up  '}  ${e.action.padEnd(10)} ${label}\n${log.textContent}`.slice(0, 4000);
});
hub.onGlyphsChange((g) => (glyphNow.textContent = g));
hub.onConnectionChange((connected, id) => (padNow.textContent = connected ? id : 'none'));

(window as unknown as { __inputDev: unknown }).__inputDev = {
  events: () => events.map((e) => ({ action: e.action, down: e.down, device: e.device })),
  glyphs: () => hub.glyphs(),
};
