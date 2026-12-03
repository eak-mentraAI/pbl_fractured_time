# Red team 2 — content, PG and history (2 Dec 2026)

Reviewer: AI red-team agent (read-only). Method: diffed every dialogue/variant line in docs/script against docs/generated/script.md; checked science.ts against GAME_STATE §5c; journal.ts against §5e and script 09; read UI files and new scenes.

**Clean:** all §5c science text exact; all 11 archive records match (§5e exact apart from quote style); [R]/[M]/[E] and [lab=] variants on the right lines; [if …] tags map to equivalent conditions; no line > 28 words, no sentence > 18 words; Spanish glossed; dates/numbers in dialogue check out.

## HIGH
- **H1** History cards show the Goliad and San Jacinto killings with no content note / no "Skip the hardest part" gating (`src/content/chapters/09_cards.ts` lines 6–7 SPRING used by HISTORY_1 and BRIDGE_2; line 44 HISTORY_3). In Part 2 the Goliad text is behind CONTENT_NOTE_M2 and tagged hard. A player who skipped at the Alamo and then goes Home Early / gets Stuck still reads both. Fix: content note before HISTORY_1/3, or tag the killing sentences `hard` with a gentler fallback; person review of card text.
- **H2** CHECKPOINT contradicts itself at Time Ripples 40–59 (`08_endings.ts:41–46`): Vega says "Or you can stay…" then "Time is too shaky…"; prompt still offers staying; only A shown. Also "Your call. We're with you either way." was made conditional (script deviation). Fix: make "Or you can stay…" conditional on risk < 40; own prompt for 40–59.

## MEDIUM
- **M1** Multi-stage QTE prompts rendered as one joined string (S_EXTRACT five prompts; C3_ESCAPE three) — `Qte.tsx:44`. Fix: per-stage prompt array.
- **M2** Scripted S_EXTRACT failure lines dropped ("You stumble. The window starts to close—", VEGA "Not yet it doesn't. Boosting the signal. Go again!", Ellis "Okay. New idea."); generic engine text used instead.
- **M3** Archive labels every fact paragraph "✔ Fact", including "Still debated:", "Bigger picture:", "Based on fact:" (`FieldNotes.tsx:177–180`).
- **M4** After two wrong answers the right answer is never shown (§5c "then the answer is explained"); engine gives correctSlot, UI ignores it.
- **M5** CHEM_BATTERY fail line can be wrong when the last kit item was used (supplies 1 → 0) (`07_san_jacinto.ts:122–130`).
- **M6** Developer-invented UI text needs a reviewer: "✓ Right"/"✗ Wrong", "Here's why:", "🧪 Science Notebook" stamp, "Found in any journey", recap science lines (`endings.ts:36–41`), tutorial QTE prompt, "Turn your iPad sideways", "Hold to fill the bar", settings words, error messages, slot name "Checkpoint".

## LOW
- L1 Quote marks in §5e wording (single vs double).
- L2 Alamo defender count: scene "Fewer than two hundred" vs archive "About 200".
- L3 Italics dropped: Goliad survivor quote in OBSERVER epilogue needs quotation marks; minor emphasis losses.
- L4 HISTORY_3 last line "That's how it ended. You still learned it." reads glib after the killing line; HISTORY_1 has no date line.
- L5 Home Early praise "That was brave, and it was smart." even when forced home at 40–59.
- L6 "The window flickers shut. But the compass still blinks." plays twice in a row (S_EXTRACT fail + STRANDED_SCENE).
- L7 Empty "Here's why:" for warn-only wrong answers.
- L8 Physics puzzle shows 🧪 instead of ⚙️ (`Science.tsx:90`).
- L9 Teacher sign-off on gunpowder-drying text (locked §5c text; borderline "how-to").
- L10 Documented deviations to confirm: C3_EXIT "[if skipped]" line always shows; M2_SURVIVOR narration folded into prompt; "RIDER 2" → "Rider"; CHEM_INK small print as narration.
