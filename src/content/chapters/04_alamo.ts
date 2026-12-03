// C3 — The Alamo. Script: docs/script/04_alamo.md. Rules: docs/GAME_STATE.md §5 "C3".
import { n, you, youOnly, say, lab, vegaLab, extra, dateLine, stamp, ls, is, isnt, gte, lte, char, all, add, set, record, toast, ifThen } from '../dsl';
import type { StoryNode } from '../schema';
const ch = 'c3';

const together = is('courier_plan', 'leave_together');

export const nodes: StoryNode[] = [
  {
    id: 'CONTENT_NOTE_C3',
    chapter: ch,
    kind: 'contentNote',
    stage: { bg: 'a01_alamo_outside' },
    next: 'C3_CARD',
  },
  {
    id: 'C3_CARD',
    chapter: ch,
    kind: 'card',
    stage: { bg: 'a01_alamo_outside' },
    // NOTE: the script writes the card title in capitals (THE ALAMO); stored in title case for the card font.
    title: 'The Alamo',
    dateLine: 'San Antonio de Béxar · February 23, 1836',
    next: 'C3_ENTRY',
  },
  {
    id: 'C3_ENTRY',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'a01_alamo_outside' },
    lines: ls('C3_ENTRY', [
      n('A church bell rings wildly. People run with bundles and children.'),
      extra('Townsperson', "Santa Anna's army! Weeks early!"),
      n('The crowd carries you through a gate. It shuts behind you.'),
    ]),
    next: 'C3_ENTRY_INSIDE',
  },
  {
    id: 'C3_ENTRY_INSIDE',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'a02_alamo_courtyard' },
    lines: ls('C3_ENTRY_INSIDE', [
      you('worried', "Wait. I'm *inside* the Alamo."),
      vegaLab('We know. You must be out before March 6. Promise me.'),
      you('determined', 'I promise.'),
      n('Fewer than two hundred defenders, Tejanos among them. Families shelter in the church.'),
      n('Across the river a red flag rises. It means no surrender.', { fullOnly: true }),
    ]),
    next: 'C3_ENTRY_JONAH',
  },
  {
    id: 'C3_ENTRY_JONAH',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'a02_alamo_courtyard', cast: [{ asset: 'c01_jonah_body', at: 'right' }] },
    // Entry callbacks (both read state from before the chapter; nothing earlier in C3 changes them).
    // NOTE: run here rather than at C3_ENTRY so the toasts appear when Jonah does.
    onEnter: [
      ifThen(is('gonzales_choice', 'cannon'), [add('courier_trust', 1), toast('Jonah remembers you.')]),
      ifThen(gte('suspicion', 50), [add('courier_trust', -1), toast('Jonah is wary of you.')]),
    ],
    lines: ls('C3_ENTRY_JONAH', [
      say('JONAH', 'hopeful', "It's you! The cannon girl! You haven't changed since October. Not even your boots.", {
        when: is('gonzales_choice', 'cannon'),
      }),
      say('JONAH', 'neutral', "You're new. I'm Jonah Pryor. I ride messages for the colonel. Don't tell my mother.", {
        when: isnt('gonzales_choice', 'cannon'),
      }),
      say('JONAH', 'scared', "Folks talk about a strange girl who turns up wherever there's trouble. That you?", {
        when: gte('suspicion', 50),
      }),
    ]),
    next: 'C3_LETTER',
  },
  {
    id: 'C3_LETTER',
    chapter: ch,
    kind: 'choice',
    stage: { bg: 'a02_alamo_courtyard', propCard: 'd09_letter' },
    leadIn: ls('C3_LETTER.lead', [
      n('That evening, Jonah writes a letter.'),
      say('JONAH', 'neutral', '"Dear Ma. The food is fine." … The food is not fine.'),
      say('JONAH', 'sad', "I tell her I'm brave. I hope that's true."),
    ]),
    prompt: 'Jonah is writing a letter to his mother.',
    timerMs: 12000,
    timeoutOptionId: 'C3_LETTER_nod',
    options: [
      {
        id: 'C3_LETTER_A',
        slot: 'A',
        label: 'Listen while he reads it',
        effects: [add('courier_trust', 1)],
        lines: ls('C3_LETTER.A', [
          n('It\'s short. It ends, "Save me some peach pie."'),
          say('JONAH', 'hopeful', "Will you remember it? In case it doesn't get there?"),
          you('neutral', 'Every word.'),
        ]),
        to: 'C3_COURIER',
      },
      {
        id: 'C3_LETTER_B',
        slot: 'B',
        label: "Tell him you're busy",
        effects: [add('courier_trust', -1)],
        lines: ls('C3_LETTER.B', [
          you('worried', 'Not now, Jonah. I have to find a way out.'),
          say('JONAH', 'sad', "Sure. Everybody's busy."),
        ]),
        to: 'C3_COURIER',
      },
      {
        id: 'C3_LETTER_nod',
        slot: 'A',
        hidden: true,
        label: 'Nod',
        effects: [],
        lines: ls('C3_LETTER.nod', [n('You nod. He folds the letter into his hat.')]),
        to: 'C3_COURIER',
      },
    ],
  },
  {
    id: 'C3_COURIER',
    chapter: ch,
    kind: 'choice',
    stage: { bg: 'a02_alamo_courtyard', fg: 'f03_smoke' },
    leadIn: ls('C3_COURIER.lead', [
      dateLine('March 1, 1836 · Day eight'),
      n('Eight days of cannon fire. Thirty-two men from Gonzales came. Nobody else.'),
      say('JONAH', 'sad', "I carried the colonel's letter everywhere. Thirty-two came.", { fullOnly: true }),
      say('JONAH', 'scared', 'The colonel wants one more rider tonight. Me. But if my friends stay, what does that make me?'),
      n("His hand is shaking. He hasn't noticed. You have.", { only: ['R'] }),
      n("He's sixteen. Someone should have sent him home.", { only: ['M'] }),
      n('He wants a reason. You could give him a dozen.', { only: ['E'] }),
    ]),
    prompt: 'Warn the courier?',
    timerMs: 12000,
    timeoutOptionId: 'C3_hesitate',
    options: [
      {
        id: 'C3_COURIER_A_rowan',
        slot: 'A',
        label: 'Notice his fear',
        showWhen: char('R'),
        emblem: 'rowan',
        effects: [set('courier_plan', 'leave_alone'), add('courier_trust', 2), toast('🦌 Jonah trusts you.')],
        lines: ls('C3_COURIER.A_rowan', [
          you('neutral', "Your hand's shaking. That tells me you understand what matters."),
          say('JONAH', 'sad', "I'm so scared I can't think."),
          you('neutral', 'Scared people ride fast. The letter needs you more than this wall does.'),
          say('JONAH', 'hopeful', "Nobody's said it like that before. I'll ride."),
        ]),
        to: 'CHEM_WOUNDS',
      },
      {
        id: 'C3_COURIER_A',
        slot: 'A',
        label: 'Tell him to leave',
        // The trust check reads the state before this option's effects, so it comes first.
        // If courier_trust ≤ −1: "He won't go alone." → courier_plan = leave_together instead.
        // NOTE: GAME_STATE says only the plan changes ("instead"), so trust +1 and suspicion +5 apply either way.
        effects: [
          ifThen(lte('courier_trust', -1), [set('courier_plan', 'leave_together')], [set('courier_plan', 'leave_alone')]),
          add('courier_trust', 1),
          add('suspicion', 5),
        ],
        // The script's [courier_trust ≥ 0] / [≤ −1] lines are keyed on the plan, because lines are read after effects.
        lines: ls('C3_COURIER.A', [
          you('determined', 'It makes you the one who got the letter out. Go.'),
          say('JONAH', 'neutral', "Someone has to carry their words. I'll ride.", { when: is('courier_plan', 'leave_alone') }),
          say('JONAH', 'scared', "On your say-so? I hardly know you. I won't go alone.", { when: together }),
          you('neutral', 'Then we go together.', { when: together }),
          n("You'll have to get him out yourself.", { when: together }),
        ]),
        to: 'CHEM_WOUNDS',
      },
      {
        id: 'C3_COURIER_B',
        slot: 'B',
        label: 'Warn him what will happen here',
        effects: [
          set('courier_plan', 'leave_alone'),
          add('courier_trust', 2),
          add('suspicion', 15),
          add('timeline_risk', 25),
          // Script toast; it replaces the generic 🌀 and Jonah toasts (GAME_STATE §4: one toast).
          toast('🌀 Time ripples. Jonah will remember that.'),
        ],
        lines: ls('C3_COURIER.B', [
          you('worried', 'Jonah. This fort is going to fall. No more help is coming.'),
          say('JONAH', 'scared', "How can you know that? … You said it like you'd seen it. I'll go."),
        ]),
        to: 'CHEM_WOUNDS',
      },
      {
        id: 'C3_COURIER_X',
        slot: 'X',
        label: 'Say nothing. Let him stay and fight.',
        effects: [set('courier_plan', 'stay')],
        lines: ls('C3_COURIER.X', [
          n('You want to say a hundred things. Rule One says none of them.'),
          say('JONAH', 'neutral', "Yeah. I figured. I'll tell the colonel to send someone else."),
        ]),
        to: 'CHEM_WOUNDS',
      },
      {
        id: 'C3_COURIER_Y',
        slot: 'Y',
        label: 'Offer to carry a message together',
        effects: [set('courier_plan', 'leave_together'), add('courier_trust', 1)],
        lines: ls('C3_COURIER.Y', [
          you('determined', "Don't ride alone. I'm leaving too. We'll go together."),
          say('JONAH', 'hopeful', 'Together? Half the fear each.'),
        ]),
        to: 'CHEM_WOUNDS',
      },
      {
        id: 'C3_hesitate',
        slot: 'A',
        hidden: true,
        label: 'Hesitate',
        effects: [set('courier_plan', 'leave_alone')],
        lines: ls('C3_COURIER.hesitate', [
          n('You hesitate. Jonah reads it in your face. He decides to ride out with the dispatch anyway.'),
        ]),
        to: 'CHEM_WOUNDS',
      },
    ],
  },
  {
    id: 'CHEM_WOUNDS',
    chapter: ch,
    kind: 'science',
    stage: { bg: 'a02_alamo_courtyard', propCard: 'd16_boiling_cloths' },
    puzzleId: 'CHEM_WOUNDS',
    leadIn: ls('CHEM_WOUNDS.lead', [extra('Doctor', 'Girl! I have men to bandage and nothing clean.')]),
    onCorrect: {
      lines: ls('CHEM_WOUNDS.ok', [
        extra('Doctor', 'Boiling water first? My grandmother swore by it. Fetch the pot.'),
        // Morgan's first-try bonus (courier_trust +1 in science.ts) when Jonah hasn't agreed to ride alone.
        say('JONAH', 'hopeful', "Doctoring too? Is there anything you can't do?", {
          when: all(
            char('M'),
            { puzzle: 'CHEM_WOUNDS', result: 'correct', firstTry: true },
            isnt('courier_plan', 'leave_alone'),
          ),
        }),
      ]),
      to: [{ when: is('courier_plan', 'leave_alone'), to: 'C3_RIDE' }, { to: 'PHYS_SOUND' }],
    },
    onRipple: {
      // The named 🌀 toast is in the puzzle's rippleExtra (science.ts), so it shows with the answer, once.
      lines: ls('CHEM_WOUNDS.ripple', [
        extra('Doctor', 'Tiny creatures in a cut, causing the rot? Who taught you that?'),
        n('He boils the cloths anyway, then looks at you strangely.'),
        say('JONAH', 'hopeful', "Doctoring too? Is there anything you can't do?", { when: isnt('courier_plan', 'leave_alone') }),
      ]),
      to: [{ when: is('courier_plan', 'leave_alone'), to: 'C3_RIDE' }, { to: 'PHYS_SOUND' }],
    },
    onWrong: {
      lines: ls('CHEM_WOUNDS.fail', [extra('Doctor', 'Powder in a cut? Never seen it help. Hot water is what cleans.')]),
      to: [{ when: is('courier_plan', 'leave_alone'), to: 'C3_RIDE' }, { to: 'PHYS_SOUND' }],
    },
  },
  {
    // Only if courier_plan = leave_alone: Jonah rides out before your escape.
    id: 'C3_RIDE',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'a03_alamo_escape', cast: [{ asset: 'c01_jonah_body', at: 'right' }] },
    lines: ls('C3_RIDE', [
      dateLine('March 3, 1836 · Dusk'),
      say('JONAH', 'neutral', 'If you get out, look for me with the army.'),
      n('A side gate opens. One rider slips out. No shots follow.'),
      you('happy', 'Go, Jonah. Go.'),
    ]),
    next: 'PHYS_SOUND',
  },
  {
    id: 'PHYS_SOUND',
    chapter: ch,
    kind: 'science',
    stage: { bg: 'a03_alamo_escape' },
    puzzleId: 'PHYS_SOUND',
    leadIn: ls('PHYS_SOUND.lead', [
      dateLine('March 3, 1836 · Night'),
      vegaLab("Tonight. There's a gap in the north wall."),
      n('In the dark, cannons flash. A moment later, each one booms.'),
      say('JONAH', 'scared', 'How do we know when to run?', { when: together }),
      n('Jonah is on the wall. He lifts one hand. You lift yours back.', { when: is('courier_plan', 'stay') }),
    ]),
    onCorrect: {
      lines: ls('PHYS_SOUND.ok', [
        n('Flash… one, two, three, four, five… boom. A mile off. *Now.*'),
        // Ellis's Tinkerer rule: any right answer counts as her first try.
        n('You time it so well nobody sees you go.', { when: char('E') }),
      ]),
      to: 'C3_ESCAPE',
    },
    onWrong: {
      lines: ls('PHYS_SOUND.fail', [lab('Count from the flash to the boom. For now, take the long way.')]),
      to: 'C3_ESCAPE',
    },
  },
  {
    id: 'C3_ESCAPE',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'a03_alamo_escape', fg: 'f05_wall_edge' },
    qteId: 'C3_ESCAPE',
    // The script has one prompt per stage (① ② ③); the overlay shows them one at a time.
    prompt: 'Over the rubble!',
    stagePrompts: ['Over the rubble!', 'Across the ditch!', 'Into the tall grass!'],
    onSuccess: {
      effects: [add('device_integrity', 5)],
      lines: ls('C3_ESCAPE.ok', [
        n('Stone. Mud. Grass. Then dark prairie and your own heartbeat.'),
        say('JONAH', 'hopeful', "We're out. We're OUT. I've still got the letter!", { when: together }),
      ]),
      to: 'C3_FATE',
    },
    onFail: {
      effects: [add('device_integrity', -20), add('suspicion', 10)],
      lines: ls('C3_ESCAPE.fail', [
        n('A cannonball hits the wall behind you. The compass takes the worst of it.'),
        n("Jonah pushes you clear and falls hard. He's hurt, but he can still ride.", { when: together }),
      ]),
      to: 'C3_FATE',
    },
  },
  // Exit: resolve courier_fate from courier_plan and the C3_ESCAPE result, before any line reads it.
  { id: 'C3_FATE', chapter: ch, kind: 'resolve', compute: 'courier_fate', next: 'C3_EXIT' },
  {
    id: 'C3_EXIT',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'a04_alamo_dawn' },
    // The memorial journal page (courier_fate = lost) is made from state; no effect needed.
    onEnter: [record('alamo')],
    lines: ls('C3_EXIT', [
      dateLine('March 6, 1836 · Sunrise'),
      n('The compass sparks. You are on a far hill at dawn.'),
      n("Smoke over the Alamo. The guns have stopped. It's very quiet."),
      // NOTE: the script shows this only "[if skipped]". No condition can read the skip setting yet,
      // so it always shows (it reads fine before the [hard] lines too).
      n('The siege is over. The Alamo has fallen.'),
      n('The fort fell before sunrise. Almost every defender died. The women and children were spared.', { hard: true }),
      n("So was Joe, enslaved by the fort's commander. He and Susanna Dickinson carried the news east.", { hard: true }),
      youOnly('R', 'worried', "I always knew how this ends. Knowing doesn't make it smaller."),
      youOnly('M', 'worried', "I couldn't carry them out. Not one."),
      youOnly('E', 'worried', 'There was no clever way around this one.'),
      n('Somewhere east, Jonah rides hard, a letter over his heart.', { when: is('courier_fate', 'safe') }),
      n('Somewhere east, Jonah rides, hurt, a letter over his heart.', { when: is('courier_fate', 'injured') }),
      n('Jonah Pryor stayed with his friends. He was sixteen. We remember him.', { when: is('courier_fate', 'lost') }),
      stamp('🕯 A page has been added to your journal.', { when: is('courier_fate', 'lost') }),
    ]),
    next: 'CHECKPOINT_RESOLVE',
  },
];
