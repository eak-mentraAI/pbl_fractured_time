# How chapter files are written

Each file here transcribes one script file from `docs/script/` into game data. Read `src/content/schema.ts` (types) and `src/content/dsl.ts` (helpers) first. Look at `src/core/engine.ts` to see how nodes run.

**Rules win over the script.** Numbers, effects, node order, timeouts and outcomes come from `docs/GAME_STATE.md` §5 (design lock v3). Dialogue text comes from the script **word for word**. Don't rewrite lines. If the script and the rules disagree, follow the rules and leave a `// NOTE:` comment.

## File shape

```ts
import { n, you, youOnly, say, lab, vegaLab, vega, t1, t2, extra, dateLine, ls, is, isnt, gte, lt, char, notC, all, any, demo, full, add, set, record, expose, toast, ifThen } from '../dsl';
import type { StoryNode } from '../schema';
const ch = 'c1'; // chapter id: tutorial p0 c1 c2 c3 m s endings cards
export const nodes: StoryNode[] = [ ... ];
```

## Mapping script → data

| Script | Data |
|---|---|
| `### NODE_ID` heading | a node with that `id` (keep IDs exactly) |
| `🖼 g01_gonzales_town · front: f01_grass` | `stage: { bg: 'g01_gonzales_town', fg: 'f01_grass' }` |
| `prop card: d09_letter` | `stage.propCard: 'd09_letter'` |
| `portrait: JONAH`, `body + portrait …` | ignore (portraits come from the speaker) |
| `bodies: T1, T2` / a named body | `stage.cast: [{ asset: 'T1', at: 'left' }, …]` or e.g. `{ asset: 'c01_jonah_body', at: 'right' }` |
| `**Date line:** …` | first line `dateLine('…')` |
| `NARRATION: …` | `n('…')` |
| `YOU (worried): …` | `you('worried', '…')` |
| `  [R] YOU (worried): …` under a `YOU` line | a variant: `you('worried', 'base', { v: { R: '…' } })` |
| a `[R]` / `[M]` / `[E]` line with **no** base line above it | `youOnly('R', 'worried', '…')` (or `say(…, { only: ['R'] })`) |
| `JONAH (hopeful): …` | `say('JONAH', 'hopeful', '…')` — speakers: JONAH JOSEFA TOMAS WILL REED ORTIZ LUCY ISAAC |
| an unnamed person (`OLD SETTLER:`, `DOCTOR:`) | `extra('Old settler', '…')` |
| `VEGA ✉:` | `vegaLab('…')` · `LAB ✉:` → `lab('…')` · `VEGA:` (in person) → `vega('…')` · `T1 (happy):` → `t1('happy', '…')` |
| `[lab=E] …` variant | `lab('base', { lab: { E: '…' } })` |
| `[if courier_fate = safe] …` | `{ when: is('courier_fate', 'safe') }` |
| `[if Time Ripples ≥ 40]` | `{ when: gte('timeline_risk', 40) }` |
| `[if S_TRICK ✓]` | `{ when: { qte: 'S_TRICK', result: 'success' } }` |
| `[hard]` | `{ hard: true }` · `[full only]` → `{ fullOnly: true }` · `[demo]` → `{ demoOnly: true }` |
| `TOAST: Jonah will remember that.` / `Josefa will remember that.` / a bare `🌀 Time ripples.` / meter toasts | **drop** (the engine makes these from state changes) |
| a 🌀 toast with more words (`🌀 Time ripples. Jonah will remember that.`) | `toast('…')` with the full script text: a named 🌀 toast replaces the generic one in the same step |
| a named toast (`Teniente Ortiz will remember you.`, `The volunteers trust you a little more.`) | `toast('…')` effect |
| `📜 Archive: …` | `record('id')` effect (the record IDs are in `schema.ts`) — no line |
| chapter card (`### C1_CARD`, `**Card:** …`) | `kind: 'card'` with `title`, `dateLine` |
| content note | `kind: 'contentNote'` |

- Every line array is wrapped in `ls('<NODE_ID>', [...])` (or `ls('<NODE_ID>.A', …)` for an option's lines, `'<NODE_ID>.ok'` / `'.fail'` for QTE branches, `'.lead'` for lead-ins) so every line gets a unique ID.
- Keep every line at 28 words or fewer (it already is in the script).
- Faces allowed: girls `neutral happy worried determined`; JONAH `neutral hopeful scared sad`; JOSEFA `neutral grateful worried stern`; TOMAS `neutral happy scared brave`; WILL `neutral nervous relieved brave`; REED `stern doubtful suspicious impressed`. ORTIZ, LUCY, ISAAC, VEGA: no face.

## Choices

- `kind: 'choice'`, `timerMs: 12000` (or `null` where the rules say no timer), `timeoutOptionId` from GAME_STATE.
- Option IDs: `<CHOICE_ID>_<SLOT>` (e.g. `C3_COURIER_B`). A character variant that replaces a slot gets `<CHOICE_ID>_<SLOT>_<rowan|morgan|ellis>`, `showWhen: char('R')`, `emblem: 'rowan'`, and is listed **before** the base option of that slot. Other conditional variants: a descriptive suffix (`C4_AID_X_ford`), listed before the base one.
- A hidden timeout option (`C3_hesitate`, `C3_LETTER_nod`, `C5_guess`) is `{ id, slot: 'A', hidden: true, … }` with its own effects/lines.
- `label` = the button text from the rules/script. `hint` only for C6_FINAL's `[Risky]` etc. (without brackets).
- `effects` exactly from the GAME_STATE table. `lines` = what the script shows after picking it. `to` = next node.
- Options that only show under a rule (e.g. Keep going only if Time Ripples < 40) use `showWhen`.

## QTE and science nodes

- `kind: 'qte'`, `qteId`, `prompt` (the ▶ QTE line), optional `leadIn`, `onSuccess` / `onFail` = `{ effects, lines, to }` per GAME_STATE. Recovery and the S_EXTRACT retry ladder are automatic in the engine; don't model them.
- `kind: 'science'`, `puzzleId`; the puzzle text and its own ✓/✗ effects live in `src/content/science.ts` — don't repeat them. `onCorrect` / `onWrong` (and `onRipple` for CHEM_WOUNDS) carry only the story lines and any extra story effects named in the rules.

## Resolve nodes (no text)

`{ kind: 'resolve', id, chapter, compute, next }`, compute ∈ `shelter | courier_fate | companion | return_window | demo_snapshot | checkpoint | c5_ripple_check | ending`. Use them where GAME_STATE says the value is computed (Béxar exit → `shelter`; Alamo exit → `courier_fate` before any line that reads it; etc.).

## Demo mode

Lines tagged `[full only]` get `fullOnly`. Where the demo path skips chapters, use a conditional `next`: `[{ when: demo, to: 'X' }, { to: 'Y' }]` (last entry unconditional).

## Checking your work

```bash
npx tsc --noEmit
npx tsx tools/validate.ts --partial
```

`--partial` reports missing nodes from chapters that other people haven't finished yet; only fix issues in your own nodes. The cross-chapter entry IDs are: `TUT_INTRO`, `DEMO_COLD_OPEN`, `P0_INTRO`, `C1_CARD`, `C2_CARD`, `CONTENT_NOTE_C3`, `CHECKPOINT_RESOLVE`, `BRIDGE_1`, `M1_DECLARATION`, `S1_CARD`, `S2_RESOLVE_ENDING`, and the endings file's `STUCK`, `HOME_EARLY`, `OBSERVER`, `PROTECTOR`, `STRANDED`.
