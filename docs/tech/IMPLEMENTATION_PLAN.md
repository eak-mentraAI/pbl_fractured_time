# Implementation Plan

**Texas: Fractured Time** · v1.1 · 1 Dec 2026 · for the engineering agent · matches GAME_STATE.md design lock v2

Work packages in build order. Each has a **Done when** list; don't start the next package until every item passes. Read [TECH_SPEC.md](TECH_SPEC.md) and [ARCHITECTURE.md](ARCHITECTURE.md) first.

**Rules for every package**
- Small commits on a feature branch, one package per pull request.
- `npm run check` (typecheck, lint, unit tests, validate) is green before every commit.
- Never edit `art/reference/`, never regenerate art, never change dialogue or rules. If a rule or line looks wrong, stop and raise it.
- Anything that needs a person (real iPad, cut-out review, teacher review) is marked 🧑. Prepare everything around it, then hand over a short checklist.

**Before content work starts (WP-06):** the script in `docs/script/` is a second draft matched to rules v2. It still needs a person's review (it is within the word budget in `docs/reviews/script_redteam_v2.md` §5 by `tools/script_wordcount.py`). (Rules changes RC-1 to RC-10 from that file are approved and applied.) M0 and WP-05 do not depend on any of this.

---

## M0 — Foundations and proof

### WP-01 Project scaffold
Vite + TypeScript strict + Phaser 3 + Preact + Vitest + Playwright + ESLint + Prettier. Folder layout from ARCHITECTURE §2. Import-boundary lint rule. Scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `test`, `validate`, `assets`, `graph`, `export-script`, `e2e`, `check`.
**Done when**
- `npm run dev` shows a paper-textured page with "Texas: Fractured Time" in the display font.
- `npm run check` passes.
- A deliberate `import 'phaser'` inside `src/core` fails lint and the boundary test.

### WP-02 Asset pipeline
`tools/build_assets.mjs`, `tools/cut_bodies.py`, generated `assets.ts`.
**Done when**
- `npm run assets` produces `public/assets/` under 45 MB and a typed asset ID union covering every shipped picture.
- 9 files exist in `art/cutouts/` (the single bodies). The 4 group pictures (C-12 to C-15) ship as they are.
- 🧑 A contact sheet of the 9 cut-outs on a dark and a light background is produced for review. Commit cut-outs only after approval.

### WP-03 Input
Gamepad, keyboard, touch → semantic actions. Glyph sets. Connect prompt. Remap screen.
**Done when**
- A test page shows live actions from all three devices with correct glyphs.
- Unit tests cover edge-triggering, deadzone and remapping.
- 🧑 Checklist run on the real iPad with an Xbox and a PlayStation controller, in Safari and as a home-screen app, including the speech checks (GAME_STATE §11, check 17).

### WP-04 Offline shell
Manifest, icons, service worker, precache verification, update flow, portrait card, CSP.
**Done when**
- Playwright: load → "Ready to play offline" → offline → reload works.
- No request leaves the origin (test).
- 🧑 Installed on the iPad, launched in Airplane Mode.

---

## M1 — Vertical slice (Select → Tutorial → Fracture → Gonzales)

### WP-05 Core engine
`state`, `conditions`, `effects`, `engine`, `science`, `qteRules`, `toasts`, `endings`, `walker`. Content schema and DSL.
**Done when**
- Unit tests cover every effect type, order-and-clamp, the `exposeDevice` macro, timeouts onto hidden options, QTE recovery, puzzle tries for each character (Rowan's crossed-out answer, Ellis's Tinkerer rule, first-try bonuses), `qte_mods`, the `S_EXTRACT` retry ladder, Classroom mode, the toast rule and ending priority.
- A tiny fixture story walks end to end in tests with no browser.

### WP-06 Content: characters, science, QTE specs, tutorial, P0, C1
Transcribe `docs/script/00`–`02` (after its v2 pass), the 9 puzzles and all QTE specs. Includes the demo cold open.
**Done when**
- `npm run validate` passes on the partial pack (checks that need a full story are marked pending, not skipped silently).
- `npm run graph` renders the slice.

### WP-07 QTE runners
`sequence`, `rhythm`, `stealth`, `timedPress`, `staged`, with accessibility modifiers.
**Done when**
- Fake-clock tests cover success, fail, pause and every modifier for each pattern.
- Each pattern is playable with controller, keyboard and touch on a test page.

### WP-08 Stage and overlay
StageScene, transitions, DialogueBox, ChoiceCards, SciencePuzzle, Toasts, compass HUD icon, Title (with Timers and Classroom mode), CharacterSelect, Confirm, RotateDevice. Director loop.
**Done when**
- The slice plays from Title through `C1_SKIP` for all three girls, with both Gonzales QTE types and `CHEM_POWDER`.
- Character-only text variants appear. Timers, timeouts and locked options behave per TECH_SPEC §6.
- Reduced motion, text size and high contrast work on every slice screen.

### WP-09 Saves
Slots, profile, autosave, atomic write, backup, export/import, migrations scaffold.
**Done when**
- Reload mid-chapter resumes at the current node with identical state. Reload mid-puzzle keeps tries and hints.
- Corrupting the current record falls back to the backup (test).

**M1 exit:** 🧑 the slice is played on the iPad, offline, with a controller. Feedback is collected before M2.

---

## M2 — Narrative alpha (whole game playable)

### WP-10 Content: C2, C3, checkpoint, Montage, San Jacinto
Transcribe `docs/script/03`–`05`, `07` and the checkpoint in `08`. Includes `C3_LETTER`, the `CHECKPOINT` choice and checkpoint autosave, `M3_ROAD` (Lucy and Isaac), `S1_COMPANION`, content notes, and the §5e archive wording. Resolve nodes for `shelter_available`, `courier_fate`, `companion`, `return_window`, `CHECKPOINT_RESOLVE`, `C5_RIPPLE_CHECK`. San Jacinto autosave slot.
**Done when** GAME_STATE §11 checks 1–16 and TECH_SPEC T1–T5 pass for the full path.

### WP-11 Endings and recap
`08_endings.md`: five endings (Stuck, Home Early, Stranded, Protector, Observer), history cards (09), team scenes with Dr. Vega, 15 epilogues with their variants, recap builder (key choices, Time Ripples sources, "1836 science" list), Back to the home screen, Replay from San Jacinto, `endingsSeen`.
**Done when**
- The walker proves all five endings for all three characters, with Classroom mode on and off, and Stuck at each of its three check points.
- Every reachable end state produces a recap reason and at least one epilogue line.

### WP-12 Demo mode
Mode picker, cold open, bridge cards, snapshot, `CHEM_BATTERY` → S2.
**Done when** the walker proves the demo path for all three characters, never enters C2, Montage or other camp nodes, and reaches every ending except Home Early.

### WP-13 Compass screen, Field Notes, Pause, Settings
People, Archive x / 11 with Fact / Dramatized labels, Science Notebook x / 7 with ⭐, Science and History Glossaries, memorial page, cross-run progress, Endings x / 15.
**Done when** every record and note unlocked in a run appears with its text, and every setting in TECH_SPEC §14 takes effect immediately.

### WP-14 Graph and script export
`npm run graph` (story graph and the read/write matrix) and `npm run export-script`, attached to the build.
**Done when** `docs/generated/story.svg` and `docs/generated/script.md` regenerate from content with no hand edits, and `docs/script/README.md` is updated to say the content pack is now the source of truth.

**M2 exit:** full and demo runs complete for all characters with keyboard in the Playwright scripted run. 🧑 One timed human run: full ≤ 30 minutes, demo about 13 minutes.

---

## M3 — Polish, audio, review

### WP-15 Stage polish
Camera moves, parallax, smoke, vortex, lantern, echo tint, chapter cards, ending cards, paper-card styling pass.

### WP-16 Audio
🧑 Sound files are chosen and licensed by the user. Wire them to the existing hooks; no code path changes.

### WP-17 Accessibility pass
Controller-only, keyboard-only and touch-only full runs. Read-to-me on all science text. Contrast audit.

### WP-18 Review fixes
🧑 History teacher and science teacher comments, and the user's answers on the nine story inventions in `docs/script/README.md`, applied to content. Re-run the readability check.

**M3 exit:** validation green; review comments closed or logged as accepted.

---

## M4 — Release candidate

### WP-19 Performance
Texture loading per chapter, budgets in TECH_SPEC §12 measured on the target iPad. 🧑 device run.

### WP-20 Regression and release
Offline regression, save migration test from an M2 save, controller matrix, deploy workflow.
**Done when** every item in TECH_SPEC §16 passes and the acceptance checklist is filled in in the PR.

---

## What the engineering agent must ask a person for

| Need | When |
|---|---|
| Approval of the 9 body cut-outs | WP-02 |
| Real-iPad controller and offline checks | WP-03, WP-04, M1 exit, WP-19 |
| Which iPad model and iPadOS version is the target | Before WP-03's device check |
| Where to host (default: GitHub Pages) | Before WP-20 |
| Script review, and yes/no on the six story inventions | Before WP-06 for chapters 00–02; before WP-10 for the rest |
| History and science teacher review | WP-18 |
| Sound files | WP-16 |
