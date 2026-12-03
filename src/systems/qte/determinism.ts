// Deterministic "randomness" for QTEs: everything is derived from the QTE id + attempt. Never Math.random.
import type { Arrow } from './types';

export const ARROWS: readonly Arrow[] = ['NAV_UP', 'NAV_DOWN', 'NAV_LEFT', 'NAV_RIGHT'];

/** FNV-1a 32-bit hash. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Small seeded generator (mulberry32). Returns numbers in [0, 1). */
export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function rngFor(id: string, attempt: number, salt = ''): () => number {
  return seededRng(hashString(`${id}#${attempt}#${salt}`));
}

/** `count` arrows, never the same arrow twice in a row (easier to read). */
export function arrowsFrom(rng: () => number, count: number): Arrow[] {
  const out: Arrow[] = [];
  for (let i = 0; i < count; i++) {
    const prev = out[i - 1];
    const choices = prev ? ARROWS.filter((a) => a !== prev) : ARROWS;
    out.push(choices[Math.floor(rng() * choices.length)] ?? 'NAV_UP');
  }
  return out;
}
