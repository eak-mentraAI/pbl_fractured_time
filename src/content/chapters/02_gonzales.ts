// C1 · Come and Take It (Gonzales, Oct 2 1835). Script: docs/script/02_gonzales.md · Rules: docs/GAME_STATE.md §5 "C1".
// Order: C1_CARD → C1_ENTRY → C1_HELP (→ C1_ORTIZ after Y) → CHEM_POWDER → C1_CANNON or C1_SNEAK (none for B) → C1_EXIT.
import {
  n,
  you,
  youOnly,
  say,
  vegaLab,
  extra,
  dateLine,
  ls,
  is,
  any,
  demo,
  add,
  set,
  record,
  toast,
} from '../dsl';
import type { StageSpec, StoryNode } from '../schema';

const ch = 'c1';
const town: StageSpec = { bg: 'g01_gonzales_town' };

export const nodes: StoryNode[] = [
  {
    id: 'C1_CARD',
    chapter: ch,
    kind: 'card',
    stage: town,
    title: 'COME AND TAKE IT',
    dateLine: 'Gonzales, on the Guadalupe River · October 1, 1835',
    next: 'C1_ENTRY',
  },
  {
    id: 'C1_ENTRY',
    chapter: ch,
    kind: 'scene',
    stage: town,
    lines: ls('C1_ENTRY', [
      n('Log cabins. In the road, an ox cart with a very small brass cannon.'),
      you('neutral', 'All this fuss over *that*?', {
        v: {
          R: 'Why does everyone keep watching the river?',
          M: 'Little kids, right in the middle of this.',
          E: "That cannon couldn't knock over a fence. This isn't about the cannon.",
        },
      }),
      say('WILL', 'relieved', "Here's Gonzales. Stay near me. I'm guarding. Never guarded anything.", {
        when: is('cover_identity', 'confused'),
      }),
      say('WILL', 'nervous', "Will Carter. I'm s'posed to guard. Never guarded anything.", {
        when: { not: is('cover_identity', 'confused') },
      }),
      extra('Townswoman', "That's her. The strange girl from *tomorrow*.", {
        when: is('cover_identity', 'truth'),
      }),
      extra('Rider', 'You! The one who ran! Well, you ran the right way.', {
        when: is('cover_identity', 'fled'),
      }),
      extra('Boy', 'A girl in the woods has a watch that glows like a blue star!', {
        when: is('device_exposed', true),
      }),
      extra('Old settler', 'The government lent us that cannon. Now soldiers across the river want it back.'),
      extra('Townswoman', "It's not the cannon. It's an army giving orders.", { fullOnly: true }),
      // The flag lettering "COME AND TAKE IT" is added in the game art.
      n('Two women sew a white flag: a star, a cannon, four words.', { fullOnly: true }),
      extra('Old settler', 'We need every hand tonight. Even strange ones.'),
    ]),
    next: 'C1_HELP',
  },
  {
    id: 'C1_HELP',
    chapter: ch,
    kind: 'choice',
    stage: town,
    prompt: 'How will you help?',
    timerMs: 12000,
    timeoutOptionId: 'C1_HELP_X',
    options: [
      {
        id: 'C1_HELP_A',
        slot: 'A',
        label: 'Help move the cannon',
        effects: [set('gonzales_choice', 'cannon')],
        lines: ls('C1_HELP.A', [
          you('determined', 'Show me where to push.', { v: { M: "Move over. I've got this end." } }),
          n("It's been hidden in a peach orchard. Until tonight."),
          say('JONAH', 'hopeful', "I'm Jonah Pryor. I carry messages, mostly. Tonight, cannons."),
        ]),
        to: 'CHEM_POWDER',
      },
      {
        id: 'C1_HELP_B',
        slot: 'B',
        label: 'Carry supplies for the town',
        effects: [set('gonzales_choice', 'supplies'), add('supplies', 1), add('suspicion', -5)],
        lines: ls('C1_HELP.B', [
          you('neutral', 'I can carry. Food, water, anything.'),
          extra('Townswoman', 'Bless you. These go to the men by the river.'),
          n('You work in plain sight. Nobody looks twice at a girl with a sack.'),
          n('For your trouble, she gives you salt and a clean cloth.'),
        ]),
        to: 'CHEM_POWDER',
      },
      {
        id: 'C1_HELP_X',
        slot: 'X',
        label: 'Stay hidden and observe',
        effects: [set('gonzales_choice', 'observe'), add('suspicion', -5)],
        lines: ls('C1_HELP.X', [
          you('neutral', "I'll keep out of the way.", { v: { R: 'I see more from the edges.' } }),
          n('Your job is to witness. So witness.'),
        ]),
        to: 'CHEM_POWDER',
      },
      {
        id: 'C1_HELP_Y',
        slot: 'Y',
        label: 'Approach the Mexican soldiers',
        effects: [
          set('gonzales_choice', 'approach'),
          add('suspicion', 10),
          record('gonzales_mexican_view'),
          { qteMod: 'C1_SNEAK', windowAddMs: 2000 },
          toast('Teniente Ortiz will remember you.'),
        ],
        lines: ls('C1_HELP.Y', [
          you('determined', 'Has anyone actually talked to them?', {
            v: { E: "Everyone's guessing what they want. I'll ask." },
          }),
        ]),
        to: 'C1_ORTIZ',
      },
    ],
  },
  {
    // Only after C1_HELP Y. The toast "Teniente Ortiz will remember you." comes from C1_HELP_Y's effects.
    id: 'C1_ORTIZ',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'g03_soldiers_river', cast: [{ asset: 'c11_ortiz_body', at: 'right' }] },
    lines: ls('C1_ORTIZ', [
      n('Fog on the water. A young officer in a blue coat waits on the far bank.'),
      say('ORTIZ', undefined, 'Buenos días, señorita. Good morning. You are brave, or you are lost.'),
      you('neutral', 'Maybe both. Why are you here?'),
      say(
        'ORTIZ',
        undefined,
        "My government sent us for the cannon. This is Mexico's land, under Mexico's laws.",
      ),
      say(
        'ORTIZ',
        undefined,
        "My orders are to take it home *without* a fight. Half my men are farmers' sons. They fear the rifles too.",
      ),
      say(
        'ORTIZ',
        undefined,
        'Go back by the cornfield path. Nobody watches it. I would not see you hurt for asking.',
      ),
    ]),
    next: 'CHEM_POWDER',
  },
  {
    id: 'CHEM_POWDER',
    chapter: ch,
    kind: 'science',
    stage: { ...town, propCard: 'd17_drying_powder' },
    puzzleId: 'CHEM_POWDER',
    leadIn: ls('CHEM_POWDER.lead', [
      extra('Old settler', "Our powder's damp. No boom, no cannon."),
      n('A man carries the sack toward the cook fire.'),
      you('worried', 'Wait. Can I see that?'),
    ]),
    onCorrect: {
      lines: ls('CHEM_POWDER.ok', [extra('Old settler', "Sun and patience. The girl's got sense.")]),
      to: [
        { when: is('gonzales_choice', 'cannon'), to: 'C1_CANNON' },
        { when: any(is('gonzales_choice', 'observe'), is('gonzales_choice', 'approach')), to: 'C1_SNEAK' },
        { to: 'C1_EXIT' },
      ],
    },
    onWrong: {
      lines: ls('CHEM_POWDER.fail', [
        // D23: the puzzle now asks what kind of change drying is.
        extra('Townswoman', "Something new? It's the same powder, child, just drier. Odd thing to say."),
      ]),
      to: [
        { when: is('gonzales_choice', 'cannon'), to: 'C1_CANNON' },
        { when: any(is('gonzales_choice', 'observe'), is('gonzales_choice', 'approach')), to: 'C1_SNEAK' },
        { to: 'C1_EXIT' },
      ],
    },
  },
  {
    // After C1_HELP A.
    id: 'C1_CANNON',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'g02_cannon_closeup' },
    qteId: 'C1_CANNON',
    prompt: 'Push! Tap left, right, left, right to roll the cannon.',
    onSuccess: {
      effects: [add('suspicion', -5), toast('The volunteers trust you a little more.')],
      lines: ls('C1_CANNON.ok', [
        say('JONAH', 'hopeful', "We did it! You push like an ox. That's a compliment."),
      ]),
      to: 'C1_EXIT',
    },
    onFail: {
      effects: [add('device_integrity', -10)],
      lines: ls('C1_CANNON.fail', [
        n('The wheel slips. You bump the cart. Something in your pocket goes *crack*.'),
        you('worried', "Please don't be the compass. … It's the compass."),
      ]),
      to: 'C1_EXIT',
    },
  },
  {
    // After C1_HELP X or Y.
    id: 'C1_SNEAK',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'g04_sneak_path', fg: 'f01_grass' },
    qteId: 'C1_SNEAK',
    leadIn: ls('C1_SNEAK.lead', [
      n('To see anything, you need to get closer without being seen.', {
        when: is('gonzales_choice', 'observe'),
      }),
      n("The cornfield path, like he said. But a scout's lantern swings across it.", {
        when: is('gonzales_choice', 'approach'),
      }),
    ]),
    prompt: 'Move while the lantern looks away. Freeze when it swings toward you.',
    onSuccess: {
      lines: ls('C1_SNEAK.ok', [n('You reach the last cabin without a sound.')]),
      to: 'C1_EXIT',
    },
    onFail: {
      effects: [add('suspicion', 10)],
      lines: ls('C1_SNEAK.fail', [extra('Scout', "Who's there? … That odd girl again?")]),
      to: 'C1_EXIT',
    },
  },
  {
    id: 'C1_EXIT',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'g03_soldiers_river', fg: 'f03_smoke' },
    onEnter: [record('gonzales')],
    lines: ls('C1_EXIT', [
      dateLine('Before sunrise · October 2, 1835'),
      n('Thick fog. The white flag goes up.'),
      n('One boom. A few shots. Then the soldiers turn back toward Béxar.'),
      n('On the far bank, one officer looks back at the town, then follows his men.', {
        when: is('gonzales_choice', 'approach'),
      }),
      you('neutral', "That's it? It's over?"),
      extra('Old settler', "Over? Child, it's only just started."),
      youOnly('R', 'worried', "They don't know what's coming. I do. And I can't say a word."),
      youOnly('M', 'worried', 'By spring, these families will be running.'),
      youOnly('E', 'neutral', "They left without the cannon. I don't think either side wanted this."),
      n('The compass sparks. All the leaves fall at once.'),
      vegaLab("It's pulling you forward. Hold on. We're with you."),
      you('worried', 'Hold on to WHAT?'),
    ]),
    // The demo skips Béxar.
    next: [{ when: demo, to: 'CONTENT_NOTE_C3' }, { to: 'C2_CARD' }],
  },
];
