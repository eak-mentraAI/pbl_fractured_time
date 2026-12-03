import type { Condition } from '../content/schema';
import type { Session } from './state';

export function evaluate(c: Condition | undefined, s: Session): boolean {
  if (!c) return true;
  const st = s.state as unknown as Record<string, unknown>;
  if ('var' in c) {
    if (!(c.var in st)) throw new Error(`Unknown state variable in condition: ${c.var}`);
    const v = st[c.var];
    switch (c.op) {
      case 'eq':
        return v === c.value;
      case 'ne':
        return v !== c.value;
      case 'gte':
        return (v as number) >= (c.value as number);
      case 'lte':
        return (v as number) <= (c.value as number);
      case 'gt':
        return (v as number) > (c.value as number);
      case 'lt':
        return (v as number) < (c.value as number);
      case 'in':
        return (c.value as unknown[]).includes(v);
    }
  }
  if ('has' in c)
    return (c.has === 'record' ? s.state.historical_records : s.state.science_notes).includes(c.id);
  if ('character' in c) return s.state.character_id === c.character;
  if ('mode' in c) return s.state.run_mode === c.mode;
  if ('chose' in c) return s.logs.choiceLog.some((e) => e.optionId === c.chose);
  if ('qte' in c) {
    const last = [...s.logs.qteLog].reverse().find((e) => e.qteId === c.qte);
    return !!last && last.result === c.result;
  }
  if ('puzzle' in c) {
    const last = [...s.logs.puzzleLog].reverse().find((e) => e.puzzleId === c.puzzle);
    return !!last && last.result === c.result && (c.firstTry === undefined || last.firstTry === c.firstTry);
  }
  if ('all' in c) return c.all.every((x) => evaluate(x, s));
  if ('any' in c) return c.any.some((x) => evaluate(x, s));
  if ('not' in c) return !evaluate(c.not, s);
  throw new Error(`Bad condition ${JSON.stringify(c)}`);
}

/** Every state variable a condition reads (for the read/write matrix). */
export function varsRead(c: Condition | undefined, out: Set<string> = new Set()): Set<string> {
  if (!c) return out;
  if ('var' in c) out.add(c.var);
  else if ('has' in c) out.add(c.has === 'record' ? 'historical_records' : 'science_notes');
  else if ('character' in c) out.add('character_id');
  else if ('mode' in c) out.add('run_mode');
  else if ('all' in c) c.all.forEach((x) => varsRead(x, out));
  else if ('any' in c) c.any.forEach((x) => varsRead(x, out));
  else if ('not' in c) varsRead(c.not, out);
  return out;
}

