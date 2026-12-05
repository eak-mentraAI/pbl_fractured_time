# Architecture

**Texas: Fractured Time** · v1.1 · 1 Dec 2026 · matches GAME_STATE.md design lock v2

How the code is organised. Behaviour is in [TECH_SPEC.md](TECH_SPEC.md). Build order is in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

## 1. The one idea

**The story is data, the rules are a pure function, and everything you can see or touch is a replaceable shell around them.**

```mermaid
flowchart LR
  subgraph Pure["Pure TypeScript · no Phaser, no DOM, no clock"]
    Content["content/<br/>nodes, lines, choices,<br/>QTE specs, puzzles"]
    Core["core/<br/>step(state, event)<br/>→ state + request"]
    Content --> Core
  end
  subgraph Shell["Browser shell"]
    Director["app/Director<br/>the only loop"]
    Stage["presentation/stage<br/>Phaser"]
    UI["presentation/ui<br/>Preact overlay"]
    Qte["systems/qte"]
    Input["systems/input"]
    Audio["systems/audio"]
    Storage["storage/"]
    Offline["offline/"]
  end
  Core -- "Request: show lines, ask choice,<br/>run QTE, run puzzle, show card" --> Director
  Director -- "Event: advanced, chose, QTE result,<br/>puzzle result" --> Core
  Director --> Stage & UI & Qte & Audio & Storage
  Input --> Director
```

Because the core is pure, the same code that runs the game also runs the validator, the reachability walk and the graph generator, with no browser.

## 2. Folder layout

```
src/
  content/            story data (pure)
    schema.ts         zod schemas + inferred types for everything below
    dsl.ts            small helpers so chapters read like the script: say(), narrate(), lab(), when()
    characters.ts     CharacterCatalog: advantages, specialties, emblem, portraits
    chapters/         00_tutorial.ts 01_fracture.ts … 07_san_jacinto.ts 08_endings.ts
    science.ts        the 7 puzzles (text copied exactly from GAME_STATE.md §5c)
    qte.ts            QTE specs and starting numbers (TECH_SPEC §8)
    journal.ts        archive records, people page, glossary, toasts, system text
    index.ts          assembles and freezes the ContentPack; exports contentVersion
    generated/assets.ts   written by `npm run assets`
  core/               rules engine (pure)
    state.ts          RunState, Profile, initialRunState
    conditions.ts     evaluate(Condition, state)
    effects.ts        apply(Effect[], state) → state + StateChange[]; clamp; macros
    engine.ts         start(), step(): the interpreter
    science.ts        puzzle try/hint/recovery logic
    qteRules.ts       resolve a QteSpec against state: modifiers, difficulty, recovery eligibility
    endings.ts        resolveEnding(), selectEpilogue(), buildRecap()
    toasts.ts         StateChange[] → toast list (GAME_STATE §4 rule: relationships, ripples, band crossings; summed per scene)
    matrix.ts         read/write matrix from content (GAME_STATE §6, check 11)
    walker.ts         breadth-first walk of all legal inputs (used by validate and tests)
  systems/
    input/            gamepad polling, keyboard, touch → semantic actions; mapping; glyph set
    qte/              pattern runners (sequence, rhythm, stealth, timedPress, staged) on an injected clock
    audio/            event → sound, volume categories, unlock
    speech/           read-to-me wrapper
  presentation/
    stage/            Phaser: BootScene, StageScene (backgrounds, layers, cast, effects, transitions), QteLayer
    ui/               Preact: DialogueBox, ChoiceCards, SciencePuzzle, Toasts, CompassScreen, FieldNotes,
                      Title, CharacterSelect, Pause, Settings, Recap, RotateDevice, DebugOverlay
    theme/            CSS variables, fonts, paper-card styles
  storage/            IndexedDB slots, profile, atomic write + backup, migrations, export/import
  offline/            service worker, precache verification, update flow
  app/
    Director.ts       owns the game loop: asks core for the next request, drives presentation, saves
    main.ts           boot: storage → input → stage → ui → Director
tools/
  build_assets.mjs    art/ → public/assets + generated/assets.ts
  cut_bodies.py       body cut-outs (reviewed by a person)
  validate.ts         narrative validation (GAME_STATE §11 + TECH_SPEC §15)
  graph.ts            story.dot / story.svg from content
  export_script.ts    content → docs/generated/script.md for reviewers
tests/
  unit/  narrative/  e2e/
```

## 3. Dependency rules (enforced by lint and a test)

| Layer | May import |
|---|---|
| `content` | `content` only |
| `core` | `content`, `core` |
| `systems/*` | `core` types, itself |
| `presentation/*` | `core` types, `content` types, `systems/*` |
| `storage`, `offline` | `core` types |
| `app` | everything |

`content` and `core` must not import Phaser, Preact, or reference `window`, `document`, `performance`, `Date`, `Math.random`.

## 4. Content model

Every beat of the story is a **node**. A chapter is an ordered list of nodes with explicit transitions.

```ts
type NodeId = string;                    // e.g. "C1_ARRIVE" — same IDs as the script headings

type Node =
  | { kind: 'scene';   id; chapter; stage: StageSpec; lines: Line[]; onEnter?: Effect[]; next: Next }
  | { kind: 'card';    id; chapter; stage: StageSpec; title: string; dateLine?: string; body?: Line[];
                       contentNote?: boolean; onEnter?: Effect[]; next: Next }   // contentNote cards show only when the setting is on
  | { kind: 'choice';  id; chapter; stage: StageSpec; prompt: string; timerMs: number | null;
                       timeoutOptionId: string; options: ChoiceOption[] }   // timeout may name a hidden option
  | { kind: 'prompt';  id; chapter; stage: StageSpec; when?: Condition; prompt: string;
                       yes: Branch; no: Branch }                       // small yes/no, no timer
  | { kind: 'qte';     id; chapter; stage: StageSpec; qteId: QteId; leadIn?: Line[];
                       onSuccess: Branch; onFail: Branch }
  | { kind: 'science'; id; chapter; stage: StageSpec; puzzleId: PuzzleId; leadIn?: Line[];
                       onCorrect: Branch; onRipple?: Branch; onWrong: Branch }
  | { kind: 'resolve'; id; chapter; compute: ResolveId; next: Next }  // courier_fate, shelter, companion, window, demo snapshot, ripple checks, ending
  | { kind: 'ending';  id; chapter; ending: EndingId; stage: StageSpec; lines: Line[]; next: Next };

type Branch = { effects?: Effect[]; lines?: Line[]; to: Next };
type Next   = NodeId | { when: Condition; to: NodeId }[];             // first match wins; last entry must be unconditional

type ChoiceOption = {
  id: string; slot: 'A' | 'B' | 'X' | 'Y'; label: string;
  showWhen?: Condition;        // character-only options
  hidden?: boolean;            // no button; exists only as a timeout target (C3_hesitate, C5_guess…)
  hint?: string;               // bracketed one-line hint (C6_FINAL)
  emblem?: CharacterId;        // the 🌀 marker is derived from effects, never hand-set
  effects: Effect[]; lines?: Line[]; to: Next;
};

type Line = {
  id: string;                  // stable, e.g. "C1_ARRIVE.03" — used for seen-text and read-aloud
  speaker: 'NARRATION' | 'YOU' | 'LAB' | 'VEGA' | 'T1' | 'T2' | 'COMPANION' | CastId | { extra: string };
  face?: string;               // validated against the speaker's portrait set
  text: string;                // may contain [companion], [name]
  byCharacter?: Partial<Record<CharacterId, string>>;   // the [R] / [M] / [E] variants
  byLab?: Partial<Record<CharacterId, string>>;         // the [lab=R|M|E] variants: which teammate is in the lab
  when?: Condition;
  hard?: boolean;              // hidden when the player picks "Skip the hardest part" on a content note
  fullOnly?: boolean;          // left out in demo mode
};

type StageSpec = {
  bg: AssetId; fg?: AssetId; camera?: 'still' | 'pan_left' | 'pan_right' | 'push_in';
  cast?: { asset: AssetId | 'COMPANION' | 'T1' | 'T2'; at: 'left' | 'center' | 'right' }[];
  propCard?: AssetId; fx?: ('smoke' | 'vortex' | 'echo_tint' | 'lantern')[];
  transition?: 'ink' | 'page' | 'skip_flash' | 'cut';
};
```

**Conditions** are plain data:

```ts
type Condition =
  | { var: StateKey; op: 'eq' | 'ne' | 'gte' | 'lte' | 'gt' | 'lt' | 'in'; value: unknown }
  | { has: 'record' | 'note'; id: string }
  | { character: CharacterId } | { mode: 'full' | 'demo' }
  | { all: Condition[] } | { any: Condition[] } | { not: Condition };
```

**Effects** are plain data:

```ts
type Effect =
  | { add: MeterKey; by: number }            // clamped
  | { set: StateKey; to: unknown }
  | { unlock: 'record' | 'note'; id: string }
  | { macro: 'exposeDevice' }
  | { qteMod: QteId; windowAddMs?: number; windowMultiply?: number; stageDelta?: number }   // writes run-state qte_mods
  | { when: Condition; then: Effect[]; else?: Effect[] }
  | { toast: string };                        // custom toast in addition to generated ones
```

**Rules for content authors (the engineering agent):**

- Transcribe `docs/script/` faithfully. Node IDs match the script headings. Do not rewrite dialogue.
- Numbers, outcomes, node order and puzzle answer slots come from GAME_STATE.md, never from the script. The first-draft script predates rules v2; where they differ, the rules win.
- The scene graph is written **once**. Character differences are `byCharacter` text, `showWhen` options and data in `characters.ts`. No per-character copies of nodes.
- Character advantages (multipliers, extra recovery, puzzle bonuses) live in `characters.ts` and are read by `qteRules.ts` and `science.ts`. No `if (character === 'ellis')` inside scene data except `showWhen` and `byCharacter`.

Once content is transcribed, **`src/content` is the source of truth for text**. `npm run export-script` regenerates a readable `docs/generated/script.md` for reviewers, and `docs/script/` is marked as the archived first draft.

## 5. Core engine

```ts
type Session = { state: RunState;            // includes qte_mods
                 cursor: Cursor;
                 interaction?: { kind: 'puzzle'; attempt: 1 | 2; hintsShown: number; eliminated: string[] };
                 logs: { choiceLog; qteLog; puzzleLog; visitedNodes } };

type Request =                             // what the shell must do next
  | { kind: 'lines';   stage: StageSpec; lines: ResolvedLine[] }
  | { kind: 'card';    stage: StageSpec; title: string; dateLine?: string; lines: ResolvedLine[] }
  | { kind: 'choice';  stage: StageSpec; prompt: string; timerMs: number | null; options: ResolvedOption[] }
  | { kind: 'prompt';  stage: StageSpec; prompt: string }
  | { kind: 'science'; stage: StageSpec; puzzle: ResolvedPuzzle;      // answers in fixed order, 🌀 flags, eliminated[]
                       attempt: 1 | 2; hintsShown: number; feedback?: ResolvedLine[] }
  | { kind: 'qte';     stage: StageSpec; spec: ResolvedQteSpec; prompt: string }
  | { kind: 'offerRecovery'; qteId: QteId }                          // QTEs only; never for S_EXTRACT (automatic)
  | { kind: 'notice';  text: string }                                // ripple warnings at 40 and 60, lab boost
  | { kind: 'ending';  ending: EndingId; recap: Recap; lines: ResolvedLine[] };

type Event =
  | { type: 'advanced' }
  | { type: 'chose'; optionId: string; timedOut: boolean; atMs: number }
  | { type: 'answeredPrompt'; yes: boolean }
  | { type: 'opened' }                                               // player opened the science cue
  | { type: 'hintRequested' }
  | { type: 'answered'; answerId: 'A' | 'B' | 'X' }
  | { type: 'tallied'; counts: number[] } // the counting screen (D23): atoms per element, left then right, row by row
  | { type: 'qteResult'; success: boolean }
  | { type: 'recoveryAnswer'; use: boolean };

start(pack: ContentPack, character: CharacterId, mode: RunMode, opts: RunOptions): StepResult
step(pack: ContentPack, session: Session, event: Event, opts: RunOptions): StepResult
type RunOptions = { timersOff: boolean; classroomMode: boolean; contentNotes: boolean };
type StepResult = { session: Session; request: Request; changes: StateChange[]; toasts: string[]; saveHere: boolean };
```

- `step` is total and deterministic. An event that doesn't fit the current request throws; that is a bug, not a game state.
- `atMs` is logged only. No rule reads it.
- `resolve` nodes run inside `step` and never reach the shell.
- Lines arrive already filtered by `when`, with `byCharacter` and `[companion]` substituted.
- `ResolvedQteSpec` already includes every modifier from TECH_SPEC §8 except the accessibility settings, which belong to the shell.
- **The science try loop lives in the core**, one event per answer or hint, so tries and hints are saved and a reload cannot reset them. Rowan's crossed-out answer, Ellis's "try 2 counts as try 1" and the first-try bonuses are applied here from `characters.ts` and the puzzle data.
- The `S_EXTRACT` retry ladder (lab boost, then recovery, then fail) is resolved in the core; the shell just receives the next `qte` request.
- Classroom mode and `autoSucceedQte` are shell settings passed into `start`/`step` as `RunOptions`, because Classroom mode changes which paths are legal.

## 6. Shell

**Director** is the only place that sequences things:

```
request = start(...) or resume from save
loop:
  apply request.stage to StageScene (load textures if needed, run transition)
  hand the request to the matching UI component or QTE runner; await its Event
  result = step(pack, session, event)
  show result.toasts; fire audio hooks
  if result.saveHere: storage.autosave(session)
  request = result.request
```

- **StageScene** is one persistent Phaser scene. It never knows about story state; it renders a `StageSpec`.
- **QTE runners** receive a `ResolvedQteSpec`, the action stream and a clock, and resolve to success or fail. They draw through `QteLayer` and are unit-tested with a fake clock and scripted actions.
- **UI components** are Preact components that take a request and call back with an Event. Focus is managed by a small controller-aware focus ring shared by all screens.
- **Input** publishes semantic actions with timestamps. Director routes them to whichever component currently has focus.
- **Pause** freezes the Director loop, QTE clock and choice timer together.

## 7. State and saves

`RunState` is exactly the table in GAME_STATE.md §2a (including `qte_mods`), with the initial values in §10. Save records hold the §2b fields and the profile the §2c fields. Sets are stored as sorted arrays.

```
IndexedDB "fractured-time"
  runs     key: slot (1|2|3|"san_jacinto")   value: { current: SaveRecord, backup?: SaveRecord }
  profile  key: "profile"         value: Profile
SaveRecord = { schemaVersion, contentVersion, timestamp, session }
```

`contentVersion` is a hash of the frozen content pack, computed at build time.

## 8. Offline

```
build → dist/ with hashed files → precache manifest injected into sw.js
first visit: sw installs → precaches → page asks sw to verify each URL is cached → "Ready to play offline"
update: new sw waits → activates on next cold start → old caches removed
```

No fetch handler falls through to the network for same-origin files once installed. Cross-origin requests are blocked by a Content-Security-Policy meta tag (`default-src 'self'`; `img-src 'self' data: blob:`; `style-src 'self' 'unsafe-inline'`).

## 9. Testing architecture

| Layer | Tool | What |
|---|---|---|
| Core + content | Vitest | Conditions, effects, clamps, each resolve rule, ending priority, epilogue selection, toasts |
| Narrative | Vitest + `core/walker.ts` | GAME_STATE §11 checks 1–16 and TECH_SPEC T1–T5, over every legal path, for 3 characters × 2 modes × Classroom on/off |
| QTE | Vitest, fake clock | Each pattern: success, fail, modifiers, pause, accessibility |
| Storage | Vitest + fake-indexeddb | Atomic write, backup fallback, migration, export/import |
| App | Playwright (WebKit, Chromium) | Scripted full run per character, offline install and resume, no off-origin requests |
| Device | Manual checklist | Controller matrix, performance, standalone mode on the target iPad |

The walker de-duplicates on `(nodeId, RunState, interaction)` with logs excluded, so the state space stays small even though the number of raw paths is huge.

## 10. Debug tools (dev builds only)

A toggleable overlay: current node, full state, jump to node, set a variable, force a QTE result, show which `when` conditions passed on the current lines. Stripped from production builds.

## 11. Decisions and why

| Decision | Why |
|---|---|
| Content as typed TypeScript data, validated by zod | Wrong asset names, node IDs and state keys fail at compile time; no parser to write |
| Core returns a `Request` and takes an `Event` | One seam between rules and screen; makes the walker, validator and graph free |
| Preact for the overlay, Phaser only for the stage | Text, focus and accessibility are far easier in DOM; Phaser does what it is good at |
| One persistent StageScene | Scenes differ only by data; avoids a Phaser scene per chapter |
| Toasts generated from state changes | One rule table; they can't drift from the effects |
| Puzzle tries tracked in the core and saved | A reload must not reset the two-try limit |
| Stage is 3:2 with paper bands | Matches every painting; no cropping, no re-generation |
| Portraits and props stay on paper | Fits the field-notes look and avoids cutting out 60 images |
| Toolchain in Node, cut-outs in Python | Reuses the existing `tools/` Python and keeps the app build to one runtime |
