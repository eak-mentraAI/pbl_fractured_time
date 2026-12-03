# Story Script — second draft

> **Since the game was built (2 Dec 2026), the content pack in `src/content/` is the source of truth for text.** These files are the archived draft it was transcribed from. To read the current script, run `npm run export-script` and open `docs/generated/script.md`. Change text in `src/content/chapters/`, not here.

**Status:** v3 shorter-game pass, 2 Dec 2026 (about 25% fewer words, Part 1 / checkpoint / Part 2, new Stuck and Home Early endings, camp joined to San Jacinto, bird and lever puzzles cut). Matches **GAME_STATE.md design lock v3**. Before that: v2 pass by Claude, 1 Dec 2026, which matched design lock v2 and applies the judge's plan in [`../reviews/script_redteam_v2.md`](../reviews/script_redteam_v2.md). **Not yet reviewed by a person.** Edit anything.

This is the words-and-pictures layer on top of the rules in [`../GAME_STATE.md`](../GAME_STATE.md). If the script and the rules ever disagree, the rules win and the script gets fixed.

## Files (play order)

| File | Covers | Rules section |
|---|---|---|
| [00_title_select_tutorial.md](00_title_select_tutorial.md) | Title, character select, lab tutorial, demo cold open | §5 Tutorial, Demo |
| [01_fracture.md](01_fracture.md) | P0 The Fracture (the launch plays here) | §5 P0 |
| [02_gonzales.md](02_gonzales.md) | C1 Come and Take It | §5 C1 |
| [03_bexar.md](03_bexar.md) | C2 Road to Béxar | §5 C2 |
| [04_alamo.md](04_alamo.md) | C3 The Alamo | §5 C3 |
| [05_montage.md](05_montage.md) | Declaration, Goliad, Runaway Scrape | §5 M |
| [07_san_jacinto.md](07_san_jacinto.md) | S San Jacinto: Houston's camp + Eighteen Minutes (one chapter since v3; `06_camp.md` was merged in) | §5 S |
| [08_endings.md](08_endings.md) | Checkpoint (end of Part 1), 5 endings, Dr. Vega and the team, 15 epilogues, recap | §5 Checkpoint, §7 |
| [09_journal_and_ui.md](09_journal_and_ui.md) | Archive, People, toasts, compass, demo bridge cards, system text | §4, §5e, §9, Demo |

## How to read a scene

```
### C1_HELP                               ← node ID (same IDs as the rules, §5)
🖼 g01_gonzales_town · front: f01_grass    ← background picture · layer in front
NARRATION: Text in the story box.          ← no speaker
JONAH (hopeful): What he says.             ← speaker (which face to show)
YOU (worried): What your girl says.        ← the girl the player picked
  [R] Rowan says this instead.             ← only when playing Rowan ([M] Morgan, [E] Ellis)
[if suspicion ≥ 50] JONAH: …               ← only shown when the rule is true
VEGA ✉: Dr. Vega, on the compass.          ← the adult lab director (voice and text, no portrait)
LAB ✉: The two teammates, on the compass.
  [lab=E] Only if Ellis is in the lab.     ← teammate-voice variant ([lab=R], [lab=M])
TOAST: Josefa will remember that.          ← pop-up (rule in 09)
📜 Archive: …                              ← journal stamp (a badge, not a pop-up)
```

- **`▶ CHOICE`**, **`▶ QTE`** and **`▶ SCIENCE`** blocks point at the matching ID in GAME_STATE.md. Button labels, effects, timeouts and puzzle text are locked there. This script adds what people **say** before and after.
- Every node ID in the rules' §5 order lines is a heading here. A few extra headings (`C1_ENTRY`, `C1_EXIT`, `P0_LAB`, `C3_RIDE`, `S1_INTERROGATION`, `S2_ENTRY`…) are entry, exit or lead-in scenes inside the same beat.
- `✓` = success line, `✗` = fail line, 🌀 = raises Time Ripples.
- Meter pop-ups (👁 🔋 🎒) aren't written in the chapters. The game builds them from the rule in 09.
- Faces you can use: the girls have *neutral, happy, worried, determined*. Jonah: *neutral, hopeful, scared, sad*. Josefa: *neutral, grateful, worried, stern*. Tomás: *neutral, happy, scared, brave*. Will: *neutral, nervous, relieved, brave*. Reed: *stern, doubtful, suspicious, impressed*. Ortiz, Lucy, Isaac and Dr. Vega have no face sheet.

## Writing rules

1. **Short lines.** One or two sentences. Aim for 15 words; never more than 28.
2. **At most about 8 story boxes (150 words) between things the player does.** Facts that don't fit go in the Archive.
3. **Grade 5–6 words, standard English for everyone.** Spanish is followed by its meaning in the same line.
4. **PG.** Danger is distance, sound and faces. No fire, no gunfire near a companion, no injuries described. A wrong science answer never hurts anyone.
5. **No celebrating death, on either side.**
6. **History stays fixed.** The player can change what happens to made-up people. She can't change a battle.
7. **Every side is human.** Texian, Tejano and Mexican characters all get reasons, fears and kindness.
8. **Real people stay far away.** Houston, Travis, Santa Anna and Seguín are named or seen at a distance.
9. **An adult is responsible.** Dr. Vega runs the launch, owns the accident and leads the rescue.
10. **Each girl sounds like herself.** Rowan notices and asks. Morgan steps in and reassures. Ellis jokes and plans.
11. **Tricks aren't celebrated.** Ellis only tricks a patrol hunting a family, and says she doesn't like it.

## The two teammates

| You picked | T1 | T2 |
|---|---|---|
| Rowan | Morgan | Ellis |
| Morgan | Rowan | Ellis |
| Ellis | Rowan | Morgan |

## Story inventions that still need a yes or no

| # | Invention | Why |
|---|---|---|
| 1 | **Time skips.** The cracked compass is "stuck" to big moments and drags you forward to each one. | Explains how one girl sees October 1835 to April 1836. |
| 2 | **The Declaration is a compass "echo".** You watch a recording. You aren't there. | Matches the "dated flashback" rule. |
| 3 | **Josefa's family is split.** Her husband Mateo rides with Seguín. Her brother is in the Mexican army. | Shows Tejanos on both sides. |
| 4 | **Your Alamo escape is the night of March 3**, then the compass skips you to a far hill at dawn on March 6. | You never see the assault, and the sound puzzle needs guns firing. |
| 5 | **The ink note warns Josefa of a house search** for families of Seguín's men; she then hides you. | The rules say she "reads it and hides you" but not what the note says. (The judge's plan suggested "North road is open".) |
| 6 | **Button Y works through a "safety pulse"** that protects whoever holds the compass and uses nearly all its power. | The rules name the option but not how it works. |
| 7 | **Home Early** *(v3)*: after the Alamo, while the compass is steady, Dr. Vega's team can pull you home once without a recharge. | Explains the End here choice at the checkpoint. |

## Where this draft differs from the judge's plan

The plan is in `docs/reviews/script_redteam_v2.md`. Its ten rules changes (RC-1 to RC-10) were **approved on 1 Dec 2026** and are applied in GAME_STATE.md and here. Two small differences remain:

- **Ortiz's path:** the cornfield path, to match picture `g04_sneak_path`. The plan said "reeds".
- **Ink note:** see invention 5.

Two extra tags came with the rules changes: `[hard]` marks lines hidden by "Skip the hardest part", and `[full only]` marks lines left out of the demo.

## Still to do

- You and Grace read it. A history teacher and a science teacher check it.
- Read-aloud test with a real middle schooler.
- Word budget: `python3 tools/script_wordcount.py` estimates one typical playthrough per chapter against the v3 caps (about 1,950 story words for the full game). Run it after any edit. It follows one path (Rowan, first options, everything succeeds), so check other paths by reading.
- Readability check (GAME_STATE.md §11, check 10) once the text is in content data.
