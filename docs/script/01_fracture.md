# 01 · P0 — The Fracture

Rules: GAME_STATE.md §5, P0. Order: `P0_INTRO → P0_COVER → P0_HIDE (skipped if truth)`.

### P0_INTRO
*The launch plays here so that skipped-tutorial and demo runs see it too.*
🖼 p01_research_site → p02_vortex

VEGA: Cell steady. Window in three… two…
NARRATION: The compass glows blue. Then *too* blue.
VEGA: The cell's overloading. My mistake, not yours. Shutting down—
NARRATION: The glass cracks. The world tears like paper.

🖼 p03_woods_riders · front: f04_brush · prop card: d02_compass_cracked

**Card:** Somewhere in Texas · Late September 1835

NARRATION: Cold ground. Wet leaves. Your Chrono-Compass flickers in the grass, cracked.
YOU (worried): Ow. I'm okay.
  [R] Oak trees. Hoofprints in the mud. Fresh ones.
  [M] Arms, legs, head. Nothing broken.
  [E] Well. That was not ten calm minutes.
LAB ✉: …can you hear… stay hid…
NARRATION: Hoofbeats. Three riders, and a skinny boy on foot.
RIDER: You there! Where'd you come from?

### P0_COVER
**▶ CHOICE `P0_COVER`** "Where did you come from?" (timeout → B)

- **A · "I'm traveling. I got separated from my people."**
  YOU (neutral): I'm traveling, sir. I got separated from my people.
  RIDER: Bad week for it. Gonzales is down this trail.
- **B · "I… don't understand."**
  YOU (worried): I… don't understand what happened.
  WILL (nervous): She's lost, Pa. I'll walk her in after I water the horses.
  NARRATION: The riders go ahead. The boy leads two horses to the creek.
- **X · "Run!"**
  NARRATION: You bolt into the thick brush to hide.
  RIDER: Hey! Come back! We mean no harm!
- **Y 🌀 · "Tell the truth."**
  YOU (determined): I'm from the future. Almost two hundred years from now.
  NARRATION: The riders stare. One laughs. One doesn't.
  RIDER: Too much sun. Harmless. Leave her be.
  NARRATION: They ride on without searching you.
  TOAST: 🌀 Time ripples. Someone will remember what you said.

### P0_HIDE *(skipped if you told the truth)*
🖼 p04_brush_hide · front: f04_brush

NARRATION: The compass flares like a lantern. More riders!
**▶ QTE `P0_HIDE`**
**Prompt:** Hide the light! Follow the arrows.

- ✓ NARRATION: You cup the glow in both hands. Nobody sees.
- ✗ NARRATION: Blue light spills through your fingers. A rider turns and stares.
  RIDER 2: What in the world was that?
  TOAST: 🌀 Someone saw the device.

### P0_LAB
🖼 p04_brush_hide · prop card: d02_compass_cracked

VEGA ✉: Dr. Vega here. Not your fault. We're bringing you home.
LAB ✉: Its power cell cracked. Recharge it to get home.
  [lab=M] Are you hurt? Answer that first.
  [lab=E] Bright side: I've always wanted a really long-distance repair job.
  [lab=R] Tell us what you see. Everything.
LAB ✉: It's also stuck on big moments in history. It'll pull you forward.
YOU (worried): Forward to when?
VEGA ✉: We don't know. Stay hidden. Remember Rule One.
YOU (determined): Then I'll look around.
  [R] Gonzales. A cannon. I know this story.
  [M] A town means people I can help.
  [E] A town means supplies. Supplies mean repairs.

[if confused] WILL (nervous): Ready? I'm Will. Will Carter. Gonzales isn't far.

→ **C1_CARD**
