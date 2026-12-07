# Game State & Branching Rules

**Status:** design lock v3 (2 Dec 2026: **shorter game**. Part 1 / checkpoint / Part 2, the Stuck and Home Early endings, the bird and lever puzzles cut, the camp joined to San Jacinto. Decided by the user; see `TODO.md` §0). Before that: v2.1 (1 Dec 2026; rules changes RC-1 to RC-10 from `reviews/script_redteam_v2.md` approved and applied), revised after a four-part red-team review (fun, age fit, technical soundness, history and copy accuracy). This doc defines every variable the story engine tracks, every choice, QTE and science puzzle that changes them, and how the ending is picked. Where it differs from the variable table in spec §6, this doc wins. Everything else in spec v0.3 stays authoritative unless §0 says otherwise.

**Three sources of truth (keep them separate):**

| Document | Owns |
|---|---|
| Game Spec v0.3 ([`design/Texas_Fractured_Time_Game_Spec_v0.3.docx`](design/Texas_Fractured_Time_Game_Spec_v0.3.docx)) | Vision, architecture, art direction, overall experience |
| **This doc**: Game State & Branching Rules | Variables, conditions, effects, QTE rules, ending resolution. The gameplay rules contract. |
| Branching Story Graph | Visual picture of the playable narrative. **Generated from the same content data the engine runs**, never drawn by hand, so it can't drift. (The v0.3 PDF in `docs/design/` is the design-intent reference until then.) |

Audience: middle-school players. Rules are kept simple enough that a player can understand *why* they got their ending.

---

## 0. Decisions locked here

| Topic | Decision |
|---|---|
| Source of truth | Spec v0.3 is authoritative except where this table overrides it. `art/reference/ref_style_storyboard.png` is an art-style reference only. |
| Chapter flow | **Part 1:** Title → Select → Tutorial → Fracture → Gonzales → Béxar → Alamo → **Checkpoint**. **Part 2** (only if you choose Keep going): Spring 1836 Montage (Declaration *as a dated flashback*, Goliad, Runaway Scrape) → San Jacinto (camp + Eighteen Minutes, one chapter) → Ending. |
| Two parts *(user decision, 2 Dec 2026)* | After the Alamo, a **checkpoint**. If Time Ripples are under 40 you choose **End here** (the Home Early ending) or **Keep going** (Part 2). At 40 or more, only End here is offered. The checkpoint is also a save point, so Part 2 can be played another day. §5 Checkpoint. |
| Time Ripples rule | One visible meter, **Time Ripples** (`timeline_risk`). It measures **how much future knowledge or technology influences people and events in the past**, not how often you use the device. It only goes up. **Limit: 60 in Part 1, 55 in Part 2.** Reaching the limit → the **Stuck** ending: time snags, the rest of the history plays as cards, then back to the home screen. Plain rule for players: "you changed too much." See §4. |
| Ending priority | Stuck (Part 1, at the checkpoint) → Home Early (End here). In Part 2: Stranded > Stuck > Protector > Observer |
| Target length *(user decision, 2 Dec 2026)* | Short game (Part 1 + an early ending) about **14 min**. Full game about **22–27 min**. |
| Choice timer | 12 s (the spec maximum). The timer starts only after the question is fully shown **and** any Read-to-me speech has finished. It pauses while the DEVICE, pause or settings screens are open. Timeouts never pick a harmful option (§4). |
| Timer presets & Classroom mode | The title screen offers **Timers: Normal / Relaxed (off)**. Normal is the default for home play. A **Classroom mode** toggle turns timers off, makes the final escape (S_EXTRACT) succeed automatically and turns on content notes. **Classroom mode is on by default in the class build.** |
| QTE failure | Never a game over. A failed QTE changes the story or the meters. The final escape gets one free "lab boost" retry if Device Power is 40 or more (§5 S2). |
| QTE count *(approved exception to spec v0.3's 4–6)* | Full game: typically 5–7, 8 on the busiest path. Short game: 3–4. Every QTE is short, and only S_EXTRACT can change the ending. |
| **Science team** *(user requirement, overrides spec v0.3)* | Rowan, Morgan and Ellis are a team of **student scientists** in a summer research program. The girl you pick is the one the fracture throws into 1835. The other two stay in the present as her lab teammates. An adult, **Dr. Vega, the lab director**, supervises the program. She is heard and seen only as text and voice on the lab screen (no portrait art). |
| **Chemistry** *(critical requirement)* | Chemistry is a core mechanic, not decoration. Every chapter has a **chemistry puzzle** (§5b) solved with real science that existed in 1836. A **physics moment** (flash, then boom) adds variety, but chemistry stays the core. *(v3: the bird puzzle and the lever puzzle were cut to shorten the game, so there is no biology moment now. Their text is kept in §5c, "Cut puzzles".)* Each girl has a science specialty, and the journal has a **Science Notebook** next to the history Archive. |
| Science cues | The girls never carry visible science gear. A glowing **flask** (chemistry) or **lever** (physics) icon shows when a science puzzle is ready (art U-09, U-11). The **leaf** icon (U-10, biology) is unused since v3. |
| Choice buttons | Four options map to face buttons A / B / X / Y (Cross / Circle / Square / Triangle on PlayStation). A character-only option *replaces* one slot. Full input map in §5d. |

### Rule clarifications (locked 1 Dec 2026)

| Topic | Decision |
|---|---|
| Science puzzles are mandatory | When a science cue icon appears, the story waits until the player opens the puzzle. A puzzle can't be skipped. |
| Ellis and science puzzles | Superseded by v2: see §3 "Tinkerer". Ellis's second try counts as a first try. Recoveries are never used on science puzzles. |
| QTE numbers | Press counts, window lengths and stage timings live in content data as tunable values. The technical spec proposes starting values; playtesting adjusts them. Modifiers such as "window +1 s" apply to those values. |
| Interrogation variant | At `suspicion ≥ 70`, the San Jacinto camp opens with Captain Reed's interrogation. It's a dialogue variant only, with no extra effects. The harder knowledge claim is already covered by `C5_CLAIM` option A. |
| Save slots | Three. |
| Demo order | The demo snapshot is applied **before** `CHEM_BATTERY`, so the battery bonus adds to the `max(current, 40)` floor. |

## 0b. Premise: Project Witness

- **Who:** Rowan, Morgan and Ellis are student researchers in a university summer program in present-day San Antonio, the **Temporal Archaeology Lab**, run by **Dr. Vega**. To everyone in 1835, they're from the future.
- **The war:** the **Texas Revolution (1835–1836)**. It's not the U.S. Civil War. Some historians describe it as part of a wider civil war inside Mexico.
- **Why chemists:**
  1. **The time machine runs on chemistry.** The Chrono-Compass is powered by a chemical **power cell**, a kind of battery, so only chemists can keep it working. That's why Device Power matters and why `CHEM_BATTERY` makes the trip home possible.
  2. **The mission is a chemistry survey.** Historians want evidence only chemistry can read: ink and paper from letters (real conservation scientists check whether old documents are genuine), river water (what made families sick on the Runaway Scrape), and gunpowder residue (where the cannons fired).
  3. **Field Rule #1: "Only use science people already knew in 1836."** Modern knowledge could change history. This is the in-story reason for Time Ripples and the "Known in 1836" labels. Your teammates teach it in the tutorial (and in the demo's cold open). Card line: *"Keeping the future secret isn't lying. It protects people's right to make their own choices."*
- **Team roles:** Rowan is the sample analyst, Morgan is the field medic and safety officer, and Ellis is the device engineer.
- **What goes wrong:** a short supervised test trip fails. The fracture is an accident nobody predicted; it is **never** the girl's fault. It throws the girl you pick into 1835 alone, with a cracked device. Dr. Vega takes responsibility and leads the rescue with the two teammates. The lab team sends the "Message from the lab" hints through the compass, and races to reopen the Return Window. Their lock is stronger once she recharges the device.
- **Open option:** each science moment could also collect a mission **sample**, and the endings would show what historians learned from it. This isn't adopted yet.

## 1. Cast & key names

| ID | Name | Who | Notes |
|---|---|---|---|
| `rowan` | Rowan | Playable, 13, the Observer (deer) | **Analytical chemist**: tests, indicators, identifying substances |
| `morgan` | Morgan | Playable, 14, the Protector (horse) | **Medical chemist**: clean water, first aid, remedies |
| `ellis` | Ellis | Playable, 13, the Strategist (fox) | **Reaction chemist / inventor**: reactions, electricity, building things |
| `vega` | Dr. Vega | Adult lab director, present day | Voice and text on the lab screen only (no portrait). Takes responsibility, leads the rescue, present in every ending. |
| `courier` | Jonah Pryor | Fictional 16-year-old Alamo courier | Emotional centerpiece. Possible final companion. |
| `josefa` | Josefa Treviño | Fictional Tejana mother, Béxar | "The family" in `family_trust`. She reads your secret message, hides you in Béxar and chooses to vouch for you. |
| `tomas` | Tomás Treviño | Josefa's 11-year-old son | Possible final companion. If you've earned the family's trust, he shows you a safe ford in the Runaway Scrape. |
| `will` | Will Carter | Fictional 17-year-old Texian volunteer | Fallback final companion. Walks you to Gonzales if you act confused at P0; otherwise has one line at Gonzales, so he's never a stranger. |
| `lucy` | Lucy and her son Isaac | Fictional: a Black woman (late 20s) and her 8-year-old son escaping slavery, Runaway Scrape | Heading west toward the Mexican army lines, which promised freedom. They have their own plan; the player is never their rescuer. Art C-15. |
| `reed` | Captain Reed | Fictional Texian officer, San Jacinto camp | Asks the knowledge question |
| `ortiz` | Teniente Ortiz | Fictional Mexican army lieutenant, Gonzales | Mexican viewpoint. Says why he is there: *"Mexico's government sent us for the cannon. These are Mexico's laws and Mexico's land."* |
| — | The Chrono-Compass | The damaged time device | What the spec calls "the device" |

Real historical figures (Houston, Santa Anna, Travis, delegates) are seen only at a distance or in archive notes. They are never playable conversation partners.

---

## 2. Variables

### 2a. Run state (saved per save slot)

| Variable | Type / range | Start | Player sees it as | What it does |
|---|---|---|---|---|
| `character_id` | `rowan \| morgan \| ellis` | set at select | Portrait | Unlocks character options; sets advantages; picks the epilogue |
| `run_mode` | `full \| demo` | set at new game | — | `demo` follows the short path (§5, Demo) |
| **Meters** | | | | |
| `suspicion` | int 0–100 | 10 | 👁 **Eyes on You** | At 70+, San Jacinto opens with an interrogation and the knowledge claim gets harder. At 50+, Jonah has heard rumors about you. |
| `timeline_risk` | int 0–100 | 0 | 🌀 **Time Ripples** | Only goes up. Warnings at 40 and 50 (§4). 40+ at the checkpoint → only End here. Limit 60 in Part 1, 55 in Part 2 → Stuck (§4, §7). |
| `device_integrity` | int 0–100 | 80 | 🔋 **Device Power** | Under 40: the final escape is harder and the lab can't boost the signal (S2). Nothing special happens at 0. |
| **Relationships** | | | | |
| `family_trust` | int −2..+2 | 0 | Trust in the Treviño family (journal) | ≥1 → shelter, their wagon and Tomás's ford in the Scrape, Josefa vouches for you, Tomás can be your companion |
| `courier_trust` | int −2..+2 | 0 | Trust in Jonah (journal) | Changes his dialogue. At −1 or lower, he won't ride out alone (C3). Flavors epilogues. |
| **Resources** | | | | |
| `supplies` | int 0–3 | 1 | 🎒 **Field Kit** icons | Salt, vinegar, charcoal, copper wire, clean cloth. Spend to help people, or for a partial recharge if the battery puzzle fails. |
| `recoveries_left` | int 0–1 | from character (Ellis 1, others 0) | "Second chance" badge | Retry one failed stealth, trick or escape **QTE**, once per game. The game asks "Use your second chance?" first (logged as a choice). S_EXTRACT uses it automatically. Never used on science puzzles. |
| `qte_mods` | map: QTE id → `{windowAddMs?, stageDelta?}` | `{}` | — | Bonuses that science puzzles and choices give to later QTEs. Saved, so a reload keeps them. |
| **Story choices** | | | | |
| `cover_identity` | `unset \| traveler \| confused \| fled \| truth` | `unset` | — | Gonzales dialogue; Will's introduction; whether the San Jacinto knowledge claim is believed |
| `device_exposed` | bool | false | — | Someone saw the device glow. Dialogue callbacks. |
| `gonzales_choice` | `unset \| cannon \| supplies \| observe \| approach` | `unset` | — | Béxar and Alamo entry callbacks |
| `bexar_choice` | `unset \| escort \| warn \| misdirect \| supplies \| refuse` | `unset` | — | Journal and epilogue text |
| `shelter_available` | bool | false | Journal note | Set at the end of Béxar: `family_trust ≥ 1` |
| `courier_plan` | `unset \| leave_alone \| stay \| leave_together` | `unset` | — | What Jonah **agrees** to do. Set by `C3_COURIER` or its timeout. |
| `courier_fate` | `unknown \| safe \| injured \| lost` | `unknown` | Journal note / memorial | What **actually happens** to Jonah. Resolved only at C3 exit, after the escape QTE. safe or injured → he can be your companion. `lost` = he chose to stay for the final assault (off-screen, memorial entry). |
| `checkpoint_choice` | `unset \| end_here \| keep_going` | `unset` | — | Set at `CHECKPOINT` (§5). `keep_going` → Part 2. |
| `montage_choice` | `unset \| wagon \| wounded \| crossing \| leave` | `unset` | — | Epilogue text |
| `knowledge_claim` | `unset \| credible \| doubted \| exposed` | `unset` | — | Captain Reed's attitude for the rest of the camp scenes |
| `intel` | bool | false | Journal note | Makes the final escape easier; skips S_RECON |
| **Finale** | | | | |
| `companion` | `none \| courier \| tomas \| will` | `none` | — | Set at `S1_COMPANION` if offered, otherwise at S2 entry (§5 S2) |
| `final_choice` | `unset \| help \| leave \| hide \| give_device` | `unset` | — | Written by `C6_FINAL`. Sets escape difficulty; read by epilogues and the recap. |
| `companion_saved` | bool | false | — | Protector gate |
| `return_window` | bool | false | — | Set true at S2 entry. Set false only by C6 Y. |
| `extraction_result` | `unset \| success \| fail` | `unset` | — | Stranded gate |
| `ending` | `unset \| observer \| protector \| stranded \| stuck \| home_early` | `unset` | Ending card | Set exactly once, by `CHECKPOINT_RESOLVE`, `C5_RIPPLE_CHECK` or `S2_RESOLVE_ENDING` (§7) |
| **Archive** | | | | |
| `historical_records` | set of record IDs | ∅ | Journal "Archive x / 11" | Archive entries, recap, Observer epilogue |
| `science_notes` | set of note IDs | ∅ | Journal "Science Notebook x / 7" | Unlocked by every science puzzle, **right or wrong**, so you always learn the science |

Science note IDs (7): chemistry `acids_bases`, `fire_triangle`, `chemical_change`, `sterilization`, `filtration`, `electrochemistry` · physics `speed_of_sound`. *(Cut in v3: `simple_machines`, `animal_behavior`.)*

Record IDs (11): `gonzales`, `gonzales_mexican_view`, `bexar`, `alamo`, `declaration`, `slavery_in_texas`, `goliad`, `goliad_testimony`, `runaway_scrape`, `native_nations`, `san_jacinto`. Required wording for the sensitive ones is in §5e. The history cards at an early ending (§5, History cards) also award the records for the history they show.

### 2b. Engine bookkeeping (saved, not gameplay)

`schemaVersion`, `contentVersion`, `slotId`, `currentNodeId`, `interaction?` `{kind, attempt, hintsShown, eliminated[]}` (so a reload can't reset the two-try limit), `runState`, `visitedNodes[]`, `choiceLog[] {choiceId, optionId, timedOut, atMs}`, `qteLog[] {qteId, attempt, result, usedRecovery, usedLabBoost}`, `puzzleLog[] {puzzleId, answers[], hintsShown, result: correct|ripple|wrong, firstTry, bonusApplied}`, `timestamp`. Sets are stored as sorted arrays so saves are identical for identical play.

Autosave at every node boundary, at chapter exits, on `visibilitychange`, at the **checkpoint** (so Part 2 can be played another day), and in a separate **"San Jacinto"** slot at San Jacinto entry (for "Replay from San Jacinto").

### 2c. Profile (shared across save slots)

`tutorialCompleted`, `settings {timerPreset: normal|relaxed, classroomMode, contentNotes, timerMultiplier, holdToConfirm, autoSucceedQte, textSize, highContrast, reducedMotion, volumes{music,sfx,ambience}}`, `controllerMapping`, `seenDialogueIds` (for skip and fast-forward), `endingsSeen[]` (character × ending, 15 slots), `recordsSeen[]`, `notesSeen[]`.

The title screen shows **"Endings x / 15"**. Classroom mode = timers off + S_EXTRACT auto-succeeds + content notes on.

---

## 3. Character advantages (data, not code)

**Science specialties** (used in the science puzzles, §5b):

| Character | Specialty | In science puzzles |
|---|---|---|
| Rowan | Analytical chemist | **"Run a test first"**: before her first try, one wrong answer is crossed out (set per puzzle as `rowanEliminates`). *(Her old bonus on `BIO_BIRDS` was cut with that puzzle in v3.)* |
| Morgan | Medical chemist | A **first-try** right answer on `CHEM_WOUNDS` or `CHEM_WATER` gives a bonus. |
| Ellis | Reaction chemist / inventor | A first-try right answer on `CHEM_INK`, `CHEM_BATTERY` or `PHYS_SOUND` gives a bonus. **Tinkerer:** in any science puzzle, a right answer on her second try still counts as a first try (bonus + ⭐). This doesn't use her recovery. |

**Action advantages:**

| Character | Advantage | Numbers | Character-only options |
|---|---|---|---|
| Rowan | Observation | Stealth QTE windows ×1.25 | C3 "Notice his fear" (replaces **A**); Goliad "Listen to the hidden survivor" |
| Morgan | Resilience | Physical QTE windows ×1.25 | Scrape "Lift the wheel yourself" (A variant: a failed C4_WAGON causes no device damage; nothing else changes); San Jacinto "Shield them" (A variant, S_HELP window +1 s) |
| Ellis | Ingenuity | `recoveries_left = 1` (QTEs only) | Béxar "Send the patrol the wrong way" (replaces **B**); camp "Talk your way past the sentry" (replaces **B**) |

Every girl gets an early and a late moment where her ability visibly changes the story. (Late payoffs are in Part 2. In the short game, each girl still has her own options in Part 1: Rowan at the Alamo, Ellis in Béxar, and Morgan's bonus on `CHEM_WOUNDS`.)

| Character | Early payoff | Late payoff |
|---|---|---|
| Rowan | Recognizes Jonah's fear (C3) | Hears the Goliad survivor's testimony (Montage) |
| Morgan | Frees the wagon at the Runaway Scrape with less risk (Montage) | Shields her companion at San Jacinto (S) |
| Ellis | Misdirects the patrol in Béxar (C2) | Talks past the sentry in the San Jacinto camp (S) |

Each payoff shows a small character emblem (deer / horseshoe / fox) so the player notices it.

QTE categories: **stealth** (P0_HIDE, C1_SNEAK, C2_STREETS, S_RECON), **physical** (C1_CANNON, C4_WAGON, C4_CROSSING, S_HELP), **trick** (C2_TRICK, S_TRICK), **escape** (C3_ESCAPE, S_EXTRACT). A recovery can be used on stealth, trick or escape QTEs.

## 4. Shared rules

- **Order and clamp:** check every condition in an option against the state *before* that option's effects. Apply effects in table order. After each single effect, clamp every bounded value (meters, trust, supplies, recoveries) to its range. Chapter-entry callbacks run before the chapter's first node.
- **What raises Time Ripples:** future knowledge or technology *influencing people or events*.
  - Values: tell the truth +25 · warn Jonah +25 · reveal plans +25 · `exposeDevice` +15 · explain germs +10 · lead people with the device's map +10.
  - Doesn't count: using the device privately (checking it, repairing it, reading your own records), or helping people with ordinary skills and 1836 science.
  - Time Ripples never go down.
  - **No 🌀 marker before you choose** (user decision D21, 4 Dec 2026). Buttons for story choices and puzzle answers don't show which ones raise Time Ripples, so players aren't steered away from them. **After** a choice that raises Time Ripples, a 🌀 toast says so; a 🌀 puzzle answer shows 🌀 on its result.
- **Ripple warnings:** the first time Time Ripples reach 40, the lab says on the compass: *"Your compass is shaking. Time is starting to notice."* At 50: *"Careful! One more big change could break time."*
- **Time Ripples limits (v3):**
  - **Part 1: 60.** Checked once, at `CHECKPOINT_RESOLVE` after the Alamo. (Before the Alamo the most anyone can have is 25, so an earlier check could never fire.)
  - **At the checkpoint: under 40** → you may choose Keep going. 40–59 → only End here.
  - **Part 2: 55.** Checked at `C5_RIPPLE_CHECK` (right after the knowledge claim) and at `S2_RESOLVE_ENDING`.
  - Reaching a limit → the **Stuck** ending (§7). It is never a punishment for a failed QTE alone: every way to reach a limit needs at least one 25-point 🌀 choice (§8).
- **Science and Time Ripples:** science **known in 1836** is safe to use. Explaining an idea that **hadn't been proven yet** raises Time Ripples like any other future knowledge. Every Science Notebook entry says when the idea was known.
- **`exposeDevice` macro:** `timeline_risk +15`, `suspicion +10`, `device_exposed = true`.
- **Timeouts:** a timeout picks a named option (`optionId`), which may be a hidden "hesitate" option with no button. A timeout **never** picks an option that causes a death, abandons someone, lowers trust, raises Time Ripples, or is character-only. If the target option's slot is replaced for this character, the base option's effects still apply.
- **Toasts:** show a toast only for relationship changes, any Time Ripples change, a meter crossing a band (Eyes on You at 40 and 70, Device Power at 40), a Field Kit change, or a toast named in §5. Small changes inside one scene are added up into one toast. New Archive records and Science Notebook cards show a small journal stamp, not a toast.
- **No celebrating death:** no meter, toast or line ever celebrates a death on either side.
- **Content notes:** before the Alamo (C3) and Goliad (M2), a card says: *"This part of history includes war and loss. Nothing graphic is shown."* Buttons: **Continue** / **Skip the hardest part**. Skipping hides only the aftermath narration (the fall lines at the Alamo dawn, the Goliad text). Choices, puzzles, records and Rowan's survivor offer all stay. Shown when `settings.contentNotes` is on (default on in Classroom mode).
- **Determinism:** same state + same inputs = same result. No random rolls, including answer order.
- **Accessibility:** `autoSucceedQte` treats every QTE as a success. With timers off, timeout edges never fire.

---

## 5. Beat-by-beat: what reads and writes what

Each beat lists its nodes in play order (`→`). The engine follows this order, and the story graph is generated from it. "QTE ✓ / ✗" = success / fail. 🌀 = raises Time Ripples.

### Tutorial — The Lab (present day)

`TUT_INTRO → TUT_CONTROLS → CHEM_INDICATOR → TUT_FIELD_RULE → P0`

Your two teammates and Dr. Vega's voice teach movement, choices, one practice QTE, the science cue, **Field Rule #1 and Time Ripples** (showing the compass screen), and **"if the timer runs out, you hesitate."** Skippable on replay. Science note `elements_compounds`. **v3: kept, but shorter.** Same characters, intro, puzzle and order; fewer words (script cap about 100 words).

### P0 — The Fracture (modern San Antonio → 1835)

`P0_INTRO → P0_COVER → P0_HIDE (skipped if truth)`

Riders find you in the brush with the Chrono-Compass glowing.

**Choice `P0_COVER`** "Where did you come from?" (timeout → B)

| Btn | Option | Effects |
|---|---|---|
| A | "I'm traveling. I got separated from my people." | `cover_identity=traveler`, suspicion +5 |
| B | "I… don't understand." | `cover_identity=confused`, suspicion +5. Will Carter, a young volunteer, takes pity and walks you to Gonzales. |
| X | "Run!" | `cover_identity=fled`, suspicion +10, P0_HIDE window ×1.5 |
| Y 🌀 | "Tell the truth." | `cover_identity=truth`, suspicion +15, timeline_risk +25. The riders think you're strange but harmless and don't search you: P0_HIDE is skipped. |

**QTE `P0_HIDE`**: stealth, directional sequence, 4 inputs. ✓ suspicion −5 · ✗ `exposeDevice`.

### C1 — Come and Take It (Gonzales, Oct 2 1835)

`entry → C1_HELP → CHEM_POWDER → C1_CANNON or C1_SNEAK (none for B) → exit`

**Entry:** if `cover_identity=confused`, Will is with you; otherwise Will Carter has one line in the crowd. If `cover_identity=truth`, townsfolk call you "the strange girl." If `fled`, one of the riders recognizes you. If `device_exposed`, there's a rumor about "a girl with a glowing watch." (All dialogue only.)

**Choice `C1_HELP`** "How will you help?" (timeout → X)

| Btn | Option | Effects | QTE |
|---|---|---|---|
| A | Help move the cannon | `gonzales_choice=cannon` | C1_CANNON |
| B | Carry supplies for the town | `gonzales_choice=supplies`, supplies +1, suspicion −5 | none (you work in plain sight) |
| X | Stay hidden and observe | `gonzales_choice=observe`, suspicion −5 | C1_SNEAK |
| Y | Approach the Mexican soldiers | `gonzales_choice=approach`, suspicion +10, records += `gonzales_mexican_view`. Teniente Ortiz explains why he's there and points out a quiet path back: `qte_mods.C1_SNEAK.windowAddMs += 2000`. Toast: "Teniente Ortiz will remember you." | C1_SNEAK |

- **QTE `C1_CANNON`**: physical, alternating rhythm, 10 s. ✓ suspicion −5, toast "The volunteers trust you a little more." · ✗ device_integrity −10.
- **QTE `C1_SNEAK`**: stealth, move/freeze, 15 s. ✓ nothing · ✗ suspicion +10.

**Exit:** records += `gonzales`.

### C2 — Road to Béxar (Dec 1835)

`entry → C2_FAMILY → C2_STREETS or C2_TRICK → CHEM_INK → exit`

**Entry callbacks:** `gonzales_choice=approach` → word reaches Béxar that a girl spoke kindly with the soldiers at Gonzales; Josefa heard it from Ortiz's men: family_trust +1. `gonzales_choice=cannon` → Texian volunteers recognize you: suspicion −5.

**Choice `C2_FAMILY`** "What will you do?" (timeout → X)

| Btn | Option | Effects | QTE |
|---|---|---|---|
| A | Escort the family | `bexar_choice=escort`, family_trust +2, suspicion +5 | C2_STREETS (✗ also family_trust −1) |
| B | Warn the Texians a family is inside | `bexar_choice=warn`, family_trust +1, suspicion +5 | C2_STREETS |
| B *(Ellis)* | Send the patrol the wrong way | `bexar_choice=misdirect`, family_trust +2 | C2_TRICK |
| X | Give supplies and leave | `bexar_choice=supplies`, supplies −1, family_trust +1 | C2_STREETS |
| Y | Refuse | `bexar_choice=refuse`, family_trust −1 | C2_STREETS |

Supplies are always ≥1 at C2 (validator check), so X is always available.

- **QTE `C2_STREETS`**: stealth, directional sequence, 4 inputs. ✓ nothing · ✗ suspicion +10, device_integrity −10.
- **QTE `C2_TRICK`**: trick, timed decision, 8 s. ✓ nothing · ✗ suspicion +15.

**Exit:** `shelter_available = family_trust ≥ 1`; records += `bexar`.

### C3 — The Alamo (Feb 23 – Mar 6 1836)

`content note → entry → C3_LETTER → C3_COURIER → CHEM_WOUNDS → PHYS_SOUND → C3_ESCAPE → exit`

You're inside when the siege begins and must get out before the final assault. You never see the assault itself.

**Entry callbacks:** `gonzales_choice=cannon` → Jonah was at Gonzales too: courier_trust +1. `suspicion ≥ 50` → he's heard rumors about you: courier_trust −1.

**Choice `C3_LETTER`** "Jonah is writing a letter to his mother." (timeout → `C3_LETTER_nod`: no change)

| Btn | Option | Effects |
|---|---|---|
| A | Listen while he reads it | courier_trust +1 |
| B | Tell him you're busy | courier_trust −1 |

**Choice `C3_COURIER`** "Warn the courier?" (timeout → `C3_hesitate`)

The choice sets only what Jonah **agrees** to (`courier_plan`). His real fate is resolved at chapter exit.

| Btn | Option | Effects |
|---|---|---|
| A | Tell him to leave | `courier_plan=leave_alone`, courier_trust +1, suspicion +5. **If courier_trust ≤ −1 before this choice:** "He won't go alone." → `courier_plan=leave_together` instead. |
| A *(Rowan)* | Notice his fear | `courier_plan=leave_alone`, courier_trust +2 (works at any trust) |
| B 🌀 | Warn him what will happen here | `courier_plan=leave_alone`, courier_trust +2, suspicion +15, timeline_risk +25 (works at any trust) |
| X | Say nothing. Let him stay and fight. | `courier_plan=stay` |
| Y | Offer to carry a message together | `courier_plan=leave_together`, courier_trust +1 |
| *(timeout)* | `C3_hesitate` (no button) | `courier_plan=leave_alone`, no other change. Text: "You hesitate. Jonah reads it in your face. He decides to ride out with the dispatch anyway." |

`leave_alone`: Jonah rides out with a dispatch **before** your escape. A short scene shows him leaving, so his fate doesn't depend on your QTE.

**QTE `C3_ESCAPE`**: escape, 3-stage directional sequence (minus `qte_mods.C3_ESCAPE.stageDelta`). ✓ device_integrity +5 · ✗ device_integrity −20, suspicion +10.

**Exit: resolve `courier_fate`**

| `courier_plan` | QTE ✓ | QTE ✗ |
|---|---|---|
| `leave_alone` | `safe` | `safe` (he was already gone) |
| `leave_together` | `safe` | `injured` (he's hurt covering your escape) |
| `stay` | `lost` | `lost` |

Then: records += `alamo`. If `courier_fate=lost`, the journal adds a memorial: *"Jonah stayed. He was 16. We remember him."* Then → `CHECKPOINT_RESOLVE`.

### Checkpoint — End of Part 1 *(v3)*

`CHECKPOINT_RESOLVE → STUCK or CHECKPOINT → HOME_EARLY or Part 2`

On a far hill at dawn, March 6, after the Alamo. Autosave.

**`CHECKPOINT_RESOLVE`:** if `timeline_risk ≥ 60` → `ending=stuck` → `STUCK` → `HISTORY_CARDS` → ending screen. Otherwise → `CHECKPOINT`.

**Choice `CHECKPOINT`** "Dr. Vega can bring you home now. Or you can stay and see how it ends." (no timer, ever)

| Btn | Option | Effects |
|---|---|---|
| A | End here: go home | `checkpoint_choice=end_here`, `ending=home_early` → `HOME_EARLY` → `HISTORY_CARDS` → ending screen |
| B | Keep going: Spring 1836 | `checkpoint_choice=keep_going` → Part 2 (`M1`). **Only shown if `timeline_risk < 40`.** If it's hidden, the lab says why: *"Time is too shaky. We have to bring you home now."* |

- **`HOME_EARLY`** *(story invention 7, needs a yes)*: while the compass is steady after the Alamo, Dr. Vega's team can pull you home once, without a recharge. No QTE.
- **`STUCK`**: time snags around you; the compass spins; the lab can't reach you yet. Hopeful, never "forever".

### History cards *(v3, early endings only)*

`HISTORY_CARDS` shows, in order, the history the player didn't play. Each card is one picture, one date line and two or three lines.

| Card | Shown when | Records awarded |
|---|---|---|
| Spring 1836 (Declaration flashback, Goliad, Runaway Scrape) | ending in Part 1 | `declaration`, `slavery_in_texas`, `goliad`, `runaway_scrape` |
| Houston's Army | ending in Part 1, or Stuck at `C5_RIPPLE_CHECK` | — |
| San Jacinto | ending in Part 1, or Stuck at `C5_RIPPLE_CHECK` | `san_jacinto` |

Stuck at `S2_RESOLVE_ENDING` shows no cards (you've already seen it all). The cards reuse the demo bridge cards' pictures and wording (script 09). Then the ending screen, then **Back to the home screen** for the next player.

### M — Spring 1836 Montage *(Part 2 starts here)*

**M1 Declaration, card only, shown as a dated flashback:** "Meanwhile — March 2, 1836, Washington-on-the-Brazos." It plays *after* the Alamo chapter, but the card clearly says it happened **four days before** the Alamo fell, while the siege was still going on. Nobody in the scene treats it as fresh news. records += `declaration`, `slavery_in_texas`. Then comes Goliad (Mar 27). The Runaway Scrape card is dated "March–April 1836": families had been fleeing since mid-March and were still on the roads in April.

**M2 Goliad (Mar 27), content note → card only, PG-level aftermath:** records += `goliad`. **Rowan only:** "Listen to the hidden survivor" (Yes/No): Yes → records += `goliad_testimony`.

**M3 Runaway Scrape** *(v3: one scene, at most one challenge)*: `C4_AID → M3_ROAD → C4_WAGON (A only) or C4_CROSSING (B or Y) → CHEM_WATER → exit`. X has no challenge. *(Cut in v3: `PHYS_LEVER`, and the river crossing after a wagon fail.)*

**Choice `C4_AID`** "Who do you help?" (timeout → B). If `shelter_available`, the stuck wagon belongs to the Treviños.

| Btn | Option | Effects | QTE |
|---|---|---|---|
| A | Free the stuck wagon | `montage_choice=wagon` | C4_WAGON (then straight across, ✓ or ✗) |
| A *(Morgan)* | Lift the wheel yourself | same as A, but a failed C4_WAGON causes no device damage | same |
| B | Help the wounded | `montage_choice=wounded`, supplies −1 (if any), suspicion −5. If `courier_fate=injured`: Jonah is among the wounded, courier_trust +1. | C4_CROSSING |
| X 🌀 | Find another crossing (use the device's map) | `montage_choice=crossing`, timeline_risk +10. Everyone crosses safely. | none |
| X *(if `shelter_available`)* | Follow Tomás to a ford he knows | `montage_choice=crossing`, **no Time Ripples**. Everyone crosses safely. | none |
| Y | Continue on | `montage_choice=leave`; if `shelter_available`, family_trust −1 | C4_CROSSING |

**Jonah callback:** if `courier_fate=safe`, he's among the people on the road and greets you (dialogue only).

**Choice `M3_ROAD`** (after `C4_AID`, before the QTEs) Lucy and her son Isaac are walking the other way, west toward the Mexican lines. Lucy explains in her own words: Mexico's army has promised freedom, and they're going to take it. (timeout → B)

| Btn | Option | Effects |
|---|---|---|
| A | Share food from your kit | supplies −1 (if any). Lucy: "We'll remember the girl who shared." |
| B | Wish them a safe journey | no change. Isaac waves goodbye. |

Both outcomes are respectful; neither changes a meter that affects the ending. Shown with a short line linking to the `slavery_in_texas` Archive card.

- **QTE `C4_WAGON`**: physical, alternating rhythm, 10 s. ✓ supplies +1, suspicion −5, family_trust +1 if `shelter_available` · ✗ supplies −1, device_integrity −10 (Morgan: no device damage).
- **QTE `C4_CROSSING`**: physical, timed press ("step when the current eases"), holding the rope, 5 presses. ✓ supplies +1 · ✗ supplies −1, device_integrity −15.

**Exit:** records += `runaway_scrape`.

### S — San Jacinto (camp, mid-April 1836 → Eighteen Minutes, Apr 21 1836) *(v3: one chapter)*

`entry → CHEM_BATTERY → C5_CLAIM → C5_RIPPLE_CHECK → S_RECON (only if intel is still false) → S1_COMPANION (only if offered) → S2_ENTRY → BATTLE_CARD → C6_FINAL → S_HELP (A only) → S_EXTRACT (unless Y) → S2_RESOLVE_ENDING`

The camp and the battle are now one chapter with one chapter card. Node IDs keep their old `S1_` / `S2_` names so nothing else has to change. *(Cut in v3: `BIO_BIRDS`.)*

#### In the camp

**Entry:** records += `native_nations`. `suspicion ≥ 70` → **interrogation variant** (Captain Reed questions you before anything else). If `device_exposed`, Reed has heard about the glowing watch (dialogue only).

**Choice `C5_CLAIM`** "You seem to know a lot about their movements." (timeout → `C5_guess` = base B effects for everyone, including Ellis)

| Btn | Option | Effects |
|---|---|---|
| A | Say you've been watching the roads | **Credible** if `family_trust ≥ 1` (Josefa chooses to vouch for you) **or** (`cover_identity=traveler` and suspicion < 70): `knowledge_claim=credible`, suspicion −10, intel=true. Otherwise `doubted`, suspicion +10. |
| B | Admit it's a guess | `knowledge_claim=doubted`, suspicion +5 |
| B *(Ellis)* | Talk your way past the sentry | QTE S_TRICK: ✓ `credible`, intel=true · ✗ `doubted`, suspicion +15 |
| X | Ask about their plans | `knowledge_claim=doubted` |
| Y 🌀 | Reveal what you know | `knowledge_claim=exposed`, suspicion +20, timeline_risk +25, intel=true (S_RECON is skipped because you already have intel) |

**`C5_RIPPLE_CHECK`** *(v3)*: if `timeline_risk ≥ 55` → `ending=stuck` → `STUCK` → `HISTORY_CARDS` (Houston's Army, San Jacinto) → ending screen. Otherwise go on.

**QTE `S_RECON`** (only if `intel=false`): stealth, move/freeze, 15 s. ✓ intel=true · ✗ suspicion +10, device_integrity −10.

**Choice `S1_COMPANION`** (full mode only; offered only if `courier_fate ∈ {safe, injured}` **and** `family_trust ≥ 1`) "Who stays close to you?" (timeout → A)

| Btn | Option | Effects |
|---|---|---|
| A | Jonah | `companion=courier` |
| B | Tomás | `companion=tomas` |

#### The battle: Eighteen Minutes

**`S2_ENTRY`:**
- If `companion=none`: `courier` if `courier_fate ∈ {safe, injured}`; else `tomas` if `family_trust ≥ 1`; else `will`.
- `return_window = true`. Autosave to the "San Jacinto" slot.
- Battle card: records += `san_jacinto` (wording in §5e).
- When the companion is Tomás, his danger is **a stampede of loose horses and wagons at the edge of camp**, never gunfire (text framing; no new art).

**Choice `C6_FINAL`** "What will you do?" (the window opens just as your companion is in danger) (timeout → A, base effects). Each option shows a one-line hint in brackets.

| Btn | Option | Effects |
|---|---|---|
| A | Help your companion [Risky] | `final_choice=help`. QTE S_HELP: ✓ companion_saved=true, escape +0 · ✗ companion_saved=false (others pull them to safety), escape +1 |
| A *(Morgan)* | Shield them [Risky] | same as A, S_HELP window +1 s |
| B | Leave right now [Safe for you] | `final_choice=leave`, companion_saved=false, escape −1 |
| X 🌀 | Hide them and activate [Costs power. Someone may see.] | `final_choice=hide`, companion_saved=true, `exposeDevice`, device_integrity −20, escape +1 |
| Y | Use the compass's last power to save them [You can't go home this way] | `final_choice=give_device`, companion_saved=true, return_window=false, `extraction_result=fail` (no QTE) |

- **QTE `S_HELP`**: physical, alternating rhythm, 8 s.
- **QTE `S_EXTRACT`** (if `return_window`): escape, multi-stage directional + timed press.
  - Difficulty = 2 + the escape modifier from C6, −1 if `intel`, +1 if device_integrity < 40 (read *after* C6 effects). Clamp 1–4. Stages = difficulty + 1.
  - ✓ `extraction_result=success`.
  - ✗ → (1) if device_integrity ≥ 40 and the boost is unused, **the lab boosts the signal**: one free retry at difficulty 1. (2) Otherwise, if a recovery is left, retry at max(1, difficulty − 1). (3) Otherwise `extraction_result=fail`.
- **`S2_RESOLVE_ENDING`** sets `ending` exactly once (§7).

### Demo — bridge and snapshot

**Order:** `DEMO_COLD_OPEN → P0 → C1 → C3 → BRIDGE_CARDS → DEMO_SNAPSHOT → CHEM_BATTERY → S2`

- **Length:** the demo runs about 13 minutes. Non-essential C1 and C3 narration may be tagged `[full only]` in the script and is left out in demo mode.
- **v3:** the demo has no checkpoint. After C3, `CHECKPOINT_RESOLVE` still runs: at 60+ the demo ends with Stuck; otherwise it goes on to `BRIDGE_CARDS`. `S2_RESOLVE_ENDING` uses the Part 2 limit (55). Home Early can't happen in the demo. **Open question:** the short game (about 14 min) may make the demo unnecessary. See `TODO.md` §0.
- **Cold open (~45 s):** uses the tutorial lab scene, without the puzzle. Teammates and Dr. Vega's voice, Field Rule #1, the test trip, the fracture.
- **Bridge cards:** "Béxar, Dec 1835" (shown as a flashback, since it comes before the Alamo by date), "Spring 1836" (Declaration flashback, Goliad, Runaway Scrape) and "Houston's Army".
- **Snapshot:** the demo never visits C2, the Montage or the camp scenes, so every variable they would set keeps its starting value. The snapshot only does two things:

| Variable | Demo value | Why |
|---|---|---|
| `device_integrity` | max(current, 40) | Keeps the demo escape fair |
| `historical_records` | += `bexar`, `declaration`, `slavery_in_texas`, `runaway_scrape`, `goliad` | Bridge cards count as witnessed |

Result: the companion can only be `courier` (if Jonah left) or `will` (met at P0 or C1). **Never Tomás**, because the player never met him. No demo scene refers to Béxar, the Scrape or the camp, except through the bridge cards.

---

## 5b. Science puzzles (chemistry first)

**How a science puzzle works** (interaction kind `science_puzzle`, with a `discipline` of `chemistry` or `physics`; `biology` stays in the schema but is unused since v3)
- **A required story step.** The flask or lever icon is a prompt; the story waits until the player opens it.
- Three answers on A / B / X. **Y = Hint.** No timer, whatever the timer setting.
- **Try 1** right → ✓ effect + specialty bonus + ⭐ on the notebook card. Wrong → a friendly "here's why" line and Hint 1, then try 2.
- **Try 2** right → ✓ effect only (Ellis: counts as try 1). Wrong → the ✗ effect (applied once), then the right answer is shown and explained.
- A 🌀 answer counts as right, plus its Time Ripples.
- Rowan sees `rowanEliminates` crossed out before try 1. (So Rowan can never reach a ✗ result; that's accepted.)
- The science note **always** unlocks. Results go to `puzzleLog`; bonuses to later QTEs go to `qte_mods`.
- Correct answers are spread across slots in the data (A 2, B 2, X 2 since D23; the battery puzzle has no slots). Never shuffled at runtime.
- **The counting screen (D23, 4 Dec 2026), used once (`CHEM_BATTERY`).** Instead of three answers, the player fills in a table: one row per element, a box for each side of the arrow, then presses **Check** (A). Left / right pick a box; up / down (or the − / + buttons) change it. All boxes right = right. A wrong box turns orange with its own "here's why" line; the numbers stay. Same two tries, ⭐, hints and Ellis rule as other puzzles. **Rowan:** one row is filled in for her, in place of a crossed-out answer.
- **The periodic table (D23).** Every chemistry puzzle has a 📋 button that opens the whole periodic table (118 elements). The puzzle's elements are lit up. The lab team sends it (✖ the table is from 1869). On the counting screen X opens it too.
- **How it helped (D24).** A right answer's result screen adds one line. Powder, bandages, water: *"👁 Fewer eyes on you."* Ink: *"✉ Your warning gets to Josefa."* Rust: *"🔋 More power for the trip home."* Sound: *"🏃 Your escape just got shorter."*
- **Setup line (D23).** A puzzle may open with a short line that sets the scene, above the question.
- **Safety rule:** the game explains concepts and safe practice. It never gives step-by-step recipes for anything dangerous (gunpowder is only discussed through the fire triangle; it's never mixed or made). Unsafe wrong answers always get a red ⚠️ line.
- The exact words players see are in **§5c**. The tables below are the designer view.

| ID | Where | ✓ slot | Rowan crosses out | ✓ effect (+ first-try bonus) | ✗ effect | Science note |
|---|---|---|---|---|---|---|
| `CHEM_INDICATOR` | Tutorial lab | A | B | Practice only | Practice only | `elements_compounds` *(D23)*: an element is one kind of atom (one capital letter); a compound is two or more elements joined. *Known in 1836* (letter symbols, 1813). |
| `CHEM_POWDER` | C1 Gonzales, drying the wet powder in the sun | X | B | suspicion −5 | suspicion +5 | `physical_change` *(D23)*: drying changes state, not the substance; burning is a chemical change. *Known in 1836.* |
| `CHEM_INK` | C2 Béxar, lemon-juice warning to Josefa | B | X | family_trust +1; Josefa reads it and hides you in her house. **Ellis:** suspicion −5 (decoy message) | suspicion +5 | `chemical_change` *(D23)*: classify the browning as a chemical change; signs of a chemical change. *Known in 1836.* |
| `CHEM_WOUNDS` | C3 Alamo siege, dirty bandages | A | X | suspicion −5. **B 🌀:** same + timeline_risk +10 + courier_trust +1 if `courier_plan ≠ leave_alone`. **Morgan:** courier_trust +1 if `courier_plan ≠ leave_alone` (not added again on the 🌀 answer: user decision D4, 3 Dec 2026) | suspicion +5 | `sterilization`: boiling cleans. *Boiling to clean: known in 1836. Germs cause infection: proven 1860s–1870s.* |
| `CHEM_WATER` | Montage, boiling the filtered river water | X | A | suspicion −5; family_trust +1 if `shelter_available`. **Morgan:** supplies +1 | supplies −1 | `counting_atoms` *(D23)*: coefficient, subscript, capital letters; 2H₂O = 6 atoms. *Known in 1836* (numbers written above the line then). |
| `CHEM_BATTERY` | San Jacinto camp, the battery's iron washers rust | counting screen | Fe row filled in | device_integrity +25. **Ellis:** +35 instead | if supplies ≥ 1: supplies −1, device_integrity +10 (partial charge); otherwise no change. No retry. | `conservation_of_mass` *(D23)*: reactants, products; 4Fe + 3O₂ → 2Fe₂O₃ has 4 Fe and 6 O on each side. *Known in 1836* (Lavoisier, 1789). |
| `PHYS_SOUND` | C3, before the escape | B | X | `qte_mods.C3_ESCAPE.stageDelta = −1`. **Ellis:** suspicion −5 | none | `speed_of_sound`: about 1 mile every 5 seconds; light arrives almost instantly. *Known in 1836.* |

## 5c. Science moments: what the player sees (middle-school ready)

### Accessibility rules (every science moment)

| Rule | What it means |
|---|---|
| **Reading level: grades 5–6** | Sentences of 15 words or fewer. Question ≤ 25 words, each answer ≤ 15 words, notebook card ≤ 50 words. Everyday words, no jargon. |
| **A few science words per moment** | Each in **bold** with a plain definition. Most moments have one or two; the atom and rust moments have three, because the class needs those pairs (D23). All 13 words collect in a **Science Glossary** page. |
| **History Glossary** | Texian: an English-speaking settler in Mexican Texas. · Tejano / Tejana: a Mexican Texan man / woman. · Teniente: Spanish for lieutenant, an army officer. · Béxar: the town we now call San Antonio. · Washington-on-the-Brazos: the town where Texas declared independence. · Siege: when an army surrounds a place so no one can leave safely. · Courier: a rider who carries messages. · Dispatch: an official message. · Ford: a shallow place where people can walk across a river. Each term is underlined on first use; tap to see the meaning. |
| **Figure it out, don't memorize** | The right answer can be worked out from the picture on screen plus the hints. Wrong answers are real misconceptions, not jokes. |
| **Picture first** | Each puzzle opens on a picture of the problem (props D-11 to D-17, or the scene). Each answer has a small icon as well as words. |
| **Hints from the lab** | **Y = Hint** shows "Message from the lab team." 2 hints per puzzle. Hints are always free: no penalty, no score. |
| **Two tries** | Try 1 right: ✓ + bonus + ⭐. Try 2 right: ✓ only. Two wrong: ✗, then the answer is explained. (Ellis: try 2 counts as try 1. Rowan: one wrong answer is crossed out first.) |
| **Read to me** | 🔊 on every question, answer, hint and card (built-in iPad speech). Captions always on. |
| **Safety first** | Unsafe answers always get a red **⚠️ Never do this** line. The game never gives recipes for anything dangerous. |
| **Try it with an adult** | Safe experiments get a small box with an at-home version, with the adult steps spelled out. |
| **No time pressure** | Science moments are never timed. |

### The seven science moments

Each block has the exact player text. ✓ = correct, ✗ = wrong (with the "here's why" line), 🌀 = correct but raises Time Ripples.

---

#### 🧪 CHEM_INDICATOR · Element or Compound? *(tutorial, in the lab)*
**Question:** The lab team labeled three jars. Which jar holds an element?
- **A ✓** Fe — iron.
- **B ✗** H₂O — water. → Two capital letters, H and O. That's two elements joined: a compound.
- **X ✗** NaCl — table salt. → Na is one symbol, Cl is another. Two elements make a compound.

**Hint 1:** Count the capital letters. Each capital letter starts a new element.
**Hint 2:** Check the periodic table. Which jar has just one symbol?

**Lit up on the periodic table:** Fe, H, O, Na, Cl

**Notebook card:** **Element**: a pure substance made of one kind of atom. Its symbol has one capital letter, like Fe or Na. **Compound**: a pure substance made of two or more elements. They are joined together, like in H₂O or NaCl. ✔ *Known in 1836* (letter symbols came in 1813)

---

#### 🧪 CHEM_POWDER · Drying the Powder *(Gonzales)*
**Setup:** You spread the wet powder thin to dry in the sun, far from any fire. ⚠️ **Never dry powder near a flame.**

**Question:** As the powder dries, the water leaves it. What kind of change is that?
- **A ✗** A chemical change. The powder became something new. → No. It's still the same powder.
- **B ✗** No change at all. → Water leaving is a change. It just doesn't make anything new.
- **X ✓** A physical change. The water dries up, but the powder is still powder.

**Hint 1:** Did anything new get made, or did the water just leave?
**Hint 2:** Melting, freezing and drying change how something looks, not what it is.

**Notebook card:** **Physical change**: a change in size, shape or state. No new substance is made. Drying, melting and freezing are physical changes. **Chemical change**: a change that makes a new substance. Burning is a chemical change. ✔ *Known in 1836*

**Try it with an adult:** Put an ice cube on a plate. Watch it melt, then let the water dry up. Still water the whole time: physical changes!

---

#### 🧪 CHEM_INK · The Brown Words *(Béxar)*
**Setup:** You write your warning to Josefa in lemon juice. When it dries, the page looks blank.

**Question:** Josefa will warm the paper, and brown words will appear. What kind of change is that?
- **A ✗** Physical. The juice just dried out. → Drying was physical. But turning brown makes something new.
- **B ✓** Chemical. The heat turns the juice into a new, brown substance.
- **X ✗** No change. The words were brown all along. → They were invisible. The heat makes them brown.

**Hint 1:** A new color can be a sign that something new was made.
**Hint 2:** Signs of a chemical change: new color, gas bubbles, a new smell, heat or light.

**Notebook card:** **Signs of a chemical change**: new color, gas bubbles, new smell, or heat and light. Heat turns dry lemon juice into a new brown substance. You can't turn it back into juice. That's how invisible ink works! ✔ *Known in 1836*

**Try it with an adult:** Write with lemon juice and a cotton swab. Let it dry. An adult presses the paper with a warm iron, no steam, until the words turn brown.

---

#### 🧪 CHEM_WOUNDS · Clean Bandages *(the Alamo)*
**Question:** The doctor has hurt men to help, but only dirty cloths. What do you suggest?
- **A ✓** Wash the cloths in boiling water first.
- **B 🌀** Explain that germs cause infections. → True, but nobody had proven that in 1836. *Time ripples…*
- **X ✗** Pack the cut with gunpowder. → That was an old folk remedy. It doesn't help.

**Hint 1:** What does very hot water do to dirty things?
**Hint 2:** You can help without sharing ideas from the future.

**Notebook card:** **Germs**: tiny living things that can cause infections. People first saw them through microscopes in the 1670s. Nobody proved they cause infections until the 1860s and 1870s. In 1836, boiling was known to clean things. Most doctors didn't boil bandages yet. ✔ *Boiling to clean: known in 1836* · ✖ *Germs cause infections: proven in the 1860s–1870s*

---

#### 🧪 CHEM_WATER · Count the Atoms *(Runaway Scrape)*
**Setup:** You let the mud settle and pour it through sand and charcoal. Then you boil it. The lab team sends a question.

**Question:** The lab writes two water molecules as 2H₂O. How many atoms is that in all?
- **A ✗** 3. → That's one molecule: 2 H + 1 O. The big 2 in front means two molecules.
- **B ✗** 4. → You counted the hydrogen. Don't forget the oxygen!
- **X ✓** 6. Two molecules, each with 2 H and 1 O: 4 hydrogen + 2 oxygen.

**Hint 1:** The big number in front counts the molecules. The small number counts atoms in one molecule.
**Hint 2:** Count one H₂O first. Then multiply by the big number.

**Lit up on the periodic table:** H, O

**Notebook card:** **Coefficient**: the big number in front. It tells how many molecules. **Subscript**: the small number after a symbol. It tells how many of that atom are in one molecule. No subscript means 1. **Capital letter**: each one starts a new element. 2H₂O = 4 H + 2 O = 6 atoms. ✔ *Known in 1836* (numbers were written above the line back then; below the line came later)

---

#### 🧪 CHEM_BATTERY · Balance the Rust *(Houston's camp)*
**Setup:** You stack copper coins, iron washers and salty cloth. It charges the compass! But the iron washers start to rust.

**Question:** Does any iron or oxygen go missing? Count the atoms on each side of the arrow.

**Counting screen** (§5b). Equation: **4Fe + 3O₂ → 2Fe₂O₃**

| Element | Reactants | Products | Hint if the left box is wrong | Hint if the right box is wrong |
|---|---|---|---|---|
| Fe (iron) | **4** | **4** | 4Fe means 4 iron atoms. | The 2 in front multiplies everything in Fe₂O₃. |
| O (oxygen) | **6** | **6** | 3O₂ means 3 molecules with 2 oxygen atoms each. | Each Fe₂O₃ has 3 oxygen atoms. There are 2 of them. |

Rowan: the Fe row is filled in for her.

**When solved:** 4 = 4 and 6 = 6. Balanced! Not one atom was made or lost. They just moved around.

**After two wrong checks** (the right numbers fill in):
- Left side: 4Fe is 4 iron atoms. 3O₂ is 3 × 2 = 6 oxygen atoms.
- Right side: 2Fe₂O₃ has 2 × 2 = 4 iron atoms. It has 2 × 3 = 6 oxygen atoms.
- 4 = 4 and 6 = 6. The atoms just moved around. That's conservation of mass!

**Hint 1:** Multiply the coefficient (big number) by the subscript (small number).
**Hint 2:** For 2Fe₂O₃: iron is 2 × 2. Oxygen is 2 × 3.

**Lit up on the periodic table:** Fe, O

**Notebook card:** **Reactants**: the substances you start with, on the left of the arrow. **Products**: the new substances made, on the right. **Law of conservation of mass**: atoms are never made or destroyed in a reaction. So both sides always have the same atoms. ✔ *Known in 1836* (Lavoisier, 1789)

**Try it with an adult:** Put a spoon of baking soda in a zip bag. Stand a little cup of vinegar inside. Seal the bag and weigh it. Tip the cup over and let it fizz. Weigh it again: the same!

---

#### ⚙️ PHYS_SOUND · Flash, Then Boom *(the Alamo)*
**Question:** You see a cannon flash, then hear the boom later. When is it safest to sneak out?
- **A ✗** Run the moment you see a flash. → The flash doesn't tell you how close it is.
- **B ✓** Count the seconds from flash to boom. Go when the guns are far away.
- **X ✗** Wait for total silence. → You can't know when, or if, it will come.

**Hint 1:** Light travels much faster than sound.
**Hint 2:** More seconds between flash and boom means farther away.

**Notebook card:** **Speed of sound**: sound travels about 1 mile every 5 seconds. Light reaches you almost instantly. Count the seconds and divide by 5 to get the miles. It works for thunder too! ✔ *Known in 1836*

**Try it with an adult:** In the next thunderstorm, stay inside. Count from lightning to thunder. Then divide by 5.

---

**D23 (4 Dec 2026):** the five chemistry moments above were rewritten so the game covers the class assignment: elements vs compounds, counting atoms, physical vs chemical changes, and conservation of mass with one balanced equation. The puzzle ids are unchanged. The old words are in git history (and in the draft, `docs/SCIENCE_REWRITE_DRAFT.md`).

**Teacher check:** before release, a science teacher should confirm each card's accuracy and wording, and map each moment to the class's standards (for example, Texas middle-school TEKS on physical vs. chemical changes, mixtures, energy and waves).

### Cut puzzles (v3, 2 Dec 2026, kept for reference, not in the game)

Cut to make the game shorter. If one comes back, it needs its row in §5b again.

##### ⚙️ PHYS_LEVER · Stuck Wagon *(Runaway Scrape)*
**Question:** The wagon wheel is stuck deep in mud. It's too heavy to lift. What do you do?
- **A ✓** Push a long pole under the axle, over a rock, and press down.
- **B ✗** Push harder on the wheel. → It's still too heavy.
- **X ✗** Have everyone pull from the front. → The wheel just sinks deeper.

**Hint 1:** A long pole and a rock can make you stronger.
**Hint 2:** Think of a seesaw.

**Notebook card:** **Lever**: a bar that turns on a point called a **fulcrum**. A long lever lets a small push lift something heavy. A seesaw is a lever! ✔ *Known in 1836, and in ancient Greece*

**Try it with an adult:** Put a ruler over a pencil and stack books on one end. Push the other end. Move the pencil and try again.

---

##### 🌿 BIO_BIRDS · Hidden Sentries *(near San Jacinto)*
**Question:** Guards are hiding in the trees. How can you find them without being seen?
- **A ✗** Follow the loudest sounds. → Loud sounds could be anything. Quiet is a better clue.
- **B ✗** Listen for snoring. → You'd have to get far too close to hear it.
- **X ✓** Watch where the birds stop singing and fly away.

**Hint 1:** Animals notice people before we do.
**Hint 2:** Listen to the birds.

**Notebook card:** **Animal behavior**: how animals act. Birds give alarm calls, go quiet or fly away when people come near. Trackers use clues like this to find animals, and people! ✔ *Known in 1836*

**Try it with an adult:** Sit still outside for five minutes and listen. Then walk around. Do the birds change?

## 5d. Input contexts and QTE parameters

| Context | A | B | X | Y | Other |
|---|---|---|---|---|---|
| explore | advance | back | INTERACT (opens a science cue) | DEVICE (compass screen) | LB = Read to me |
| choice | option A | option B | option X | option Y | Menu pauses the timer. The compass screen opens only by tapping its icon, and the timer pauses. |
| puzzle | answer A | answer B | answer X | Hint | LB = Read to me |
| qte | per QTE | | | | |
| menu | confirm | back | | | |

Home / Xbox / PS and Share / Create buttons are never mapped (iPadOS uses them). Touch has an on-screen button for every action, including Hint and 🔊.

**QTE schema (in content data):** `{pattern, category, totalMs?, perInputMs?, inputs | stages, pressTarget?}`.
- Effective window = (base + `qte_mods` windowAddMs) × character multiplier × `settings.timerMultiplier`.
- Starting defaults, to tune in playtest: directional 1500 ms per input; move/freeze reaction 600 ms; alternating rhythm 20 presses in the listed time; timed press hit zone 400 ms.
- Retry difficulty = max(1, difficulty − 1).

## 5e. Archive wording (sensitive history)

These records must use this wording (or a teacher-approved edit). All are labeled **Fact** in the Archive.

- **`bexar`** adds: "Tejanos fought on both sides. Juan Seguín rode out of the Alamo carrying a call for help, and his Tejano company later fought at San Jacinto. Other Tejanos sided with Mexico."
- **`slavery_in_texas`** (awarded at M1): "Mexico moved to end slavery in 1829. Many Anglo settlers in Texas held enslaved people and wanted to keep slavery. The 1836 Texas Constitution protected it. In the Runaway Scrape, many enslaved people were forced east. Some escaped toward the Mexican army, hoping for freedom. Historians still debate how much slavery caused the revolution."
- **`goliad`** adds: "Some Mexicans risked their lives to save prisoners. Francita Alavez, later called the 'Angel of Goliad,' helped hide some. A few Mexican officers helped too."
- **`native_nations`** (awarded at the San Jacinto camp, Part 2 only): "Comanche, Cherokee, Karankawa, Tonkawa, Lipan Apache and other nations lived in Texas. In 1836 Sam Houston signed a treaty with the Cherokee. The Texas Senate never approved it. In 1839, Texas forced the Cherokee out."
- **`san_jacinto`** adds: "The battle lasted about 18 minutes. Afterward, Texian soldiers killed many Mexican soldiers who were trying to surrender or escape. Shouts of 'Remember the Alamo!' and anger over Goliad made the killing worse."

---

## 6. Read / write matrix (the at-a-glance view)

To be generated from content data (§11.11). Until then, this hand-made version:

W = written, R = read (condition or callback), — = untouched

| Variable | Tut | P0 | C1 | C2 | C3 | Checkpoint | Montage | S (camp + battle) | Ending | Demo snap |
|---|---|---|---|---|---|---|---|---|---|---|
| `run_mode` | — | — | R | — | R | R | — | R | — | — |
| `character_id` | — | R | R | R | R | R | R | R | R | — |
| `suspicion` | — | W | W | W | R W | — | W | R W | — | — |
| `timeline_risk` | — | W | — | — | W | **R** | W | W | **R** | — |
| `device_integrity` | — | — | W | W | W | — | W | R W | — | W |
| `family_trust` | — | — | — | R W | — | — | R W | R W | — | — |
| `courier_trust` | — | — | — | — | R W | — | W | — | R | — |
| `supplies` | — | — | W | W | — | — | R W | R W | — | — |
| `recoveries_left` | — | R W | R W | R W | R W | — | — | R W | R | — |
| `qte_mods` | — | — | W R | — | W R | — | — | — | — | — |
| `cover_identity` | — | W | R | — | — | — | — | R | — | — |
| `device_exposed` | — | W | R | — | — | — | — | R W | — | — |
| `gonzales_choice` | — | — | W R | R | R | — | — | — | — | — |
| `bexar_choice` | — | — | — | W | — | — | — | — | R | — |
| `shelter_available` | — | — | — | W | — | — | R | — | — | — |
| `courier_plan` | — | — | — | — | W R | — | — | — | — | — |
| `courier_fate` | — | — | — | — | W | — | R | R | R | — |
| `checkpoint_choice` | — | — | — | — | — | W | — | — | R | — |
| `montage_choice` | — | — | — | — | — | — | W | — | R | — |
| `knowledge_claim` | — | — | — | — | — | — | — | R W | — | — |
| `intel` | — | — | — | — | — | — | — | R W | — | — |
| `companion` | — | — | — | — | — | — | — | R W | R | — |
| `final_choice` | — | — | — | — | — | — | — | R W | R | — |
| `companion_saved` | — | — | — | — | — | — | — | W | **R** | — |
| `return_window` | — | — | — | — | — | — | — | R W | — | — |
| `extraction_result` | — | — | — | — | — | — | — | W | **R** | — |
| `ending` | — | — | — | — | — | W | — | W | R | — |
| `historical_records` | — | — | W | W | W | W | W | W | R | W |
| `science_notes` | W | — | W | W | W | — | W | W | R | — |

Delayed callbacks (spec: "every decision has a traceable consequence"):

| Decision | Paid off in |
|---|---|
| P0 cover story | Gonzales dialogue; Will (if confused); San Jacinto credibility |
| Gonzales role | Ortiz's path (sneak bonus); Béxar entry; Jonah at the Alamo |
| Béxar family | Scrape wagon and Tomás's ford; Josefa vouches; Tomás as companion |
| Jonah's letter | Whether he'll ride out alone |
| Alamo courier | Seen on the Scrape road or among the wounded; companion pick at camp; memorial; Home Early epilogue |
| Scrape aid | Supplies; family trust |
| Knowledge claim | Intel → easier escape, skips recon; Time Ripples |
| Final choice | Ending family |

---

## 7. Endings

There are **five endings** *(v3)*. Two can happen at the end of Part 1, four at the end of Part 2 (Stuck can happen in both).

**Who sets `ending`** (exactly once per run, at the first of these the run reaches):

| Node | When | Checks, in order (first match wins) |
|---|---|---|
| `CHECKPOINT_RESOLVE` | after the Alamo | `timeline_risk ≥ 60` → **Stuck**. Otherwise the `CHECKPOINT` choice: End here → **Home Early**; Keep going → Part 2 (no ending yet). |
| `C5_RIPPLE_CHECK` | after the knowledge claim at camp | `timeline_risk ≥ 55` → **Stuck**. Otherwise go on. |
| `S2_RESOLVE_ENDING` | after the final escape | 1. **Stranded**: `extraction_result ≠ success`. 2. **Stuck**: `timeline_risk ≥ 55`. 3. **Protector**: `companion_saved = true`. 4. **Observer**: otherwise. |

1. **Stuck** *(replaces Paradox)*: time snags. The compass spins, the same moment seems to repeat, and the lab can't reach you yet. Then the history you missed plays as cards (§5, History cards), so you still learn how it ends. Recap: *"You changed too much. Time snagged, and you got stuck."* Then it lists **every Time Ripples source** from `choiceLog`, `puzzleLog` and `qteLog`. Dr. Vega and your team are still working to bring you home: hopeful, never "forever".
2. **Home Early** *(new)*: you chose End here at the checkpoint. Dr. Vega's team pulls you home while the compass is steady. History cards show what happened next. Recap: *"You made it home. But Texas's story wasn't over yet…"* and an invitation to play Part 2 another time.
3. **Stranded**: `extraction_result ≠ success` (failed escape after all retries, or C6 Y). Copy: *"The window flickers shut. But the compass still blinks. Dr. Vega and your team are locking on. To be continued…"* If C6 Y, the recap adds: *"You chose to help instead of escape. Your team is coming for you."* Stranded always ends on a rescue in progress, never "forever".
4. **Protector**: `companion_saved = true`
5. **Observer**: otherwise

**All recaps** add: *"You helped with science people already knew in 1836:"* followed by the puzzles answered right on the first try, leaving out 🌀 answers and the tutorial puzzle. `endingsSeen` is updated.

**Secret page** *(user decision D22, 4 Dec 2026)*: a bonus, not a separate ending (it doesn't count in "Endings found").
- **Earned by:** an **Observer or Protector** ending **and** at least **4 first-try ⭐s** this run. A ⭐ = a puzzle answered right on the first try (Ellis: her second try counts as a first); each puzzle counts once; the tutorial practice puzzle and 🌀 answers give no ⭐. A full Part 2 run has up to 6 (5 chemistry + the sound puzzle, which the warn-Jonah path skips). The demo follows the same rule.
- **Shown:** after the normal ending, before the recap, as one journal page: a pencil sketch of the three girls around a campfire, taped in (`art/drawings/k01_campfire_sketch.png`; AI-made at the owner's request and approved by the owner, 6 Dec 2026), the title *A Night Without Running*, the quote *"I'll remember this. Not the battle. This."*, *"Sketched by [name], the night nobody was running."*, one history fact and the badge **🏅 Master Historian**. No extra scene. Then the recap, which repeats the badge.
- **Fact** *(history teacher to check)*: *"The Runaway Scrape lasted from March to late April 1836. When news of San Jacinto spread, families began to head home."*
- **Kept:** the page stays in Field Notes → Archive for good (profile `secretPageSeen`).
- **Hint:** every other ending's recap says *"There's a secret ending… earn more ⭐s and see Part 2 through."*

**Gold secret page** *(user decision D24, 6 Dec 2026)*: the top version of the secret page.
- **Earned by:** everything the secret page needs, **and** a ⭐ on **every** science question met this run (a path that skips the sound puzzle can still be perfect), **and never caught**.
- **Caught** = Captain Reed questions you (`S1_INTERROGATION`, at `suspicion ≥ 70`) **or** someone sees the compass (`device_exposed`). Right answers lower suspicion, so an all-⭐ run rarely, if ever, meets Reed's questions; the compass is the main risk.
- **Shown:** the same page with a gold frame, *"Gold secret page found!"* and a second badge, **🏆 Unseen Scientist** (*"A ⭐ on every science question, and nobody caught you."*). Kept in the Archive (profile `goldPageSeen`).
- **Hint:** a recap with the page but not the gold says *"There's a gold page too… Earn a ⭐ on every science question. Don't let Captain Reed question you, or anyone see your compass."*
- **During play:** the tutorial says *"⭐ Get the science right on your first try, and stay hidden. Something special is waiting."* A right answer's result screen says how it helped and, with a ⭐, how many you have so far. The compass screen shows the ⭐ count and the goal.

**Ending screen buttons:**
- Stuck and Home Early: **Back to the home screen** (so the next player can start).
- Home Early also says the checkpoint autosave (made *before* the choice) is kept. Loading it later puts the player back at the checkpoint, where they can choose Keep going (if Time Ripples are under 40).
- Part 2 endings: **Replay from San Jacinto** and **Back to the home screen**.

**Team reunion:** Home Early, Observer and Protector end with the team and Dr. Vega back together in the lab. In Stranded and Stuck, Dr. Vega and the teammates are still working to reach you (hopeful).

**Character epilogue** (one line or card per character × ending = 15):
- Rowan: what she noticed (uses `goliad_testimony`, `courier_trust`)
- Morgan: whom she protected (uses `companion`, `bexar_choice`, `montage_choice`)
- Ellis: what she outsmarted (uses `bexar_choice=misdirect`, the S_TRICK result, `final_choice`)
- In Part 1 endings, epilogues use only what Part 1 set (`bexar_choice`, `courier_fate`, `courier_trust`, `gonzales_choice`).

## 8. Balance check (current numbers, v3)

**Time Ripples sources:** P0 truth 25 · P0_HIDE ✗ 15 (can't happen with truth, which skips the hide) · C3 B warn 25 · CHEM_WOUNDS B 10 · M3 X map 10 (not offered when Tomás's ford replaces X) · C5 Y reveal 25 (full only) · C6 X hide 15.

| Check | Result |
|---|---|
| Part 1 most possible | truth + warn + wounds 🌀 = 60. Without truth: 15 + 25 + 10 = 50. Before the Alamo: 25 at most. |
| Stuck at the checkpoint (≥ 60) | Only truth + warn + wounds 🌀 = 60 (margin 0: exactly at the limit). Open to all 3 characters (Rowan keeps B warn; Rowan's crossed-out wounds answer is X, so B 🌀 stays). Needs two 25-point 🌀 choices. |
| Keep going offered (< 40) | Yes for 0, 10, 15, 25, 35. No for 40, 50 (truth + warn, or warn + wounds + hide ✗). |
| Stuck at `C5_RIPPLE_CHECK` (≥ 55) | e.g. truth + wounds + reveal = 60 (margin 5, works with or without Tomás's ford). Needs the reveal (25). |
| Stuck at the end (≥ 55) | e.g. truth + reveal + hide = 65. |
| Without any 25-point choice | Part 1 max 25 (hide ✗ + wounds); full game max 25 + 10 + 15 = 50, under 55. **So nobody gets stuck from a failed QTE alone, or from small ripples alone.** Every ripple choice is followed by a 🌀 toast, and the compass shows the ripple level (D21). |
| Device Power | Start 80. Lowest ≈ 0 only with many failures plus Hide; **no rule reads 0**. Under 40 is what matters. Highest 100. |
| Escape difficulty | 1–4 (hardest: help ✗ or hide, power < 40, no intel) |
| Endings per character | Full: Stuck (checkpoint or Part 2, as above); Home Early via End here; Stranded via C6 Y always; Protector via A ✓ or X; Observer via B. All 5 reachable for all 3 characters, including with Classroom mode (Stranded via Y). Demo: all except Home Early. Must be confirmed by automated tests. |

**Decisions per run:** short game 6 (P0, C1, C2, C3_LETTER, C3, CHECKPOINT). Full game 10 (+ M3, M3_ROAD, C5, C6), +1 for Rowan (Goliad), +1 when S1_COMPANION is offered = **10–12** (spec 8–12). The short game is below the spec's 8 on purpose (user decision, 2 Dec 2026).

**Science per run:** short game 3 chemistry puzzles (4 with the tutorial) + 1 physics. Full game 5 chemistry (6 with the tutorial) + 1 physics. Demo: 3 chemistry, 1 physics.

**QTEs per run:** short game 2–4. Full game range 2–8 (Ellis up to 9), typically 5–7. Demo 2–5. (Approved exception to spec, §0.)

**Length:** short game about 14 min, full game about 22–27 min (estimates until playtested). Demo about 13 min (see §5, Demo).

## 9. What the player sees (HUD & journal)

- **During play:** the only meter on screen is a small **compass icon** in the corner showing Device Power (art U-12 strong, U-13 when under 40). The science cue (flask or lever) appears when a science puzzle is ready. Toasts follow the §4 toast rule. Ripple warnings appear at 40 and 50.
- **Compass screen** (DEVICE in explore, or tap the icon):
  - 👁 Eyes on You: Unnoticed (0–39) · Watched (40–69) · Suspected (70+)
  - 🌀 Time Ripples: Calm (0–39) · Rippling (40–49) · Breaking (50+)
  - 🔋 Device Power: %
  - 🎒 Supplies: 0–3 icons
  - ⭐ Science Stars: first-try answers this run, with the secret-ending goal *(D24)*
- **Journal (field notes):**
  - People page (Josefa & Tomás, Jonah: Distrusts / Wary / Neutral / Friendly / Trusts).
  - Archive x / 11 with **Fact** / **Dramatized** labels; Rowan-only slots show "Only Rowan can find this."
  - Science Notebook x / 7 with ⭐ for first-try answers; Science and History Glossaries.
  - Memorial entry if needed.
  - Archive and Notebook also show progress across runs (profile).
- **End recap:** ending card, character epilogue, your key choices, Time Ripples sources (Stuck), "1836 science" list, archive and notebook counts.

## 10. Initial state (copy into `src/core/state.ts` later)

```ts
export const initialRunState = (characterId: CharacterId, runMode: RunMode = 'full'): RunState => ({
  character_id: characterId,
  run_mode: runMode,
  suspicion: 10,
  timeline_risk: 0,
  device_integrity: 80,
  family_trust: 0,
  courier_trust: 0,
  supplies: 1,
  recoveries_left: CHARACTERS[characterId].extraRecoveries, // ellis: 1, others: 0 (QTEs only)
  qte_mods: {},
  cover_identity: 'unset', // 'traveler' | 'confused' | 'fled' | 'truth'
  device_exposed: false,
  gonzales_choice: 'unset',
  bexar_choice: 'unset',
  shelter_available: false,
  courier_plan: 'unset',
  courier_fate: 'unknown',
  checkpoint_choice: 'unset', // 'end_here' | 'keep_going'
  montage_choice: 'unset',
  knowledge_claim: 'unset',
  intel: false,
  companion: 'none',
  final_choice: 'unset',
  companion_saved: false,
  return_window: false,
  extraction_result: 'unset',
  ending: 'unset',
  historical_records: [], // stored sorted
  science_notes: [],      // stored sorted
});
```

## 11. Automated narrative validation (must pass before content is "done")

Run on every build against the real content data. **Reachability is proved by playing legal sequences of choices, QTE results and puzzle answers**, never by setting variables by hand.

1. Every choice, timeout, QTE result and puzzle result points at a node that exists.
2. Every character (Rowan, Morgan, Ellis) can reach all five endings in full mode, and every ending except Home Early in demo mode.
3. Every ending can be explained from `choiceLog`, `qteLog` and `puzzleLog` (the recap generator produces a reason for each).
4. No scene references a character or event the player hasn't met, in full, short and demo play (e.g. no Tomás in demo, no Jonah dialogue when `courier_fate=lost`, no Part 2 people in Part 1 epilogues).
5. No branch produces an impossible state (values in range, `courier_fate` consistent with `courier_plan`, `companion_saved` only if a companion exists, `ending` set exactly once, no Part 2 node after `checkpoint_choice=end_here`, Keep going never offered at 40+).
6. Every QTE failure leads to a node that lets the story continue.
7. The short path, the full path and the demo path all complete for every character, within the time budget.
8. The story graph (`.dot` / `.svg`) is generated from the same data and attached to the build.
9. Every full run hits at least 5 chemistry puzzles plus 1 physics moment; every short run at least 3 chemistry plus 1 physics (the demo: at least 3 chemistry and 1 physics, or 2 chemistry and 1 physics if it ends Stuck at the checkpoint, user decision 2 Dec 2026). Every puzzle has a Science Notebook note with a "known when" label.
10. **Readability check** on all science text (§5c limits): word counts per question, answer and card, sentences of 15 words or fewer, and a Flesch-Kincaid grade of 6 or lower. Every unsafe wrong answer carries a ⚠️ line.
11. The §6 matrix is generated from the data. Every variable is written somewhere and read somewhere.
12. No timeout targets a character-only option, or one that causes `courier_plan=stay`, a trust loss, a Time Ripples rise or an abandonment.
13. No C6 option is at least as good as another on every measure (companion saved, escape difficulty, Time Ripples, Device Power).
14. Stuck is reachable at the checkpoint, at `C5_RIPPLE_CHECK` and at the end, for each character, by legal play; and **no** legal run reaches a limit without at least one 25-point 🌀 choice.
15. Correct-answer slots: at most 3 of 7 in any slot (now A 2, B 3, X 2). Every ✗ path is reachable for Morgan and Ellis (Rowan exempt). *Exception (user decision D17, 3 Dec 2026): CHEM_WOUNDS has one ✗ answer and one 🌀 answer, so its ✗ result can't happen; that's accepted.*
16. Supplies are always ≥ 1 at C2.
17. **Platform checks (M0, on the real iPad):** speech voice chosen after `voiceschanged`, with a fallback, and the 🔊 button hidden if no voice exists; the first `speak()` happens on a tap; long text is split into sentences; behavior with the silent switch and as an installed home-screen app. Gamepad needs a secure context (HTTPS) and a first button press; Home/Share are excluded; polling continues while DOM overlays are open.
