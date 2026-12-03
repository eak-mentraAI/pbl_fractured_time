// P0 · The Fracture. Script: docs/script/01_fracture.md · Rules: docs/GAME_STATE.md §5 "P0".
// Order: P0_INTRO → P0_COVER → P0_HIDE (skipped if truth) → P0_LAB → C1_CARD.
import { n, you, say, lab, vegaLab, vega, extra, dateLine, ls, is, add, set, expose, toast } from '../dsl';
import type { StageSpec, StoryNode } from '../schema';

const ch = 'p0';
const woods: StageSpec = { bg: 'p03_woods_riders', fg: 'f04_brush', propCard: 'd02_compass_cracked' };

export const nodes: StoryNode[] = [
  {
    // The launch plays here so that skipped-tutorial and demo runs see it too.
    // NOTE: the script's picture change (p01_research_site → p02_vortex → p03_woods_riders) is split
    // into P0_INTRO, P0_VORTEX and P0_WOODS, because a scene node has one stage.
    id: 'P0_INTRO',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'p01_research_site' },
    lines: ls('P0_INTRO', [
      vega('Cell steady. Window in three… two…'),
      n('The compass glows blue. Then *too* blue.'),
      vega("The cell's overloading. My mistake, not yours. Shutting down—"),
    ]),
    next: 'P0_VORTEX',
  },
  {
    id: 'P0_VORTEX',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'p02_vortex', fx: ['vortex'] },
    lines: ls('P0_VORTEX', [n('The glass cracks. The world tears like paper.')]),
    next: 'P0_WOODS',
  },
  {
    id: 'P0_WOODS',
    chapter: ch,
    kind: 'scene',
    stage: woods,
    lines: ls('P0_WOODS', [
      dateLine('Somewhere in Texas · Late September 1835'),
      n('Cold ground. Wet leaves. Your Chrono-Compass flickers in the grass, cracked.'),
      you('worried', "Ow. I'm okay.", {
        v: {
          R: 'Oak trees. Hoofprints in the mud. Fresh ones.',
          M: 'Arms, legs, head. Nothing broken.',
          E: 'Well. That was not ten calm minutes.',
        },
      }),
      lab('…can you hear… stay hid…'),
      n('Hoofbeats. Three riders, and a skinny boy on foot.'),
      extra('Rider', "You there! Where'd you come from?"),
    ]),
    next: 'P0_COVER',
  },
  {
    id: 'P0_COVER',
    chapter: ch,
    kind: 'choice',
    stage: woods,
    prompt: 'Where did you come from?',
    timerMs: 12000,
    timeoutOptionId: 'P0_COVER_B',
    options: [
      {
        id: 'P0_COVER_A',
        slot: 'A',
        label: '"I\'m traveling. I got separated from my people."',
        effects: [set('cover_identity', 'traveler'), add('suspicion', 5)],
        lines: ls('P0_COVER.A', [
          you('neutral', "I'm traveling, sir. I got separated from my people."),
          extra('Rider', 'Bad week for it. Gonzales is down this trail.'),
        ]),
        to: 'P0_HIDE',
      },
      {
        id: 'P0_COVER_B',
        slot: 'B',
        label: '"I… don\'t understand."',
        effects: [set('cover_identity', 'confused'), add('suspicion', 5)],
        lines: ls('P0_COVER.B', [
          you('worried', "I… don't understand what happened."),
          say('WILL', 'nervous', "She's lost, Pa. I'll walk her in after I water the horses."),
          n('The riders go ahead. The boy leads two horses to the creek.'),
        ]),
        to: 'P0_HIDE',
      },
      {
        id: 'P0_COVER_X',
        slot: 'X',
        label: '"Run!"',
        effects: [
          set('cover_identity', 'fled'),
          add('suspicion', 10),
          { qteMod: 'P0_HIDE', windowMultiply: 1.5 },
        ],
        lines: ls('P0_COVER.X', [
          n('You bolt into the thick brush to hide.'),
          extra('Rider', 'Hey! Come back! We mean no harm!'),
        ]),
        to: 'P0_HIDE',
      },
      {
        id: 'P0_COVER_Y',
        slot: 'Y',
        label: '"Tell the truth."',
        effects: [
          set('cover_identity', 'truth'),
          add('suspicion', 15),
          add('timeline_risk', 25),
          // Script toast; it replaces the engine's generic "🌀 Time ripples." (GAME_STATE §4: one toast).
          toast('🌀 Time ripples. Someone will remember what you said.'),
        ],
        lines: ls('P0_COVER.Y', [
          you('determined', "I'm from the future. Almost two hundred years from now."),
          n("The riders stare. One laughs. One doesn't."),
          extra('Rider', 'Too much sun. Harmless. Leave her be.'),
          n('They ride on without searching you.'),
        ]),
        // The riders don't search you: P0_HIDE is skipped.
        to: 'P0_LAB',
      },
    ],
  },
  {
    id: 'P0_HIDE',
    chapter: ch,
    kind: 'qte',
    stage: { bg: 'p04_brush_hide', fg: 'f04_brush' },
    qteId: 'P0_HIDE',
    leadIn: ls('P0_HIDE.lead', [n('The compass flares like a lantern. More riders!')]),
    prompt: 'Hide the light! Follow the arrows.',
    onSuccess: {
      effects: [add('suspicion', -5)],
      lines: ls('P0_HIDE.ok', [n('You cup the glow in both hands. Nobody sees.')]),
      to: 'P0_LAB',
    },
    onFail: {
      effects: [expose],
      lines: ls('P0_HIDE.fail', [
        n('Blue light spills through your fingers. A rider turns and stares.'),
        extra('Rider', 'What in the world was that?'),
      ]),
      to: 'P0_LAB',
    },
  },
  {
    id: 'P0_LAB',
    chapter: ch,
    kind: 'scene',
    stage: { bg: 'p04_brush_hide', propCard: 'd02_compass_cracked' },
    lines: ls('P0_LAB', [
      vegaLab("Dr. Vega here. Not your fault. We're bringing you home."),
      lab('Its power cell cracked. Recharge it to get home.', {
        lab: {
          M: 'Are you hurt? Answer that first.',
          E: "Bright side: I've always wanted a really long-distance repair job.",
          R: 'Tell us what you see. Everything.',
        },
      }),
      lab("It's also stuck on big moments in history. It'll pull you forward."),
      you('worried', 'Forward to when?'),
      vegaLab("We don't know. Stay hidden. Remember Rule One."),
      you('determined', "Then I'll look around.", {
        v: {
          R: 'Gonzales. A cannon. I know this story.',
          M: 'A town means people I can help.',
          E: 'A town means supplies. Supplies mean repairs.',
        },
      }),
      say('WILL', 'nervous', "Ready? I'm Will. Will Carter. Gonzales isn't far.", {
        when: is('cover_identity', 'confused'),
      }),
    ]),
    next: 'C1_CARD',
  },
];
