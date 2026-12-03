// Small helpers so chapter files read like the script. Pure.
import type {
  Branch,
  CharacterId,
  ChoiceOption,
  Condition,
  Effect,
  Line,
  MeterKey,
  Next,
  Speaker,
  StageSpec,
  StoryNode,
} from './schema';

// ---------- lines ----------
export type LineDraft = Omit<Line, 'id'>;
type V = { R?: string; M?: string; E?: string };
type Opt = {
  v?: V; // [R]/[M]/[E] variants
  lab?: V; // [lab=R|M|E] variants
  when?: Condition;
  hard?: boolean;
  skipped?: boolean;
  device?: { touch?: string; keyboard?: string };
  fullOnly?: boolean;
  demoOnly?: boolean;
  only?: ('R' | 'M' | 'E')[];
};
const CH: Record<'R' | 'M' | 'E', CharacterId> = { R: 'rowan', M: 'morgan', E: 'ellis' };
const byChar = (v?: V) => {
  if (!v) return undefined;
  const o: Partial<Record<CharacterId, string>> = {};
  for (const k of ['R', 'M', 'E'] as const) if (v[k] !== undefined) o[CH[k]] = v[k];
  return o;
};
function mk(speaker: Speaker, face: string | undefined, text: string, o: Opt = {}): LineDraft {
  const l: LineDraft = { speaker, text };
  if (face) l.face = face;
  if (o.v) l.byCharacter = byChar(o.v);
  if (o.lab) l.byLab = byChar(o.lab);
  if (o.when) l.when = o.when;
  if (o.hard) l.hard = true;
  if (o.skipped) l.skippedOnly = true;
  if (o.device) l.byDevice = o.device;
  if (o.fullOnly) l.fullOnly = true;
  if (o.demoOnly) l.demoOnly = true;
  if (o.only) l.onlyFor = o.only.map((k) => CH[k]);
  return l;
}
/** NARRATION */
export const n = (text: string, o?: Opt) => mk('NARRATION', undefined, text, o);
/** YOU (the girl you picked) */
export const you = (face: string, text: string, o?: Opt) => mk('YOU', face, text, o);
/** A line only one girl says: [R] YOU (worried): ... */
export const youOnly = (who: 'R' | 'M' | 'E', face: string, text: string, o: Opt = {}) =>
  mk('YOU', face, text, { ...o, only: [who] });
export const say = (speaker: Speaker, face: string | undefined, text: string, o?: Opt) => mk(speaker, face, text, o);
/** LAB ✉ (the two teammates on the compass) */
export const lab = (text: string, o?: Opt) => mk('LAB', undefined, text, o);
/** VEGA ✉ (Dr. Vega on the compass) */
export const vegaLab = (text: string, o?: Opt) => mk('VEGA_LAB', undefined, text, o);
/** VEGA (in person, at the lab) */
export const vega = (text: string, o?: Opt) => mk('VEGA', undefined, text, o);
export const t1 = (face: string, text: string, o?: Opt) => mk('T1', face, text, o);
export const t2 = (face: string, text: string, o?: Opt) => mk('T2', face, text, o);
export const extra = (name: string, text: string, o?: Opt) => mk({ extra: name }, undefined, text, o);
export const toastLine = (text: string, o?: Opt) => ({ ...mk('NARRATION', undefined, text, o), kind: 'toast' as const });
export const stamp = (text: string, o?: Opt) => ({ ...mk('NARRATION', undefined, text, o), kind: 'stamp' as const });
export const dateLine = (text: string, o?: Opt) => ({ ...mk('NARRATION', undefined, text, o), kind: 'dateLine' as const });

/** Give drafts stable IDs: "<prefix>.01", "<prefix>.02", … */
export function ls(prefix: string, drafts: LineDraft[]): Line[] {
  return drafts.map((d, i) => ({ id: `${prefix}.${String(i + 1).padStart(2, '0')}`, ...d }));
}

// ---------- conditions ----------
export const is = (name: string, value: unknown): Condition => ({ var: name, op: 'eq', value });
export const isnt = (name: string, value: unknown): Condition => ({ var: name, op: 'ne', value });
export const gte = (name: string, value: number): Condition => ({ var: name, op: 'gte', value });
export const lte = (name: string, value: number): Condition => ({ var: name, op: 'lte', value });
export const lt = (name: string, value: number): Condition => ({ var: name, op: 'lt', value });
export const oneOf = (name: string, values: unknown[]): Condition => ({ var: name, op: 'in', value: values });
export const char = (c: 'R' | 'M' | 'E'): Condition => ({ character: CH[c] });
export const notC = (c: Condition): Condition => ({ not: c });
export const all = (...c: Condition[]): Condition => ({ all: c });
export const any = (...c: Condition[]): Condition => ({ any: c });
export const demo: Condition = { mode: 'demo' };
export const full: Condition = { mode: 'full' };

// ---------- effects ----------
export const add = (k: MeterKey, by: number): Effect => ({ add: k, by });
export const set = (k: string, to: unknown): Effect => ({ set: k, to });
export const record = (id: string): Effect => ({ unlock: 'record', id });
export const expose: Effect = { macro: 'exposeDevice' };
export const toast = (text: string): Effect => ({ toast: text });
export const ifThen = (when: Condition, then: Effect[], otherwise?: Effect[]): Effect => ({ when, then, else: otherwise });

// ---------- nodes ----------
export const go = (to: string): Next => to;
export const branch = (to: Next, lines?: Line[], effects?: Effect[]): Branch => ({ to, lines, effects });
export type { StageSpec, StoryNode, ChoiceOption };
