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


**Questions from the build review (2 Dec 2026)** — on 3 Dec 2026 the student chose "use all suggested answers"; the ones that still need a particular person stay open. — from [the judge's plan](docs/reviews/implementation/JUDGE_PLAN.md) §2. Nothing here changes until someone answers. Checklists for people are in [docs/checklists/](docs/checklists/README.md).

- [x] **D1** If you end early, the history cards tell you that prisoners were killed at Goliad and that soldiers who were trying to surrender were killed at San Jacinto. Should the game warn you first and let you skip those two sentences, like it does before the Alamo? *Suggested: Yes. Show the same warning card before the first history card when content notes are on. If the player picks "Skip the hardest part", hide just those two sentences. No new words. A parent or teacher reads the card text either way.* **Answer (3 Dec 2026): suggested answer — applied: a war-and-loss card before the history cards; "Skip the hardest part" hides the Goliad and San Jacinto killing sentences.**
- [ ] **D2** At the checkpoint, when time is too shaky to keep going, Dr. Vega first says "Or you can stay" and then says you can't. What should she say instead? *Suggested: When Time Ripples are 40 or more: drop "Or you can stay, and see how this ends." and the "Your call" line, and use a prompt that only offers going home. Someone who owns the script writes the exact words. Until then leave the code as it is.* **Answer (3 Dec 2026): suggested answer — partly applied: at 40+ Dr. Vega no longer offers staying; the prompt wording still needs the script owner.**
- [x] **D3** If you were sent home because time was shaky, should Dr. Vega still say "That was brave, and it was smart"? *Suggested: Only say it when the player chose to go home (Time Ripples under 40).* **Answer (3 Dec 2026): suggested answer — applied.**
- [x] **D4** Morgan answers the bandage puzzle with the 🌀 "germs" answer on her first try. Does Jonah's trust go up by 1 or by 2? *Suggested: 1 (matches the script). Today the game gives 2.* **Answer (3 Dec 2026): suggested answer — applied: +1.**
- [x] **D5** If one big choice jumps you straight past the limit and you get Stuck, should you still see the "compass is shaking" warning first? *Suggested: No. The Stuck scene already explains it. Keep as built.* **Answer (3 Dec 2026): suggested answer — kept as built.**
- [x] **D6** In the demo, if you get Stuck after the Alamo, you miss the "Earlier: Béxar" card and its record. Is that OK? And "No retry" on the battery puzzle: does it mean no third try, or no second try? *Suggested: OK to miss the card. "No retry" means no third try (as built).* **Answer (3 Dec 2026): suggested answer — kept as built.**
- [x] **D7** When you retry a multi-step action scene, should it get easier the same way everywhere (fewer steps and fewer button presses)? *Suggested: Leave as built and decide after the timed playtest.* **Answer (3 Dec 2026): suggested answer — kept as built; revisit after the timed playtest.**
- [ ] **D8** The builder wrote some small screen words that aren't in the script ("✓ Right", "✗ Wrong", "Here's why:", "Found in any journey", recap science lines, settings words, error messages, the slot name "Checkpoint", what a locked Archive row says). Are these OK, or do you want different words? *Suggested: Engineering makes one page listing every such word (FIX-10). The student and a parent tick or change each one.* **Answer (3 Dec 2026): suggested answer — page made (docs/generated/ui_words.md); student and parent still tick the words.**
- [x] **D9** With "Hold to confirm" on, the action scene still says "Tap left, right, left, right." What should it say? *Suggested: Keep the first word ("Push!", "Heave!", "Pull!") and swap the rest for "Hold to fill the bar."* **Answer (3 Dec 2026): suggested answer — applied.**
- [x] **D10** The tutorial says "Move with the left stick or D-pad" even if you're using touch or a keyboard. Should the words change to match what you're playing with? *Suggested: Yes: keep the script line for controllers and add a touch line and a keyboard line, written by the script owner.* **Answer (3 Dec 2026): approved the builder's touch and keyboard wording (tutorial tips, practice prompt, title controller line); the game shows the wording for the device in use.**
- [ ] **D11** The Alamo scene says "fewer than two hundred" defenders; the Archive says "about 200". Which one? *Suggested: Ask the history teacher; make both say the same.* **Answer (3 Dec 2026): suggested answer — waiting for the history teacher.**
- [x] **D12** The San Jacinto history card ends "That's how it ended. You still learned it." right after the line about the killing. Keep it, move it, or change it? And should the first history card get a date line? *Suggested: Move that closing line to its own beat after the card; add the date line "Spring 1836". Script owner confirms.* **Answer (3 Dec 2026): suggested answer — applied (closing line is its own beat; date line "Spring 1836" added); script owner can still reword.**
- [x] **D13** "The window flickers shut. But the compass still blinks." is said twice in a row when the escape fails (once in each script file). Which one stays? *Suggested: Keep it in the Stranded scene (`08`), drop it from the failed-escape branch (`07`).* **Answer (3 Dec 2026): suggested answer — applied.**
- [x] **D14** Four small places where the game differs from the script: the C3 exit line always shows; one narration line became part of a question; "RIDER 2" is shown as "Rider"; the ink-puzzle small print is shown as narration. OK? *Suggested: Yes to "Rider" and the ink small print. Put the other two back to match the script.* **Answer (3 Dec 2026): suggested answer — applied: the C3 exit line shows only after skipping; the Goliad survivor narration is its own line again.**
- [x] **D15** Now that the game's content files are the source of truth for the script, should CLAUDE.md's "which document wins" list say so? *Suggested: Yes; the owner (or the engineer, with a clear yes) edits that one line.* **Answer (3 Dec 2026): suggested answer — applied.**

- [ ] **D16** Two "Try it with an adult" sentences are 16 words; the reading rule says 15 (CHEM_INK "An adult presses the paper…", CHEM_BATTERY "Push a copper coin…"). They're locked science text. Shorten them? *Suggested: science teacher decides.* **Answer (3 Dec 2026): suggested answer — waiting for the science teacher.**
- [x] **D17** The bandage puzzle (CHEM_WOUNDS) can never end in ✗: it has one wrong answer and one 🌀 answer (which counts as right). So its ✗ line never shows, and validation check 15 can't be met. Add a second wrong answer, or accept it? *Suggested: accept it and note the exception in GAME_STATE §11.* **Answer (3 Dec 2026): suggested answer — applied: exception noted in GAME_STATE §11 check 15.**
- [x] **D18** The final escape's scripted lines ("Not yet it doesn't. Boosting the signal. Go again!") now replace the general "The lab is boosting the signal" notice. OK? *Suggested: yes.* **Answer (3 Dec 2026): suggested answer — kept as built.**
- [x] **D19** When the final escape has fewer steps than its five prompts, the last step always shows the last prompt ("JUMP!"). OK? *Suggested: yes.* **Answer (3 Dec 2026): suggested answer — kept as built.**
- [ ] **D20** The validator's rough time estimate is longer than the targets (short game 19–37 min vs about 14). *Suggested: wait for the timed playtest (checklist timed_run.md) before cutting more.* **Answer (3 Dec 2026): suggested answer — waiting for the timed playtest.**
- [x] **D21** Should buttons show 🌀 on the choices and answers that raise Time Ripples? *Owner's request (4 Dec 2026): no — it's too obvious, so players avoid them. Say it after the choice instead.* **Answer (4 Dec 2026): applied. Buttons have no 🌀; a 🌀 toast follows a ripple choice and a 🌀 answer shows 🌀 on its result. The tutorial tip now says "You'll see a 🌀 after a choice that causes ripples."**
- [x] **D22** Secret journal page (owner's design, 4 Dec 2026): 4+ first-try ⭐s and an Observer or Protector ending show one journal page before the recap — the owner's campfire drawing, *A Night Without Running*, a history fact and the 🏅 Master Historian badge; others get a hint. **Built (4 Dec 2026) with the suggested fact and badge. Picture (6 Dec 2026): the owner chose an AI-made pencil sketch of the three girls (`tools/generate_campfire.py`) in place of their own drawing. Signed off (7 Dec 2026): the history teacher checked the fact, the parent OKed the words.**
- [x] **D23** Science puzzles match the class assignment (owner, 4 Dec 2026): elements vs compounds, counting atoms (subscript, coefficient, capital letters, periodic table), physical vs chemical changes, conservation of mass with one balanced equation. **Built (4 Dec 2026):** four puzzles rewritten in place (tutorial, Gonzales, Béxar, Runaway Scrape), the battery puzzle is now a **counting screen** for 4Fe + 3O₂ → 2Fe₂O₃, every chemistry puzzle has a 📋 button for the **whole periodic table**, and the lines after four puzzles were adjusted to fit. Words in GAME_STATE §5c. **Signed off (7 Dec 2026): the science teacher checked the cards and definitions, the history teacher OKed the "Known in 1836" notes, the parent OKed the words.**
- [x] **D24** Gold secret page (owner, 6 Dec 2026): a ⭐ on every science question met, a good Part 2 ending and never caught (not questioned by Captain Reed, compass never seen) turns the D22 page gold with the 🏆 Unseen Scientist badge. The goal is said in the tutorial and on the compass screen; right answers say how they helped and count ⭐s. **Built (6 Dec 2026). Signed off (7 Dec 2026): the parent OKed the words and the badge name.**
- [x] **D25** Companion guide *How we made Texas: Fractured Time* (owner, 7 Dec 2026): a 9-page themed PDF for middle schoolers about directing AI helpers, opened from a 📖 link on the title screen (in-game page viewer plus "Save the PDF"; works offline). Source `docs/guide/guide.html`, rebuilt with `npm run guide`. Red-teamed from four angles (middle-school language, accuracy, message, design) and judged; the judge's changes are in. **Team's answers (7 Dec 2026), now in the guide:** Grace wrote the game plan and AI helped flesh it out; Grace designed the three girls and iterated with AI until they came out the same across sessions; the game was Grace's work, with feedback and playthroughs from Ana Sophia and Jude, who had other roles in the project; the 100+ pictures were made together with AI. The guide doesn't name who spotted the fake signature. The owner said to publish (7 Dec 2026). **Owner's changes the same day:** the guide doesn't mention teachers (parental guidance instead), and credits Ana Sophia and Jude with high-level guidance and early requirements.

**Still open**
- [x] Tested on the real iPad by the team (7 Dec 2026). The team decided the credits don't need to mention AI.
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
