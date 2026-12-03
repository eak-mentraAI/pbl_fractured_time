# 03 · C2 — Road to Béxar

Rules: GAME_STATE.md §5, C2. Order: `entry → C2_FAMILY → C2_STREETS or C2_TRICK → CHEM_INK → exit`.
History anchor: the Battle of Béxar, December 5–9, 1835. *Not in the demo.*

### C2_CARD
**Chapter card:** ROAD TO BÉXAR
**Date line:** San Antonio de Béxar · December 7, 1835

### C2_ENTRY
🖼 b03_night_alley · body: c05_tomas_body

TOMÁS (brave): Psst! You're no soldier. Inside, before the patrol comes back!
LAB ✉: It's December now. Two months passed for everyone but you.
[if gonzales_choice = cannon] TEXIAN VOLUNTEER: The cannon girl from Gonzales! Keep your head down!

🖼 b02_trevino_home · body: c03_josefa_body · portraits: JOSEFA, TOMÁS
JOSEFA (stern): Tomás! Away from the door! … Who is this?
[if gonzales_choice = approach] JOSEFA (neutral): The soldiers from Gonzales spoke of a girl who was kind to them. That was you?
[if gonzales_choice = approach] JOSEFA (grateful): Sit. You are welcome here.
[if gonzales_choice = approach] TOAST: Josefa has heard good things about you.
JOSEFA (worried): My husband Mateo rides with Seguín. My brother wears the Mexican blue coat. This war runs through my kitchen.
TOMÁS (neutral): Texians are digging through the wall next door!
JOSEFA (stern): My sister's house is safer, but it is six streets away.
  [R] YOU (worried): She hasn't let go of his shoulder once.
  [M] YOU (determined): Six streets. I've carried heavier things farther.
  [E] YOU (neutral): One patrol, one hour between rounds. That's a puzzle.

### C2_FAMILY
**▶ CHOICE `C2_FAMILY`** "What will you do?" (timeout → X)

- **A · Escort the family**
  YOU (determined): I'll walk you there. All six streets.
    [R] I'll go first and watch every corner.
    [M] Hold my hand, Tomás.
    [E] I've got a plan.
  JOSEFA (grateful): You do not even know us.
  TOAST: Josefa will remember that.
- **B · Warn the Texians a family is inside**
  NARRATION: You knock three times on the wall and call through the crack.
  TEXIAN VOICE: A family? Hold your fire, boys! Go around!
  TEXIAN VOICE: How'd you know we were there, girl?
  TOAST: Josefa will remember that.
- **B · Send the patrol the wrong way** *(Ellis only · 🦊)*
  YOU (happy): Give me two minutes. That patrol is going the wrong way.
  TOAST: Josefa will remember that.
  → **C2_TRICK**
- **X · Give supplies and leave**
  YOU (neutral): I can't stay. Take this: salt, cloth, a little food.
  JOSEFA (neutral): More than most have offered. Go with God.
  TOAST: Josefa will remember that.
- **Y · Refuse**
  YOU (worried): I'm sorry. If soldiers catch me, I may never get home.
  JOSEFA (stern): Of course. Tomás, the door.
  TOAST: Josefa will remember that.

### C2_STREETS
🖼 b03_night_alley · front: f05_wall_edge

- A: NARRATION: Josefa holds Tomás's hand. You go first, corner by corner.
- B / X / Y: NARRATION: Now you cross the town alone, corner by corner.

**▶ QTE `C2_STREETS`**
**Prompt:** Pick the dark turns! Follow the arrows.
- ✓ A: NARRATION: Six streets. Not one shout. Josefa's sister pulls you all inside.
  ✓ others: NARRATION: You reach the edge of town without a sound.
- ✗ SOLDIER: ¡Alto! Stop! … Only children. Go home before my sergeant sees you.
  NARRATION: You run. The compass cracks against a wall.
  [A only] NARRATION: Tomás trips in the dark. Josefa gives you a hard look.
  [A only] TOAST: Josefa will remember that.

### C2_TRICK *(Ellis only)*
🖼 b03_night_alley

**▶ QTE `C2_TRICK`**
**Prompt:** The sergeant asks which way the rebels ran. Pick your moment, and point!
- ✓ NARRATION: The patrol clatters off toward the river. Josefa and Tomás walk six quiet streets.
  TOMÁS (happy): You fooled a whole patrol!
  YOU (neutral): I don't like tricking people. Tonight it kept you safe.
- ✗ SERGEANT: The river? We just came from there. Who are you, girl?
  NARRATION: You back away. The family slips out while he glares at you.

### CHEM_INK
🖼 b03_night_alley · prop card: d15_invisible_ink · 🧪 flask cue

NARRATION: You overhear soldiers: tonight they search the homes of Seguín's men.
WATER BOY: I carry notes for a coin. They read everything.

**▶ SCIENCE `CHEM_INK`** (text in GAME_STATE.md §5c)

- ✓ NARRATION: The soldier turns the blank page over, shrugs, and waves him through.
  NARRATION: Josefa warms the paper at the hearth. Brown words appear. She hides Mateo's letters.
  JOSEFA (grateful): They want strangers too. Inside, quick. Hide with us tonight.
  TOAST: Josefa will remember that.
  [Ellis, first try] NARRATION: You even wrote a boring shopping list on top in real ink.
- ✗ *(after second wrong answer)* NARRATION: The soldier reads your note, laughs, and keeps it.
  WATER SELLER: My mother used lemon juice. Dry, it shows nothing. Warm it, and it turns brown.
  *(Small print: at home, an adult warms the paper with an iron. Never a flame.)*

### C2_EXIT
🖼 b01_bexar_street

**Date line:** December 9, 1835

NARRATION: A white flag goes up over the plaza. The Mexican general asks for terms.

[if family_trust ≥ 1] 🖼 b02_trevino_home
[if family_trust ≥ 1] JOSEFA (grateful): Wherever you are from, you have a door in Texas now. Ours.
[if family_trust ≥ 1] TOMÁS (happy): And I'll show you the good hiding places!
[if family_trust ≥ 1] TOAST: 🏠 The Treviños will shelter you.
[if family_trust ≤ 0] NARRATION: The Treviño shutters are closed. Nobody waves.
[if family_trust ≥ 1] TOMÁS (neutral): Mamá says the soldiers will come back.
[if family_trust ≥ 1] YOU (worried): Your mamá is very smart.
📜 Archive: The Battle of Béxar

NARRATION: The compass sparks.
VEGA ✉: Next stop is a hard one. I'm sorry.
YOU (worried): Why are you sorry?

→ **CONTENT_NOTE_C3**
