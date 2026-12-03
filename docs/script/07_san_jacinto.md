# 07 · S — San Jacinto

Rules: GAME_STATE.md §5, S — San Jacinto (v3: camp and battle are one chapter). Order: `entry → CHEM_BATTERY → C5_CLAIM → C5_RIPPLE_CHECK → S_RECON (only if intel is still false) → S1_COMPANION (only if offered) → S2_ENTRY → BATTLE_CARD → C6_FINAL → S_HELP (A only) → S_EXTRACT (unless Y) → S2_RESOLVE_ENDING`.
History anchor: the Texian camp at Buffalo Bayou, April 20, 1836, and the Battle of San Jacinto, April 21, 1836.
The battle is seen from the treeline, through smoke and distance. No fighting is shown up close.
*Demo: in the camp, only `CHEM_BATTERY` plays, straight after the bridge cards. Then the battle from `S2_ENTRY`.*

### S1_CARD
**Chapter card:** SAN JACINTO
**Date line:** Camp on Buffalo Bayou · April 20, 1836

### S1_ENTRY
🖼 j01_army_camp · body: c07_will_body · portrait: WILL

WILL (nervous): Halt! Who goes— oh, it's you! I'm a sentry now.
[if confused] WILL (relieved): You found your way. I wondered about you.
NARRATION: Nine hundred tired Texians. Across the prairie: Santa Anna's army.
NARRATION: Many nations called this land home long before either army came.
📜 Archive: Native Nations of Texas
[if device_exposed] WILL (nervous): Captain's asking about a girl with a glowing watch. I said that's a campfire story.

### S1_INTERROGATION *(only if `suspicion ≥ 70`)*
🖼 j01_army_camp · body: c09_reed_body · portrait: REED

REED (suspicious): You. Stop there. Everywhere this war goes, one odd girl turns up.
REED (stern): I'm Captain Reed. Who are you spying for?
YOU (worried): Nobody! I'm just trying to get home.
REED (doubtful): And where is home?
YOU (neutral): A long way from here.
REED (stern): First true thing you've said. You'll stay where I can see you.

### CHEM_BATTERY
🖼 j01_army_camp · prop card: d12_voltaic_pile · 🧪 flask cue

NARRATION: Alone, you check the compass. Its glow is almost gone.
LAB ✉: Power's nearly flat. Build a battery.
YOU (worried): In 1836? Out of what?
LAB ✉: Out of whatever's around. Volta did, in 1800.

**▶ SCIENCE `CHEM_BATTERY`** (text in GAME_STATE.md §5c)

- ✓ NARRATION: Copper, wet cloth, iron, again and again. The glow steadies.
  [Ellis] NARRATION: You add two extra layers and a cleaner wire. Of course you do.
- ✗ *(after second wrong answer, Field Kit ≥ 1)* NARRATION: Nothing. But the copper wire and salt in your kit give a small charge. Two different metals would do more.
- ✗ *(after second wrong answer, empty kit)* NARRATION: The compass stays dim. Two different metals in salt water would have done it.
VEGA ✉: We have you! A window opens tomorrow afternoon, in the oak grove between the armies.

### C5_CLAIM
🖼 j01_army_camp · body: c09_reed_body · portrait: REED

[if not interrogated] REED (stern): Captain Reed. You're the girl Carter let in.
YOU (neutral): Their camp has a marsh behind it. Nowhere to run.

**▶ CHOICE `C5_CLAIM`** "You seem to know a lot about their movements." (timeout → `C5_guess`)

- **A · Say you've been watching the roads**
  YOU (neutral): I've watched these roads for weeks, sir.
  - *Credible, Josefa vouches* (`family_trust ≥ 1`)
    JOSEFA (stern): Captain, she helped my family in Béxar. I choose to speak for her.
    REED (impressed): Señora Treviño's word is good. Tell the scouts what you saw.
  - *Credible, cover story holds* (`cover_identity = traveler` and `suspicion < 70`)
    REED (impressed): A traveler with sharp eyes. Tell the scouts what you saw.
  - *Doubted* (otherwise)
    REED (doubtful): Nobody here knows where you came from. Stay out from underfoot.
- **B · Admit it's a guess**
  YOU (worried): It's only a guess, sir.
  REED (doubtful): Not a bad one. Keep it to yourself.
- **B · Talk your way past the sentry** *(Ellis only · 🦊)*
  REED (stern): Carter! Watch this one until I decide what to do with her.
  → **S_TRICK**
- **X · Ask about their plans**
  YOU (neutral): What will the general do, Captain? Fight, or keep walking?
    [R] Captain, what do *you* think happens tomorrow?
  REED (stern): That's a question for generals. An odd one for a girl.
- **Y 🌀 · Reveal what you know**
  YOU (determined): Tomorrow afternoon their camp will be resting. The bridge behind them will be gone. It will be over in eighteen minutes.
  REED (suspicious): Eighteen minutes? I don't know what you are. But I'm writing down every word.
  TOAST: 🌀 Time ripples.
- *(timeout · `C5_guess`)* YOU (worried): I… it was only a guess, sir.

### S_TRICK *(Ellis only)*
**▶ QTE `S_TRICK`**
**Prompt:** Pick your moment to ask!
- ✓ YOU (neutral): Will, the scouts need small eyes in that tall grass. Walk me over. You can watch me the whole way.
  WILL (brave): That's still guarding. All right.
  NARRATION: The scouts show you every safe path on their map.
- ✗ WILL (nervous): Captain said watch you *here*. You're staying right here.

### C5_RIPPLE_CHECK *(only if Time Ripples reached the Part 2 limit)*
→ **STUCK** (08_endings.md). Otherwise go on.

### S_RECON *(only if you don't yet know the safe paths)*
🖼 j02_recon_grass · front: f01_grass

NARRATION: Next morning. Sentries hide between the armies.

**▶ QTE `S_RECON`**
**Prompt:** Crawl while the sentry looks away. **Freeze** when he turns.
- ✓ NARRATION: You reach the grove, mark the path, and crawl back.
- ✗ SENTRY: ¿Quién vive? Who's there? … Rabbits. Always rabbits.
  NARRATION: You scramble away. The compass bounces along the ground behind you.

### S1_COMPANION *(full game; only if Jonah is alive **and** the Treviños trust you)*
🖼 j01_army_camp · portraits: JONAH, TOMÁS

NARRATION: Noon. Jonah and Tomás both find you.
JONAH (hopeful): Walk with me to the oaks? You're good luck.
TOMÁS (brave): No, with me! You always know where to go.

**▶ CHOICE `S1_COMPANION`** "Who stays close to you?" (timeout → A)

- **A · Jonah** → TOMÁS (happy): Fine. But I'll wave from the wagons!
- **B · Tomás** → JONAH (neutral): Smart. Keep him out of trouble.

### S2_ENTRY
🖼 j03_battlefield · body + portrait of the companion
**Date line:** April 21, 1836 · Late afternoon

*Your companion is the one you chose at camp. If you weren't asked: Jonah if he got out of the Alamo; else Tomás if the Treviños trust you; else Will. The game autosaves here ("San Jacinto").*

NARRATION: The compass drags you forward. Seguín's Tejanos tuck cards in their hats, so friends know them.
[if family_trust ≥ 1] JOSEFA (worried): Two of my family are on that field today. One on each side.

**Jonah**
JONAH (neutral): A message for the far end of the line. I'm not crossing alone.
[if injured] JONAH (neutral): Leg's still stiff. Don't let me fall off anything.

**Tomás**
TOMÁS (brave): Water for Papá's company. He rides with Seguín. My uncle's on the other side.
YOU (worried): Stay by the wagons with me.

**Will**
WILL (nervous): Captain says guard the carts. And watch you. Both at once.
WILL (brave): If it starts, stay by me.

### BATTLE_CARD
🖼 j03_battlefield · front: f03_smoke

NARRATION: The Texian line creeps through tall grass toward the resting Mexican camp.
NARRATION: Two small cannons fire. Nine hundred voices shout, "Remember the Alamo! Remember Goliad!"
NARRATION: Smoke swallows everything. It's over in about eighteen minutes.
NARRATION: Afterward, Texian soldiers killed many Mexican soldiers who were trying to surrender or escape. Anger made the killing worse.
NARRATION: A witness should remember that part too.
NARRATION: Santa Anna was captured the next day. Mexico refused for years to accept that Texas had won.
📜 Archive: San Jacinto

### C6_FINAL
🖼 j04_return_window · body: companion

NARRATION: In the grove, a ring of blue-white light opens like an eye.
VEGA ✉: The window's open! Ninety seconds. Come home!

NARRATION: Loose horses and a runaway wagon crash through camp. It tips and pins [companion].
- JONAH (scared): I'm stuck! Go! Don't you dare miss it on my account!
- TOMÁS (scared): I can't get out! Help!
- WILL (nervous): I'm all right! I'm— no. I'm really stuck.

**▶ CHOICE `C6_FINAL`** "What will you do?" (timeout → A)

- **A · Help your companion** *[Risky]*
  [R] YOU (determined): I saw it tip before anyone. Hold still!
  [M] YOU (determined): I've got you. Let's go.
  [E] YOU (determined): New plan: you, out of there, right now.
  → **S_HELP**
- **A · Shield them** *[Risky]* *(Morgan only · 🐴)*
  YOU (determined): Get behind me. I'll hold it. You move!
  NARRATION: You plant your boots and take the weight on your shoulder.
  → **S_HELP**
- **B · Leave right now** *[Safe for you]*
  YOU (worried): I'm sorry. I'm so sorry. I can't miss it.
  NARRATION: You run for the light. Behind you, soldiers are already sprinting to help.
- **X 🌀 · Hide them and activate** *[Costs power. Someone may see.]*
  NARRATION: You pull [companion] free and into the grove.
  YOU (determined): Stay down. Don't be scared of the light.
  NARRATION: You raise the compass. It blazes, then dims. [companion] sees everything.
  COMPANION: What… what *are* you?
  YOU (neutral): A friend from a long way off. Remember me kindly.
  TOAST: 🌀 Time ripples. They saw the device.
- **Y · Use the compass's last power to save them** *[You can't go home this way]*
  VEGA ✉: The safety pulse! It protects whoever holds it, but it takes everything the cell has.
  NARRATION: You press the compass into [companion]'s hands. Blue light folds around them like a shell.
  NARRATION: The horses swerve past. In the grove, the window flickers shut.
  YOU (determined): They'll find another way to reach me. I know they will.
  → **S2_RESOLVE_ENDING** (no escape scene)

### S_HELP *(after A)*
🖼 j03_battlefield · front: f03_smoke

**▶ QTE `S_HELP`**
**Prompt:** Lift! The horses are coming! Tap **left, right, left, right**!
- ✓ NARRATION: [companion] scrambles free, and you both run.
  - JONAH (hopeful): You came back. Nobody comes back. You came back!
  - TOMÁS (happy): I knew it! I told Mamá you always come!
  - WILL (relieved): I owe you my life. I've never owed anybody that before.
- ✗ NARRATION: You can't shift it. Then two soldiers are there, heaving. They pull [companion] clear.
  NARRATION: Safe, but not because of you. And there's no time to say goodbye.

### S_EXTRACT
🖼 j04_return_window → p02_vortex

VEGA ✉: Sixty seconds! Follow our signal!
**▶ QTE `S_EXTRACT`** (2 to 5 stages, by the difficulty rule)
**Prompts:** ① Through the smoke! ② Over the fallen oak! ③ Around the marsh! ④ Hold the compass steady… ⑤ JUMP!
[if intel] NARRATION: You know every safe step here.
[if device_integrity < 40] NARRATION: The compass sputters. The window shudders with it.

- ✓ NARRATION: Light. Wind. The sound of a thousand pages turning at once.
- ✗ *(lab boost: Device Power 40 or more, once)* NARRATION: You stumble. The window starts to close—
  VEGA ✉: Not yet it doesn't. Boosting the signal. Go again!
  *(retry at the easiest level)*
- ✗ *(second chance: Ellis, once)* 
  YOU (determined): Okay. New idea.
  *(retry, one step easier)*
- ✗ *(nothing left)* NARRATION: Your fingers touch the edge of the light. Then it isn't there.
  NARRATION: The window flickers shut. But the compass still blinks.

### S2_RESOLVE_ENDING
*No text. The game works out the ending here (GAME_STATE.md §7: first match of Stranded > Stuck > Protector > Observer), then plays it from 08_endings.md.*
