# Texas: Fractured Time — Build TODO

Source assets: [spec v0.3](docs/design/Texas_Fractured_Time_Game_Spec_v0.3.docx), [branching graph v0.3](docs/design/Texas_Fractured_Time_Branching_Graph_v0.3.pdf), and the concept boards in `art/reference/` (`ref_character_select_board.png`, `ref_style_storyboard.png`).

**Target (spec §16, updated 2 Dec 2026):** short game about 14 min, full game about 22–27 min (was 20–30 min complete run), 8–12 min demo path, iPad Safari PWA (landscape), fully offline, gamepad + touch. 8–12 decisions, 4–6 QTEs, 3 playable girls (Rowan / Morgan / Ellis), 4 ending families × 3 character epilogues.

**Stack (spec §8):** TypeScript + Vite + Phaser 3, DOM/CSS overlay for dialogue/menus, service worker precache, IndexedDB saves. Narrative engine must not import Phaser.

---

## 0. Decisions

**Resolved (31 Oct 2026)**
- [x] Spec v0.3 is authoritative. `art/reference/ref_style_storyboard.png` is an art-style reference only.
- [x] Chapter flow follows spec v0.3, with the Declaration shown as a dated flashback card in the Spring 1836 montage.
- [x] Ending rules and every state variable are locked in [docs/GAME_STATE.md](docs/GAME_STATE.md), the gameplay rules contract. Paradox = Time Ripples ≥ 70. *(Replaced on 2 Dec 2026 by the Stuck ending, see below.)*
- [x] Art direction, AI prompts and the full art list are in [ART_GUIDE.md](ART_GUIDE.md) (56 MVP + 38 optional images).
- [x] Controller: a standard Bluetooth **Xbox Wireless** or **PlayStation DualShock 4 / DualSense** controller instead of an arcade encoder. Safari maps both to the Gamepad API "standard" layout. Show Xbox A/B/X/Y glyphs by default, and PlayStation shapes when `gamepad.id` matches DualShock/DualSense. Touch stays as the fallback.

**Resolved (1 Dec 2026, pre-engineering review)**
- [x] **Script:** first draft written in [docs/script/](docs/script/README.md) (dialogue, chapter cards, archive entries, toasts, tutorial, 12 epilogues, recap).
- [x] **Script v2 pass:** done. The script now matches rules v2 and applies the judge's plan in [docs/reviews/script_redteam_v2.md](docs/reviews/script_redteam_v2.md).
- [ ] **Script review:** read the second draft; say yes or no to the 6 story inventions in docs/script/README.md. (Rules changes RC-1 to RC-10 were approved and applied on 1 Dec 2026; the rules doc is now v2.1.) Word budget: trimmed; `python3 tools/script_wordcount.py` estimates about 2,640 story words on a typical path against the 2,900 cap.
- [x] **Cut-outs:** portraits, props and icons stay on their cream paper and are shown as field-note cards. Only the 9 full-body pictures get background removal in the asset pipeline (reviewed by a person).
- [x] **Audio and fonts:** the audio system is built and wired to events, but the first build ships silent. Two open-licence fonts are bundled. Sound comes in M3.
- [x] **Jonah full body (C-01) redone.** The old `c01_jonah_body.png` was a copy of his expression sheet. The new one was generated with his approved expression sheet as the reference.

- [x] **Technical docs written:** [spec](docs/tech/TECH_SPEC.md), [architecture](docs/tech/ARCHITECTURE.md), [implementation plan](docs/tech/IMPLEMENTATION_PLAN.md) and the agent brief in [CLAUDE.md](CLAUDE.md). Where this checklist and the plan differ, the plan wins.

**Resolved (2 Dec 2026, shorter game, decided by the student designer)**
- [x] **Two parts with a checkpoint after the Alamo.** Time Ripples under 40 → choose **End here** (new Home Early ending) or **Keep going** (Part 2). 40 or more → End here only. The checkpoint is a save point, so Part 2 can be played another day.
- [x] **Stuck ending replaces Paradox.** Too many Time Ripples → time snags, you're stuck. The rest of the history plays as cards so the player still learns it, then back to the home screen for the next player. No replaying the chapter.
- [x] **Part 2 keeps risks:** a lower Time Ripples limit (Part 1: 60, Part 2: 55; warnings at 40 and 50), and Stranded stays.
- [x] **Cuts:** shorter tutorial (same characters and intro), about 25% fewer words, Béxar a bit shorter, camp and San Jacinto joined into one chapter, bird puzzle and lever puzzle cut, Runaway Scrape is one scene with one challenge (Lucy and Isaac kept).
- [x] **Kept unchanged:** the ink puzzle in Béxar and the red-cabbage tutorial puzzle.
- [x] **Demo that gets stuck after the Alamo** only needs 2 chemistry puzzles (not 3). Decided while building the game.
- Applied in GAME_STATE.md (design lock v3), the script, the tech docs and `tools/script_wordcount.py`.

**Needs a person (from the 2 Dec changes)**
- [ ] 🧑 Read the v3 script, especially the new scenes in `docs/script/08_endings.md` (checkpoint, Home Early, Stuck) and the history cards in `09`.
- [ ] 🧑 Yes or no to **story invention 7** (Dr. Vega can bring you home early after the Alamo).
- [ ] 🧑 Science teacher: there is no biology moment now (6 chemistry + 1 physics). OK?
- [ ] 🧑 History teacher: check the trimmed history lines (Goliad/Francita Alavez wording in 05, the San Jacinto battle card in 07, the new San Jacinto history card in 09).
- [ ] Do we still need the separate demo mode, now that the short game is about 14 minutes?
- [ ] Small script questions found while trimming: Gonzales is "Buenos días" but the choices happen in the evening; Rowan names Gonzales before reaching it (P0_LAB); the ink-puzzle helper is "WATER BOY" then "WATER SELLER".
- [ ] Art no longer used: `x04_end_paradox` and the leaf icon `u10_icon_biology` (keep the files; an optional new Stuck ending card could replace x04).
- [ ] Play it with a timer to check the 14 / 22–27 minute estimates.

**Still open**
- [ ] Where to host the game (default: GitHub Pages from this repository).
- [ ] Target iPad model and iPadOS version; pair the controller and test it in Safari **and** as an installed home-screen app (M0).
- [ ] Who runs the AI art generation, and which tool (affects reference-image support and image sizes).
- [ ] Voiceover vs. text-only (assuming text + captions).
- [ ] Teacher / historian who reviews history anchors and the PG tone.

## 1. Project setup

- [x] `git init`, `.gitignore`, folder layout (see README), concept files moved to `docs/design/` and `art/reference/`
- [ ] Vite + TypeScript (strict) + Phaser 3 scaffold, ESLint/Prettier, Vitest
- [ ] Folder layout per spec §8: `src/content`, `src/core`, `src/systems/input`, `src/systems/qte`, `src/presentation`, `src/storage`, `src/offline`, `tests/`
- [ ] Lint rule / test that blocks `core/` from importing `phaser` or the DOM
- [ ] Landscape-first layout with a fixed 1536×1024 (3:2) stage that matches the paintings, paper-texture bands outside it, safe-area insets
- [ ] Bundle local fonts: one hand-lettered display face + one highly legible face for timed prompts (no Google Fonts at runtime)
- [ ] Debug overlay: current node, state values, jump-to-node, set-state (dev builds only)

## 2. Narrative core (`core/`, pure TS, fully unit-tested)

- [ ] Content schemas (zod or TS types + JSON Schema): Node, Choice, QTE, HistoricalAnchor, Character, Ending, per spec §9
- [ ] `GameState` type + initial state (all vars from §6 plus `characterId`, `tutorialCompleted`, `visitedNodes`, `choiceLog`)
- [ ] Condition/predicate language (e.g. `{ var: "suspicion", gte: 70 }`, `{ characterId: "rowan" }`, `all/any/not`)
- [ ] Effect language (add/set/clamp/addToSet), with clamping to declared ranges
- [ ] `science_puzzle` interaction kind (untimed, 3 answers, discipline, specialty bonuses, note unlocks on right *or* wrong)
- [ ] Pure reducer: `(state, event) → state` for choice / timeout / QTE success / fail
- [ ] Transition resolver + deterministic outcomes (same state + input = same result)
- [ ] `CharacterCatalog` (immutable data) + `CharacterAdvantageResolver` (timing multipliers, extra recovery, detection window, all data-driven)
- [ ] `EndingResolver` + `EndingEpilogueResolver` (4 families × 3 characters)
- [ ] **Build-time content validator + graph tests:** implement all 17 checks in [GAME_STATE.md §11](docs/GAME_STATE.md). Reachability is proved by walking legal choice, QTE and puzzle sequences, never by setting state by hand.
- [ ] Demo mode: `run_mode`, bridge cards, demo snapshot (GAME_STATE.md, Demo section)
- [ ] Generate the story graph (`.dot`/`.svg`) from content data on every build. It replaces the hand-made PDF as the living graph.

## 3. Input system (`systems/input/`)

- [ ] Standard-mapping defaults: A/Cross=CONFIRM (0), B/Circle=EVADE (1), X/Square=INTERACT (2), Y/Triangle=DEVICE (3), Menu/Options=PAUSE (9), D-pad 12–15 + left stick=NAV. Choice slots A/B/X/Y = buttons 0/1/2/3.
- [ ] "Press any button to connect" prompt (Safari only exposes a gamepad after a button press)
- [ ] Gamepad API polling loop → semantic actions `NAV_UP/DOWN/LEFT/RIGHT, CONFIRM, EVADE, INTERACT, DEVICE, PAUSE`
- [ ] Edge-triggered presses, deadzone for sticks/D-pad, monotonic `performance.now()` timing
- [ ] Calibration screen ("press the button you want for CONFIRM…") + remapping, persisted
- [ ] Keyboard mapping (desktop) and on-screen touch controls with parity
- [ ] Connect/disconnect handling; auto-pause on disconnect
- [ ] Glyph component that shows the right label for the current device

## 4. QTE system (`systems/qte/`)

- [ ] Frame-independent scheduler + timer bar (the red bar in the storyboard)
- [ ] Patterns: directional sequence, timed single press, alternating rhythm (mash), stealth move/freeze, timed decision
- [ ] Difficulty params + character modifiers (Morgan wider physical window, Rowan longer detection window, Ellis extra recovery)
- [ ] Accessibility: timer multiplier, timers off, hold-to-confirm alternative, auto-succeed option
- [ ] Success/fail dispatch to the reducer; failure leads to story outcomes, never a hard game over

## 5. Presentation (`presentation/`)

- [ ] Phaser scenes: Boot/Preload, Title, CharacterSelect, Confirm, Tutorial, StoryScene (generic node player), MontageCard, Ending, Archive/Journal
- [ ] Layered 2.5D tableau renderer: bg/mid/fg layers, slow authored camera pans, parallax, ambient loops (smoke, wind, lantern flicker)
- [ ] Paper texture + vignette post-pass; ink-wipe or page-turn transitions between panels
- [ ] DOM overlay: dialogue box, speaker name, timed choice list (4 options A/B/X/Y style), skip/fast-forward seen text
- [ ] Character portraits with expression swaps (neutral / smile / concerned, as in the selection board)
- [ ] Chapter title cards with date and place (hand-lettered style)
- [ ] Journal/"field notes" UI: historical records collected, fact vs. dramatization labels
- [ ] Pause menu, settings (volume categories, text size, contrast, reduced motion, timers), save/load
- [ ] Recap screen at the end: key choices made + ending + character epilogue

## 6. Persistence (`storage/`)

- [ ] IndexedDB save slots with `schemaVersion`, `contentVersion`, `currentNodeId`, `state`, `visitedNodes`, `choiceLog`, `timestamp`
- [ ] Atomic write + last-good backup; autosave at node boundaries, chapter exits, `visibilitychange`
- [ ] Save migrations scaffold
- [ ] JSON export/import (iPad can evict storage)

## 7. Offline / PWA (`offline/`)

- [ ] Web app manifest (landscape, standalone, icons, splash)
- [ ] Service worker precaching a versioned asset manifest generated at build time (Workbox or hand-rolled)
- [ ] "Ready to play offline" only after verifying every mandatory asset is in cache
- [ ] Controlled update flow (never swap assets mid-scene)
- [ ] Audio unlock after first user gesture (Safari)
- [ ] Static HTTPS hosting for install (GitHub Pages / Netlify / Cloudflare Pages)

## 8. Content authoring (one data file per beat)

Follow the v0.3 flow: Title → Select → Tutorial → Fracture → Gonzales → Béxar → Alamo → Montage → San Jacinto → Ending.

- [ ] **Tutorial** (≤90 s, skippable on replay): move, choose, one practice QTE
- [ ] **P0 Fracture:** cover-identity choice (Louisiana / confused / run / truth), detection-escape QTE
- [ ] **C1 Gonzales, Oct 2 1835:** help cannon / supplies / hide & observe / approach Mexican troops; cannon or escape QTE
- [ ] **C2 Béxar, Dec 1835:** escort family / warn soldiers / give supplies / refuse; street-stealth QTE; sets `family_trust`, `shelter_available`
- [ ] **C3 Alamo, Feb 23–Mar 6 1836:** courier choice (emotional centerpiece); Rowan-specific empathy option; siege escape QTE; sets `courier_fate`
- [ ] **Historical montage, Mar 1836:** Declaration (dated flashback card), Goliad (aftermath), Runaway Scrape; one pivotal civilian choice + river-crossing QTE; Morgan-specific wagon option
- [ ] **C5 Road to San Jacinto:** knowledge claim (credible / doubted / exposed); recon stealth QTE; Ellis-specific talk-past-guard option
- [ ] **C6 Eighteen Minutes, Apr 21 1836:** companion choice (help / leave / hide & activate / give device); multi-stage extraction QTE
- [ ] **Endings:** Stuck / Home Early / Observer / Protector / Stranded cards + 15 character epilogue lines (Home Early reuses `x01_end_observer`; Stuck uses the scene picture with an effect)
- [ ] **Science puzzles** (critical requirement): 6 chemistry + 3 biology/physics, per GAME_STATE.md §5b, each with a Science Notebook card labeled "Known in 1836?"; science cue icons (flask / leaf / lever)
- [ ] Science moments use the exact player text, hints and accessibility rules in GAME_STATE.md §5c (grade 5–6 reading level, 2 tries, lab hints, read-aloud, "Try it with an adult")
- [ ] Science teacher review of every Science Notebook card (accuracy, grade level, safety wording)
- [ ] Delayed callbacks: saved courier or helped family reappears later (at least 2)
- [ ] Each character: ≥2 visibly different dialogue/interaction moments (acceptance gate #3)
- [ ] Historical anchor entries: date, place, summary, sources, review status, "fictionalized" flag
- [ ] Mark a short 8–12 min demo path through the graph

## 9. Art & audio production

- [x] Style guide, character descriptions and AI prompts → [ART_GUIDE.md](ART_GUIDE.md)
- [x] Ready-to-paste prompts for all 94 images → [ART_PROMPTS.md](ART_PROMPTS.md) (regenerate with `python3 tools/build_art_prompts.py`)
- [x] API generator: `tools/generate_art.py` (OpenAI `gpt-image-2.6-sunburst`, ~6¢/image). Drafts go to `art/drafts/`, and `promote` copies reviewed ones to their final path. The key comes from the environment and is never stored in this repo.
- [ ] Generate the 56 MVP images in ART_GUIDE.md §8A (characters first, using the locked references in `art/reference/`); the 38 optional images come after
- [ ] Asset spec: resolution, layer naming, export format (WebP/AVIF + PNG fallback), texture-memory budget per scene
- [ ] UI kit: stamped field-note panels, choice cards, timer bar, button glyphs, chapter cards
- [ ] Audio: sparse score cues, ambient beds per location, UI confirm/tension SFX, all local (AAC/MP3 for Safari)

## 10. QA & acceptance (spec §13 / §19)

- [ ] Full run ≤30 min in normal mode; all 3 characters start to finish
- [ ] All 4 endings reachable for each character (automated + manual)
- [ ] Offline test: install → Airplane Mode → cold launch → play → save → relaunch → restore
- [ ] Controller + touch tested on the target iPad in standalone mode
- [ ] Accessibility: every timed event completable with accessible settings
- [ ] Performance: steady frame pacing during QTEs, memory within budget on the target iPad
- [ ] Historical review sign-off; archive clearly separates fact from dramatization
- [ ] Classroom playtest + tuning (suspicion and risk thresholds, QTE difficulty)

---

## Suggested build order (maps to spec milestones)

1. **M0:** Setup (§1) → input prototype on the real iPad + controller (§3) → offline install proof with one placeholder scene (§7)
2. **M1 vertical slice:** core engine (§2) + QTE (§4) + StoryScene/dialogue (§5) + saves (§6) → polished Character Select + Tutorial + Fracture + Gonzales (~5 min, 2 branches, 3 QTE types)
3. **M2 narrative alpha:** author all remaining beats with placeholder art; endings and graph tests green
4. **M3 art & history beta:** real art and audio, historical review, accessibility pass
5. **M4 release candidate:** offline regression, controller matrix, performance on device, classroom playtest
