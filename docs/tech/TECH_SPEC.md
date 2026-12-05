# Technical Specification

**Texas: Fractured Time** · v1.1 · 1 Dec 2026 · written for the engineering agent
Matches **GAME_STATE.md design lock v2.1**.

This says **what to build and how it must behave**. [ARCHITECTURE.md](ARCHITECTURE.md) says how the code is organised. [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) says what order to build it in.

## 1. Sources of truth

When two documents disagree, the higher one wins. Fix the lower one in the same change.

| # | Document | Owns |
|---|---|---|
| 1 | User decisions recorded in [`TODO.md`](../../TODO.md) §0 | Overrides everything |
| 2 | [`docs/GAME_STATE.md`](../GAME_STATE.md) (v2) | Variables, node order, effects, QTE outcomes, puzzles and their exact text, required archive wording, endings, input contexts, validation checks |
| 3 | [`docs/script/`](../script/README.md) | Dialogue and on-screen text, and which picture goes with which beat. Second draft, matched to rules v2 and the judge's plan in `docs/reviews/script_redteam_v2.md`. Not yet reviewed by a person. |
| 4 | This spec + ARCHITECTURE.md | Technology, behaviour, anything the rules leave open |
| 5 | Game Spec v0.3 (`docs/design/`) | Vision and art direction. Its audience line ("teen/adult, PG-13") is overridden: the audience is **middle school, PG** |
| 6 | [`ART_GUIDE.md`](../../ART_GUIDE.md) | How art looks. `art/reference/` is locked. Never edit or regenerate it. |

This spec does not repeat rules. Where it names a rule, GAME_STATE.md has the detail.

## 2. Product summary

| | |
|---|---|
| What | An illustrated choice-and-QTE adventure in two parts: a short game of about 14 minutes (to the checkpoint after the Alamo) and a full game of about 22–27 minutes. 7 science puzzles, 3 playable characters, 5 endings (15 character × ending slots). A demo mode of about 13 minutes. |
| Where | Installed PWA on iPad (and iPhone) Safari, landscape, **fully offline after install**. Hosted on GitHub Pages. Also runs in desktop Chrome, Safari and Firefox. |
| Input | Bluetooth Xbox or PlayStation controller, touch, keyboard. All three can finish the game. |
| Backend | None. Static files over HTTPS. No analytics, no remote fonts, no network calls at runtime. |
| Language | English only. Every line still has a stable ID. |
| Builds | One codebase. A build flag `VITE_CLASS_BUILD` makes **Classroom mode on by default**. |

**Target devices.** iPad with iPadOS 17 or later (any model from 2019 on) in Safari and as a home-screen app. The exact classroom iPad is still an open decision (TODO §0); M0 proves the controller, speech and offline install on real hardware (GAME_STATE §11, check 17).

## 3. Stack

Install the latest stable release of each at setup and pin exact versions in the lockfile.

| Concern | Choice | Notes |
|---|---|---|
| Language | TypeScript, `strict` plus `noUncheckedIndexedAccess` | |
| Build | Vite | `base: './'` so it works from any sub-path |
| Rendering | **Phaser 3** (final 3.x line). Do not use Phaser 4. | Stage, camera, QTE visuals only |
| UI overlay | **Preact** + plain CSS | Dialogue, choices, puzzles, journal, menus, toasts |
| Schemas | zod | Content and save files are validated |
| Saves | IndexedDB through `idb` | |
| PWA | `vite-plugin-pwa` (Workbox, `injectManifest`) | |
| Unit tests | Vitest | |
| E2E | Playwright, WebKit and Chromium projects | |
| Lint/format | ESLint (typescript-eslint, import boundaries rule), Prettier | |
| Asset build | Node script with `sharp` | PNG → WebP |
| Fonts | `@fontsource/atkinson-hyperlegible` (all reading text) and `@fontsource/caveat-brush` (titles, chapter cards) | Both SIL OFL. Bundled locally. |
| Graph | Graphviz compiled to WASM (`@hpcc-js/wasm`) | No system install needed |
| Node | 22 or later | |

## 4. Screen and layout

- **Logical stage: 1536 × 1024 (3:2).** This is the native size of every scene painting. Phaser scale mode FIT, centred.
- Outside the stage, fill with the paper texture (`u01_paper`). On a 4:3 iPad that is a band above and below.
- The DOM overlay covers the **whole viewport**, respects `env(safe-area-inset-*)`, and sizes itself in `rem` from a root font size derived from viewport height.
- Portrait orientation shows a full-screen "Turn your iPad sideways" card. iOS ignores the manifest orientation lock, so this is required.
- Minimum touch target 56 × 56 CSS px. Body text never below 20 CSS px at "Normal" size.
- Scene paintings have ragged paper edges painted in. Do not crop them off.
- **iPhone (landscape)** is supported too (3 Dec 2026): a compact layout under `@media (max-height: 500px)` keeps panels small so the painting shows (slim title menu, two-column choices, short dialogue box, scrolling panels). iPads are never under 500 px tall, so their layout is unchanged.
- **Phones use a smaller type scale and Apple's 44 × 44 px touch target** by the owner's decision (3 Dec 2026): body text 16 px, nothing under 14 px. The 20 px / 56 px rule above stays for iPad. `tests/e2e/phone.spec.ts` checks iPhone SE, 15 and 15 Pro Max (and a 568 × 320 Safari window): text ≥ 14 px, buttons ≥ 44 px, nothing cut off or covered, no sideways scroll.

## 5. Game flow

```
Story: Title → Select → Confirm → Tutorial* → P0 → C1 → C2 → C3 → Checkpoint ┬→ Home Early or Stuck → History cards → Ending → Recap → Title
                                                                    └→ Keep going → Montage → S (camp + battle) → Ending → Recap
Demo:  Title → Select → Confirm → Cold open → P0 → C1 →      C3 → Bridge cards → Snapshot → CHEM_BATTERY → S2 → Ending → Recap
```
\* Tutorial is skippable once `profile.tutorialCompleted` is true.

- **Title screen** shows: New Journey, Continue, Field Notes, Settings, **Timers: Normal / Relaxed**, the **Classroom mode** toggle, **Endings x / 15**, and the offline badge.
- New Journey asks **Story** or **Short demo (about 13 minutes)** before character select. The checkpoint autosave lets a class play Part 2 another day (**Continue: After the Alamo**).
- The node order inside each beat is the `→` list at the top of that beat in GAME_STATE.md §5. The engine follows it and the story graph is generated from it.
- The ending screen offers **Back to the home screen**, plus **Replay from San Jacinto** (loads the San Jacinto autosave) after a Part 2 ending.

## 6. Rules engine behaviour

GAME_STATE.md is binding. These points say how the engine carries it out.

1. **Order and clamp.** Evaluate an option's conditions against the state before its effects. Apply effects in listed order. Clamp every bounded value after each single effect. Chapter-entry callbacks run before the chapter's first node. Time Ripples never decrease.
2. **Science puzzles are gates.** The cue icon shows and the story waits. INTERACT or a tap opens it. It cannot be skipped.
3. **Puzzle tries** follow GAME_STATE §5b exactly: try 1 right gives ✓, the first-try bonus and a ⭐; try 2 right gives ✓ only (Ellis's try 2 counts as try 1); two wrong applies ✗ once and explains the answer. A 🌀 answer is right plus its Time Ripples. The note always unlocks. Recoveries are never used on puzzles.
4. **Rowan** sees the puzzle's `rowanEliminates` answer crossed out before her first try. It is automatic, not a button. On the counting screen (D23) she gets the `tally.rowanRow` row filled in instead.
5. **Hints** are on **Y**, two per puzzle, free.
6. **Answer order is fixed** in data. Nothing is shuffled at runtime.
7. **Puzzle progress survives a reload.** The save holds `interaction {kind, attempt, hintsShown, eliminated[]}`, so reloading cannot reset the two-try limit.
8. **`qte_mods`** is part of run state. Effects add to it; a QTE reads its entry when it starts.
9. **Recovery (QTEs only).** After a failed stealth, trick or escape QTE with `recoveries_left ≥ 1`, ask "Use your second chance?" and log the answer as a choice. `S_EXTRACT` does not ask: on a fail it uses, in order, the free **lab boost** (if Device Power ≥ 40 and unused; retry at difficulty 1), then a recovery (retry at `max(1, difficulty − 1)`), then fails.
10. **Character-only options** replace the named slot and show the girl's emblem.
11. **Timeouts** pick the `optionId` named in GAME_STATE.md, which may be a **hidden option with no button** (`C3_hesitate`, `C3_LETTER_nod`, `C5_guess`). If the target slot is replaced for this character, the base option's effects apply. Log `timedOut: true`. With timers off, no timeout fires.
12. **Choice timer.** 12 s. It starts only after the question is fully shown **and** any Read-to-me speech has finished. It pauses while the compass screen, pause menu or settings are open.
13. **🌀 markers.** The engine still flags every story option and puzzle answer that raises Time Ripples (derived from the option's effects, not hand-set), but the buttons don't show it (user decision D21, 4 Dec 2026). The player learns after choosing: a 🌀 toast for story choices, and 🌀 on a puzzle's result.
14. **Option hints.** `C6_FINAL` options show their bracketed one-line hint.
15. **Toasts** follow GAME_STATE §4: only for relationship changes, any Time Ripples change, a meter crossing a band (Eyes on You at 40 and 70, Device Power at 40), a Field Kit change, or a toast named in §5. Changes inside one scene are added up into one toast. Archive and Notebook unlocks show a journal stamp on the Field Notes button instead. Named toasts in the rules (for example "Teniente Ortiz will remember you.") are authored on the node.
16. **Ripple warnings.** The first time Time Ripples reach 40, and the first time they reach 50, show the lab lines from GAME_STATE §4 on the compass.
17. **Content notes** before C3 and M2 when `settings.contentNotes` is on. Buttons are Continue / Skip the hardest part. Skipping hides only lines flagged `hard` (the aftermath narration); choices, puzzles and records stay.
18. **Resolve nodes** compute `shelter_available`, `courier_fate`, `companion`, `return_window`, the demo snapshot and `ending`. `ending` is set exactly once, by the first of `CHECKPOINT_RESOLVE` / the `CHECKPOINT` choice, `C5_RIPPLE_CHECK` or `S2_RESOLVE_ENDING` that the run reaches (Time Ripples limits: 60 in Part 1, 55 in Part 2).
19. **Classroom mode** = timers off + `S_EXTRACT` auto-succeeds + content notes on. All five endings must stay reachable (Stranded through C6 Y).
20. **Determinism.** The core has no clock and no randomness. QTE results and puzzle answers are inputs. Sets are stored as sorted arrays so identical play gives identical saves.

## 7. Input

Semantic actions: `NAV_UP NAV_DOWN NAV_LEFT NAV_RIGHT CONFIRM EVADE INTERACT DEVICE PAUSE READ_ALOUD`. Nothing outside `systems/input` knows about buttons or keys. What each face button means depends on the **input context** (`explore`, `choice`, `puzzle`, `qte`, `menu`) in GAME_STATE §5d; that table is binding.

| Action | Gamepad (standard mapping) | Keyboard | Touch |
|---|---|---|---|
| NAV_* | D-pad 12–15, left stick (deadzone 0.35) | Arrows, WASD | Swipe, or on-screen pad during QTEs |
| A (CONFIRM) | 0 | Enter, Space, `1` | Tap |
| B (EVADE / back) | 1 | Esc, `2` | Tap |
| X (INTERACT) | 2 | `E`, `3` | Tap the cue icon |
| Y (DEVICE; Hint in puzzles) | 3 | `Q`, `4` | Compass icon; Hint button |
| READ_ALOUD | LB (4) | `R` | 🔊 button |
| PAUSE | Menu / Options (9) | `P` | Pause button |

- Home / Xbox / PS and Share / Create buttons are **never mapped**. iPadOS owns them.
- During a choice, the compass screen opens only by tapping its icon, and the timer pauses.
- Poll gamepads once per frame, including while DOM overlays are open. Presses are edge-triggered. Timestamps come from `performance.now()`.
- Safari exposes a gamepad only in a secure context and after a button press: show "Press any button to connect your controller".
- Glyphs: Xbox letters by default; PlayStation shapes when `gamepad.id` matches DualShock or DualSense; key caps for keyboard; none for touch.
- Remapping screen for the gamepad, saved in the profile. Disconnect pauses the game.
- A controller is never required. Touch has an on-screen control for every action, including Hint and 🔊.

## 8. QTEs

Outcomes, categories and patterns are in GAME_STATE §3, §5 and §5d. Each QTE is data: `{pattern, category, totalMs?, perInputMs?, inputs | stages, pressTarget?}`.

| Pattern | How it plays | Used by |
|---|---|---|
| `sequence` | Arrows light up one at a time; press each inside its window | `P0_HIDE` (4 inputs), `C2_STREETS` (4 inputs) |
| `rhythm` | Tap left, right, left, right to fill a bar before time runs out | `C1_CANNON` 10 s, `C4_WAGON` 10 s, `S_HELP` 8 s |
| `stealth` | Hold forward to move; freeze when the watcher turns | `C1_SNEAK` 15 s, `S_RECON` 15 s |
| `timed_press` | Press when the marker is in the zone | `C2_TRICK` 8 s, `S_TRICK` 8 s, `C4_CROSSING` (5 presses, holding the rope: "step when the current eases") |
| `staged` | Several `sequence` stages ending in a `timed_press` | `C3_ESCAPE` (3 stages + `stageDelta`), `S_EXTRACT` (difficulty + 1 stages) |

**Starting defaults** (GAME_STATE §5d; tune in playtest): sequence 1500 ms per input · stealth reaction 600 ms · rhythm 20 presses in the listed time · timed press hit zone 400 ms.

**Effective window** = (base + `qte_mods.windowAddMs`) × character multiplier × `settings.timerMultiplier`. Character multipliers: Rowan ×1.25 on stealth, Morgan ×1.25 on physical. One-off option modifiers (P0 "Run!" ×1.5 on `P0_HIDE`, Morgan's "Shield them" +1 s on `S_HELP`) are written into `qte_mods` by the option.

**Accessibility:** `holdToConfirm` turns `rhythm` into "hold to fill the bar" over the same time. `autoSucceedQte` reports success after a short animation. Classroom mode auto-succeeds `S_EXTRACT` only.

Every QTE shows large glyphs, a time bar and a one-line prompt. A 3-2-1 lead-in comes before the first input. Timing uses elapsed real time, never frame counts. If the page is hidden, the QTE pauses and restarts from its beginning on return.

## 9. Presentation

- **Stage.** One background painting with a slow authored pan or zoom (max 6% travel), an optional foreground layer moving at 1.3× for parallax, optional full-body cut-outs, and optional effects (smoke drift, blue vortex pulse, lantern flicker). No skeletal animation.
- **Transitions.** Ink-wipe between scenes in a chapter, page-turn between chapters, blue flash for a time skip. `reducedMotion` replaces all three with a 200 ms cross-fade and stops camera movement.
- **Paper cards.** Portraits, props and painted icons keep their cream paper background and are shown as slightly rotated cards with a soft shadow. They are never cut out.
- **Full bodies.** The 9 single-figure bodies appear on stage only as cut-outs from the asset pipeline (§12). The 4 group pictures (C-12 to C-15) already have transparency. If a cut-out is missing, fall back to the portrait card.
- **Dr. Vega** has no portrait. She appears as text and (later) voice on the lab-screen style.
- **Dialogue box.** Speaker name, portrait card with the named expression, text revealed at about 40 characters per second, A to complete then advance. Lab messages use a distinct compass-screen style. Narration has no portrait.
- **History Glossary terms** (GAME_STATE §5c) are underlined on first use. Tapping or focusing one shows its meaning.
- **Fast-forward.** Holding B skips lines whose IDs are in `profile.seenDialogueIds`.
- **Choices.** Up to four cards in A/B/X/Y positions with glyphs, a shared timer bar (no 🌀 markers: D21), bracketed hints where given, and the emblem on character-only options.
- **Science puzzle.** Picture first, question, three answer cards on A/B/X each with a small icon, Hint on Y, 🔊 on every block, then the notebook card with its "known when" stamp, a ⭐ for a first-try answer, and the optional "Try it with an adult" box. Never timed.
- **HUD.** One always-visible compass icon in a corner showing Device Power: `u12_hud_compass_strong`, or `u13_hud_compass_low` under 40. The science cue icon when a puzzle is ready. Toasts stack at the top, 3 s each, at most two visible. No other meters during play.
- **Compass screen, Field Notes** (People, Archive x / 11 with Fact / Dramatized labels and "Only Rowan can find this", Science Notebook x / 7 with ⭐, Science and History Glossaries, memorial), **Pause, Settings, Recap** (key choices, Time Ripples sources for Stuck, the "1836 science" list, counts). Archive and Notebook also show progress across runs from the profile.
- **Icons drawn in code (SVG):** button glyphs, meter icons, answer icons, emblem badges, ⭐ and 🌀 marks, timer bar. Painted art is only for what `art/` already contains.

## 10. Audio and speech

Build the audio service and its event hooks (`ui.confirm`, `toast`, `qte.tick`, `qte.success`, `qte.fail`, `skip`, `chapter.card`, `ambience.<location>`, `music.<cue>`), three volume categories, and Safari unlock on first gesture. **Ship with no sound files.** A missing sound is a silent no-op, not an error. Sound assets arrive in M3.

**Read to me** uses `speechSynthesis`: choose the voice after `voiceschanged` with a fallback, make the first `speak()` happen on a tap, split long text into sentences, and hide the 🔊 button if no voice exists. Captions are always on. Test with the silent switch and as an installed app (GAME_STATE §11, check 17).

## 11. Saves

- **Three run slots**, plus one automatic **"San Jacinto" slot** written at S2 entry, plus one shared **profile**.
- A save record holds exactly the fields in GAME_STATE §2b (including `interaction`, `runState` with `qte_mods`, `choiceLog`, `qteLog`, `puzzleLog`). The profile holds the fields in §2c (settings, mapping, `seenDialogueIds`, `endingsSeen`, `recordsSeen`, `notesSeen`).
- **Autosave** at every node boundary, at chapter exits, on `visibilitychange → hidden`, and after each puzzle attempt or hint. A reload mid-QTE restarts that QTE; a reload mid-puzzle resumes with tries and hints intact.
- **Atomic write with last-good backup:** write the new record, verify it parses, then demote the previous one to `backup`. On load, a record that fails validation falls back to its backup.
- **Export / import** a slot as a JSON file from Settings.
- **Migrations** keyed by `schemaVersion`. A save whose `contentVersion` no longer contains its `currentNodeId` restarts at the beginning of its chapter.
- Call `navigator.storage.persist()` after the first save.

## 12. Assets

Source art in `art/` is never modified by the build. There are 94 final pictures.

| Kind | Source | Output |
|---|---|---|
| Scenes | `art/scenes/*.png` | WebP, 1536 px wide, quality 82 |
| Foreground | `art/foreground/*.png` | WebP with alpha, 1536 px wide |
| Portraits | `art/characters/*_expressions_<name>.png` | WebP, 512 px |
| Select panels, epilogues | `art/characters/*_select.png`, `*_epilogue.png` | WebP, native size |
| Props, painted icons, UI textures | `art/props`, `art/ui` | WebP, 768 px (icons 256 px; `u12`, `u13` keep alpha) |
| Single-body cut-outs | `art/cutouts/*.png` (made by `tools/cut_bodies.py`, reviewed, committed) | WebP with alpha, 1200 px tall |
| Group pictures | `c12`–`c15` (already transparent) | WebP with alpha, 1200 px tall |

- `tools/cut_bodies.py` removes the flat cream background from the 9 single-figure bodies (`*_body.png`) by edge flood-fill with a tolerance and a 2 px feather, and writes to `art/cutouts/`. **A person reviews each cut-out before it is committed.**
- `npm run assets` writes to `public/assets/` (git-ignored) and generates `src/content/generated/assets.ts`: a typed union of asset IDs plus size and kind. Content refers to art by ID, for example `g01_gonzales_town`, so a wrong name is a compile error.
- The 2×2 expression sheets, `art/reference/` and `art/drafts/` are not shipped.

**Budgets**

| Budget | Limit |
|---|---|
| Total precached download | 45 MB |
| JS + CSS, gzipped | 900 KB |
| Textures in GPU memory at once | 4 full-screen paintings plus the current cast, about 60 MB |
| Cold start to title on the target iPad | 4 s |
| Frame pacing during QTEs | No frame over 50 ms |

Load textures per chapter and release the previous chapter's when the next has loaded.

## 13. Offline and updates

- Precache every file in the build manifest. Show **"✔ Ready to play offline"** only after confirming each precached URL is actually in the cache; until then show download progress.
- No runtime request leaves the origin. An ESLint rule and a Playwright test both enforce this.
- Updates: a new service worker waits. It activates on the next cold start, never during a run.
- Hosting is any static HTTPS host. Default: GitHub Pages from the existing repository, deployed by a GitHub Actions workflow. This is an open decision for the user; the build must not depend on the host.

## 14. Settings and accessibility

| Setting | Behaviour |
|---|---|
| Timers | Normal (12 s) · Relaxed (off). Also on the title screen. |
| Classroom mode | Timers off + final escape auto-succeeds + content notes on. Default on in the class build. |
| Content notes | The war-and-loss card before the Alamo and Goliad |
| Timer length | ×1, ×1.5, ×2 (`timerMultiplier`), applies to choices and QTE windows |
| Hold to confirm | Replaces rapid tapping |
| Auto-succeed action scenes | Every QTE succeeds |
| Text size | Normal · Large · Extra large (1×, 1.25×, 1.5×) |
| High contrast | Solid dark text boxes, 7:1 text contrast, thicker focus rings |
| Reduced motion | Cross-fades only, no camera movement, no parallax. Defaults from `prefers-reduced-motion`. |
| Volumes | Music, sound effects, background sound |
| Read to me | 🔊 on every puzzle block always; on all dialogue when enabled |

All text is real DOM text. Every interactive element is reachable by controller focus, keyboard focus and touch. Colour is never the only signal: right and wrong answers also get an icon and a word.

## 15. Validation and tests

`npm run validate` runs on every build and fails it on any error. It implements **all 17 checks in GAME_STATE.md §11** (check 17 is a manual device checklist; the validator prints it as a reminder), plus:

- **T1.** Every asset ID, speaker, expression and node ID in content exists.
- **T2.** Every line of dialogue is at most 28 words.
- **T3.** Every record (11) and science note (7) can be unlocked and has journal text; the §5e required wording is present.
- **T4.** The demo path never enters a C2, Montage or camp node other than `CHEM_BATTERY`. The short path (End here or Stuck at the checkpoint) never enters a Part 2 node.
- **T5.** Every 🌀 flag (and 🌀 in the rules tables) matches an option whose effects raise Time Ripples, and the reverse. The flag isn't shown on buttons (D21).

Reachability is proved by a **breadth-first walk of legal inputs** (every choice option including timeouts, every QTE result, every puzzle answer sequence, recovery yes/no, both modes, all three characters, Classroom mode on and off), de-duplicated on node ID plus run state. Setting variables by hand in these tests is not allowed.

Other required tests:

- Unit tests for the reducer, conditions, effects, clamping, timeouts with hidden options, puzzle tries per character, `qte_mods`, the `S_EXTRACT` retry ladder, ending resolver, epilogue selection, toast rule, and each QTE pattern with a fake clock.
- A scripted Playwright run per character on WebKit using the keyboard, with auto-succeed on.
- Offline E2E: load, wait for "Ready", go offline, reload, play to the first save, reload, resume.
- A test that fails if anything under `src/core` or `src/content` imports Phaser, Preact or touches `window` or `document`.

## 16. Acceptance

The game is done when spec v0.3 §19's ten gates pass (with the approved QTE-count exception in GAME_STATE §0), plus:

1. `npm run validate`, unit tests and E2E are green.
2. Budgets in §12 hold on the target iPad.
3. The generated story graph and read/write matrix are attached to the build.
4. A complete run is possible with controller only, touch only and keyboard only.
5. The check-17 device checklist is signed off by a person.

## 17. Out of scope

Voice acting (Dr. Vega's "voice" is text until audio is added), localisation, cloud saves, accounts, analytics, multiplayer, a level editor, free-roam movement, simulated battles, and the "mission samples" idea marked as not adopted in GAME_STATE.md §0b.
