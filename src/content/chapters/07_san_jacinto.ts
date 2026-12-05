// S — San Jacinto (camp + battle, one chapter in v3). Script: docs/script/07_san_jacinto.md.
// Rules: docs/GAME_STATE.md §5 "S — San Jacinto".
// NOTE: **bold** markers from the script are dropped; *emphasis* in spoken lines is kept (the dialogue box shows it in italics).
import {
  n,
  you,
  youOnly,
  say,
  lab,
  vegaLab,
  extra,
  dateLine,
  ls,
  is,
  gte,
  lt,
  oneOf,
  char,
  all,
  demo,
  full,
  add,
  set,
  record,
  expose,
  ifThen,
  toast,
} from '../dsl';
import type { Condition, StageSpec, StoryNode } from '../schema';
const ch = 's';

const camp: StageSpec = { bg: 'j01_army_camp' };

/** S1_COMPANION is offered only in the full game, if Jonah got out and the Treviños trust you. */
const offerCompanion: Condition = all(
  full,
  oneOf('courier_fate', ['safe', 'injured']),
  gte('family_trust', 1),
);
const toCompanion: { when?: Condition; to: string }[] = [
  { when: offerCompanion, to: 'S1_COMPANION' },
  { to: 'S2_COMPANION_RESOLVE' },
];

const credible = is('knowledge_claim', 'credible');
const isJonah = is('companion', 'courier');
const isTomas = is('companion', 'tomas');
const isWill = is('companion', 'will');

export const nodes: StoryNode[] = [
  // ---------------------------------------------------------------- camp
  {
    id: 'S1_CARD',
    chapter: ch,
    kind: 'card',
    stage: camp,
    title: 'SAN JACINTO',
    dateLine: 'Camp on Buffalo Bayou · April 20, 1836',
    next: 'S1_ENTRY',
  },
  {
    id: 'S1_ENTRY',
    chapter: ch,
    kind: 'scene',
    stage: { ...camp, cast: [{ asset: 'c07_will_body', at: 'right' }] },
    onEnter: [record('native_nations')],
    lines: ls('S1_ENTRY', [
      say('WILL', 'nervous', "Halt! Who goes— oh, it's you! I'm a sentry now."),
      say('WILL', 'relieved', 'You found your way. I wondered about you.', {
        when: is('cover_identity', 'confused'),
      }),
      n("Nine hundred tired Texians. Across the prairie: Santa Anna's army."),
      n('Many nations called this land home long before either army came.'),
      say(
        'WILL',
        'nervous',
        "Captain's asking about a girl with a glowing watch. I said that's a campfire story.",
        {
          when: is('device_exposed', true),
        },
      ),
    ]),
    next: [{ when: gte('suspicion', 70), to: 'S1_INTERROGATION' }, { to: 'CHEM_BATTERY' }],
  },
  {
    id: 'S1_INTERROGATION',
    chapter: ch,
    kind: 'scene',
    stage: { ...camp, cast: [{ asset: 'c09_reed_body', at: 'right' }] },
    lines: ls('S1_INTERROGATION', [
      say('REED', 'suspicious', 'You. Stop there. Everywhere this war goes, one odd girl turns up.'),
      say('REED', 'stern', "I'm Captain Reed. Who are you spying for?"),
      you('worried', "Nobody! I'm just trying to get home."),
      say('REED', 'doubtful', 'And where is home?'),
      you('neutral', 'A long way from here.'),
      say('REED', 'stern', "First true thing you've said. You'll stay where I can see you."),
    ]),
    next: 'CHEM_BATTERY',
  },
  // The demo enters here straight from the bridge cards (DEMO_SNAPSHOT → CHEM_BATTERY).
  {
    id: 'CHEM_BATTERY',
    chapter: ch,
    kind: 'science',
    stage: { ...camp, propCard: 'd12_voltaic_pile' },
    puzzleId: 'CHEM_BATTERY',
    leadIn: ls('CHEM_BATTERY.lead', [
      n('Alone, you check the compass. Its glow is almost gone.'),
      lab("Power's nearly flat. Build a battery."),
      you('worried', 'In 1836? Out of what?'),
      lab("Out of whatever's around. Volta did, in 1800."),
    ]),
    onCorrect: {
      lines: ls('CHEM_BATTERY.ok', [
        n('Copper, wet cloth, iron, again and again. The glow steadies.'),
        // NOTE: the script's [Ellis] line reads as an extra line after the base one (it explains her +35), not a replacement.
        n('You add two extra layers and a cleaner wire. Of course you do.', { only: ['E'] }),
        vegaLab('We have you! A window opens tomorrow afternoon, in the oak grove between the armies.'),
      ]),
      to: [{ when: demo, to: 'S2_COMPANION_RESOLVE' }, { to: 'C5_CLAIM' }],
    },
    onWrong: {
      lines: ls('CHEM_BATTERY.fail', [
        // A science result's lines read the state from BEFORE the answer's effects (engine, GAME_STATE §4), so
        // supplies here is the kit as it was when you answered: "kit had something" is exact.
        // D23: the battery is built in the puzzle's setup; a wrong count means the lab plays it safe.
        n("You lose count, so the lab plays it safe. They draw a small charge from the spare wire in your kit.", {
          when: gte('supplies', 1),
        }),
        n("You lose count, so the lab won't risk the battery. The compass stays dim.", {
          when: lt('supplies', 1),
        }),
        vegaLab('We have you! A window opens tomorrow afternoon, in the oak grove between the armies.'),
      ]),
      to: [{ when: demo, to: 'S2_COMPANION_RESOLVE' }, { to: 'C5_CLAIM' }],
    },
  },
  {
    id: 'C5_CLAIM',
    chapter: ch,
    kind: 'choice',
    stage: { ...camp, cast: [{ asset: 'c09_reed_body', at: 'right' }] },
    leadIn: ls('C5_CLAIM.lead', [
      // "[if not interrogated]": the interrogation plays when suspicion ≥ 70 at entry; nothing in between changes suspicion.
      say('REED', 'stern', "Captain Reed. You're the girl Carter let in.", { when: lt('suspicion', 70) }),
      you('neutral', 'Their camp has a marsh behind it. Nowhere to run.'),
    ]),
    prompt: 'You seem to know a lot about their movements.',
    timerMs: 12000,
    timeoutOptionId: 'C5_guess',
    options: [
      {
        id: 'C5_CLAIM_A',
        slot: 'A',
        label: "Say you've been watching the roads",
        effects: [
          ifThen(
            { any: [gte('family_trust', 1), all(is('cover_identity', 'traveler'), lt('suspicion', 70))] },
            [set('knowledge_claim', 'credible'), add('suspicion', -10), set('intel', true)],
            [set('knowledge_claim', 'doubted'), add('suspicion', 10)],
          ),
        ],
        lines: ls('C5_CLAIM.A', [
          you('neutral', "I've watched these roads for weeks, sir."),
          say('JOSEFA', 'stern', 'Captain, she helped my family in Béxar. I choose to speak for her.', {
            when: all(credible, gte('family_trust', 1)),
          }),
          say('REED', 'impressed', "Señora Treviño's word is good. Tell the scouts what you saw.", {
            when: all(credible, gte('family_trust', 1)),
          }),
          say('REED', 'impressed', 'A traveler with sharp eyes. Tell the scouts what you saw.', {
            when: all(credible, lt('family_trust', 1)),
          }),
          say('REED', 'doubtful', 'Nobody here knows where you came from. Stay out from underfoot.', {
            when: is('knowledge_claim', 'doubted'),
          }),
        ]),
        to: 'C5_RIPPLE_CHECK',
      },
      {
        id: 'C5_CLAIM_B_ellis',
        slot: 'B',
        label: 'Talk your way past the sentry',
        showWhen: char('E'),
        emblem: 'ellis',
        effects: [],
        lines: ls('C5_CLAIM.B_ellis', [
          say('REED', 'stern', 'Carter! Watch this one until I decide what to do with her.'),
        ]),
        to: 'S_TRICK',
      },
      {
        id: 'C5_CLAIM_B',
        slot: 'B',
        label: "Admit it's a guess",
        effects: [set('knowledge_claim', 'doubted'), add('suspicion', 5)],
        lines: ls('C5_CLAIM.B', [
          you('worried', "It's only a guess, sir."),
          say('REED', 'doubtful', 'Not a bad one. Keep it to yourself.'),
        ]),
        to: 'C5_RIPPLE_CHECK',
      },
      {
        id: 'C5_CLAIM_X',
        slot: 'X',
        label: 'Ask about their plans',
        effects: [set('knowledge_claim', 'doubted')],
        lines: ls('C5_CLAIM.X', [
          you('neutral', 'What will the general do, Captain? Fight, or keep walking?', {
            v: { R: 'Captain, what do *you* think happens tomorrow?' },
          }),
          say('REED', 'stern', "That's a question for generals. An odd one for a girl."),
        ]),
        to: 'C5_RIPPLE_CHECK',
      },
      {
        id: 'C5_CLAIM_Y',
        slot: 'Y',
        label: 'Reveal what you know',
        effects: [
          set('knowledge_claim', 'exposed'),
          add('suspicion', 20),
          add('timeline_risk', 25),
          set('intel', true),
        ],
        lines: ls('C5_CLAIM.Y', [
          you(
            'determined',
            'Tomorrow afternoon their camp will be resting. The bridge behind them will be gone. It will be over in eighteen minutes.',
          ),
          say(
            'REED',
            'suspicious',
            "Eighteen minutes? I don't know what you are. But I'm writing down every word.",
          ),
        ]),
        to: 'C5_RIPPLE_CHECK',
      },
      {
        id: 'C5_guess',
        slot: 'A',
        label: "Admit it's a guess",
        hidden: true,
        effects: [set('knowledge_claim', 'doubted'), add('suspicion', 5)],
        lines: ls('C5_CLAIM.guess', [you('worried', 'I… it was only a guess, sir.')]),
        to: 'C5_RIPPLE_CHECK',
      },
    ],
  },
  {
    id: 'S_TRICK',
    chapter: ch,
    kind: 'qte',
    stage: { ...camp, cast: [{ asset: 'c07_will_body', at: 'right' }] },
    qteId: 'S_TRICK',
    prompt: 'Pick your moment to ask!',
    onSuccess: {
      effects: [set('knowledge_claim', 'credible'), set('intel', true)],
      lines: ls('S_TRICK.ok', [
        you(
          'neutral',
          'Will, the scouts need small eyes in that tall grass. Walk me over. You can watch me the whole way.',
        ),
        say('WILL', 'brave', "That's still guarding. All right."),
        n('The scouts show you every safe path on their map.'),
      ]),
      to: 'C5_RIPPLE_CHECK',
    },
    onFail: {
      effects: [set('knowledge_claim', 'doubted'), add('suspicion', 15)],
      lines: ls('S_TRICK.fail', [
        say('WILL', 'nervous', "Captain said watch you *here*. You're staying right here."),
      ]),
      to: 'C5_RIPPLE_CHECK',
    },
  },
  {
    id: 'C5_RIPPLE_CHECK',
    chapter: ch,
    kind: 'resolve',
    compute: 'c5_ripple_check',
    next: [
      { when: is('ending', 'stuck'), to: 'STUCK' },
      { when: is('intel', false), to: 'S_RECON' },
      ...toCompanion,
    ],
  },
  {
    id: 'S_RECON',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'j02_recon_grass', fg: 'f01_grass' },
    qteId: 'S_RECON',
    leadIn: ls('S_RECON.lead', [n('Next morning. Sentries hide between the armies.')]),
    prompt: 'Crawl while the sentry looks away. Freeze when he turns.',
    onSuccess: {
      effects: [set('intel', true)],
      lines: ls('S_RECON.ok', [n('You reach the grove, mark the path, and crawl back.')]),
      to: toCompanion,
    },
    onFail: {
      effects: [add('suspicion', 10), add('device_integrity', -10)],
      lines: ls('S_RECON.fail', [
        extra('Sentry', "¿Quién vive? Who's there? … Rabbits. Always rabbits."),
        n('You scramble away. The compass bounces along the ground behind you.'),
      ]),
      to: toCompanion,
    },
  },
  {
    id: 'S1_COMPANION',
    chapter: ch,
    kind: 'choice',
    stage: camp,
    leadIn: ls('S1_COMPANION.lead', [
      n('Noon. Jonah and Tomás both find you.'),
      say('JONAH', 'hopeful', "Walk with me to the oaks? You're good luck."),
      say('TOMAS', 'brave', 'No, with me! You always know where to go.'),
    ]),
    prompt: 'Who stays close to you?',
    timerMs: 12000,
    timeoutOptionId: 'S1_COMPANION_A',
    options: [
      {
        id: 'S1_COMPANION_A',
        slot: 'A',
        label: 'Jonah',
        effects: [set('companion', 'courier')],
        lines: ls('S1_COMPANION.A', [say('TOMAS', 'happy', "Fine. But I'll wave from the wagons!")]),
        to: 'S2_COMPANION_RESOLVE',
      },
      {
        id: 'S1_COMPANION_B',
        slot: 'B',
        label: 'Tomás',
        effects: [set('companion', 'tomas')],
        lines: ls('S1_COMPANION.B', [say('JONAH', 'neutral', 'Smart. Keep him out of trouble.')]),
        to: 'S2_COMPANION_RESOLVE',
      },
    ],
  },

  // ---------------------------------------------------------------- the battle
  // S2 entry: companion (if not chosen at camp), then return_window = true, then the scene (autosave "San Jacinto").
  {
    id: 'S2_COMPANION_RESOLVE',
    chapter: ch,
    kind: 'resolve',
    compute: 'companion',
    next: 'S2_WINDOW_RESOLVE',
  },
  { id: 'S2_WINDOW_RESOLVE', chapter: ch, kind: 'resolve', compute: 'return_window', next: 'S2_ENTRY' },
  {
    id: 'S2_ENTRY',
    chapter: ch,
    kind: 'scene',
    save: true,
    stage: { bg: 'j03_battlefield', cast: [{ asset: 'COMPANION', at: 'right' }] },
    lines: ls('S2_ENTRY', [
      dateLine('April 21, 1836 · Late afternoon'),
      n("The compass drags you forward. Seguín's Tejanos tuck cards in their hats, so friends know them."),
      say('JOSEFA', 'worried', 'Two of my family are on that field today. One on each side.', {
        when: gte('family_trust', 1),
      }),
      say('JONAH', 'neutral', "A message for the far end of the line. I'm not crossing alone.", {
        when: isJonah,
      }),
      say('JONAH', 'neutral', "Leg's still stiff. Don't let me fall off anything.", {
        when: all(isJonah, is('courier_fate', 'injured')),
      }),
      say('TOMAS', 'brave', "Water for Papá's company. He rides with Seguín. My uncle's on the other side.", {
        when: isTomas,
      }),
      you('worried', 'Stay by the wagons with me.', { when: isTomas }),
      say('WILL', 'nervous', 'Captain says guard the carts. And watch you. Both at once.', { when: isWill }),
      say('WILL', 'brave', 'If it starts, stay by me.', { when: isWill }),
    ]),
    next: 'BATTLE_CARD',
  },
  {
    id: 'BATTLE_CARD',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'j03_battlefield', fg: 'f03_smoke' },
    onEnter: [record('san_jacinto')],
    lines: ls('BATTLE_CARD', [
      n('The Texian line creeps through tall grass toward the resting Mexican camp.'),
      n('Two small cannons fire. Nine hundred voices shout, "Remember the Alamo! Remember Goliad!"'),
      n("Smoke swallows everything. It's over in about eighteen minutes."),
      n(
        'Afterward, Texian soldiers killed many Mexican soldiers who were trying to surrender or escape. Anger made the killing worse.',
      ),
      n('A witness should remember that part too.'),
      n('Santa Anna was captured the next day. Mexico refused for years to accept that Texas had won.'),
    ]),
    next: 'C6_FINAL',
  },
  {
    id: 'C6_FINAL',
    chapter: ch,
    kind: 'choice',
    stage: { bg: 'j04_return_window', cast: [{ asset: 'COMPANION', at: 'right' }] },
    leadIn: ls('C6_FINAL.lead', [
      n('In the grove, a ring of blue-white light opens like an eye.'),
      vegaLab("The window's open! Ninety seconds. Come home!"),
      n('Loose horses and a runaway wagon crash through camp. It tips and pins [companion].'),
      say('JONAH', 'scared', "I'm stuck! Go! Don't you dare miss it on my account!", { when: isJonah }),
      say('TOMAS', 'scared', "I can't get out! Help!", { when: isTomas }),
      say('WILL', 'nervous', "I'm all right! I'm— no. I'm really stuck.", { when: isWill }),
    ]),
    prompt: 'What will you do?',
    timerMs: 12000,
    timeoutOptionId: 'C6_FINAL_A',
    options: [
      {
        id: 'C6_FINAL_A_morgan',
        slot: 'A',
        label: 'Shield them',
        hint: 'Risky',
        showWhen: char('M'),
        emblem: 'morgan',
        effects: [set('final_choice', 'help'), { qteMod: 'S_HELP', windowAddMs: 1000 }],
        lines: ls('C6_FINAL.A_morgan', [
          you('determined', "Get behind me. I'll hold it. You move!"),
          n('You plant your boots and take the weight on your shoulder.'),
        ]),
        to: 'S_HELP',
      },
      {
        id: 'C6_FINAL_A',
        slot: 'A',
        label: 'Help your companion',
        hint: 'Risky',
        effects: [set('final_choice', 'help')],
        lines: ls('C6_FINAL.A', [
          youOnly('R', 'determined', 'I saw it tip before anyone. Hold still!'),
          youOnly('M', 'determined', "I've got you. Let's go."),
          youOnly('E', 'determined', 'New plan: you, out of there, right now.'),
        ]),
        to: 'S_HELP',
      },
      {
        id: 'C6_FINAL_B',
        slot: 'B',
        label: 'Leave right now',
        hint: 'Safe for you',
        effects: [set('final_choice', 'leave'), set('companion_saved', false)],
        lines: ls('C6_FINAL.B', [
          you('worried', "I'm sorry. I'm so sorry. I can't miss it."),
          n('You run for the light. Behind you, soldiers are already sprinting to help.'),
        ]),
        to: 'S_EXTRACT',
      },
      {
        id: 'C6_FINAL_X',
        slot: 'X',
        label: 'Hide them and activate',
        hint: 'Costs power. Someone may see.',
        effects: [
          set('final_choice', 'hide'),
          set('companion_saved', true),
          expose,
          add('device_integrity', -20),
          // Script toast; it replaces the engine's "🌀 Someone saw the device." (GAME_STATE §4: one toast).
          toast('🌀 Time ripples. They saw the device.'),
        ],
        lines: ls('C6_FINAL.X', [
          n('You pull [companion] free and into the grove.'),
          you('determined', "Stay down. Don't be scared of the light."),
          n('You raise the compass. It blazes, then dims. [companion] sees everything.'),
          say('COMPANION', undefined, 'What… what *are* you?'),
          you('neutral', 'A friend from a long way off. Remember me kindly.'),
        ]),
        to: 'S_EXTRACT',
      },
      {
        id: 'C6_FINAL_Y',
        slot: 'Y',
        label: "Use the compass's last power to save them",
        hint: "You can't go home this way",
        effects: [
          set('final_choice', 'give_device'),
          set('companion_saved', true),
          set('return_window', false),
          set('extraction_result', 'fail'),
        ],
        lines: ls('C6_FINAL.Y', [
          vegaLab('The safety pulse! It protects whoever holds it, but it takes everything the cell has.'),
          n("You press the compass into [companion]'s hands. Blue light folds around them like a shell."),
          n('The horses swerve past. In the grove, the window flickers shut.'),
          you('determined', "They'll find another way to reach me. I know they will."),
        ]),
        to: 'S2_RESOLVE_ENDING',
      },
    ],
  },
  {
    id: 'S_HELP',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'j03_battlefield', fg: 'f03_smoke' },
    qteId: 'S_HELP',
    prompt: 'Lift! The horses are coming! Tap left, right, left, right!',
    onSuccess: {
      effects: [set('companion_saved', true)],
      lines: ls('S_HELP.ok', [
        n('[companion] scrambles free, and you both run.'),
        say('JONAH', 'hopeful', 'You came back. Nobody comes back. You came back!', { when: isJonah }),
        say('TOMAS', 'happy', 'I knew it! I told Mamá you always come!', { when: isTomas }),
        say('WILL', 'relieved', "I owe you my life. I've never owed anybody that before.", { when: isWill }),
      ]),
      to: 'S_EXTRACT',
    },
    onFail: {
      effects: [set('companion_saved', false)],
      lines: ls('S_HELP.fail', [
        n("You can't shift it. Then two soldiers are there, heaving. They pull [companion] clear."),
        n("Safe, but not because of you. And there's no time to say goodbye."),
      ]),
      to: 'S_EXTRACT',
    },
  },
  {
    id: 'S_EXTRACT',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'j04_return_window', fx: ['vortex'] },
    qteId: 'S_EXTRACT',
    leadIn: ls('S_EXTRACT.lead', [
      vegaLab('Sixty seconds! Follow our signal!'),
      n('You know every safe step here.', { when: is('intel', true) }),
      n('The compass sputters. The window shudders with it.', { when: lt('device_integrity', 40) }),
    ]),
    // The script has one prompt per stage (①–⑤); the overlay shows them one at a time.
    prompt: 'Through the smoke!',
    stagePrompts: ['Through the smoke!', 'Over the fallen oak!', 'Around the marsh!', 'Hold the compass steady…', 'JUMP!'],
    // Script 07 S_EXTRACT ✗ (lab boost) and ✗ (second chance: Ellis). Shown instead of the generic lab notice.
    retryLines: {
      labBoost: ls('S_EXTRACT.boost', [
        n('You stumble. The window starts to close—'),
        vegaLab("Not yet it doesn't. Boosting the signal. Go again!"),
      ]),
      recovery: ls('S_EXTRACT.retry', [you('determined', 'Okay. New idea.')]),
    },
    onSuccess: {
      effects: [set('extraction_result', 'success')],
      lines: ls('S_EXTRACT.ok', [n('Light. Wind. The sound of a thousand pages turning at once.')]),
      to: 'S2_RESOLVE_ENDING',
    },
    onFail: {
      effects: [set('extraction_result', 'fail')],
      lines: ls('S_EXTRACT.fail', [
        n("Your fingers touch the edge of the light. Then it isn't there."),
        // D13 (user decision 3 Dec 2026): "The window flickers shut…" is said once, in the Stranded scene.
      ]),
      to: 'S2_RESOLVE_ENDING',
    },
  },
  {
    id: 'S2_RESOLVE_ENDING',
    chapter: ch,
    kind: 'resolve',
    compute: 'ending',
    next: [
      { when: is('ending', 'stranded'), to: 'STRANDED' },
      { when: is('ending', 'stuck'), to: 'STUCK' },
      { when: is('ending', 'protector'), to: 'PROTECTOR' },
      { to: 'OBSERVER' },
    ],
  },
];
