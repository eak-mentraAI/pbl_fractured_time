// Content model (ARCHITECTURE §4). Pure types: no Phaser, no DOM.
// Story data is typed TypeScript; the validator (tools/validate.ts) checks it against these rules.
import type { AssetId } from './generated/assets';

export type { AssetId };
/** Background markers the Director resolves: keep the current picture, or the girl's epilogue picture. */
export type StageBg = AssetId | 'CURRENT' | 'EPILOGUE';
/** Cast markers the Director resolves: the two teammates and the San Jacinto companion. */
export type CastAsset = AssetId | 'T1' | 'T2' | 'COMPANION';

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
  | 'elements_compounds'
  | 'physical_change'
  | 'chemical_change'
  | 'sterilization'
  | 'counting_atoms'
  | 'conservation_of_mass'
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
  /** Wording for touch or keyboard players (D10); the base text is the controller wording. */
  byDevice?: { touch?: string; keyboard?: string };
  /** Shown only when the player chose "Skip the hardest part" ([if skipped] in the script). */
  skippedOnly?: boolean;
  fullOnly?: boolean;
  demoOnly?: boolean;
  /** The line only exists for these characters ([R] lines with no base text). */
  onlyFor?: CharacterId[];
  kind?: 'line' | 'toast' | 'stamp' | 'dateLine';
};

export type StageSpec = {
  bg: StageBg;
  fg?: AssetId;
  camera?: 'still' | 'pan_left' | 'pan_right' | 'push_in';
  cast?: { asset: CastAsset; at: 'left' | 'center' | 'right' }[];
  propCard?: AssetId;
  portrait?: AssetId;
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
  /** Touch / keyboard wording of the prompt (D10). */
  promptByDevice?: { touch?: string; keyboard?: string };
  /**
   * Staged QTEs: one prompt per stage, word for word from the script (① ② ③ …). The overlay shows
   * one at a time. When a run has fewer stages than prompts, the last prompt stays on the last stage.
   */
  stagePrompts?: string[];
  /**
   * Lines between tries of a QTE the engine retries by itself (S_EXTRACT): after the lab boost and
   * after Ellis's second chance. Shown instead of the generic lab notice.
   */
  retryLines?: { labBoost?: Line[]; recovery?: Line[] };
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
/** One element's row on the counting screen (D23): how many atoms on each side of the arrow. */
export type TallyRow = {
  symbol: string;
  name: string;
  left: number;
  right: number;
  /** Shown next to a wrong box on that side. */
  hintLeft: string;
  hintRight: string;
};
/** The counting screen (D23): the player fills in atoms per element on each side, then checks. */
export type Tally = {
  equation: string;
  rows: TallyRow[];
  /** Rowan's row, filled in for her (her version of crossing one answer out). */
  rowanRow: number;
  /** Shown when the counts are right. */
  solved: string;
  /** Shown after two wrong checks, with the right numbers. */
  explain: string[];
};
/** Extra science words on one notebook card (D23: these topics come in pairs). */
export type NoteTerm = { word: string; card: string };
type PuzzleCommon = {
  id: PuzzleId;
  discipline: 'chemistry' | 'physics' | 'biology';
  title: string;
  place: string;
  picture: AssetId;
  /** A short line above the question that sets the scene (D23). */
  setup?: string;
  question: string;
  hints: [string, string];
  /** One short line on the result screen: how the right answer helped (D24). */
  helped?: string;
  /** Symbols lit up on the periodic table for this puzzle (D23). */
  elements?: string[];
  note: NoteId;
  noteWord: string;
  noteCard: string;
  moreTerms?: NoteTerm[];
  known: string;
  tryAtHome?: string;
  practice?: boolean;
  correctEffects: Effect[];
  rippleExtra?: Effect[];
  wrongEffects: Effect[];
  /** First-try bonus (or Ellis's Tinkerer second try), by character specialty. */
  bonus?: Partial<Record<CharacterId, Effect[]>>;
};
export type ChoicePuzzle = PuzzleCommon & {
  style?: 'choice';
  answers: Record<AnswerSlot, PuzzleAnswer>;
  rowanEliminates: AnswerSlot;
};
export type TallyPuzzle = PuzzleCommon & { style: 'tally'; tally: Tally };
export type Puzzle = ChoicePuzzle | TallyPuzzle;
export const isTally = (p: Puzzle): p is TallyPuzzle => p.style === 'tally';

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
  selectArt: AssetId;
  epilogueArt: AssetId;
  bodyArt: AssetId;
};

// ---------- journal ----------
export type ArchiveRecord = {
  id: RecordId;
  title: string;
  fact: string[];
  dramatized?: string[];
  rowanOnly?: boolean;
};

/**
 * The secret journal page (user decision D22, 4 Dec 2026): earned with enough first-try ⭐s and a
 * good Part 2 ending. The picture is the owner's own drawing, shown as a sketch taped into the journal.
 */
export type SecretPage = {
  starsNeeded: number;
  art: AssetId;
  title: string;
  quote: string;
  fact: string;
  badge: string;
  /** Shown on the ending screen to players who didn't earn it. */
  hint: string;
  /** D24: the gold version, for a ⭐ on every question met and never caught. */
  goldBadge: string;
  goldLine: string;
  /** Shown on the ending screen to players who earned the page, but not in gold. */
  goldHint: string;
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
  secretPage: SecretPage;
  contentVersion: string;
};
