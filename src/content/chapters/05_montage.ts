// M — Spring 1836 Montage. Script: docs/script/05_montage.md. Rules: GAME_STATE.md §5 "M" (v3).
// M3 order: C4_AID → M3_ROAD → C4_WAGON (A only) or C4_CROSSING (B or Y) → CHEM_WATER → M3_EXIT. X has no QTE.
import {
  all,
  n,
  you,
  youOnly,
  say,
  vegaLab,
  extra,
  dateLine,
  ls,
  is,
  char,
  notC,
  add,
  set,
  record,
  toast,
  ifThen,
  toastLine,
} from '../dsl';
import type { StoryNode } from '../schema';
const ch = 'm';

const shelter = is('shelter_available', true);
const noShelter = notC(shelter);
const morganWheel = { chose: 'C4_AID_A_morgan' } as const;

// After M3_ROAD: A → C4_WAGON, X → no challenge, B or Y → C4_CROSSING.
const afterRoad = [
  { when: is('montage_choice', 'wagon'), to: 'C4_WAGON' },
  { when: is('montage_choice', 'crossing'), to: 'CHEM_WATER' },
  { to: 'C4_CROSSING' },
];

export const nodes: StoryNode[] = [
  // ---------- M1 · The Declaration (compass echo) ----------
  {
    id: 'M1_DECLARATION',
    chapter: ch,
    kind: 'card',
    stage: { bg: 'n02_declaration_hall', propCard: 'n03_declaration_paper', fx: ['echo_tint'] },
    title: 'MEANWHILE',
    dateLine: 'March 2, 1836 · Washington-on-the-Brazos',
    subtitle:
      'The compass carries you on. First it replays a recording from four days before the Alamo fell. You are not there.',
    body: ls('M1_DECLARATION', [
      n('A cold, unfinished room. The delegates declare Texas a new country.'),
      n('Their new constitution also protected slavery.'),
      youOnly('R', 'neutral', "About sixty names. I wonder whose names aren't on it."),
      youOnly('M', 'neutral', 'Freedom. I want to know who it was for.'),
      youOnly('E', 'neutral', 'Cloth for windows and a war they were losing. That takes nerve.'),
    ]),
    onEnter: [record('declaration'), record('slavery_in_texas')],
    next: 'CONTENT_NOTE_M2',
  },

  // ---------- M2 · Goliad ----------
  {
    id: 'CONTENT_NOTE_M2',
    chapter: ch,
    kind: 'contentNote',
    stage: { bg: 'n04_goliad_chapel' },
    next: 'M2_GOLIAD',
  },
  {
    id: 'M2_GOLIAD',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'n04_goliad_chapel' },
    lines: ls('M2_GOLIAD', [
      dateLine('Goliad · March 27, 1836 · Evening'),
      n('An old stone fort. It is too quiet.'),
      n(
        "Hundreds of Texian prisoners were held here. This morning, on Santa Anna's orders, most were killed.",
        { hard: true },
      ),
      n('Some were cruel that day. Some were brave: Mexicans like Francita Alavez hid prisoners.', {
        hard: true,
      }),
    ]),
    onEnter: [record('goliad')],
    next: 'M2_SURVIVOR_LEAD',
  },
  {
    // Rowan only: the script's opening narration, shown before the yes/no question (user decision D14).
    id: 'M2_SURVIVOR_LEAD',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'n04_goliad_chapel', fg: 'f04_brush' },
    lines: ls('M2_SURVIVOR_LEAD', [n('Wait. Someone is hiding in the river reeds.', { only: ['R'] })]),
    next: 'M2_SURVIVOR',
  },
  {
    // Rowan only.
    id: 'M2_SURVIVOR',
    chapter: ch,
    kind: 'prompt',
    stage: { bg: 'n04_goliad_chapel', fg: 'f04_brush' },
    when: char('R'),
    prompt: 'Listen to the hidden survivor?',
    yesLabel: 'Yes',
    noLabel: 'No',
    yes: {
      effects: [record('goliad_testimony')],
      lines: ls('M2_SURVIVOR.yes', [
        extra('Survivor', "Don't shout. Please. I ran, and I swam the river."),
        extra('Survivor', 'A soldier saw me go, a boy my age. He looked right at me, then away.'),
        extra('Survivor', 'Tell someone that boy let me live.'),
        you('neutral', "I'll write it down. Every word."),
      ]),
      to: 'C4_AID',
    },
    no: {
      lines: ls('M2_SURVIVOR.no', [n('You leave the reeds alone. They deserve their hiding place.')]),
      to: 'C4_AID',
    },
    skipTo: 'C4_AID',
  },

  // ---------- M3 · The Runaway Scrape ----------
  {
    id: 'C4_AID',
    chapter: ch,
    kind: 'choice',
    stage: { bg: 'n05_runaway_road', cast: [{ asset: 'c14_refugee_family', at: 'right' }] },
    leadIn: ls('C4_AID.lead', [
      dateLine('East Texas · March–April 1836'),
      n('Rain and mud. Whole towns walk east, away from the army.'),
      say('JONAH', 'hopeful', 'HEY! I got the letter through! Now I carry army messages.', {
        when: is('courier_fate', 'safe'),
      }),
      say('JONAH', 'neutral', "They're camped up the Brazos. I'll find you!", {
        when: is('courier_fate', 'safe'),
      }),
      n('Ahead: a flooded river, a stuck wagon, and sick people under a dripping canvas.'),
      say('TOMAS', 'scared', "It's you! Help us! Mamá, it's our friend!", { when: shelter }),
      n("Under the canvas, a tan hat. Jonah. He's hurt, and very tired.", {
        when: is('courier_fate', 'injured'),
      }),
    ]),
    prompt: 'Who do you help?',
    timerMs: 12000,
    timeoutOptionId: 'C4_AID_B',
    options: [
      {
        id: 'C4_AID_A_morgan',
        slot: 'A',
        label: 'Lift the wheel yourself',
        showWhen: char('M'),
        emblem: 'morgan',
        effects: [set('montage_choice', 'wagon')],
        lines: ls('C4_AID.A_morgan', [
          you('determined', "Everybody off the wagon. I'll take the wheel."),
          say('JOSEFA', 'worried', 'It is too heavy for one girl!', { when: shelter }),
          you('happy', "Good thing I'm not just any girl."),
        ]),
        to: 'M3_ROAD',
      },
      {
        id: 'C4_AID_A',
        slot: 'A',
        label: 'Free the stuck wagon',
        effects: [set('montage_choice', 'wagon')],
        lines: ls('C4_AID.A', [you('determined', "That wagon isn't moving without help. Let's go.")]),
        to: 'M3_ROAD',
      },
      {
        id: 'C4_AID_B',
        slot: 'B',
        label: 'Help the wounded',
        effects: [
          set('montage_choice', 'wounded'),
          add('supplies', -1),
          add('suspicion', -5),
          ifThen(is('courier_fate', 'injured'), [add('courier_trust', 1)]),
        ],
        lines: ls('C4_AID.B', [
          you('determined', "Who's looking after these people? … Then I am.", {
            v: { R: "Who's hurt worst? Tell me, and I'll start there." },
          }),
          n('Clean cloth. Salt water. A dry blanket. Small things, done carefully.'),
          say('JONAH', 'hopeful', "I knew you'd turn up. You always turn up.", {
            when: is('courier_fate', 'injured'),
          }),
        ]),
        to: 'M3_ROAD',
      },
      {
        id: 'C4_AID_X_ford',
        slot: 'X',
        label: 'Follow Tomás to a ford he knows',
        showWhen: shelter,
        effects: [set('montage_choice', 'crossing')],
        lines: ls('C4_AID.X_ford', [
          say('TOMAS', 'brave', 'My uncle showed me a shallow place! I can take everyone!'),
          you('happy', "Lead on. I'll bring up the back."),
          n('Tomás walks in front like a small general. Every family gets across.'),
        ]),
        to: 'M3_ROAD',
      },
      {
        id: 'C4_AID_X',
        slot: 'X',
        label: "Find another crossing (use the device's map)",
        showWhen: noShelter,
        // The script's toast, whole; it replaces the engine's generic "🌀 Time ripples." (GAME_STATE §4: one toast).
        effects: [
          set('montage_choice', 'crossing'),
          add('timeline_risk', 10),
          toast('🌀 Time ripples. You led them with knowledge from the future.'),
        ],
        lines: ls('C4_AID.X', [
          n('Behind a tree, you check the compass map: a shallow ford, half a mile north.'),
          you('neutral', "Everyone! This way! There's a better crossing!"),
          n('They follow. Nobody asks how you knew. Yet. Every family gets across.'),
        ]),
        to: 'M3_ROAD',
      },
      {
        id: 'C4_AID_Y',
        slot: 'Y',
        label: 'Continue on',
        effects: [set('montage_choice', 'leave'), ifThen(shelter, [add('family_trust', -1)])],
        lines: ls('C4_AID.Y', [
          you('worried', 'The compass is almost dead. If I stop, I might never get home.'),
          n("Tomás watches you walk past. He doesn't call out again.", { when: shelter }),
        ]),
        to: 'M3_ROAD',
      },
    ],
  },
  {
    id: 'M3_ROAD',
    chapter: ch,
    kind: 'choice',
    stage: { bg: 'n05_runaway_road', cast: [{ asset: 'c15_lucy_isaac', at: 'right' }] },
    leadIn: ls('M3_ROAD.lead', [
      n('A woman and a boy walk west, against the crowd.'),
      say(
        'LUCY',
        undefined,
        "I'm Lucy. This is my son, Isaac. Everybody's running from that army. We're walking toward it.",
      ),
      say('LUCY', undefined, "Mexico's army says anyone who reaches them is free. So we're going."),
      say('ISAAC', undefined, 'We walk at night. Mama planned the whole way.'),
    ]),
    // NOTE: neither the script nor GAME_STATE gives M3_ROAD a question, so the prompt is empty.
    prompt: '',
    timerMs: 12000,
    timeoutOptionId: 'M3_ROAD_B',
    options: [
      {
        id: 'M3_ROAD_A',
        slot: 'A',
        label: 'Share food from your kit',
        effects: [add('supplies', -1)],
        lines: ls('M3_ROAD.A', [
          say('LUCY', undefined, "Thank you. We'll remember the girl who shared."),
          toastLine('Read more in your Archive: Slavery in Texas'),
        ]),
        to: afterRoad,
      },
      {
        id: 'M3_ROAD_B',
        slot: 'B',
        label: 'Wish them a safe journey',
        effects: [],
        lines: ls('M3_ROAD.B', [
          you('neutral', 'Safe road to you both.'),
          say('LUCY', undefined, 'And to you.'),
          n('Isaac waves until the rain hides him.'),
          toastLine('Read more in your Archive: Slavery in Texas'),
        ]),
        to: afterRoad,
      },
    ],
  },
  {
    // Only after C4_AID A (either A option).
    id: 'C4_WAGON',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'n06_stuck_wagon' },
    qteId: 'C4_WAGON',
    prompt: 'Heave! Tap left, right, left, right to free the wheel.',
    onSuccess: {
      effects: [add('supplies', 1), add('suspicion', -5), ifThen(shelter, [add('family_trust', 1)])],
      lines: ls('C4_WAGON.ok', [
        n('The mud lets go with a slurp. The wagon rolls across the shallows with you aboard.'),
        say('JOSEFA', 'grateful', 'Twice now you have come when we needed someone.', { when: shelter }),
        extra('Wagon driver', "Bless you, girl. Take some of this. We'd have lost it all anyway.", {
          when: noShelter,
        }),
      ]),
      to: 'CHEM_WATER',
    },
    onFail: {
      // Morgan's "Lift the wheel yourself": a failed C4_WAGON causes no device damage.
      effects: [add('supplies', -1), ifThen(notC(morganWheel), [add('device_integrity', -10)])],
      lines: ls('C4_WAGON.fail', [
        n(
          'The wheel drops back, and a crate bursts in the mud. Six more people push, and at last the wagon rolls across.',
        ),
        n('You land on your side. On the compass.', { when: notC(morganWheel) }),
      ]),
      to: 'CHEM_WATER',
    },
  },
  {
    // Only after C4_AID B or Y.
    id: 'C4_CROSSING',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'n07_river_crossing' },
    qteId: 'C4_CROSSING',
    leadIn: ls('C4_CROSSING.lead', [
      n('The river is fast and brown. One rope stretches across, and everyone waits their turn.'),
    ]),
    prompt: 'Hold the rope. Step when the current eases! Five steps.',
    onSuccess: {
      effects: [add('supplies', 1)],
      lines: ls('C4_CROSSING.ok', [
        n('Step. Pull. Step. Then gravel under your boots. A family on the bank shares their bread.'),
      ]),
      to: 'CHEM_WATER',
    },
    onFail: {
      effects: [add('supplies', -1), add('device_integrity', -15)],
      lines: ls('C4_CROSSING.fail', [
        n('The current knocks your feet out. You haul yourself along the rope to the bank.'),
        n('Your bag is lighter. The compass is full of river.'),
      ]),
      to: 'CHEM_WATER',
    },
  },
  {
    // Puzzle effects (suspicion −5, family_trust +1 if sheltered, Morgan's supplies +1 / supplies −1) live in science.ts.
    id: 'CHEM_WATER',
    chapter: ch,
    kind: 'science',
    stage: { bg: 'n07_river_crossing', propCard: 'd14_water_filter' },
    puzzleId: 'CHEM_WATER',
    leadIn: ls('CHEM_WATER.lead', [
      extra('Mother', 'Muddy water is all there is, and my little one is sick.'),
    ]),
    onCorrect: {
      lines: ls('CHEM_WATER.ok', [
        n('Settle. Filter. Boil. By nightfall a dozen families are doing it your way.'),
        say('JOSEFA', 'grateful', 'Tomás will drink this. Thank you.', { when: shelter }),
        // [Morgan, first try]
        n('A grandmother presses a warm corn cake into your hands.', {
          when: all(char('M'), { puzzle: 'CHEM_WATER', result: 'correct', firstTry: true }),
        }),
      ]),
      to: 'M3_EXIT',
    },
    onWrong: {
      lines: ls('CHEM_WATER.fail', [
        // D23: the puzzle now counts atoms in 2H₂O; a wrong count lets the pot boil over.
        n('You lose count, and the pot boils over. Some of the clean water is lost.'),
        extra('Grandmother', 'Let it settle. Sand and charcoal. Then boil. That is how my mother did it.'),
      ]),
      to: 'M3_EXIT',
    },
  },
  {
    id: 'M3_EXIT',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'n05_runaway_road' },
    lines: ls('M3_EXIT', [
      n("East, always east. Which way will Houston's army turn?"),
      youOnly('R', 'neutral', "I've been counting faces. People, not lines in a book."),
      youOnly('M', 'neutral', 'Every one of them got a little farther today.'),
      youOnly('E', 'neutral', "Everyone's running. Sooner or later, somebody turns around."),
      n('The compass sparks, weaker than before.'),
      vegaLab('One more jump, we think. Recharge it, and we can bring you home.'),
    ]),
    onEnter: [record('runaway_scrape')],
    next: 'S1_CARD',
  },
];
