// docs/script/09_journal_and_ui.md — HISTORY CARDS (early endings) and DEMO BRIDGE CARDS.
import { n, ls, is, record } from '../dsl';
import type { StoryNode } from '../schema';

const ch = 'cards';
const SPRING =
  'On March 2, Texas declared independence. On March 6, the Alamo fell. On March 27, hundreds of Texian prisoners were killed at Goliad.';
const SPRING2 =
  'Thousands of families fled east in the rain. People called it the Runaway Scrape. Some enslaved people escaped toward the Mexican army, hoping for freedom.';

export const nodes: StoryNode[] = [
  // ---------------------------------------------------------------- history cards (v3)
  {
    kind: 'card',
    id: 'HISTORY_1',
    chapter: ch,
    stage: { bg: 'n05_runaway_road', transition: 'page' },
    title: 'SPRING 1836',
    body: ls('HISTORY_1', [n(SPRING), n(SPRING2)]),
    onEnter: [record('declaration'), record('slavery_in_texas'), record('goliad'), record('runaway_scrape')],
    next: 'HISTORY_2',
  },
  {
    kind: 'card',
    id: 'HISTORY_2',
    chapter: ch,
    stage: { bg: 'j01_army_camp', transition: 'page' },
    title: "HOUSTON'S ARMY",
    dateLine: 'April 20, 1836',
    body: ls('HISTORY_2', [
      n("After five weeks of retreat, Sam Houston's army stopped at Buffalo Bayou. Santa Anna's camp lay just across the prairie."),
    ]),
    next: 'HISTORY_3',
  },
  {
    kind: 'card',
    id: 'HISTORY_3',
    chapter: ch,
    stage: { bg: 'j03_battlefield', transition: 'page' },
    title: 'SAN JACINTO',
    dateLine: 'April 21, 1836',
    body: ls('HISTORY_3', [
      n("Houston's army attacked in the late afternoon. The battle lasted about 18 minutes."),
      n('Afterward, Texian soldiers killed many Mexican soldiers who were trying to surrender or escape.'),
      n('Santa Anna was captured the next day. Texas had won its independence, though Mexico refused to accept it for years.'),
      n("That's how it ended. You still learned it."),
    ]),
    onEnter: [record('san_jacinto')],
    next: [{ when: is('ending', 'home_early'), to: 'HOME_EARLY_EPILOGUE' }, { to: 'STUCK_TEAM' }],
  },

  // ---------------------------------------------------------------- demo bridge cards
  {
    kind: 'card',
    id: 'BRIDGE_1',
    chapter: ch,
    stage: { bg: 'b01_bexar_street', transition: 'page' },
    title: 'EARLIER',
    dateLine: 'Béxar · December 1835',
    body: ls('BRIDGE_1', [
      n('Before the Alamo, there was Béxar. For five days the Texians fought house to house.'),
      n('The Mexican army left the town and marched south. Families were caught in the middle.'),
    ]),
    next: 'BRIDGE_2',
  },
  {
    kind: 'card',
    id: 'BRIDGE_2',
    chapter: ch,
    stage: { bg: 'n05_runaway_road', transition: 'page' },
    title: 'SPRING 1836',
    body: ls('BRIDGE_2', [n(SPRING), n(SPRING2)]),
    next: 'BRIDGE_3',
  },
  {
    kind: 'card',
    id: 'BRIDGE_3',
    chapter: ch,
    stage: { bg: 'j01_army_camp', transition: 'page' },
    title: "HOUSTON'S ARMY",
    dateLine: 'April 20, 1836',
    body: ls('BRIDGE_3', [
      n("After five weeks of retreat, Sam Houston's army stopped at Buffalo Bayou. Santa Anna's camp lay just across the prairie."),
      n('And your compass was almost out of power.'),
    ]),
    next: 'DEMO_SNAPSHOT',
  },
  { kind: 'resolve', id: 'DEMO_SNAPSHOT', chapter: ch, compute: 'demo_snapshot', next: 'CHEM_BATTERY' },
];
