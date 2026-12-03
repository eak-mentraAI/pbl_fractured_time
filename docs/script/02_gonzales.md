# 02 · C1 — Come and Take It

Rules: GAME_STATE.md §5, C1. Order: `entry → C1_HELP → CHEM_POWDER → C1_CANNON or C1_SNEAK (none for B) → exit`.
History anchor: Gonzales, October 2, 1835.

### C1_CARD
**Chapter card:** COME AND TAKE IT
**Date line:** Gonzales, on the Guadalupe River · October 1, 1835

### C1_ENTRY
🖼 g01_gonzales_town · portrait: YOU

NARRATION: Log cabins. In the road, an ox cart with a very small brass cannon.
YOU (neutral): All this fuss over *that*?
  [R] Why does everyone keep watching the river?
  [M] Little kids, right in the middle of this.
  [E] That cannon couldn't knock over a fence. This isn't about the cannon.

[if confused] WILL (relieved): Here's Gonzales. Stay near me. I'm guarding. Never guarded anything.
[if not confused] WILL (nervous): Will Carter. I'm s'posed to guard. Never guarded anything.
[if cover_identity = truth] TOWNSWOMAN: That's her. The strange girl from *tomorrow*.
[if cover_identity = fled] RIDER: You! The one who ran! Well, you ran the right way.
[if device_exposed] BOY: A girl in the woods has a watch that glows like a blue star!

OLD SETTLER: The government lent us that cannon. Now soldiers across the river want it back.
[full only] TOWNSWOMAN: It's not the cannon. It's an army giving orders.
[full only] NARRATION: Two women sew a white flag: a star, a cannon, four words.
**Flag lettering (added in game):** COME AND TAKE IT
OLD SETTLER: We need every hand tonight. Even strange ones.

### C1_HELP
**▶ CHOICE `C1_HELP`** "How will you help?" (timeout → X)

- **A · Help move the cannon**
  YOU (determined): Show me where to push.
    [M] Move over. I've got this end.
  NARRATION: It's been hidden in a peach orchard. Until tonight.
  JONAH (hopeful): I'm Jonah Pryor. I carry messages, mostly. Tonight, cannons.
- **B · Carry supplies for the town**
  YOU (neutral): I can carry. Food, water, anything.
  TOWNSWOMAN: Bless you. These go to the men by the river.
  NARRATION: You work in plain sight. Nobody looks twice at a girl with a sack.
  NARRATION: For your trouble, she gives you salt and a clean cloth.
- **X · Stay hidden and observe**
  YOU (neutral): I'll keep out of the way.
    [R] I see more from the edges.
  NARRATION: Your job is to witness. So witness.
- **Y · Approach the Mexican soldiers**
  YOU (determined): Has anyone actually talked to them?
    [E] Everyone's guessing what they want. I'll ask.
  → **C1_ORTIZ**

### C1_ORTIZ *(only after Y)*
🖼 g03_soldiers_river · body: c11_ortiz_body

NARRATION: Fog on the water. A young officer in a blue coat waits on the far bank.
ORTIZ: Buenos días, señorita. Good morning. You are brave, or you are lost.
YOU (neutral): Maybe both. Why are you here?
ORTIZ: My government sent us for the cannon. This is Mexico's land, under Mexico's laws.
ORTIZ: My orders are to take it home *without* a fight. Half my men are farmers' sons. They fear the rifles too.
ORTIZ: Go back by the cornfield path. Nobody watches it. I would not see you hurt for asking.
TOAST: Teniente Ortiz will remember you.

### CHEM_POWDER
🖼 g01_gonzales_town · prop card: d17_drying_powder · 🧪 flask cue

OLD SETTLER: Our powder's damp. No boom, no cannon.
NARRATION: A man carries the sack toward the cook fire.
YOU (worried): Wait. Can I see that?

**▶ SCIENCE `CHEM_POWDER`** (text in GAME_STATE.md §5c)

- ✓ OLD SETTLER: Sun and patience. The girl's got sense.
- ✗ *(after second wrong answer)* TOWNSWOMAN: Mercy, not near my fire! Spread it thin in the sun, child. Far from any flame.

### C1_CANNON *(after A)*
🖼 g02_cannon_closeup

**▶ QTE `C1_CANNON`**
**Prompt:** Push! Tap **left, right, left, right** to roll the cannon.
- ✓ JONAH (hopeful): We did it! You push like an ox. That's a compliment.
  TOAST: The volunteers trust you a little more.
- ✗ NARRATION: The wheel slips. You bump the cart. Something in your pocket goes *crack*.
  YOU (worried): Please don't be the compass. … It's the compass.

### C1_SNEAK *(after X or Y)*
🖼 g04_sneak_path · front: f01_grass

- X: NARRATION: To see anything, you need to get closer without being seen.
- Y: NARRATION: The cornfield path, like he said. But a scout's lantern swings across it.

**▶ QTE `C1_SNEAK`**
**Prompt:** Move while the lantern looks away. **Freeze** when it swings toward you.
- ✓ NARRATION: You reach the last cabin without a sound.
- ✗ SCOUT: Who's there? … That odd girl again?

### C1_EXIT
🖼 g03_soldiers_river · front: f03_smoke

**Date line:** Before sunrise · October 2, 1835

NARRATION: Thick fog. The white flag goes up.
NARRATION: One boom. A few shots. Then the soldiers turn back toward Béxar.
[if gonzales_choice = approach] NARRATION: On the far bank, one officer looks back at the town, then follows his men.
YOU (neutral): That's it? It's over?
OLD SETTLER: Over? Child, it's only just started.
  [R] YOU (worried): They don't know what's coming. I do. And I can't say a word.
  [M] YOU (worried): By spring, these families will be running.
  [E] YOU (neutral): They left without the cannon. I don't think either side wanted this.
📜 Archive: Come and Take It [+ The View Across the River, if you met Ortiz]

NARRATION: The compass sparks. All the leaves fall at once.
VEGA ✉: It's pulling you forward. Hold on. We're with you.
YOU (worried): Hold on to WHAT?

→ **C2_CARD** (full) · **CONTENT_NOTE_C3** (demo)
