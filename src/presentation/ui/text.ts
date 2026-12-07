// Screen text, copied word for word from docs/script/00_title_select_tutorial.md and 09_journal_and_ui.md.
import type { CharacterId } from '../../content/schema';

/** The companion guide viewer (owner's request, 7 Dec 2026). */
export const GUIDE = {
  heading: 'How we made this game',
  save: '📄 Save the PDF',
  pageAlt: (n: number, of: number) => `Guide page ${n} of ${of}`,
  pageNum: (n: number, of: number) => `Page ${n} of ${of}`,
};

export const TITLE = {
  logo: 'TEXAS: FRACTURED TIME',
  tagline: 'Witness history. Stay hidden. Find your way home.',
  newJourney: 'New Journey',
  continue: 'Continue',
  continueCheckpoint: 'Continue: After the Alamo',
  fieldNotes: 'Field Notes',
  settings: 'Settings',
  timers: 'Timers',
  timersNormal: 'Normal',
  timersRelaxed: 'Relaxed (off)',
  classroom: 'Classroom mode',
  on: 'On',
  off: 'Off',
  endingsFound: (x: number) => `Endings found: ${x} / 15`,
  controller: 'Press any button to connect your controller.',
  controllerOptional: 'Playing with a controller? Press any button to connect it.', // D10, touch/keyboard
  offlineReady: '✔ Ready to play offline',
  offlineDownloading: (pct: number) => `Still downloading the story… ${pct}%`,
  offlineRetry: 'Try again', // written by the builder (D8)
  aboutLabel: 'About this game',
  guide: '📖 How we made this game', // owner's request, 7 Dec 2026
  about: 'Nimitz 7th Grade PBL by Ana Sophia Guerra, Jude Saafan, and Grace Kerr', // requested by the owner, 3 Dec 2026
};

export const MODE = {
  heading: 'New Journey',
  story: 'Story',
  storySub: 'about 14 minutes to the checkpoint, about 25 if you keep going',
  demo: 'Short demo',
  demoSub: 'about 13 minutes',
};

export const SELECT = {
  heading: 'Who steps through?',
  sub: 'Three scientists. One trip. The other two guide you from the lab.',
};

export type SelectPanel = {
  nameLine: string;
  ageJob: string;
  about: string;
  science: string;
  edge: string;
  quote: string;
};

export const PANELS: Record<CharacterId, SelectPanel> = {
  rowan: {
    nameLine: 'ROWAN · The Observer 🦌',
    ageJob: '13 · Sample analyst',
    about: 'Rowan notices what others miss. She listens first and asks good questions.',
    science: 'Analytical chemist. Before each puzzle, she rules out one wrong answer.',
    edge: 'More time to hide and sneak.',
    quote: '"Wait. Look at that again."',
  },
  morgan: {
    nameLine: 'MORGAN · The Protector 🐴',
    ageJob: '14 · Field medic and safety officer',
    about: 'Morgan heads straight for trouble if someone needs help. She makes people feel safe.',
    science: 'Medical chemist. Clean water and first aid are her thing.',
    edge: 'More time on pushing, lifting and holding on.',
    quote: '"I\'ve got you. Let\'s go."',
  },
  ellis: {
    nameLine: 'ELLIS · The Strategist 🦊',
    ageJob: '13 · Device engineer',
    about: 'Ellis always has a plan, and a backup plan.',
    science: 'Reaction chemist and inventor. Her second try at a puzzle counts like a first.',
    edge: 'One second chance when a sneak, trick or escape goes wrong.',
    quote: '"Okay. New idea."',
  },
};

export const CONFIRM = {
  prompt: 'Travel as',
  yes: "Yes, that's me",
  no: 'Go back',
};

export const SKIP_TUTORIAL = { prompt: 'Skip training?', yes: 'Skip', no: 'Play it again' };

export const EMBLEM: Record<CharacterId, string> = { rowan: '🦌', morgan: '🐴', ellis: '🦊' };
export const EMBLEM_ART: Record<CharacterId, string> = {
  rowan: 'u06_icon_deer',
  morgan: 'u07_icon_horseshoe',
  ellis: 'u08_icon_fox',
};

export const SYSTEM = {
  contentNote: 'This part of history includes war and loss. Nothing graphic is shown.',
  contentContinue: 'Continue',
  contentSkip: 'Skip the hardest part',
  timerTip: 'If time runs out, you hesitate.',
  secondChance: 'Use your second chance?',
  yes: 'Yes',
  no: 'No',
  hint: '💡 Message from the lab team',
  readAloud: '🔊 Read to me',
  paused: 'Paused',
  resume: 'Resume',
  saveQuit: 'Save and quit',
  checkpointSaved: 'Checkpoint saved. You can keep going another day.',
  overwrite: 'Start over in this slot? Your old journey will be replaced.',
  controllerLost: 'Controller disconnected. The game is paused. Press any button to reconnect.',
  updateReady: 'A new version is ready. It will load next time you start.',
  skipSeen: "Hold B to fast-forward text you've already read.",
  fact: '✔ Fact',
  dramatized: '✎ Dramatized',
  slotNames: { 1: 'Journey 1', 2: 'Journey 2', 3: 'Journey 3', san_jacinto: 'San Jacinto (autosave)', checkpoint: 'Checkpoint' },
  empty: 'Empty',
};

export const SETTINGS_LABELS = {
  heading: 'Settings',
  timers: 'Timers',
  normal: 'Normal',
  relaxed: 'Relaxed',
  classroom: 'Classroom mode',
  contentNotes: 'Content notes',
  timerLength: 'Timer length',
  holdToConfirm: 'Hold to confirm',
  autoSucceed: 'Auto-succeed action scenes',
  textSize: 'Text size',
  textSizes: ['Normal', 'Large', 'Extra large'],
  highContrast: 'High contrast',
  reducedMotion: 'Reduced motion',
  readToMe: 'Read to me',
  music: 'Music',
  sfx: 'Sound effects',
  ambience: 'Background sound',
  controls: 'Controls',
};

/** What each setting does, shown under it when its "?" is tapped. Written by the builder (D8), owner request 3 Dec 2026. */
export const SETTING_HELP = {
  timers: 'Normal gives you 12 seconds to choose. Relaxed turns the timers off, so you can take as long as you like.',
  classroom: 'For playing in class: no timers, the last escape always works, and warnings show before sad parts of history.',
  contentNotes: 'Shows a warning card before the hardest parts of history, with a choice to skip the saddest lines.',
  timerLength: 'Gives you more time on choices and action scenes. ×2 means twice as long.',
  holdToConfirm: 'Instead of tapping fast in action scenes, hold the button down to fill the bar.',
  autoSucceed: 'Action scenes always work out, so you can just enjoy the story.',
  textSize: 'Makes the words bigger.',
  highContrast: 'Puts words on a dark background so they are easier to read.',
  reducedMotion: 'Turns off moving pictures, camera moves and the typing effect.',
  readToMe: 'The game reads the words out loud. You can also tap 🔊 on any line.',
  music: 'How loud the music is.',
  sfx: 'How loud the clicks and action sounds are.',
  ambience: 'How loud the sounds of each place are, like wind or a crowd.',
  controls: 'Choose which controller button does what.',
  saves: 'Save your journey to a file, or load one from a file. Useful for moving to another device.',
};
/** Accessible name of a "?" button. Written by the builder (D8). */
export const helpLabel = (setting: string) => `What does ${setting} do?`;

export const ARCHIVE = {
  heading: (x: number) => `ARCHIVE · ${x} / 11`,
  key: '✔ Fact = what historians can show happened · ✎ Dramatized = what this game made up to tell the story',
  rowanOnly: 'Only Rowan can find this.',
};

/** The periodic table pop-up and the counting screen (D23). */
export const PERIODIC = {
  button: 'Periodic table',
  title: 'Periodic Table',
  close: 'Close',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  note: 'Each element has one symbol: one capital letter, sometimes with a small letter after it. Lit-up squares are in this puzzle.',
  known: '✖ The periodic table: 1869. The lab team sent this one from the future.',
};
export const TALLY = {
  element: 'Element',
  reactants: 'Reactants (left)',
  products: 'Products (right)',
  check: 'Check',
  filled: 'Filled in for you',
  more: (s: string, side: string) => `More ${s} atoms on the ${side}`,
  less: (s: string, side: string) => `Fewer ${s} atoms on the ${side}`,
  keys: 'Left and right pick a box. Up and down change the number.',
};

export const NOTEBOOK = {
  heading: (x: number) => `SCIENCE NOTEBOOK · ${x} / 7`,
  sub: 'Field Rule #1: Only use science people already knew in 1836.',
  locked: 'Not found yet. Look for a glowing icon.',
  tryAtHome: 'Try it with an adult',
};

export const TRUST_WORDS = ['Distrusts you', 'Wary', 'Neutral', 'Friendly', 'Trusts you'];

export const PEOPLE = {
  trevino: {
    name: 'Josefa & Tomás Treviño',
    about:
      'A Tejana mother and her eleven-year-old son. Her husband rides with Seguín\'s company. Her brother serves in the Mexican army.',
    quotes: [
      '"She shut the door. I don\'t blame her."',
      '"She\'s polite. That\'s all."',
      '"We\'ve met. Nothing more yet."',
      '"She says I have a door in Texas."',
      '"Tomás calls me family. Josefa doesn\'t correct him."',
    ],
    shelter: '🏠 The Treviños will shelter you.',
  },
  jonah: {
    name: 'Jonah Pryor',
    about: 'A sixteen-year-old messenger. He carries other people\'s words home.',
    quotes: [
      '"He\'s heard the stories about me. He keeps his distance."',
      '"He watches me when he thinks I\'m not looking."',
      '"A boy with a bag of letters."',
      '"He says I\'m strange luck, but good luck."',
      '"He read me his letter home. I remember every word."',
    ],
    safe: 'Rode out of the Alamo with the last letter.',
    injured: 'Hurt getting out of the Alamo with you. Still riding.',
  },
  memorial: {
    heading: '🕯 In Memory',
    line: 'Jonah stayed. He was 16. We remember him.',
    letter: 'His letter home ended: "Save me some peach pie."',
    note: 'Jonah is made up. The real defenders were people with families, fears and hopes.',
  },
  others: [
    { key: 'WILL', name: 'Will Carter', line: 'Seventeen. A sentry in a coat two sizes too big. Trying very hard.' },
    { key: 'ORTIZ', name: 'Teniente Ortiz', line: 'A Mexican army lieutenant who hoped to go home without a war.' },
    { key: 'LUCY', name: 'Lucy and Isaac', line: 'A mother and son walking west toward freedom, on a plan of their own.' },
    { key: 'REED', name: 'Captain Reed', line: 'A Texian officer who notices everything and trusts nothing.' },
    { key: 'VEGA', name: 'Dr. Vega', line: 'The lab director. She is bringing you home.' },
  ],
};

export const HISTORY_GLOSSARY: { term: string; meaning: string }[] = [
  { term: 'Texian', meaning: 'an English-speaking settler in Mexican Texas.' },
  { term: 'Tejano / Tejana', meaning: 'a Mexican Texan man / woman.' },
  { term: 'Teniente', meaning: 'Spanish for lieutenant, an army officer.' },
  { term: 'Béxar', meaning: 'the town we now call San Antonio.' },
  { term: 'Washington-on-the-Brazos', meaning: 'the town where Texas declared independence.' },
  { term: 'Siege', meaning: 'when an army surrounds a place so no one can leave safely.' },
  { term: 'Courier', meaning: 'a rider who carries messages.' },
  { term: 'Dispatch', meaning: 'an official message.' },
  { term: 'Ford', meaning: 'a shallow place where people can walk across a river.' },
  { term: 'Adobe', meaning: 'sun-dried mud brick.' },
];

export const COMPASS = {
  heading: 'CHRONO-COMPASS · Field Status',
  eyes: { label: '👁 Eyes on You', help: 'How much people wonder about you.' },
  ripples: { label: '🌀 Time Ripples', help: 'How much the future has leaked into the past. It never goes down.' },
  power: { label: '🔋 Device Power', help: 'Low power makes the trip home harder.' },
  kit: { label: '🎒 Field Kit', help: 'Salt, vinegar, charcoal, copper wire, clean cloth.' },
};

export const eyesWord = (v: number) => (v >= 70 ? 'Suspected' : v >= 40 ? 'Watched' : 'Unnoticed');
export const ripplesWord = (v: number) => (v >= 50 ? 'Breaking' : v >= 40 ? 'Rippling' : 'Calm');
export const trustWord = (v: number) => TRUST_WORDS[Math.max(0, Math.min(4, v + 2))]!;

/** D22: the secret journal page. */
/** D24: the ⭐ counter on the result and compass screens. */
export const STARS = {
  soFar: (n: number) => `${n} so far`,
  label: '⭐ Science Stars',
  help: 'Right on the first try earns a ⭐. Get them all, and stay hidden, for a secret ending.',
};

export const SECRET = {
  found: 'Secret page found!',
  foundGold: 'Gold secret page found!',
  sketchedBy: (name: string) => `Sketched by ${name}, the night nobody was running.`,
  fact: 'History fact',
  badge: 'Badge earned',
  stars: (n: number) => `${n} ⭐ first-try science answers`,
  next: 'Continue',
  journal: 'Secret page',
};

export const RECAP = {
  heading: 'YOUR JOURNEY',
  why: 'Why this ending?',
  keyChoices: 'Key choices',
  ripples: 'Time Ripples',
  science: 'You helped with science people already knew in 1836:',
  counts: (records: number, notes: number, endings: number) =>
    `Archive ${records} / 11 · Science Notebook ${notes} / 7 · Endings found ${endings} / 15`,
  closing: "History can't be changed. But you can choose how you witness it.",
  home: 'Back to the home screen',
  replay: 'Replay from San Jacinto',
};
