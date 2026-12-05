// C2 — Road to Béxar. Script: docs/script/03_bexar.md. Rules: docs/GAME_STATE.md §5 "C2".
import { n, you, youOnly, say, lab, vegaLab, extra, dateLine, ls, is, gte, lte, char, add, set, record, toast, ifThen } from '../dsl';
import type { StoryNode } from '../schema';
const ch = 'c2';

const choseEscort = { chose: 'C2_FAMILY_A' } as const;

export const nodes: StoryNode[] = [
  {
    id: 'C2_CARD',
    chapter: ch,
    kind: 'card',
    stage: { bg: 'b03_night_alley' },
    // NOTE: the script writes the card title in capitals (ROAD TO BÉXAR); stored in title case for the card font.
    title: 'Road to Béxar',
    dateLine: 'San Antonio de Béxar · December 7, 1835',
    next: 'C2_ENTRY',
  },
  {
    id: 'C2_ENTRY',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'b03_night_alley', cast: [{ asset: 'c05_tomas_body', at: 'right' }] },
    // Entry callback: gonzales_choice=cannon → Texian volunteers recognize you.
    onEnter: [ifThen(is('gonzales_choice', 'cannon'), [add('suspicion', -5)])],
    lines: ls('C2_ENTRY', [
      say('TOMAS', 'brave', "Psst! You're no soldier. Inside, before the patrol comes back!"),
      lab("It's December now. Two months passed for everyone but you."),
      extra('Texian volunteer', 'The cannon girl from Gonzales! Keep your head down!', { when: is('gonzales_choice', 'cannon') }),
    ]),
    next: 'C2_ENTRY_HOME',
  },
  {
    id: 'C2_ENTRY_HOME',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'b02_trevino_home', cast: [{ asset: 'c03_josefa_body', at: 'right' }] },
    // Entry callback: gonzales_choice=approach → Josefa heard of you from Ortiz's men.
    // NOTE: run here (still before C2's first choice) so the toast appears when Josefa does.
    onEnter: [ifThen(is('gonzales_choice', 'approach'), [add('family_trust', 1), toast('Josefa has heard good things about you.')])],
    lines: ls('C2_ENTRY_HOME', [
      say('JOSEFA', 'stern', 'Tomás! Away from the door! … Who is this?'),
      say('JOSEFA', 'neutral', 'The soldiers from Gonzales spoke of a girl who was kind to them. That was you?', {
        when: is('gonzales_choice', 'approach'),
      }),
      say('JOSEFA', 'grateful', 'Sit. You are welcome here.', { when: is('gonzales_choice', 'approach') }),
      say('JOSEFA', 'worried', 'My husband Mateo rides with Seguín. My brother wears the Mexican blue coat. This war runs through my kitchen.'),
      say('TOMAS', 'neutral', 'Texians are digging through the wall next door!'),
      say('JOSEFA', 'stern', "My sister's house is safer, but it is six streets away."),
      youOnly('R', 'worried', "She hasn't let go of his shoulder once."),
      youOnly('M', 'determined', "Six streets. I've carried heavier things farther."),
      youOnly('E', 'neutral', "One patrol, one hour between rounds. That's a puzzle."),
    ]),
    next: 'C2_FAMILY',
  },
  {
    id: 'C2_FAMILY',
    chapter: ch,
    kind: 'choice',
    stage: { bg: 'b02_trevino_home', cast: [{ asset: 'c03_josefa_body', at: 'right' }] },
    prompt: 'What will you do?',
    timerMs: 12000,
    timeoutOptionId: 'C2_FAMILY_X',
    options: [
      {
        id: 'C2_FAMILY_A',
        slot: 'A',
        label: 'Escort the family',
        effects: [set('bexar_choice', 'escort'), add('family_trust', 2), add('suspicion', 5)],
        lines: ls('C2_FAMILY.A', [
          you('determined', "I'll walk you there. All six streets.", {
            v: { R: "I'll go first and watch every corner.", M: 'Hold my hand, Tomás.', E: "I've got a plan." },
          }),
          say('JOSEFA', 'grateful', 'You do not even know us.'),
        ]),
        to: 'C2_STREETS',
      },
      {
        id: 'C2_FAMILY_B_ellis',
        slot: 'B',
        label: 'Send the patrol the wrong way',
        showWhen: char('E'),
        emblem: 'ellis',
        effects: [set('bexar_choice', 'misdirect'), add('family_trust', 2)],
        lines: ls('C2_FAMILY.B_ellis', [you('happy', 'Give me two minutes. That patrol is going the wrong way.')]),
        to: 'C2_TRICK',
      },
      {
        id: 'C2_FAMILY_B',
        slot: 'B',
        label: 'Warn the Texians a family is inside',
        effects: [set('bexar_choice', 'warn'), add('family_trust', 1), add('suspicion', 5)],
        lines: ls('C2_FAMILY.B', [
          n('You knock three times on the wall and call through the crack.'),
          extra('Texian voice', 'A family? Hold your fire, boys! Go around!'),
          extra('Texian voice', "How'd you know we were there, girl?"),
        ]),
        to: 'C2_STREETS',
      },
      {
        id: 'C2_FAMILY_X',
        slot: 'X',
        label: 'Give supplies and leave',
        effects: [set('bexar_choice', 'supplies'), add('supplies', -1), add('family_trust', 1)],
        lines: ls('C2_FAMILY.X', [
          you('neutral', "I can't stay. Take this: salt, cloth, a little food."),
          say('JOSEFA', 'neutral', 'More than most have offered. Go with God.'),
        ]),
        to: 'C2_STREETS',
      },
      {
        id: 'C2_FAMILY_Y',
        slot: 'Y',
        label: 'Refuse',
        effects: [set('bexar_choice', 'refuse'), add('family_trust', -1)],
        lines: ls('C2_FAMILY.Y', [
          you('worried', "I'm sorry. If soldiers catch me, I may never get home."),
          say('JOSEFA', 'stern', 'Of course. Tomás, the door.'),
        ]),
        to: 'C2_STREETS',
      },
    ],
  },
  {
    id: 'C2_STREETS',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'b03_night_alley', fg: 'f05_wall_edge' },
    qteId: 'C2_STREETS',
    prompt: 'Pick the dark turns! Follow the arrows.',
    leadIn: ls('C2_STREETS.lead', [
      n("Josefa holds Tomás's hand. You go first, corner by corner.", { when: choseEscort }),
      n('Now you cross the town alone, corner by corner.', { when: { not: choseEscort } }),
    ]),
    onSuccess: {
      lines: ls('C2_STREETS.ok', [
        n("Six streets. Not one shout. Josefa's sister pulls you all inside.", { when: choseEscort }),
        n('You reach the edge of town without a sound.', { when: { not: choseEscort } }),
      ]),
      to: 'CHEM_INK',
    },
    onFail: {
      // Option A (escort): a failed C2_STREETS also costs family_trust −1.
      effects: [add('suspicion', 10), add('device_integrity', -10), ifThen(choseEscort, [add('family_trust', -1)])],
      lines: ls('C2_STREETS.fail', [
        extra('Soldier', '¡Alto! Stop! … Only children. Go home before my sergeant sees you.'),
        n('You run. The compass cracks against a wall.'),
        n('Tomás trips in the dark. Josefa gives you a hard look.', { when: choseEscort }),
      ]),
      to: 'CHEM_INK',
    },
  },
  {
    id: 'C2_TRICK',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'b03_night_alley' },
    qteId: 'C2_TRICK',
    prompt: 'The sergeant asks which way the rebels ran. Pick your moment, and point!',
    onSuccess: {
      lines: ls('C2_TRICK.ok', [
        n('The patrol clatters off toward the river. Josefa and Tomás walk six quiet streets.'),
        say('TOMAS', 'happy', 'You fooled a whole patrol!'),
        you('neutral', "I don't like tricking people. Tonight it kept you safe."),
      ]),
      to: 'CHEM_INK',
    },
    onFail: {
      effects: [add('suspicion', 15)],
      lines: ls('C2_TRICK.fail', [
        extra('Sergeant', 'The river? We just came from there. Who are you, girl?'),
        n('You back away. The family slips out while he glares at you.'),
      ]),
      to: 'CHEM_INK',
    },
  },
  {
    id: 'CHEM_INK',
    chapter: ch,
    kind: 'science',
    stage: { bg: 'b03_night_alley', propCard: 'd15_invisible_ink' },
    puzzleId: 'CHEM_INK',
    leadIn: ls('CHEM_INK.lead', [
      n("You overhear soldiers: tonight they search the homes of Seguín's men."),
      extra('Water boy', 'I carry notes for a coin. They read everything.'),
    ]),
    onCorrect: {
      lines: ls('CHEM_INK.ok', [
        n('The soldier turns the blank page over, shrugs, and waves him through.'),
        n("Josefa warms the paper at the hearth. Brown words appear. She hides Mateo's letters."),
        say('JOSEFA', 'grateful', 'They want strangers too. Inside, quick. Hide with us tonight.'),
        // Ellis's Tinkerer rule: any right answer counts as her first try.
        n('You even wrote a boring shopping list on top in real ink.', { when: char('E') }),
      ]),
      to: 'C2_SHELTER',
    },
    onWrong: {
      lines: ls('CHEM_INK.fail', [
        // D23: the puzzle now asks what kind of change the brown words are.
        n('You stop to puzzle it out, and the water boy gets nervous.'),
        extra('Water boy', 'Too strange. I will not carry this one.'),
        // NOTE: the script names him WATER BOY in the lead-in and WATER SELLER here; kept as written.
        extra('Water seller', 'Lemon juice, eh? Dry, it shows nothing. Warm it, and it turns into something new.'),
        // NOTE: the script's "(Small print: …)" safety note, shown as a narration line.
        n('At home, an adult warms the paper with an iron. Never a flame.'),
      ]),
      to: 'C2_SHELTER',
    },
  },
  // Exit: shelter_available = family_trust ≥ 1 (the engine shows the 🏠 toast when it turns true).
  { id: 'C2_SHELTER', chapter: ch, kind: 'resolve', compute: 'shelter', next: 'C2_EXIT' },
  {
    id: 'C2_EXIT',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'b01_bexar_street' },
    lines: ls('C2_EXIT', [
      dateLine('December 9, 1835'),
      n('A white flag goes up over the plaza. The Mexican general asks for terms.'),
    ]),
    next: 'C2_EXIT_HOME',
  },
  {
    id: 'C2_EXIT_HOME',
    chapter: ch,
    kind: 'scene',
    // NOTE: the script shows b02_trevino_home only when family_trust ≥ 1. The closed-shutters line and the
    // compass lines that follow also play over the Treviño home here, since a scene has one picture.
    stage: { bg: 'b02_trevino_home' },
    onEnter: [record('bexar')],
    lines: ls('C2_EXIT_HOME', [
      say('JOSEFA', 'grateful', 'Wherever you are from, you have a door in Texas now. Ours.', { when: gte('family_trust', 1) }),
      say('TOMAS', 'happy', "And I'll show you the good hiding places!", { when: gte('family_trust', 1) }),
      n('The Treviño shutters are closed. Nobody waves.', { when: lte('family_trust', 0) }),
      say('TOMAS', 'neutral', 'Mamá says the soldiers will come back.', { when: gte('family_trust', 1) }),
      you('worried', 'Your mamá is very smart.', { when: gte('family_trust', 1) }),
      n('The compass sparks.'),
      vegaLab("Next stop is a hard one. I'm sorry."),
      you('worried', 'Why are you sorry?'),
    ]),
    next: 'CONTENT_NOTE_C3',
  },
];
