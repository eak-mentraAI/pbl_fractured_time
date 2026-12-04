// Assembles and freezes the ContentPack. Pure.
import { characters } from './characters';
import { records } from './journal';
import { qtes } from './qte';
import { puzzles } from './science';
import { secretPage } from './secret';
import type { ContentPack, StoryNode } from './schema';
import { nodes as tutorial } from './chapters/00_tutorial';
import { nodes as fracture } from './chapters/01_fracture';
import { nodes as gonzales } from './chapters/02_gonzales';
import { nodes as bexar } from './chapters/03_bexar';
import { nodes as alamo } from './chapters/04_alamo';
import { nodes as montage } from './chapters/05_montage';
import { nodes as sanJacinto } from './chapters/07_san_jacinto';
import { nodes as endings } from './chapters/08_endings';
import { nodes as cards } from './chapters/09_cards';

export const CHAPTERS: { id: string; title: string; nodes: StoryNode[] }[] = [
  { id: 'tutorial', title: 'Tutorial · The Lab', nodes: tutorial },
  { id: 'p0', title: 'The Fracture', nodes: fracture },
  { id: 'c1', title: 'Come and Take It', nodes: gonzales },
  { id: 'c2', title: 'Road to Béxar', nodes: bexar },
  { id: 'c3', title: 'The Alamo', nodes: alamo },
  { id: 'm', title: 'Spring 1836', nodes: montage },
  { id: 's', title: 'San Jacinto', nodes: sanJacinto },
  { id: 'endings', title: 'Checkpoint and Endings', nodes: endings },
  { id: 'cards', title: 'History and Bridge Cards', nodes: cards },
];

/** Small stable hash (FNV-1a) of the content, used as contentVersion. */
function hash(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function buildPack(): ContentPack {
  const all = CHAPTERS.flatMap((c) => c.nodes);
  const map: Record<string, StoryNode> = {};
  for (const n of all) {
    if (map[n.id]) throw new Error(`Duplicate node id ${n.id}`);
    map[n.id] = n;
  }
  const body = { nodes: map, puzzles, qtes, records, secretPage };
  return {
    nodes: map,
    order: all.map((n) => n.id),
    startNode: { full: 'TUT_INTRO', fullSkipTutorial: 'P0_INTRO', demo: 'DEMO_COLD_OPEN' },
    titleNode: '__TITLE__',
    puzzles,
    qtes,
    characters,
    records,
    secretPage,
    contentVersion: hash(JSON.stringify(body)),
  };
}

export const pack: ContentPack = buildPack();
