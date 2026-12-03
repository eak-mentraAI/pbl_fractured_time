// docs/script/08_endings.md — checkpoint (end of Part 1) and the five endings. Rules: GAME_STATE §5 Checkpoint, §7.
import { n, you, vegaLab, lab, vega, t1, t2, ls, is, gte, lt, demo, set, oneOf, all } from '../dsl';
import type { Condition, Line, Next, StageSpec, StoryNode } from '../schema';

const ch = 'endings';
const onlyR = { only: ['R' as const] };
const onlyM = { only: ['M' as const] };
const onlyE = { only: ['E' as const] };
const hasTestimony: Condition = { has: 'record', id: 'goliad_testimony' };
const trickOk: Condition = { qte: 'S_TRICK', result: 'success' };
const lab1: StageSpec = { bg: 'p01_research_site', cast: [{ asset: 'T1', at: 'left' as const }, { asset: 'T2', at: 'right' as const }] };
const epilogueStage: StageSpec = { bg: 'EPILOGUE', transition: 'page' as const };

function endingCard(id: string, bg: StageSpec['bg'], title: string, subtitle: string, next: string, fx?: ('spin' | 'vortex')[]): StoryNode {
  return { kind: 'card', id, chapter: ch, stage: { bg, fx, transition: 'skip_flash' }, title, subtitle, next };
}
function scene(id: string, stage: StageSpec, lines: Line[], next: Next): StoryNode {
  return { kind: 'scene', id, chapter: ch, stage, lines, next };
}
const end = (id: string): StoryNode => ({ kind: 'ending', id, chapter: ch, stage: { bg: 'u01_paper' }, lines: [] });

export const nodes: StoryNode[] = [
  // ---------------------------------------------------------------- checkpoint
  {
    kind: 'resolve',
    id: 'CHECKPOINT_RESOLVE',
    chapter: ch,
    compute: 'checkpoint',
    next: [
      { when: is('ending', 'stuck'), to: 'STUCK' },
      { when: demo, to: 'BRIDGE_1' },
      { to: 'CHECKPOINT' },
    ],
  },
  {
    kind: 'choice',
    id: 'CHECKPOINT',
    chapter: ch,
    stage: { bg: 'a04_alamo_dawn' },
    leadIn: ls('CHECKPOINT.lead', [
      vegaLab('Can you hear me? For the first time since the accident, your compass is steady.'),
      // D2 (user decision 3 Dec 2026): when time is too shaky, Dr. Vega doesn't offer staying.
      vegaLab('We can bring you home right now. Or you can stay, and see how this ends.', { when: lt('timeline_risk', 40) }),
      vegaLab('We can bring you home right now.', { when: gte('timeline_risk', 40) }),
      lab("Your call. We're with you either way.", { when: lt('timeline_risk', 40) }),
      vegaLab('Time is too shaky. We have to bring you home now.', { when: gte('timeline_risk', 40) }),
    ]),
    prompt: 'Dr. Vega can bring you home now. Or you can stay and see how it ends.',
    timerMs: null,
    timeoutOptionId: 'CHECKPOINT_A',
    options: [
      {
        id: 'CHECKPOINT_A',
        slot: 'A',
        label: 'End here: go home',
        effects: [set('checkpoint_choice', 'end_here'), set('ending', 'home_early')],
        lines: ls('CHECKPOINT.A', [you('neutral', 'Bring me home.')]),
        to: 'HOME_EARLY',
      },
      {
        id: 'CHECKPOINT_B',
        slot: 'B',
        label: 'Keep going: Spring 1836',
        showWhen: lt('timeline_risk', 40),
        effects: [set('checkpoint_choice', 'keep_going')],
        lines: ls('CHECKPOINT.B', [
          you('determined', 'I want to see the rest. Someone should.', {
            v: { M: "People out there still need help. I'm staying.", E: 'Leave before the ending? No way.' },
          }),
          vegaLab("Then we'll watch over you. Keep your choices small and careful."),
        ]),
        to: 'M1_DECLARATION',
      },
    ],
  },

  // ---------------------------------------------------------------- Home Early
  endingCard('HOME_EARLY', 'x01_end_observer', 'HOME BEFORE THE END', "You made it home. Texas's story kept going.", 'HOME_EARLY_SCENE', ['vortex']),
  scene(
    'HOME_EARLY_SCENE',
    { ...lab1, transition: 'skip_flash' },
    ls('HOME_EARLY_SCENE', [
      n('Blue light. A pull like a wave. Then cold stone, and the hum of the lab.'),
      t1('happy', "She's back! She's really back!"),
      // D3: the praise is only for a player who chose to come home.
      vega('Welcome home. That was brave, and it was smart. Somebody call her family.', { when: lt('timeline_risk', 40) }),
      vega('Welcome home. Somebody call her family.', { when: gte('timeline_risk', 40) }),
      you('worried', 'I saw the Alamo from a hill. It was so quiet.'),
      t2('neutral', 'What happened next?'),
      vega("Let's find out together."),
    ]),
    'HISTORY_NOTE',
  ),
  scene(
    'HOME_EARLY_EPILOGUE',
    epilogueStage,
    ls('HOME_EARLY_EPILOGUE', [
      n('Rowan fills a notebook, from Gonzales to the Alamo.', onlyR),
      n('On the last page she draws Jonah riding away with his letter.', { ...onlyR, when: is('courier_fate', 'safe') }),
      n("On the last page she writes Jonah's name, and his age. Sixteen.", { ...onlyR, when: is('courier_fate', 'lost') }),
      n("She leaves the rest of the pages blank. There's more to see, another day.", onlyR),
      n('Morgan keeps thinking about the people she met.', onlyM),
      n("Six dark streets in Béxar, and a boy's hand in his mother's. She hopes they're safe.", { ...onlyM, when: is('bexar_choice', 'escort') }),
      n('She hopes someone is looking after Jonah.', { ...onlyM, when: is('courier_fate', 'injured') }),
      n('"Next time," she says, "I\'m staying till the end."', onlyM),
      n('Ellis opens the Chrono-Compass on the lab bench. "It held," she says. "Mostly."', onlyE),
      n("She remembers a whole patrol running toward a river. It worked. She still wishes she hadn't needed to.", { ...onlyE, when: is('bexar_choice', 'misdirect') }),
      n('"Part 2," she says, "is a puzzle for another day."', onlyE),
    ]),
    'END_HOME_EARLY',
  ),
  end('END_HOME_EARLY'),

  // ---------------------------------------------------------------- Stuck
  endingCard('STUCK', 'CURRENT', 'CAUGHT IN THE RIPPLES', 'You changed too much. Time snagged.', 'STUCK_SCENE', ['spin']),
  scene(
    'STUCK_SCENE',
    { bg: 'CURRENT', fx: ['spin'] },
    ls('STUCK_SCENE', [
      n('The compass needle spins backwards. A bird crosses the sky. Then the same bird crosses again. And again.'),
      n('Time has snagged around you, like a sleeve on a nail.'),
      lab("We can see you, but we can't pull you out yet. Time is trying to fix what changed."),
      vegaLab('Stay where you are. Watch, and remember. We are not giving up.'),
      you('worried', 'I only wanted to help. Maybe I helped too much.', {
        v: { M: "I told them things that weren't mine to tell.", E: 'Okay. New rule: less talking, more thinking.' },
      }),
    ]),
    [
      { when: is('return_window', true), to: 'STUCK_TEAM' },
      { to: 'HISTORY_NOTE' },
    ],
  ),
  scene(
    'STUCK_TEAM',
    { ...lab1, transition: 'page' },
    ls('STUCK_TEAM', [
      n('Night at the lab. A wall covered in notes.'),
      t1('determined', 'Every ripple is on this wall. We just have to untangle them.'),
      t2('determined', "She'd never give up on us. We're not giving up on her."),
      n('Dr. Vega and your team are still working to bring you home.'),
    ]),
    'STUCK_EPILOGUE',
  ),
  scene(
    'STUCK_EPILOGUE',
    epilogueStage,
    ls('STUCK_EPILOGUE', [
      n('Caught in the loop, Rowan does what she does best. She watches, and writes it all down.', onlyR),
      n('A careful list is where every repair begins.', onlyR),
      n("Morgan tried to help by telling the future. Some things weren't hers to tell.", onlyM),
      n("[companion] is safe. Whatever else changed, that part she'd keep.", { ...onlyM, when: is('companion_saved', true) }),
      n('"Next time," she says, "I\'ll help with my hands. Not with what I know."', onlyM),
      n('Ellis counts every loop. Each one is a little shorter. "It\'s unwinding," she says.', onlyE),
      n('The compass blazing in the grove. That was probably the last straw.', { ...onlyE, when: is('final_choice', 'hide') }),
    ]),
    'END_STUCK',
  ),
  end('END_STUCK'),

  // ---------------------------------------------------------------- Observer
  endingCard('OBSERVER', 'x01_end_observer', 'THE WITNESS', 'You saw it all. You changed almost nothing.', 'OBSERVER_SCENE', ['vortex']),
  scene(
    'OBSERVER_SCENE',
    lab1,
    ls('OBSERVER_SCENE', [
      n('Cold stone under your hands. Field lights. The hum of the lab.'),
      t1('happy', "She's back! SHE'S BACK!"),
      vega('Got her. Somebody call her family. Seven months of history in half an hour.'),
      t2('happy', 'Did you bring us a souvenir?'),
      you('happy', 'Rule One. Only memories.'),
      t2('neutral', 'And [companion]?'),
      you('worried', "Other people pulled them out. I ran for the window. I'll always know that.", { when: is('final_choice', 'leave') }),
      you('worried', "I tried. I couldn't do it. Other people pulled them out.", { when: is('final_choice', 'help') }),
    ]),
    'OBSERVER_EPILOGUE',
  ),
  scene(
    'OBSERVER_EPILOGUE',
    epilogueStage,
    ls('OBSERVER_EPILOGUE', [
      n('Rowan fills three notebooks before she sleeps. Faces. Hands. Who spoke, and who stayed silent.', onlyR),
      n("On page one she writes a survivor's words from Goliad: *Tell someone that boy let me live.* Now someone knows.", { ...onlyR, when: hasTestimony }),
      n("She keeps thinking about the quiet at Goliad. Was there a story she didn't stop to hear?", { ...onlyR, when: { not: hasTestimony } }),
      n("She draws Jonah's shaking hand on the bag strap, so she never forgets him.", { ...onlyR, when: gte('courier_trust', 1) }),
      n("Morgan sits a long while with her hands open in her lap. They're used to carrying someone.", onlyM),
      n('She thinks of the river road, and the people who got a little farther because she stopped.', { ...onlyM, when: oneOf('montage_choice', ['wagon', 'wounded']) }),
      n("She thinks of six dark streets in Béxar, and a boy's hand in his mother's.", { ...onlyM, when: is('bexar_choice', 'escort') }),
      n('At the end she chose the window. She thinks she might forgive herself.', { ...onlyM, when: is('final_choice', 'leave') }),
      n("At the end she went back, and wasn't strong enough. Someone else was. That still counts.", { ...onlyM, when: is('final_choice', 'help') }),
      n('Ellis takes the Chrono-Compass apart on the lab bench before anyone can stop her.', onlyE),
      n("She remembers a whole patrol running toward a river. It worked. She still wishes she hadn't needed to.", { ...onlyE, when: is('bexar_choice', 'misdirect') }),
      n('Will Carter guarded her all the way to the scouts. She hopes he tells that story.', { ...onlyE, when: trickOk }),
      n('She got through a whole war without a scratch. Her feelings were harder.', { ...onlyE, when: is('final_choice', 'leave') }),
      n("She had no plan for that cart. She tried anyway. That part she'd keep.", { ...onlyE, when: is('final_choice', 'help') }),
    ]),
    'END_OBSERVER',
  ),
  end('END_OBSERVER'),

  // ---------------------------------------------------------------- Protector
  endingCard('PROTECTOR', 'x02_end_protector', 'THE ONE WHO STAYED A MOMENT', "You came home. Somebody is safe because you didn't hurry.", 'PROTECTOR_SCENE', ['vortex']),
  scene(
    'PROTECTOR_SCENE',
    lab1,
    ls('PROTECTOR_SCENE', [
      n("For a second, someone is still holding your hand. Then it's [T1]'s."),
      t2('worried', 'The window was down to four seconds! What were you *doing*?'),
      you('happy', 'Helping a friend.'),
      vega('History is still in one piece. Well done.'),
      n('Later, [T2] brings you an old county record without a word.'),
      n('Jonah Pryor, mail rider. Carried the post for fifty years. Never lost a letter.', { when: is('companion', 'courier') }),
      n('Tomás Treviño, schoolteacher. He told his students about "the girl who always knew where to go."', { when: is('companion', 'tomas') }),
      n('William Carter, farmer. Said he owed his life to a stranger, and named a daughter for her.', { when: is('companion', 'will') }),
    ]),
    'PROTECTOR_EPILOGUE',
  ),
  scene(
    'PROTECTOR_EPILOGUE',
    epilogueStage,
    ls('PROTECTOR_EPILOGUE', [
      n('Rowan was sent to observe. For once, she stepped out from the edge of the crowd.', onlyR),
      n("She carried home a survivor's words from Goliad, and one safe friend.", { ...onlyR, when: hasTestimony }),
      n('"A good witness," she writes, "knows when to stop only watching."', onlyR),
      n("Morgan has a bruise on her shoulder. She's a little proud of it.", { ...onlyM, when: is('final_choice', 'help') }),
      n('Jonah carried letters for everyone else. Somebody needed to carry him, just once.', { ...onlyM, when: is('companion', 'courier') }),
      n('She promised Josefa nothing out loud. She kept the promise anyway.', { ...onlyM, when: is('companion', 'tomas') }),
      n("Will kept saying he'd think of something. In the end, she was the something.", { ...onlyM, when: is('companion', 'will') }),
      n('Wherever people were stuck, Morgan got them moving.', { ...onlyM, when: oneOf('montage_choice', ['wagon', 'wounded']) }),
      n('Ellis had the whole escape planned to the second. Then she threw the plan away for a person.', { ...onlyE, when: is('final_choice', 'help') }),
      n("Ellis found a third way: save them *and* go home. It cost power, and somebody saw. She'd still do it.", { ...onlyE, when: is('final_choice', 'hide') }),
      n("She out-thought a patrol and a captain. She couldn't out-think leaving a friend.", {
        ...onlyE,
        when: { any: [trickOk, is('bexar_choice', 'misdirect')] },
      }),
      n('"Backup plans," she says, "are for things. Not people."', onlyE),
    ]),
    'END_PROTECTOR',
  ),
  end('END_PROTECTOR'),

  // ---------------------------------------------------------------- Stranded
  endingCard('STRANDED', 'x03_end_stranded', 'THE WINDOW WILL OPEN AGAIN', "The window closed. The rescue didn't stop.", 'STRANDED_SCENE'),
  scene(
    'STRANDED_SCENE',
    { bg: 'x03_end_stranded' },
    ls('STRANDED_SCENE', [
      n('The window flickers shut. But the compass still blinks.'),
      n("You chose to help instead of escape. You'd choose it again.", { when: is('final_choice', 'give_device') }),
      n('The Treviños keep their word. You have a door in Texas. Tomás shows you the good hiding places.', { when: gte('family_trust', 1) }),
      n("[companion]'s family takes you in without one question.", { when: all(lt('family_trust', 1), is('companion_saved', true)) }),
      n('A kind family gives you a corner by their fire, and a share of the work.', {
        when: all(lt('family_trust', 1), is('companion_saved', false)),
      }),
      n('Every evening you check the compass. Every evening, the small light blinks back.'),
    ]),
    'STRANDED_TEAM',
  ),
  scene(
    'STRANDED_TEAM',
    { ...lab1, transition: 'page' },
    ls('STRANDED_TEAM', [
      n('Night at the lab. A wall covered in notes.'),
      t1('determined', "Signal found. It's faint, but it's her."),
      vegaLab("This is Dr. Vega. We see your light. Your family knows we're coming for you. Hold on."),
      t2('determined', "We don't stop. She wouldn't stop for us."),
      n('Dr. Vega and your team are locking on. To be continued…'),
    ]),
    'STRANDED_EPILOGUE',
  ),
  scene(
    'STRANDED_EPILOGUE',
    epilogueStage,
    ls('STRANDED_EPILOGUE', [
      n('While she waits, Rowan keeps a journal nobody in 1836 can quite explain. It is very detailed.', onlyR),
      n("The Goliad survivor's words are in it, safe, ready to bring home.", { ...onlyR, when: hasTestimony }),
      n('While she waits, Morgan shows people how to clean water and wrap a cut. Simple things. 1836 things.', onlyM),
      n("[companion] tells everyone who'll listen how she earned their trust.", { ...onlyM, when: is('companion_saved', true) }),
      n('While she waits, Ellis stacks copper and iron and salty cloth. A bigger battery means a brighter signal.', onlyE),
      n('She gave up her ride home in one second flat. She has not once called it a mistake.', {
        ...onlyE,
        when: is('final_choice', 'give_device'),
      }),
      n('"Stranded," she says, "is just a puzzle with a long timer."', onlyE),
    ]),
    'END_STRANDED',
  ),
  end('END_STRANDED'),
];

