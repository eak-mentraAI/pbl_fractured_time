// Run state and session (GAME_STATE §2a, §2b, §10). Pure.
import type { CharacterId, EndingId, MeterKey, QteId, RunMode } from '../content/schema';

export type QteMod = { windowAddMs?: number; windowMultiply?: number; stageDelta?: number };

export type RunState = {
  character_id: CharacterId;
  run_mode: RunMode;
  suspicion: number;
  timeline_risk: number;
  device_integrity: number;
  family_trust: number;
  courier_trust: number;
  supplies: number;
  recoveries_left: number;
  qte_mods: Partial<Record<QteId, QteMod>>;
  cover_identity: 'unset' | 'traveler' | 'confused' | 'fled' | 'truth';
  device_exposed: boolean;
  gonzales_choice: 'unset' | 'cannon' | 'supplies' | 'observe' | 'approach';
  bexar_choice: 'unset' | 'escort' | 'warn' | 'misdirect' | 'supplies' | 'refuse';
  shelter_available: boolean;
  courier_plan: 'unset' | 'leave_alone' | 'stay' | 'leave_together';
  courier_fate: 'unknown' | 'safe' | 'injured' | 'lost';
  checkpoint_choice: 'unset' | 'end_here' | 'keep_going';
  montage_choice: 'unset' | 'wagon' | 'wounded' | 'crossing' | 'leave';
  knowledge_claim: 'unset' | 'credible' | 'doubted' | 'exposed';
  intel: boolean;
  companion: 'none' | 'courier' | 'tomas' | 'will';
  final_choice: 'unset' | 'help' | 'leave' | 'hide' | 'give_device';
  companion_saved: boolean;
  return_window: boolean;
  extraction_result: 'unset' | 'success' | 'fail';
  ending: 'unset' | EndingId;
  historical_records: string[];
  science_notes: string[];
};

export const METER_RANGES: Record<MeterKey, [number, number]> = {
  suspicion: [0, 100],
  timeline_risk: [0, 100],
  device_integrity: [0, 100],
  family_trust: [-2, 2],
  courier_trust: [-2, 2],
  supplies: [0, 3],
  recoveries_left: [0, 1],
};

export const STATE_KEYS = [
  'character_id', 'run_mode', 'suspicion', 'timeline_risk', 'device_integrity', 'family_trust',
  'courier_trust', 'supplies', 'recoveries_left', 'qte_mods', 'cover_identity', 'device_exposed',
  'gonzales_choice', 'bexar_choice', 'shelter_available', 'courier_plan', 'courier_fate',
  'checkpoint_choice', 'montage_choice', 'knowledge_claim', 'intel', 'companion', 'final_choice',
  'companion_saved', 'return_window', 'extraction_result', 'ending', 'historical_records', 'science_notes',
] as const;
export type StateKey = (typeof STATE_KEYS)[number];

export const initialRunState = (characterId: CharacterId, runMode: RunMode, extraRecoveries: number): RunState => ({
  character_id: characterId,
  run_mode: runMode,
  suspicion: 10,
  timeline_risk: 0,
  device_integrity: 80,
  family_trust: 0,
  courier_trust: 0,
  supplies: 1,
  recoveries_left: extraRecoveries,
  qte_mods: {},
  cover_identity: 'unset',
  device_exposed: false,
  gonzales_choice: 'unset',
  bexar_choice: 'unset',
  shelter_available: false,
  courier_plan: 'unset',
  courier_fate: 'unknown',
  checkpoint_choice: 'unset',
  montage_choice: 'unset',
  knowledge_claim: 'unset',
  intel: false,
  companion: 'none',
  final_choice: 'unset',
  companion_saved: false,
  return_window: false,
  extraction_result: 'unset',
  ending: 'unset',
  historical_records: [],
  science_notes: [],
});

export type ChoiceLogEntry = { choiceId: string; optionId: string; timedOut: boolean; atMs: number };
export type QteLogEntry = {
  qteId: QteId;
  attempt: number;
  result: 'success' | 'fail';
  usedRecovery: boolean;
  usedLabBoost: boolean;
};
export type PuzzleLogEntry = {
  puzzleId: string;
  answers: string[];
  hintsShown: number;
  result: 'correct' | 'ripple' | 'wrong';
  firstTry: boolean;
  bonusApplied: boolean;
};

/** Where inside the current node the session is. */
export type Phase =
  | { p: 'enter' }
  | { p: 'leadIn' }
  | { p: 'body' } // scene lines / card / choice / prompt / content note / ending
  | { p: 'after'; lines: number } // showing the branch or option lines, then go to `pendingNext`
  | { p: 'cue' } // science cue shown, waiting to be opened
  | { p: 'puzzle' }
  | { p: 'puzzleDone'; result: 'correct' | 'ripple' | 'wrong' }
  | { p: 'qte'; attempt: number; difficulty?: number; usedRecovery: boolean; usedLabBoost: boolean }
  | { p: 'offerRecovery'; attempt: number };

export type Interaction = {
  kind: 'puzzle';
  attempt: 1 | 2;
  hintsShown: number;
  eliminated: string[];
  answers: string[];
  /** Slot of the wrong first answer, shown with its 'here's why' line. */
  feedback?: string;
  /**
   * Run state just before the answer's effects. The result's lines read it (§4: conditions read the state
   * before effects), so CHEM_BATTERY ✗ knows whether the kit had something. Older saves lack it.
   */
  stateBefore?: RunState;
};

export type ResolvedLine = {
  id: string;
  speakerKey: string; // NARRATION, YOU, LAB, VEGA, T1, cast id, or 'EXTRA'
  name: string; // display name ('' for narration)
  style: 'narration' | 'dialogue' | 'lab' | 'toast' | 'stamp' | 'dateLine';
  portrait?: string; // asset id of the expression crop
  text: string;
  /** Touch / keyboard wording; the shell picks by the player's current device (D10). */
  byDevice?: { touch?: string; keyboard?: string };
};

export type Session = {
  state: RunState;
  nodeId: string;
  phase: Phase;
  /** Lines of a chosen option or branch, already resolved, then where to go. */
  after?: { lines: ResolvedLine[]; to: string };
  interaction?: Interaction;
  skipHard: boolean;
  labBoostUsed: boolean;
  noticesShown: string[];
  pendingNotices: string[];
  logs: {
    choiceLog: ChoiceLogEntry[];
    qteLog: QteLogEntry[];
    puzzleLog: PuzzleLogEntry[];
    visitedNodes: string[];
  };
};

export const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
