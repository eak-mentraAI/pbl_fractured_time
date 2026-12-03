# Judge's verdict and gap-closing plan (2 Dec 2026)

Judge: AI review agent (read-only apart from this file). Branch `implement-game`.

I read the five red-team reports (`01_rules` … `05_verification`), CLAUDE.md, the implementation plan, the tech spec, GAME_STATE.md (§0, §4, §5 checkpoint and San Jacinto, §5c, §5d, §7, §11) and TODO.md §0.

**What I checked myself**

- `npx tsc --noEmit` is clean and `npx vitest run` passes 150 of 150 (with the locally built asset index present).
- Read the code behind these claims and found them true: ending buttons (`src/core/endings.ts:134-145`), the escape retry (`src/core/engine.ts:383-395`), character window multipliers (`src/core/qteRules.ts:44-58`, `src/systems/qte/patterns.ts:255,304`), the save-slot pick (`src/app/Director.ts:235-243`), the checkpoint lines (`src/content/chapters/08_endings.ts:41-46` against `docs/script/08_endings.md:26-41`), history cards (`09_cards.ts`), the speech voice fallback (`src/systems/speech/index.ts:45-51`), the build and check scripts (`package.json`), `.gitignore` (cut-outs and the asset index are ignored), no `.github/` folder, and `bg`/`cast` typed as `string` in `schema.ts`.
- Not re-run by me: the Playwright screenshots (report 04), the exact-state walk numbers and the precache `revision: null` count (report 05), and the fake-DOM proofs (report 03). I accepted them because the code I read agrees with them.

**Overall:** no finding breaks a hard rule about art, and the science text and archive wording are exact. The real gaps are: one way to lose a saved game, several input-timing traps, a handful of small rules mismatches, pictures that would never update on an installed iPad, and tests that prove less than they claim. Two story-text problems (history cards, checkpoint lines) need a person before anyone touches them.

**Counts after merging duplicates**

| Bucket | Count |
|---|---|
| Fix now (engineering) | 48 |
| Needs a person's decision | 15 |
| Person-only 🧑 checklist steps | 13 |
| Rejected or no action | 6 |

Finding IDs below are `report-finding`, for example `03-F1` is finding F1 in `03_code.md`.

---

## 1. Verdict on every finding

### Report 01 — rules

| ID | Verdict | Reason | Bucket |
|---|---|---|---|
| 01-F1 ending buttons | Confirm (medium) | §7 lists buttons by ending; code keys on `return_window`, so C6 Y Stranded and end-of-game Stuck get the wrong buttons. | Fix now |
| 01-F2 easy retry after lab boost | Confirm (medium) | §5 S2 defines "difficulty" as the formula value; code reuses the boosted 1. | Fix now |
| 01-F3 double 🌀 toast | Confirm (low), merged with 01-F4 | §4: changes in one scene add up into one toast. | Fix now |
| 01-F4 toast wording differs from script | Confirm (low) | The script's named toasts exist; show them in place of the generic one. No new words. | Fix now |
| 01-F5 wrong battery fail line | Confirm, **upgrade to medium**, merged with 02-M5 | A wrong story line is shown; §4 says conditions read the state before effects. | Fix now |
| 01-F6 failed tries missing from `qteLog` | Confirm (low) | §7 recaps are built from the logs, so the logs must be complete. | Fix now |
| 01-A1 Morgan + 🌀 gives trust +2 | Confirm as unclear | Rules table reads as +2, script reads as +1. | Person |
| 01-A2 ⭐ on a 🌀 answer | **Reject** | Both halves are in the rules: §5c gives ⭐ for a first-try right answer, §7 leaves 🌀 answers out of the recap. | — |
| 01-A3 character "window" bonus doesn't reach the reaction window / hit zone | **Upgrade to Fix now (medium)** | §5d has one "window" formula. The code already scales the reaction window and hit zone by the settings multiplier but not the character one, so Rowan's and Morgan's headline bonus barely works. | Fix now |
| 01-A4 retry easing differs between two staged QTEs | Downgrade (low) | QTE numbers are tunable in playtest (§0 clarifications). | Person |
| 01-A5 no ripple warning when the same step ends the run | Confirm as unclear (low) | The rules don't say. | Person |
| 01-A6 autosave at `S2_ENTRY` | **Reject** | Matches §5 S2 ("Autosave to the San Jacinto slot"). | — |
| 01-A6 demo Stuck at checkpoint skips the Béxar card; battery "No retry" | Confirm as unclear (low) | Rules gap. | Person |

### Report 02 — content

| ID | Verdict | Reason | Bucket |
|---|---|---|---|
| 02-H1 history cards show the killings with no content note | Confirm (high) | True, but the rules only put notes before C3 and M2, and the card words are script text. Changing either needs a yes. | Person |
| 02-H2 checkpoint lines contradict at 40–59 | Confirm (high) | The script has the same clash. The code also made "Your call…" conditional, which is a quiet script change. | Person |
| 02-M1 staged QTE prompts joined into one string | Confirm (medium) | Presentation bug; the per-stage words already exist. | Fix now |
| 02-M2 scripted escape-fail lines dropped | Confirm (medium) | `docs/script/07_san_jacinto.md:208-212` has the lines; the engine shows a generic notice. | Fix now |
| 02-M3 every archive paragraph labelled "✔ Fact" | Confirm (medium) | "Still debated" is not a fact label. Fixable without new words. | Fix now |
| 02-M4 right answer never shown after two wrong tries | Confirm (medium) | §5c: "then the answer is explained". Engine already sends `correctSlot`. | Fix now |
| 02-M5 | Merged into 01-F5 | Same bug. | Fix now |
| 02-M6 developer-written UI words | Confirm (medium) | Needs a reader's yes. "Turn your iPad sideways" is from TECH_SPEC §4, so that one is fine. | Person (+ engineering prepares the list) |
| 02-L1 quote-mark style | **Reject** | Typography only; wording is exact. | — |
| 02-L2 "fewer than two hundred" vs "about 200" | Confirm (low) | History wording. | Person (history teacher) |
| 02-L3 italics dropped | Confirm (low) | The renderer should show the script's emphasis; no text change. | Fix now |
| 02-L4 glib last line on San Jacinto card; no date line on card 1 | Confirm (low) | Story text. | Person |
| 02-L5 "brave and smart" praise when forced home | Confirm (low) | Story text; goes with 02-H2. | Person |
| 02-L6 same line twice in a row | Confirm (low) | The script itself has it in both `07:215` and `08:221`. | Person |
| 02-L7 empty "Here's why:" | Confirm (low) | Hide the heading when there is nothing under it. | Fix now |
| 02-L8 physics puzzle shows 🧪 | Confirm (low) | Rules say flask for chemistry, lever for physics. | Fix now |
| 02-L9 gunpowder-drying text | Confirm | Locked §5c text; only a science teacher can clear it. | 🧑 |
| 02-L10 four documented script deviations | Confirm (low) | Each is a small script change that nobody approved. | Person |

### Report 03 — code

| ID | Verdict | Reason | Bucket |
|---|---|---|---|
| 03-F1 loading a shared save overwrites another journey | Confirm (**high**) | Code picks the newest same-girl slot before an empty one, with no question. Lost progress on a shared classroom iPad. | Fix now |
| 03-F2 keys stay "held" after pause mid-QTE | Confirm (medium-high) | Causes an unfair QTE fail. | Fix now |
| 03-F3 remap capture stays armed | Confirm, merged with 04-F3 (**high**) | Keyboard players get trapped in Settings. | Fix now |
| 03-F4 choice timer fires at once after the page was hidden | Confirm (medium) | TECH_SPEC §6.12 timer rules. | Fix now |
| 03-F5 no saves at all if IndexedDB fails | Confirm (medium) | Private-mode Safari and full disks are real on school iPads. | Fix now |
| 03-F6 mashing A picks choice A | Confirm, merged with 04-F2 (**high**) | Worst at the checkpoint, where A ends the game. | Fix now |
| 03-F7 profile writes lost on quick app close | Confirm (low-medium) | Flush on hide. | Fix now |
| 03-F8 a bad-but-valid save breaks Continue for good | Confirm (low-medium) | No try/catch around resume. | Fix now |
| 03-F9 `atMs 0` on timeouts; stale timer length | Confirm (low) | Fix with the other timer work. | Fix now |
| 03-F10 stage tweens and timers never cleaned | Confirm (low) | Slow leak over a long class session. | Fix now |
| 03-F11 music loop race | Downgrade to **deferred** | No sound files ship yet; fix inside WP-16 when audio lands. | No action now |
| 03 note: `director.test.ts` doesn't test the Director | Confirm | Folded into the tests for FIX-2 and FIX-3. | Fix now |

### Report 04 — player experience

| ID | Verdict | Reason | Bucket |
|---|---|---|---|
| 04-F1 high contrast: white on cream | Confirm, **downgrade critical → high** | Only with the high-contrast setting on, but then the science result can't be read at all. Merged with 04-F14. | Fix now |
| 04-F2 | Merged into 03-F6 | | Fix now |
| 04-F3 | Merged into 03-F3 | | Fix now |
| 04-F4 timers and input still run behind the portrait card | Confirm (high) | TECH_SPEC §4 makes the card required; it must also pause play. | Fix now |
| 04-F5 text ×1.5 hides the character art | Confirm (medium-high) | §14 text size must work on every screen. | Fix now |
| 04-F6 recap and science result open scrolled to the bottom; recap has no Read to me | Confirm (medium-high) | The verdict is the first thing a player must see. | Fix now |
| 04-F7 no Back button on character select | Confirm (medium) | §7: touch has a control for every action. | Fix now |
| 04-F8 controller can't scroll Field Notes / Recap | Confirm (medium) | §14: everything reachable by controller. | Fix now |
| 04-F9 🔊 buttons are 44 px | Confirm (medium) | TECH_SPEC §4: 56 px minimum. | Fix now |
| 04-F10 text under 20 px | Confirm (medium) | TECH_SPEC §4: body text never below 20 px. | Fix now |
| 04-F11 hold-to-confirm still says "Tap left, right…" | Confirm (medium) | The prompt is content text. | Person |
| 04-F12 "Enter" overflows the glyph box | Confirm (medium) | Layout. | Fix now |
| 04-F13 control hints say controller words; touch has no fast-forward | Split | Tutorial lines are script text (Person). The fast-forward tip and a touch fast-forward control are UI (Fix now). | Both |
| 04-F14 | Merged into 04-F1 | | Fix now |
| 04-F15 QTE bars have no labels | Confirm (low) | Use icons, so no new words. | Fix now |
| 04-F16 faint 3-2-1 | Confirm (low) | | Fix now |
| 04-F17 ending focuses "Replay"; B does nothing | **Reject** | Button order matches §7; the accidental press is covered by the 03-F6 guard. | — |
| 04-F18 touch shows A/B/X/Y letters | Confirm (low) | TECH_SPEC §7: no glyphs for touch. | Fix now |
| 04-F19 locked Archive rows show only 🔒 | Confirm (low) | Needs new words; goes on the UI-words list (02-M6). | Person |

### Report 05 — tests, offline, process

| ID | Verdict | Reason | Bucket |
|---|---|---|---|
| 05-F1 changed pictures never update on an installed iPad | Confirm (**high**) | The student will repaint art; an installed app must pick it up. | Fix now |
| 05-F2 walker de-duplication hides real runs | Confirm (**high**) | CLAUDE.md's reachability rule depends on this walk being honest. No actual rule break was found, so not a release blocker today. | Fix now |
| 05-F3 fresh clone fails `check`; ships without cut-outs | Confirm (**high**) | Nobody else can build it. Committing the cut-outs still needs a person's approval. | Fix now (+ 🧑) |
| 05-F4 §11 checks missing or weak | Confirm (medium) | WP-10's "done when" says checks 1–16 pass. | Fix now |
| 05-F5 walker has no tests | Confirm (medium) | Fix with 05-F2. | Fix now |
| 05-F6 e2e tests prove less than their names | Confirm (medium) | | Fix now |
| 05-F7 build doesn't validate; no CI | Confirm (medium) | TECH_SPEC §15: validate runs on every build. Deploy waits on the hosting decision. | Fix now (check only) |
| 05-F8 purity test has holes | Confirm (medium) | Hard rule: core and content are pure. | Fix now |
| 05-F9 wrong asset name isn't a compile error | Confirm (medium) | TECH_SPEC §12 promises this. | Fix now |
| 05-F10 done-when items not met | Confirm (medium) | Test pages, per-girl demo run, settings evidence. | Fix now |
| 05-F11 process notes | **No action** for branch shape and the checked user decision. The CLAUDE.md order-of-documents update is the owner's file. | Person (one small item) |
| 05-F12 small items | Confirm (low), but **upgrade the speech voice fallback to medium** | `en[0] ?? voices[0]` can pick a network voice, which breaks "offline means offline" and sends story text off the device. | Fix now |
| 05 list: person-only steps have no checklist in the repo | Confirm | The plan says "prepare a checklist and hand over". | Fix now (write it) + 🧑 (do it) |

---

## 2. Needs a person's decision

Nothing here gets changed until someone answers. The "default" is what the engineer does if the answer is "you choose".

| # | From | Question in plain words | Recommended default |
|---|---|---|---|
| D1 | 02-H1 | If you end early, the history cards tell you that prisoners were killed at Goliad and that soldiers who were trying to surrender were killed at San Jacinto. Should the game warn you first and let you skip those two sentences, like it does before the Alamo? | Yes. Show the same warning card before the first history card when content notes are on. If the player picks "Skip the hardest part", hide just those two sentences. No new words. A parent or teacher reads the card text either way. |
| D2 | 02-H2 | At the checkpoint, when time is too shaky to keep going, Dr. Vega first says "Or you can stay" and then says you can't. What should she say instead? | When Time Ripples are 40 or more: drop "Or you can stay, and see how this ends." and the "Your call" line, and use a prompt that only offers going home. Someone who owns the script writes the exact words. Until then leave the code as it is. |
| D3 | 02-L5 | If you were sent home because time was shaky, should Dr. Vega still say "That was brave, and it was smart"? | Only say it when the player chose to go home (Time Ripples under 40). |
| D4 | 01-A1 | Morgan answers the bandage puzzle with the 🌀 "germs" answer on her first try. Does Jonah's trust go up by 1 or by 2? | 1 (matches the script). Today the game gives 2. |
| D5 | 01-A5 | If one big choice jumps you straight past the limit and you get Stuck, should you still see the "compass is shaking" warning first? | No. The Stuck scene already explains it. Keep as built. |
| D6 | 01-A6 | In the demo, if you get Stuck after the Alamo, you miss the "Earlier: Béxar" card and its record. Is that OK? And "No retry" on the battery puzzle: does it mean no third try, or no second try? | OK to miss the card. "No retry" means no third try (as built). |
| D7 | 01-A4 | When you retry a multi-step action scene, should it get easier the same way everywhere (fewer steps and fewer button presses)? | Leave as built and decide after the timed playtest. |
| D8 | 02-M6, 04-F19 | The builder wrote some small screen words that aren't in the script ("✓ Right", "✗ Wrong", "Here's why:", "Found in any journey", recap science lines, settings words, error messages, the slot name "Checkpoint", what a locked Archive row says). Are these OK, or do you want different words? | Engineering makes one page listing every such word (FIX-10). The student and a parent tick or change each one. |
| D9 | 04-F11 | With "Hold to confirm" on, the action scene still says "Tap left, right, left, right." What should it say? | Keep the first word ("Push!", "Heave!", "Pull!") and swap the rest for "Hold to fill the bar." |
| D10 | 04-F13 | The tutorial says "Move with the left stick or D-pad" even if you're using touch or a keyboard. Should the words change to match what you're playing with? | Yes: keep the script line for controllers and add a touch line and a keyboard line, written by the script owner. |
| D11 | 02-L2 | The Alamo scene says "fewer than two hundred" defenders; the Archive says "about 200". Which one? | Ask the history teacher; make both say the same. |
| D12 | 02-L4 | The San Jacinto history card ends "That's how it ended. You still learned it." right after the line about the killing. Keep it, move it, or change it? And should the first history card get a date line? | Move that closing line to its own beat after the card; add the date line "Spring 1836". Script owner confirms. |
| D13 | 02-L6 | "The window flickers shut. But the compass still blinks." is said twice in a row when the escape fails (once in each script file). Which one stays? | Keep it in the Stranded scene (`08`), drop it from the failed-escape branch (`07`). |
| D14 | 02-L10 | Four small places where the game differs from the script: the C3 exit line always shows; one narration line became part of a question; "RIDER 2" is shown as "Rider"; the ink-puzzle small print is shown as narration. OK? | Yes to "Rider" and the ink small print. Put the other two back to match the script. |
| D15 | 05-F11 | Now that the game's content files are the source of truth for the script, should CLAUDE.md's "which document wins" list say so? | Yes; the owner (or the engineer, with a clear yes) edits that one line. |

Already-open decisions that the reports ran into again (no new question): where to host, target iPad model, story invention 7, whether to keep demo mode.

---

## 3. Person-only 🧑 checklist

Engineering writes these up as tick-lists in the repo (FIX-10). A person does them.

| # | Step | From |
|---|---|---|
| P1 | Look at the 9 body cut-outs on the contact sheet (dark and light background) and approve them, so they can be committed. | WP-02, 05-F3 |
| P2 | Pick the target iPad model and iPadOS version. | plan, 05 |
| P3 | On the real iPad, in Safari and as a home-screen app, with an Xbox and a PlayStation controller: connect prompt, right glyphs, remapping, Home/Share untouched. | WP-03, check 17, 04 |
| P4 | Read-to-me on the iPad: a voice is found, 🔊 hides if none, first speech starts on a tap, long text is split, silent switch behaviour. | check 17, 04 |
| P5 | Safe-area edges (notch / home bar) on the iPad in landscape. | 04 |
| P6 | Install, turn on Airplane Mode, launch, play, save, reopen. | WP-04 |
| P7 | Play the M1 slice on the iPad, offline, with a controller; write down feedback. | M1 exit |
| P8 | One timed human run: full game 30 minutes or less, demo about 13, short game about 14. | M2 exit, check 7 |
| P9 | History teacher reads the history lines and cards (including D1, D11, D12). | WP-18, TODO §0 |
| P10 | Science teacher reads all 7 science moments, with a special look at the gunpowder-drying text; confirms "no biology moment" is OK. | 02-L9, WP-18 |
| P11 | Student and parent read the v3 script scenes, answer the story inventions (including number 7) and the questions in section 2. | TODO §0 |
| P12 | Choose and license the sound files. | WP-16 |
| P13 | Performance on the target iPad (start time, smooth action scenes); choose hosting before release. | WP-19, WP-20 |

---

## 4. Gap-closing plan for "Fix now"

Ten work items, in order. Each is one branch and pull request. `npm run check` stays green at every step. **No item changes story text, science text or a rule**; where a fix needs words, it reuses words already in the script.

### FIX-1 — A fresh copy of the project builds and checks

| | |
|---|---|
| Closes | 05-F3, 05-F9, 05-F8, 05-F7 (build half), 05-F12 (leftover `tools/walk_one.ts`; duplicate `src/offline/csp.ts`) |
| Files | `package.json`, `tools/build_assets.mjs`, `tools/validate.ts`, `src/content/schema.ts`, `tests/unit/boundary.test.ts`, `eslint.config.*`, `src/offline/csp.ts`, `index.html` |
| Change | Add a `pretypecheck`/`precheck` step that generates `src/content/generated/assets.ts` (index only, fast) so a clean clone can typecheck. Type `stage.bg`, `cast[].asset` and every other art field as `AssetId`. Make validate check art against the **shipped** list, and make `npm run assets` print a loud warning naming each missing cut-out (the portrait-card fallback stays). `build` runs `validate` first. Purity test and lint also catch `import 'phaser'`, `import('…')`, `globalThis.window` and template-string URLs. Keep one CSP source and test that `index.html` matches it. Delete `tools/walk_one.ts`. |
| Done when | A script does a fresh clone into a temp folder and `npm ci && npm run check` exits 0. A unit test compiles a fixture with a misspelled asset ID and expects a type error. Boundary test has planted fixtures for each of the four new import shapes and fails on each. `npm run build` fails when a validation error is planted. |
| Risk | Low. The cut-outs still can't be committed until P1; until then a fresh clone uses portrait cards and says so. |

### FIX-2 — Never lose or break a saved game

| | |
|---|---|
| Closes | 03-F1, 03-F5, 03-F7, 03-F8, 03 note (Director untested) |
| Files | `src/app/Director.ts`, `src/app/main.ts`, `src/storage/index.ts`, `tests/unit/director.test.ts`, `tests/unit/storage.test.ts` |
| Change | Loading the checkpoint or San Jacinto save: use an empty slot first; if none, show the existing overwrite-confirm screen; never pick silently. Write the shared checkpoint / San Jacinto slots only when the run **moves into** those nodes, not on load. Wrap `resume` in try/catch: on failure restart the chapter, then try the backup, then show a message and leave the title screen usable; Continue skips a save that failed. Re-stamp the time on import. In-memory save store plus a visible notice when IndexedDB can't open; reopen on `terminated`. Flush the profile debounce on `visibilitychange → hidden`. |
| Done when | New Director tests using a fake DOM harness and the **real** Director: (a) older Rowan run in slot 2, slots 1 and 3 empty, load checkpoint → slot 2 unchanged; (b) all slots full → confirm screen appears, nothing written before yes; (c) loading a checkpoint save does not rewrite the shared slot or show "Checkpoint saved"; (d) a save that throws on resume → chapter restart or message, and Continue still works afterwards; (e) store whose `open` rejects → game boots, notice shown; (f) profile change then hide → profile persisted. |
| Risk | Medium. Slot logic is easy to get subtly wrong; test (a)–(c) before touching anything else. Any new notice wording goes on the D8 list. |

### FIX-3 — Buttons and timers only act when the player means it

| | |
|---|---|
| Closes | 03-F6 + 04-F2, 03-F2, 03-F3 + 04-F3, 03-F4, 04-F4, 03-F9 |
| Files | `src/presentation/ui/Play.tsx`, `Science.tsx`, `Overlays.tsx`, `Settings.tsx`, `App.tsx`, `src/app/Director.ts`, `src/systems/input/index.ts`, `src/systems/qte/index.ts` |
| Change | Choices, science answers and yes/no prompts ignore input until fully shown, and ignore a press whose key-down began before they appeared (fresh presses only). Key-ups always reach the QTE runner; clear held keys on pause, resume and gamepad disconnect. Closing Settings or pressing B/Esc cancels a remap capture; one capture at a time; hide the remap rows when no controller is connected. Cap the choice timer's `dt` and open the pause overlay on `visibilitychange → hidden`. The Director treats portrait as an overlay: timers pause, QTE pauses and restarts, input is blocked. Timer callbacks read current values from refs, so timeouts log the real `atMs` and a mid-choice timer-length change applies cleanly. |
| Done when | Director/overlay tests with a fake clock: Enter every 70 ms through the tutorial never selects a choice; at `CHECKPOINT` a held A does nothing until released and pressed again; pause during `C1_SNEAK` with forward held, release, resume → character is not moving; open remap, close Settings, press a pad button → mapping unchanged; hide for 60 s mid-choice → timer shows the same time left; portrait → no timeout fires and no option can be chosen; timeout entry has `atMs > 0`. Playwright: the 70 ms Enter-mash run reaches the first choice with it still unanswered. |
| Risk | Medium. The "fresh press" guard must not eat a legitimate fast answer or delay the timer start (§6.12: timer starts after the question is shown and speech ends). Keep the guard tied to the reveal, not to a fixed extra wait. |

### FIX-4 — Small rules mismatches

| | |
|---|---|
| Closes | 01-F1, 01-F2, 01-F5 + 02-M5, 01-F6, 01-A3, 01-F3 + 01-F4 |
| Files | `src/core/endings.ts`, `src/core/engine.ts`, `src/core/qteRules.ts`, `src/core/toasts.ts`, `src/content/chapters/07_san_jacinto.ts`, `src/systems/qte/patterns.ts`, `tests/unit/core.test.ts`, `tests/narrative/paths.test.ts` |
| Change | Ending buttons chosen by ending and where it happened (§7): Stuck and Home Early → home only; Stranded, Protector, Observer → Replay from San Jacinto + home. Keep the formula difficulty in the QTE phase so the recovery retry after a lab boost is `max(1, formula − 1)`. Pick the `CHEM_BATTERY` ✗ line from supplies **before** the ✗ effect. Log every failed try in `qteLog` with its boost/recovery flags (additive; old saves still load). Apply the character multiplier to the reaction window (stealth) and hit zone (timed press) as well as total time, the same places the settings multiplier already reaches. A named 🌀 toast replaces the generic "🌀 Time ripples." in the same scene, using the script's wording. |
| Done when | Unit tests, all by legal play through `tests/narrative/play.ts`: buttons for each of the five endings including C6 Y and Stuck at `S2_RESOLVE_ENDING`; Ellis, C6 X, no intel, power 70 → attempts at difficulty 3, 1, 2; battery ✗ with exactly 1 supply shows the "had supplies" line; a fail-boost-fail-recovery-fail run has 3 `qteLog` rows with the right flags; Rowan's stealth spec has reaction 750 ms and Morgan's crossing hit zone 500 ms; `P0_COVER` Y, `C3_COURIER` B, `C4_AID` X, `C6` X and the `CHEM_WOUNDS` 🌀 answer each produce exactly one 🌀 toast with the script text. |
| Risk | Low to medium. 01-F2 makes one rare path a little harder and 01-A3 makes two girls' action scenes a little easier; note both for the timed playtest (P8). The walker must still prove all endings afterwards. D4 (Morgan +1 or +2) is **not** changed here. |

### FIX-5 — Offline really means offline, and updates arrive

| | |
|---|---|
| Closes | 05-F1, 05-F12 (speech voice, `verifying` flag, maskable icon, extra font files) |
| Files | `vite.config.ts`, `src/offline/index.ts`, `src/systems/speech/index.ts`, `tools/make_icons.mjs`, font imports in `src/presentation/theme` |
| Change | Set `injectManifest.dontCacheBustURLsMatching` to match only Vite's hashed file names, so every picture gets a content revision. Speech uses only `localService` voices; if none, the 🔊 button hides (already the rule). Reset `verifying` after the last failed try and show a retry. Give the maskable icon a safe zone. Ship woff2 only. |
| Done when | A build check script (run in `check` after `build`, or in CI) reads the generated precache list and fails if any un-hashed URL has `revision: null`; changing one byte of one picture changes its revision. Unit test: voices list with only non-local English voices → `available` is false. Unit test: 30 failed verifications → state is "not ready, can retry". Precache size reported and still under 45 MB. |
| Risk | Medium for the precache change: test an update from the current build to the new one in Playwright (old service worker → new one → picture changes after a cold start). Icons are generated by a tool, not student art, so no art rule is touched. |

### FIX-6 — Show what the script says

| | |
|---|---|
| Closes | 02-M1, 02-M2, 02-M3, 02-M4, 02-L3, 02-L7, 02-L8 |
| Files | `src/content/qte.ts`, `src/content/schema.ts`, `src/content/chapters/07_san_jacinto.ts`, `src/core/engine.ts`, `src/presentation/ui/Qte.tsx`, `Science.tsx`, `FieldNotes.tsx`, `Dialogue.tsx`, `tools/export_script.ts` |
| Change | Staged QTEs carry a prompt per stage and show one at a time. The failed-escape branches carry the lines from `docs/script/07_san_jacinto.md:208-212` as content, shown instead of the generic notice. After two wrong tries, re-show the correct answer card (its own words, with ✓) above the explanation. Archive paragraphs that start with their own lead-in ("Still debated:", "Bigger picture:", "Based on fact:") don't also get a "✔ Fact" badge. Render the script's italics. Hide "Here's why:" when there is no explanation. Physics puzzle uses the lever/⚙️ mark. |
| Done when | `npm run export-script` output diffs clean against `docs/script/07` for the escape-fail lines. Component tests: `S_EXTRACT` shows 5 prompts in turn, never a joined string; two-wrong result shows the correct answer text; a "Still debated:" paragraph has no Fact badge; warn-only wrong answer has no empty heading; `PHYS_SOUND` shows no 🧪. Validator T2 (28 words) runs on the new per-stage prompts. |
| Risk | Low. **Stop and ask** if restoring the script-07 lines and the script-09 "Lab boost" notice would show two versions of the same message; default is the scene lines only. D13 (the doubled line) is not changed here. |

### FIX-7 — Readable and reachable for everyone

| | |
|---|---|
| Closes | 04-F1 + 04-F14, 04-F5, 04-F6, 04-F7, 04-F8, 04-F9, 04-F10, 04-F12, 04-F13 (UI half), 04-F15, 04-F16, 04-F18 |
| Files | `src/presentation/theme/base.css`, `play.css`, `screens.css`, `src/presentation/ui/focus.ts`, `Recap.tsx`, `Science.tsx`, `Menus.tsx`, `Qte.tsx`, `Play.tsx`, `text.ts`, `common.tsx` |
| Change | High contrast: `.note-card`, `.try-home`, `.feedback`, `.memorial`, HUD buttons, QTE prompt and bars, ✗/🌀/`.known` colours all meet 7:1. Text ×1.5: character-select art keeps a minimum height and panels scroll instead of clipping. Recap and science result open at the top with focus on the heading (`preventScroll`), HUD doesn't overlap; Recap gets Read to me. On-screen Back on character select. Controller/keyboard up/down scrolls long panels. 🔊 buttons 56 px. `--fs-small` and glyph text at least 20 px at Normal. Long key names ("Enter") fit the glyph box. Fast-forward tip uses the current device's glyph, and touch gets a fast-forward control (icon only). QTE bars get a clock icon and a progress icon. 3-2-1 starts fully visible. No A/B/X/Y letters for touch. |
| Done when | A Playwright accessibility spec (chromium + webkit) over title, select, dialogue, choice, science question, science result, QTE, recap, Field Notes, settings, in four modes (default, high contrast, text ×1.5, both): computed contrast ≥ 7:1 for every text node in high contrast; no text node under 20 px at Normal; every button box ≥ 56 × 56; character art visible at ×1.5; on open, the recap title and the science verdict are inside the viewport; keyboard-only can read the last line of the longest Archive record; touch-only can go back from character select and fast-forward. This spec is also the missing WP-08/13 evidence (05-F10). |
| Risk | Low. Pure CSS/UI. Any new visible words go on the D8 list first; prefer icons. |

### FIX-8 — An honest walker and the missing checks

| | |
|---|---|
| Closes | 05-F2, 05-F5, 05-F4 |
| Files | `src/core/walker.ts`, `tools/validate.ts`, `tools/graph.ts`, `tests/unit/walker.test.ts` (new), `tests/narrative/paths.test.ts`, `package.json` |
| Change | Walker key includes puzzle counts and the "took a 25-point 🌀 choice" flag; meter bands are either proved closed under every effect size in the content (a test computes this) or removed. Line-level checks (28 words, placeholders, who-you've-met, every line variant shown somewhere) run **statically over every line variant** instead of relying on which states the walk happened to keep. Add the missing checks: 6 (dead ends after a QTE fail), 7 (path completes, plus an estimated time from word count and QTE lengths against the budget), 8 (graph generated in `check`/build), 10 (word limits, 15-word sentences, Flesch-Kincaid ≤ 6, ⚠️ on every unsafe answer), 13 (C6 dominance), 4 (no Part 2 people in Part 1 epilogues), 11 and 14 from data instead of hand lists, T3 (journal text and §5e wording), T5 for story options as well as puzzles, and WP-11's "every end state has an epilogue line". |
| Done when | New `walker.test.ts` with small fixture stories, each with one **planted** fault (unreachable ending, limit reached with no 25-point choice, line only shown in a state the old key merged away, QTE-fail dead end, dominated option) and the validator catches every one. On the real content: the three lines the old walk never saw (`S2_ENTRY.05`, `PROTECTOR_SCENE.06`, `OBSERVER_SCENE.08`) are reported as seen. An exact-state walk for one girl in demo mode matches the banded walk's verdicts. `walker.ts` statement coverage ≥ 85%. Validator prints each of checks 1–16 and T1–T5 as pass/fail by number. |
| Risk | **Highest in the plan.** The exact walk is about 60× larger (688k vs 11k states for one setup), so `check` could become slow; budget it (target under 60 s) and, if needed, run the exact walk in CI only. The readability check (10) may **fail on locked §5c text**; if it does, do not edit the text: report the lines and ask (CLAUDE.md). Same for anything checks 4 or 13 turn up. |

### FIX-9 — End-to-end proof, cleanup and CI

| | |
|---|---|
| Closes | 05-F6, 05-F10, 05-F7 (CI half), 03-F10 |
| Files | `tests/e2e/offline.spec.ts`, `tests/e2e/playthrough.spec.ts`, `playwright.config.ts`, `src/presentation/stage/StageScene.ts`, dev-only test pages under `src/dev/` (not in the production bundle), `.github/workflows/check.yml` |
| Change | Offline spec: load → "Ready" → offline → reload → play to first save → reload → resume, comparing node and state; runs on WebKit; watches service-worker requests through the browser context, not just the page. Playthrough spec: full and demo runs for all three girls on WebKit with the keyboard, each asserting the ending reached; `playToEnd` fails if it runs out of steps. Dev-only input and QTE test pages (WP-03, WP-07). Stage layers kill their tweens and timer events on destroy. A GitHub Actions workflow runs `check`, `build` and e2e on every push; **no deploy step** until hosting is decided. |
| Done when | The workflow is green on the branch. Each e2e test fails when its claim is broken on purpose (go offline before "Ready"; cap steps at 10). A stage test changes scene 50 times and the tween and timer counts return to baseline. The production bundle contains no dev test page (bundle grep in the build check). |
| Risk | Low to medium: six WebKit runs add minutes to CI; use auto-succeed and fast text. Adding a workflow file is new repo configuration, so mention it in the pull request. |

### FIX-10 — Hand-over pack for people

| | |
|---|---|
| Closes | 05 "no handover checklist", 02-M6 (preparation), section 2 and section 3 of this file |
| Files | `docs/checklists/` (new): `device_ipad.md`, `cutouts.md`, `teachers.md`, `timed_run.md`; `docs/generated/ui_words.md` (generated by `tools/export_script.ts`); `TODO.md` §0 (add the 15 questions under "Needs a person") |
| Change | Write the 🧑 steps P1–P13 as short tick-lists in plain language, each with what to do, what you should see and where to write the result. Generate one page of every screen word that is not from the script, marked "from spec" or "written by the builder", for D8. Copy the section 2 questions into TODO.md §0. Do not tick any of them. |
| Done when | `npm run export-script` regenerates `ui_words.md` with no hand edits and `check` fails if it is stale. Every 🧑 item in the implementation plan maps to a line in a checklist (a small test compares the lists). |
| Risk | None to the game. These are documents the plan asks for; they contain no story changes. |

### Deferred on purpose

| Item | Why | When |
|---|---|---|
| 03-F11 music loop race | No sound files ship yet. | WP-16 |
| Deploy workflow | Hosting not chosen. | WP-20, after the decision |
| Committing `art/cutouts/` | Needs P1. | Right after approval |

---

## 5. Things to watch

1. **Story text and rules stay frozen.** D1 and D2 are the two highest-rated content findings and both are deliberately *not* in the fix list. If a fix seems to need new words, stop and add it to section 2.
2. **FIX-8 may uncover real problems** the weak walk was hiding, or fail the readability check on locked science text. Report, don't patch the text.
3. **Balance moves slightly** in FIX-4 (one retry harder, two bonuses stronger). Re-run the walker and flag it for the timed playtest.
4. **Saves:** the `qteLog` change is additive, but add a test that a save made before FIX-4 still loads.
5. **Order matters:** FIX-1 first so everything after it can be checked on a clean copy; FIX-2 and FIX-3 next because they are the only ways a player loses progress or ends the game by accident.
6. **Another session may be editing the script, rules and tech docs.** Re-read a file before changing it and stage only your own files.
