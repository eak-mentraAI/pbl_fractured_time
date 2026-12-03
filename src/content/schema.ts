// Content model (ARCHITECTURE §4). Pure types: no Phaser, no DOM.
// Story data is typed TypeScript; the validator (tools/validate.ts) checks it against these rules.

export type CharacterId = 'rowan' | 'morgan' | 'ellis';
export const CHARACTERS: readonly CharacterId[] = ['rowan', 'morgan', 'ellis'];
export type RunMode = 'full' | 'demo';
export type Slot = 'A' | 'B' | 'X' | 'Y';
export type AnswerSlot = 'A' | 'B' | 'X';

export type CastId = 'JONAH' | 'JOSEFA' | 'TOMAS' | 'WILL' | 'REED' | 'ORTIZ' | 'LUCY' | 'ISAAC';
export type Speaker =
  | 'NARRATION'
  | 'YOU'
  | 'LAB'
  | 'VEGA'
  | 'VEGA_LAB' // Dr. Vega on the compass (VEGA ✉)
  | 'T1'
  | 'T2'
  | 'COMPANION'
  | CastId
  | { extra: string };

export type EndingId = 'observer' | 'protector' | 'stranded' | 'stuck' | 'home_early';
export type QteId =
  | 'P0_HIDE'
  | 'C1_CANNON'
  | 'C1_SNEAK'
  | 'C2_STREETS'
  | 'C2_TRICK'
  | 'C3_ESCAPE'
  | 'C4_WAGON'
  | 'C4_CROSSING'
  | 'S_TRICK'
  | 'S_RECON'
  | 'S_HELP'
  | 'S_EXTRACT'
  | 'TUT_PRACTICE';
export type PuzzleId =
  | 'CHEM_INDICATOR'
  | 'CHEM_POWDER'
  | 'CHEM_INK'
  | 'CHEM_WOUNDS'
  | 'CHEM_WATER'
  | 'CHEM_BATTERY'
  | 'PHYS_SOUND';
export type RecordId =
  | 'gonzales'
  | 'gonzales_mexican_view'
  | 'bexar'
  | 'alamo'
  | 'declaration'
  | 'slavery_in_texas'
  | 'goliad'
  | 'goliad_testimony'
  | 'runaway_scrape'
  | 'native_nations'
  | 'san_jacinto';
export type NoteId =
  | 'acids_bases'
  | 'fire_triangle'
  | 'chemical_change'
  | 'sterilization'
  | 'filtration'
  | 'electrochemistry'
  | 'speed_of_sound';

export type MeterKey =
  | 'suspicion'
  | 'timeline_risk'
  | 'device_integrity'
  | 'family_trust'
  | 'courier_trust'
  | 'supplies'
  | 'recoveries_left';

// ---------- conditions ----------
export type Op = 'eq' | 'ne' | 'gte' | 'lte' | 'gt' | 'lt' | 'in';
export type Condition =
  | { var: string; op: Op; value: unknown }
  | { has: 'record' | 'note'; id: string }
  | { character: CharacterId }
  | { mode: RunMode }
  | { chose: string } // an option id appears in choiceLog
  | { qte: QteId; result: 'success' | 'fail' } // final logged result of that QTE
  | { puzzle: PuzzleId; result: 'correct' | 'ripple' | 'wrong'; firstTry?: boolean }
  | { all: Condition[] }
  | { any: Condition[] }
  | { not: Condition };

// ---------- effects ----------
export type Effect =
  | { add: MeterKey; by: number }
  | { set: string; to: unknown }
  | { unlock: 'record' | 'note'; id: string }
  | { macro: 'exposeDevice' }
  | { qteMod: QteId; windowAddMs?: number; windowMultiply?: number; stageDelta?: number }
  | { when: Condition; then: Effect[]; else?: Effect[] }
  | { toast: string };

// ---------- lines ----------
export type Line = {
  id: string;
  speaker: Speaker;
  face?: string;
  text: string;
  byCharacter?: Partial<Record<CharacterId, string>>;
  byLab?: Partial<Record<CharacterId, string>>;
  when?: Condition;
  hard?: boolean;
  fullOnly?: boolean;
  demoOnly?: boolean;
  /** The line only exists for these characters ([R] lines with no base text). */
  onlyFor?: CharacterId[];
  kind?: 'line' | 'toast' | 'stamp' | 'dateLine';
};

export type StageSpec = {
  bg: string;
  fg?: string;
  camera?: 'still' | 'pan_left' | 'pan_right' | 'push_in';
  cast?: { asset: string; at: 'left' | 'center' | 'right' }[];
  propCard?: string;
  portrait?: string;
  fx?: ('smoke' | 'vortex' | 'echo_tint' | 'lantern' | 'spin')[];
  transition?: 'ink' | 'page' | 'skip_flash' | 'cut';
};

export type Next = string | { when?: Condition; to: string }[];
export type Branch = { effects?: Effect[]; lines?: Line[]; to: Next };

export type ChoiceOption = {
  id: string;
  slot: Slot;
  label: string;
  showWhen?: Condition;
  hidden?: boolean;
  hint?: string;
  emblem?: CharacterId;
  effects: Effect[];
  lines?: Line[];
  to: Next;
};

type Base = { id: string; chapter: string };
export type SceneNode = Base & {
  kind: 'scene';
  stage: StageSpec;
  lines: Line[];
  onEnter?: Effect[];
  next: Next;
  save?: boolean;
};
export type CardNode = Base & {
  kind: 'card';
  stage: StageSpec;
  title: string;
  subtitle?: string;
  dateLine?: string;
  body?: Line[];
  onEnter?: Effect[];
  next: Next;
};
export type ContentNoteNode = Base & { kind: 'contentNote'; stage: StageSpec; next: Next };
export type ChoiceNode = Base & {
  kind: 'choice';
  stage: StageSpec;
  prompt: string;
  /** null = never timed (e.g. CHECKPOINT). */
  timerMs: number | null;
  timeoutOptionId: string;
  options: ChoiceOption[];
  leadIn?: Line[];
};
export type PromptNode = Base & {
  kind: 'prompt';
  stage: StageSpec;
  when?: Condition;
  prompt: string;
  yesLabel: string;
  noLabel: string;
  yes: Branch;
  no: Branch;
  skipTo: Next; // when `when` is false
};
export type QteNode = Base & {
  kind: 'qte';
  stage: StageSpec;
  qteId: QteId;
  prompt: string;
  leadIn?: Line[];
  onSuccess: Branch;
  onFail: Branch;
};
export type ScienceNode = Base & {
  kind: 'science';
  stage: StageSpec;
  puzzleId: PuzzleId;
  leadIn?: Line[];
  onCorrect: Branch;
  onRipple?: Branch;
  onWrong: Branch;
};
export type ResolveId =
  | 'shelter'
  | 'courier_fate'
  | 'companion'
  | 'return_window'
  | 'demo_snapshot'
  | 'checkpoint'
  | 'c5_ripple_check'
  | 'ending';
export type ResolveNode = Base & { kind: 'resolve'; compute: ResolveId; next: Next };
export type EndingNode = Base & { kind: 'ending'; stage: StageSpec; lines: Line[] };
export type StoryNode =
  | SceneNode
  | CardNode
  | ContentNoteNode
  | ChoiceNode
  | PromptNode
  | QteNode
  | ScienceNode
  | ResolveNode
  | EndingNode;

// ---------- science ----------
export type PuzzleAnswer = {
  text: string;
  verdict: 'correct' | 'wrong' | 'ripple';
  why?: string;
  warn?: string;
  icon?: string;
};
export type Puzzle = {
  id: PuzzleId;
  discipline: 'chemistry' | 'physics' | 'biology';
  title: string;
  place: string;
  picture: string;
  question: string;
  answers: Record<AnswerSlot, PuzzleAnswer>;
  hints: [string, string];
  note: NoteId;
  noteWord: string;
  noteCard: string;
  known: string;
  tryAtHome?: string;
  rowanEliminates: AnswerSlot;
  practice?: boolean;
  correctEffects: Effect[];
  rippleExtra?: Effect[];
  wrongEffects: Effect[];
  /** First-try bonus (or Ellis's Tinkerer second try), by character specialty. */
  bonus?: Partial<Record<CharacterId, Effect[]>>;
};

// ---------- QTE ----------
export type QtePattern = 'sequence' | 'rhythm' | 'stealth' | 'timed_press' | 'staged';
export type QteCategory = 'stealth' | 'physical' | 'trick' | 'escape' | 'practice';
export type QteSpec = {
  id: QteId;
  pattern: QtePattern;
  category: QteCategory;
  prompt: string;
  totalMs?: number;
  perInputMs?: number;
  inputs?: number;
  presses?: number;
  stages?: number;
  pressTargetMs?: number;
};

// ---------- characters ----------
export type CharacterDef = {
  id: CharacterId;
  name: string;
  emblem: 'deer' | 'horseshoe' | 'fox';
  extraRecoveries: number;
  qteMultiplier: Partial<Record<QteCategory, number>>;
  teammates: [CharacterId, CharacterId];
  portraitPrefix: string;
  selectArt: string;
  epilogueArt: string;
  bodyArt: string;
};

// ---------- journal ----------
export type ArchiveRecord = {
  id: RecordId;
  title: string;
  fact: string[];
  dramatized?: string[];
  rowanOnly?: boolean;
};

export type ContentPack = {
  nodes: Record<string, StoryNode>;
  order: string[]; // authoring order (for graph and export)
  startNode: { full: string; fullSkipTutorial: string; demo: string };
  titleNode: string;
  puzzles: Record<PuzzleId, Puzzle>;
  qtes: Record<QteId, QteSpec>;
  characters: Record<CharacterId, CharacterDef>;
  records: Record<RecordId, ArchiveRecord>;
  contentVersion: string;
};
