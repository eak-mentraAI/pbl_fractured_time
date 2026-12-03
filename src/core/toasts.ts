// StateChange[] → toasts (GAME_STATE §4 toast rule, script 09 TOASTS). Pure.
import type { StateChange } from './effects';

export const RIPPLE_WARNINGS = [
  { at: 40, text: 'Your compass is shaking. Time is starting to notice.' },
  { at: 50, text: 'Careful! One more big change could break time.' },
];

/** Changes inside one step are added up into one toast per kind. */
export function toastsFor(changes: StateChange[]): string[] {
  const out: string[] = [];
  const net = (key: string) => {
    const cs = changes.filter((c) => c.kind === 'meter' && c.key === key) as Extract<StateChange, { kind: 'meter' }>[];
    if (!cs.length) return null;
    return { from: cs[0]!.from, to: cs[cs.length - 1]!.to };
  };
  for (const c of changes) if (c.kind === 'toast' && !out.includes(c.text)) out.push(c.text);
  const fam = net('family_trust');
  if (fam && fam.from !== fam.to && !out.some((t) => t.includes('Josefa'))) out.push('Josefa will remember that.');
  const jon = net('courier_trust');
  if (jon && jon.from !== jon.to && !out.some((t) => t.includes('Jonah'))) out.push('Jonah will remember that.');
  const exposed = changes.some((c) => c.kind === 'set' && c.key === 'device_exposed' && c.to === true);
  const rip = net('timeline_risk');
  // A named 🌀 toast from the script (e.g. "🌀 Time ripples. They saw the device.") replaces the generic ones.
  const named = out.some((t) => t.startsWith('🌀'));
  if (exposed && !named) out.push('🌀 Someone saw the device.');
  else if (rip && rip.to > rip.from && !named) out.push('🌀 Time ripples.');
  const sus = net('suspicion');
  if (sus) {
    if (sus.from < 70 && sus.to >= 70) out.push('👁 Eyes on You: suspected.');
    else if (sus.from < 40 && sus.to >= 40) out.push('👁 Eyes on You: watched.');
    else if ((sus.from >= 70 && sus.to < 70) || (sus.from >= 40 && sus.to < 40)) out.push('👁 Eyes on You: calmer.');
  }
  const dev = net('device_integrity');
  if (dev) {
    if (dev.from >= 40 && dev.to < 40) out.push('🔋 Low power.');
    else if (dev.from < 40 && dev.to >= 40) out.push('🔋 Power restored.');
  }
  const kit = net('supplies');
  if (kit && kit.to !== kit.from) out.push(kit.to > kit.from ? '🎒 Field Kit +1' : '🎒 Field Kit −1');
  const shelter = changes.some((c) => c.kind === 'set' && c.key === 'shelter_available' && c.to === true);
  if (shelter) out.push('🏠 The Treviños will shelter you.');
  return out;
}
