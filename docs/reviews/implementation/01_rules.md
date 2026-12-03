# Red team 1 — rules fidelity (2 Dec 2026)

Reviewer: AI red-team agent (read-only). All findings confirmed with scripted legal playthroughs (tests/narrative/play.ts). No critical/high findings. vitest 150/150, validate --partial green.

## Findings
- **F1 · medium · Ending-screen buttons wrong for two endings** (`src/core/endings.ts:134-145`, buttons keyed on `return_window`). GAME_STATE §7: Stuck/Home Early → home only; Part 2 endings (incl. Stranded) → Replay from San Jacinto + home. Code: Stranded via C6 Y → home only; Stuck at S2_RESOLVE_ENDING → Replay + home. Fix: buttons by ending id.
- **F2 · medium · S_EXTRACT recovery retry after the lab boost is too easy** (`engine.ts:385,394`): uses boosted difficulty 1, so recovery retry = 1; rule says max(1, formula difficulty − 1). Repro: Ellis, C6 X, no intel, power 70 → attempts (d) 3,1,1; third should be 2. Fix: keep base difficulty.
- **F3 · low · Duplicate 🌀 toast at CHEM_WOUNDS ripple answer**: generic "🌀 Time ripples." on the answer step, named "🌀 Time ripples. That idea is about thirty years early." one step later. Fix: named toast in puzzle rippleExtra, or let it replace the generic one.
- **F4 · low · Toast wording/merging differs from chapter scripts**: P0_COVER Y (script: "🌀 Time ripples. Someone will remember what you said."), C3_COURIER B (script one toast "🌀 Time ripples. Jonah will remember that."), C4_AID X ("🌀 Time ripples. You led them with knowledge from the future."), C6 X ("🌀 Time ripples. They saw the device."). Code shows generic and named toasts side by side. Fix: named 🌀 toasts replace the generic one in the same step.
- **F5 · low · Wrong CHEM_BATTERY fail line when the kit had exactly 1 item** (`07_san_jacinto.ts:121-137`): line reads supplies after the ✗ effect spent it.
- **F6 · low · Failed tries missing from qteLog when a retry follows** (`engine.ts:256-258`, `:386-395`): only the final try logged; usedLabBoost lost after a later recovery try. Fix: log each failed try.

## Ambiguities the code guessed at
- A1 Morgan + 🌀 on CHEM_WOUNDS: both the 🌀 bonus and Morgan's first-try bonus apply → courier_trust +2. Script reads like a single +1.
- A2 A first-try 🌀 answer gets the ⭐ on the notebook card, but the recap excludes 🌀 answers.
- A3 Character/option "window" modifiers lengthen only total time for stealth and timed-press QTEs; the reaction window / hit zone isn't scaled (the settings multiplier does scale them). Rowan's stealth and Morgan's crossing bonuses are weak.
- A4 Retry difficulty on staged QTEs lowers stages and inputs for C3_ESCAPE but only stages for S_EXTRACT.
- A5 Ripple warnings are skipped when an ending is set in the same step (35 → 60 jump at C5 Y goes straight to Stuck with no warning).
- A6 San Jacinto autosave at S2_ENTRY vs "San Jacinto entry"; a demo Stuck at the checkpoint gets HISTORY_1–3 but not the Béxar card/record; CHEM_BATTERY "No retry" read as no third try.

## Checked and correct
All effect values (P0, C1, C2, C3, M3, S incl. C5/C6); timeout targets and hidden options; character variants replace the right slots; pre-effect conditions; puzzle tries, Rowan's elimination, Ellis's Tinkerer, first-try bonuses; recovery only on stealth/trick/escape; S_EXTRACT formula; courier_fate table, shelter, companion fallback, return_window; ending priority and 60/55 limits; ending set once; Keep going < 40; no checkpoint timer; history routing and records; demo order; Classroom mode; recap lines and Stuck ripple sources.
