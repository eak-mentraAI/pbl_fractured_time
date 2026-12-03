import type { CharacterId, ContentPack, Line } from '../content/schema';
import { evaluate } from './conditions';
import type { ResolvedLine, Session } from './state';

export const CAST: Record<string, { name: string; sheet?: string }> = {
  JONAH: { name: 'Jonah', sheet: 'c02_jonah_expressions' },
  JOSEFA: { name: 'Josefa', sheet: 'c04_josefa_expressions' },
  TOMAS: { name: 'Tomás', sheet: 'c06_tomas_expressions' },
  WILL: { name: 'Will', sheet: 'c08_will_expressions' },
  REED: { name: 'Captain Reed', sheet: 'c10_reed_expressions' },
  ORTIZ: { name: 'Teniente Ortiz' },
  LUCY: { name: 'Lucy' },
  ISAAC: { name: 'Isaac' },
};
export const CAST_FACES: Record<string, string[]> = {
  JONAH: ['neutral', 'hopeful', 'scared', 'sad'],
  JOSEFA: ['neutral', 'grateful', 'worried', 'stern'],
  TOMAS: ['neutral', 'happy', 'scared', 'brave'],
  WILL: ['neutral', 'nervous', 'relieved', 'brave'],
  REED: ['stern', 'doubtful', 'suspicious', 'impressed'],
  GIRL: ['neutral', 'happy', 'worried', 'determined'],
};
const COMPANION_CAST: Record<string, string> = { courier: 'JONAH', tomas: 'TOMAS', will: 'WILL' };

export function companionName(s: Session): string {
  const c = COMPANION_CAST[s.state.companion];
  return c ? CAST[c]!.name : 'your friend';
}

export function teammates(pack: ContentPack, s: Session): [CharacterId, CharacterId] {
  return pack.characters[s.state.character_id].teammates;
}

/** Filter by `when`, mode, hard-skip; pick character/lab variants; substitute [companion]. */
export function resolveLines(pack: ContentPack, s: Session, lines: Line[] | undefined): ResolvedLine[] {
  const out: ResolvedLine[] = [];
  const me = s.state.character_id;
  const [t1, t2] = teammates(pack, s);
  for (const l of lines ?? []) {
    if (l.onlyFor && !l.onlyFor.includes(me)) continue;
    if (l.fullOnly && s.state.run_mode === 'demo') continue;
    if (l.demoOnly && s.state.run_mode !== 'demo') continue;
    if (l.hard && s.skipHard) continue;
    if (l.skippedOnly && !s.skipHard) continue;
    if (!evaluate(l.when, s)) continue;
    let text = l.byCharacter?.[me] ?? l.text;
    if (l.byLab) {
      const labVariant = l.byLab[t1] ?? l.byLab[t2];
      if (labVariant) text = labVariant;
    }
    if (!text) continue;
    const r = resolveSpeaker(pack, s, l, substitute(pack, s, text));
    if (l.byDevice) {
      r.byDevice = {};
      if (l.byDevice.touch) r.byDevice.touch = substitute(pack, s, l.byDevice.touch);
      if (l.byDevice.keyboard) r.byDevice.keyboard = substitute(pack, s, l.byDevice.keyboard);
    }
    out.push(r);
  }
  return out;
}

export function substitute(pack: ContentPack, s: Session, text: string): string {
  const [t1, t2] = teammates(pack, s);
  return text
    .replaceAll('[companion]', companionName(s))
    .replaceAll('[name]', pack.characters[s.state.character_id].name)
    .replaceAll('[T1]', pack.characters[t1].name)
    .replaceAll('[T2]', pack.characters[t2].name);
}

function resolveSpeaker(pack: ContentPack, s: Session, l: Line, text: string): ResolvedLine {
  const base = { id: l.id, text };
  if (l.kind === 'toast') return { ...base, speakerKey: 'TOAST', name: '', style: 'toast' };
  if (l.kind === 'stamp') return { ...base, speakerKey: 'STAMP', name: '', style: 'stamp' };
  if (l.kind === 'dateLine') return { ...base, speakerKey: 'DATE', name: '', style: 'dateLine' };
  const sp = l.speaker;
  if (typeof sp === 'object') return { ...base, speakerKey: 'EXTRA', name: sp.extra, style: 'dialogue' };
  const [t1, t2] = teammates(pack, s);
  const face = l.face ?? 'neutral';
  switch (sp) {
    case 'NARRATION':
      return { ...base, speakerKey: sp, name: '', style: 'narration' };
    case 'LAB':
      return { ...base, speakerKey: sp, name: 'Lab team', style: 'lab' };
    case 'VEGA_LAB':
      return { ...base, speakerKey: sp, name: 'Dr. Vega', style: 'lab' };
    case 'VEGA':
      return { ...base, speakerKey: sp, name: 'Dr. Vega', style: 'dialogue' };
    case 'YOU':
    case 'T1':
    case 'T2': {
      const who = sp === 'YOU' ? s.state.character_id : sp === 'T1' ? t1 : t2;
      const c = pack.characters[who];
      return { ...base, speakerKey: sp, name: c.name, style: 'dialogue', portrait: `${c.portraitPrefix}_${face}` };
    }
    case 'COMPANION': {
      const cast = COMPANION_CAST[s.state.companion] ?? 'WILL';
      const c = CAST[cast]!;
      return { ...base, speakerKey: cast, name: c.name, style: 'dialogue', portrait: c.sheet ? `${c.sheet}_${face}` : undefined };
    }
    default: {
      const c = CAST[sp];
      if (!c) throw new Error(`Unknown speaker ${sp}`);
      return { ...base, speakerKey: sp, name: c.name, style: 'dialogue', portrait: c.sheet ? `${c.sheet}_${face}` : undefined };
    }
  }
}
