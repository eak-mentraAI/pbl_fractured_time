// Tutorial · The Temporal Archaeology Lab, and the demo cold open.
// Script: docs/script/00_title_select_tutorial.md · Rules: docs/GAME_STATE.md §5 "Tutorial" and "Demo".
// TITLE and SELECT are screen text (built in the UI), not story nodes.
import { you, vega, t1, t2, dateLine, ls, toastLine, stamp } from '../dsl';
import type { StageSpec, StoryNode } from '../schema';

const ch = 'tutorial';
const labWithTeam: StageSpec = {
  bg: 'p01_research_site',
  cast: [
    { asset: 'T1', at: 'left' as const },
    { asset: 'T2', at: 'right' as const },
  ],
};

export const nodes: StoryNode[] = [
  {
    id: 'TUT_INTRO',
    chapter: ch,
    kind: 'scene',
    stage: labWithTeam,
    lines: ls('TUT_INTRO', [
      dateLine('San Antonio, Texas · Tonight · The Temporal Archaeology Lab'),
      vega("Evening, team. I'm Dr. Vega, running tonight's launch. Watch and learn."),
      t1('happy', 'Ten minutes in 1835, then home!'),
      t2('neutral', 'Watch. Take samples. Touch nothing.'),
      you('determined', 'Watch. Sample. Touch nothing.', {
        v: { R: "I'll remember everything.", M: 'In and out. Nobody hurt.', E: 'Easy. What could go wrong?' },
      }),
    ]),
    next: 'TUT_CONTROLS',
  },
  {
    // The practice choice: timer shown, no effects; timeout → hidden "hesitate".
    id: 'TUT_CONTROLS',
    chapter: ch,
    kind: 'choice',
    stage: labWithTeam,
    leadIn: ls('TUT_CONTROLS.lead', [
      t1('neutral', 'Walk to the sample table.'),
      // NOTE: on-screen "Prompt:" and "Tip card:" text is shown as toast-style lines.
      // D10 (user approved 3 Dec 2026): touch and keyboard wording.
      toastLine('Move with the left stick or D-pad.', {
        device: { touch: 'Tap the arrows on the screen to move.', keyboard: 'Move with the arrow keys.' },
      }),
      t2('neutral', "People will ask you questions. Answer fast. What's our mission called?"),
    ]),
    prompt: "What's our mission called?",
    timerMs: 12000,
    timeoutOptionId: 'TUT_CONTROLS_hesitate',
    options: [
      {
        id: 'TUT_CONTROLS_A',
        slot: 'A',
        label: 'Project Witness',
        effects: [],
        lines: ls('TUT_CONTROLS.A', [t2('happy', "Right. We witness. We don't change things.")]),
        to: 'TUT_PRACTICE',
      },
      {
        id: 'TUT_CONTROLS_B',
        slot: 'B',
        label: 'Project Sandwich',
        effects: [],
        lines: ls('TUT_CONTROLS.B', [t2('happy', 'I wish. Project *Witness*.')]),
        to: 'TUT_PRACTICE',
      },
      {
        id: 'TUT_CONTROLS_hesitate',
        slot: 'A',
        label: 'Hesitate',
        hidden: true,
        effects: [],
        lines: ls('TUT_CONTROLS.hesitate', [t1('neutral', "Time ran out, so you hesitated. That's okay.")]),
        to: 'TUT_PRACTICE',
      },
    ],
  },
  {
    // Practice QTE: arrow sequence, 3 inputs, cannot fail. Both results continue.
    id: 'TUT_PRACTICE',
    chapter: ch,
    kind: 'qte',
    stage: labWithTeam,
    qteId: 'TUT_PRACTICE',
    leadIn: ls('TUT_PRACTICE.lead', [
      toastLine('The bar is your time. Run out, and you hesitate. Hesitating never hurts anyone.'),
      t1('neutral', 'Now steady the compass. Follow the arrows.'),
    ]),
    prompt: 'Press each arrow as it lights up!',
    promptByDevice: { touch: 'Tap each arrow as it lights up!', keyboard: 'Press each arrow key as it lights up!' },
    onSuccess: { lines: ls('TUT_PRACTICE.ok', [t2('happy', "Nice. You're ready.")]), to: 'CHEM_INDICATOR' },
    onFail: { lines: ls('TUT_PRACTICE.fail', [t2('happy', "Nice. You're ready.")]), to: 'CHEM_INDICATOR' },
  },
  {
    id: 'CHEM_INDICATOR',
    chapter: ch,
    kind: 'science',
    stage: { ...labWithTeam, propCard: 'd13_indicator_jars' },
    puzzleId: 'CHEM_INDICATOR',
    leadIn: ls('CHEM_INDICATOR.lead', [
      t1('neutral', 'One jar got mislabeled. See the glowing flask?'),
      toastLine('A glowing flask means science can help. Press X to open it. Press Y for a hint.', {
        device: {
          touch: 'A glowing flask means science can help. Tap it to open it. Tap 💡 for a hint.',
          keyboard: 'A glowing flask means science can help. Press E to open it. Press Q for a hint.',
        },
      }),
    ]),
    onCorrect: { to: 'TUT_FIELD_RULE' },
    onWrong: { to: 'TUT_FIELD_RULE' },
  },
  {
    id: 'TUT_FIELD_RULE',
    chapter: ch,
    kind: 'scene',
    stage: { ...labWithTeam, propCard: 'd01_compass_whole' },
    lines: ls('TUT_FIELD_RULE', [
      vega('Good. Now Field Rule Number One.'),
      t1('determined', '"Only use science people already knew in 1836."'),
      vega('Newer science could change history. Open the compass. That swirl? Time Ripples.'),
      // NOTE: the tip card is split in two lines to stay under the 28-word limit (same words).
      toastLine('🌀 Time Ripples grow when people in the past learn about the future.'),
      toastLine("Change too much and time snags — you get stuck. You'll see a 🌀 after a choice that causes ripples."),
      stamp("Keeping the future secret isn't lying. It protects people's right to make their own choices."),
      // D24: the goal, said up front.
      toastLine('⭐ Get the science right on your first try, and stay hidden. Something special is waiting.'),
      t2('happy', 'Bring us back a souvenir.'),
      you('happy', 'Rule One. Only memories.'),
    ]),
    next: 'P0_INTRO',
  },
  {
    // Demo only, about 45 seconds, no puzzle.
    id: 'DEMO_COLD_OPEN',
    chapter: ch,
    kind: 'scene',
    stage: labWithTeam,
    lines: ls('DEMO_COLD_OPEN', [
      dateLine('San Antonio, Texas · Tonight · The Temporal Archaeology Lab'),
      vega('Dr. Vega here. Launch in one minute. Ten minutes in 1835, then home.'),
      t1('determined', 'Field Rule One: only use science people already knew in 1836.'),
      t2(
        'neutral',
        'Tell nobody about the future. That makes 🌀 Time Ripples. Change too much and time snags — you get stuck.',
      ),
      you('happy', 'Watch. Sample. Touch nothing. Got it.'),
    ]),
    next: 'P0_INTRO',
  },
];
