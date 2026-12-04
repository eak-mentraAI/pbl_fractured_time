# 08 · Checkpoint and Endings

Rules: GAME_STATE.md §5 Checkpoint and §7. *(v3, 2 Dec 2026: five endings. The checkpoint, Home Early and Stuck are new and **not yet reviewed by a person**.)*

**Where the ending is picked** (first match wins):

| Where | Checks |
|---|---|
| After the Alamo (`CHECKPOINT_RESOLVE`) | Time Ripples 60 or more → **Stuck**. Otherwise you choose: End here → **Home Early**, or Keep going → Part 2. |
| After the knowledge claim at camp (`C5_RIPPLE_CHECK`) | Time Ripples 55 or more → **Stuck** |
| After the final escape (`S2_RESOLVE_ENDING`) | 1. **Stranded**: the escape did not succeed (or you used the compass's last power) · 2. **Stuck**: Time Ripples 55 or more · 3. **Protector**: your companion was saved · 4. **Observer**: otherwise |

Each ending plays: **ending card → what happens → history cards (early endings only) → the team and Dr. Vega → your girl's epilogue → recap**.
`[companion]` is Jonah, Tomás or Will. T1 and T2 are the two teammates.

---

## ⏸ CHECKPOINT · End of Part 1

### CHECKPOINT_RESOLVE
*No text. Autosave first. Time Ripples 60 or more → **STUCK**. Otherwise → **CHECKPOINT**.*

### CHECKPOINT
🖼 a04_alamo_dawn

VEGA ✉: Can you hear me? For the first time since the accident, your compass is steady.
VEGA ✉: We can bring you home right now. Or you can stay, and see how this ends.
LAB ✉: Your call. We're with you either way.

**▶ CHOICE `CHECKPOINT`** "Dr. Vega can bring you home now. Or you can stay and see how it ends." (no timer)

- **A · End here: go home**
  YOU (neutral): Bring me home.
  → **HOME_EARLY**
- **B · Keep going: Spring 1836** *(only if Time Ripples are under 40)*
  [R] YOU (determined): I want to see the rest. Someone should.
  [M] YOU (determined): People out there still need help. I'm staying.
  [E] YOU (determined): Leave before the ending? No way.
  VEGA ✉: Then we'll watch over you. Keep your choices small and careful.
  → **M1_DECLARATION** (05_montage.md)
- *(B hidden, Time Ripples 40 or more)* VEGA ✉: Time is too shaky. We have to bring you home now.

---

## 🏠 HOME EARLY · "Home Before the End"
🖼 x01_end_observer → p01_research_site · bodies: T1, T2

*Story invention 7 (needs a yes): while the compass is steady after the Alamo, the lab can pull you home once, without a recharge.*

**Ending card:** HOME BEFORE THE END
**Sub-line:** You made it home. Texas's story kept going.

NARRATION: Blue light. A pull like a wave. Then cold stone, and the hum of the lab.
T1 (happy): She's back! She's really back!
VEGA: Welcome home. That was brave, and it was smart. Somebody call her family.
YOU (worried): I saw the Alamo from a hill. It was so quiet.
T2 (neutral): What happened next?
VEGA: Let's find out together.
→ **HISTORY_CARDS** (09_journal_and_ui.md)

### Epilogue · Rowan
🖼 r04_rowan_epilogue
NARRATION: Rowan fills a notebook, from Gonzales to the Alamo.
[if courier_fate = safe] NARRATION: On the last page she draws Jonah riding away with his letter.
[if courier_fate = lost] NARRATION: On the last page she writes Jonah's name, and his age. Sixteen.
NARRATION: She leaves the rest of the pages blank. There's more to see, another day.

### Epilogue · Morgan
🖼 m04_morgan_epilogue
NARRATION: Morgan keeps thinking about the people she met.
[if bexar_choice = escort] NARRATION: Six dark streets in Béxar, and a boy's hand in his mother's. She hopes they're safe.
[if courier_fate = injured] NARRATION: She hopes someone is looking after Jonah.
NARRATION: "Next time," she says, "I'm staying till the end."

### Epilogue · Ellis
🖼 e04_ellis_epilogue
NARRATION: Ellis opens the Chrono-Compass on the lab bench. "It held," she says. "Mostly."
[if bexar_choice = misdirect] NARRATION: She remembers a whole patrol running toward a river. It worked. She still wishes she hadn't needed to.
NARRATION: "Part 2," she says, "is a puzzle for another day."

**Recap line:** *You made it home. But Texas's story wasn't over yet… Play Part 2 another time to see how it ends.*
**Buttons:** Back to the home screen

---

## 🌀 STUCK · "Caught in the Ripples"
🖼 the scene where you are, with a spinning, repeating effect: a04_alamo_dawn (checkpoint) · j01_army_camp (camp) · j03_battlefield (end) · *no new art needed; an ending-card picture is optional*

*Replaces Paradox (v3).*

**Ending card:** CAUGHT IN THE RIPPLES
**Sub-line:** You changed too much. Time snagged.

NARRATION: The compass needle spins backwards. A bird crosses the sky. Then the same bird crosses again. And again.
NARRATION: Time has snagged around you, like a sleeve on a nail.
LAB ✉: We can see you, but we can't pull you out yet. Time is trying to fix what changed.
VEGA ✉: Stay where you are. Watch, and remember. We are not giving up.
  [R] YOU (worried): I only wanted to help. Maybe I helped too much.
  [M] YOU (worried): I told them things that weren't mine to tell.
  [E] YOU (worried): Okay. New rule: less talking, more thinking.
→ **HISTORY_CARDS** (09_journal_and_ui.md; none if you got stuck at the very end)

🖼 p01_research_site · bodies: T1, T2 *(night; a wall covered in notes)*
T1 (determined): Every ripple is on this wall. We just have to untangle them.
T2 (determined): She'd never give up on us. We're not giving up on her.
**Card:** Dr. Vega and your team are still working to bring you home.

### Epilogue · Rowan
🖼 r04_rowan_epilogue
NARRATION: Caught in the loop, Rowan does what she does best. She watches, and writes it all down.
NARRATION: A careful list is where every repair begins.

### Epilogue · Morgan
🖼 m04_morgan_epilogue
NARRATION: Morgan tried to help by telling the future. Some things weren't hers to tell.
[if companion_saved] NARRATION: [companion] is safe. Whatever else changed, that part she'd keep.
NARRATION: "Next time," she says, "I'll help with my hands. Not with what I know."

### Epilogue · Ellis
🖼 e04_ellis_epilogue
NARRATION: Ellis counts every loop. Each one is a little shorter. "It's unwinding," she says.
[if final_choice = hide] NARRATION: The compass blazing in the grove. That was probably the last straw.

**Recap line:** *You changed too much. Time snagged, and you got stuck.*
**Then list every Time Ripples source from this run**, one line each:
*🌀 You told the riders the truth. · 🌀 Someone saw the compass glow. · 🌀 You warned Jonah what would happen. · 🌀 You explained germs thirty years early. · 🌀 You led people with the compass map. · 🌀 You told Captain Reed the future. · 🌀 You used the compass in front of [companion].*
**Buttons:** Back to the home screen

---

## 👁 OBSERVER · "The Witness"
🖼 x01_end_observer → p01_research_site · bodies: T1, T2

**Ending card:** THE WITNESS
**Sub-line:** You saw it all. You changed almost nothing.

NARRATION: Cold stone under your hands. Field lights. The hum of the lab.
T1 (happy): She's back! SHE'S BACK!
VEGA: Got her. Somebody call her family. Seven months of history in half an hour.
T2 (happy): Did you bring us a souvenir?
YOU (happy): Rule One. Only memories.
T2 (neutral): And [companion]?
[if final_choice = leave] YOU (worried): Other people pulled them out. I ran for the window. I'll always know that.
[if final_choice = help] YOU (worried): I tried. I couldn't do it. Other people pulled them out.

### Epilogue · Rowan
🖼 r04_rowan_epilogue
NARRATION: Rowan fills three notebooks before she sleeps. Faces. Hands. Who spoke, and who stayed silent.
[if goliad_testimony] NARRATION: On page one she writes a survivor's words from Goliad: *Tell someone that boy let me live.* Now someone knows.
[if not goliad_testimony] NARRATION: She keeps thinking about the quiet at Goliad. Was there a story she didn't stop to hear?
[if courier_trust ≥ 1] NARRATION: She draws Jonah's shaking hand on the bag strap, so she never forgets him.

### Epilogue · Morgan
🖼 m04_morgan_epilogue
NARRATION: Morgan sits a long while with her hands open in her lap. They're used to carrying someone.
[if montage_choice = wagon or wounded] NARRATION: She thinks of the river road, and the people who got a little farther because she stopped.
[if bexar_choice = escort] NARRATION: She thinks of six dark streets in Béxar, and a boy's hand in his mother's.
[if final_choice = leave] NARRATION: At the end she chose the window. She thinks she might forgive herself.
[if final_choice = help] NARRATION: At the end she went back, and wasn't strong enough. Someone else was. That still counts.

### Epilogue · Ellis
🖼 e04_ellis_epilogue
NARRATION: Ellis takes the Chrono-Compass apart on the lab bench before anyone can stop her.
[if bexar_choice = misdirect] NARRATION: She remembers a whole patrol running toward a river. It worked. She still wishes she hadn't needed to.
[if S_TRICK ✓] NARRATION: Will Carter guarded her all the way to the scouts. She hopes he tells that story.
[if final_choice = leave] NARRATION: She got through a whole war without a scratch. Her feelings were harder.
[if final_choice = help] NARRATION: She had no plan for that cart. She tried anyway. That part she'd keep.

**Recap line:** *You got home, and you kept the past the way it was. A true witness.*
**Buttons:** Replay from San Jacinto · Back to the home screen

---

## 🛡 PROTECTOR · "The One Who Stayed a Moment"
🖼 x02_end_protector → p01_research_site · bodies: T1, T2

**Ending card:** THE ONE WHO STAYED A MOMENT
**Sub-line:** You came home. Somebody is safe because you didn't hurry.

NARRATION: For a second, someone is still holding your hand. Then it's T1's.
T2 (worried): The window was down to four seconds! What were you *doing*?
YOU (happy): Helping a friend.
VEGA: History is still in one piece. Well done.
NARRATION: Later, T2 brings you an old county record without a word.
- [companion = courier] NARRATION: *Jonah Pryor, mail rider. Carried the post for fifty years. Never lost a letter.*
- [companion = tomas] NARRATION: *Tomás Treviño, schoolteacher. He told his students about "the girl who always knew where to go."*
- [companion = will] NARRATION: *William Carter, farmer. Said he owed his life to a stranger, and named a daughter for her.*

### Epilogue · Rowan
🖼 r04_rowan_epilogue
NARRATION: Rowan was sent to observe. For once, she stepped out from the edge of the crowd.
[if goliad_testimony] NARRATION: She carried home a survivor's words from Goliad, and one safe friend.
NARRATION: "A good witness," she writes, "knows when to stop only watching."

### Epilogue · Morgan
🖼 m04_morgan_epilogue
[if final_choice = help] NARRATION: Morgan has a bruise on her shoulder. She's a little proud of it.
- [companion = courier] NARRATION: Jonah carried letters for everyone else. Somebody needed to carry him, just once.
- [companion = tomas] NARRATION: She promised Josefa nothing out loud. She kept the promise anyway.
- [companion = will] NARRATION: Will kept saying he'd think of something. In the end, she was the something.
[if montage_choice = wagon or wounded] NARRATION: Wherever people were stuck, Morgan got them moving.

### Epilogue · Ellis
🖼 e04_ellis_epilogue
[if final_choice = help] NARRATION: Ellis had the whole escape planned to the second. Then she threw the plan away for a person.
[if final_choice = hide] NARRATION: Ellis found a third way: save them *and* go home. It cost power, and somebody saw. She'd still do it.
[if S_TRICK ✓ or bexar_choice = misdirect] NARRATION: She out-thought a patrol and a captain. She couldn't out-think leaving a friend.
NARRATION: "Backup plans," she says, "are for things. Not people."

**Recap line:** *You got home, and you saved [companion] on the way, without breaking history.*
**Buttons:** Replay from San Jacinto · Back to the home screen

---

## 🌅 STRANDED · "The Window Will Open Again"
🖼 x03_end_stranded → p01_research_site · bodies: T1, T2

**Ending card:** THE WINDOW WILL OPEN AGAIN
**Sub-line:** The window closed. The rescue didn't stop.

NARRATION: The window flickers shut. But the compass still blinks.
[if final_choice = give_device] NARRATION: You chose to help instead of escape. You'd choose it again.
*Where you wait:*
- [family_trust ≥ 1] NARRATION: The Treviños keep their word. You have a door in Texas. Tomás shows you the good hiding places.
- [else, companion_saved] NARRATION: [companion]'s family takes you in without one question.
- [else] NARRATION: A kind family gives you a corner by their fire, and a share of the work.
NARRATION: Every evening you check the compass. Every evening, the small light blinks back.

🖼 p01_research_site · bodies: T1, T2 *(night; a wall covered in notes)*
T1 (determined): Signal found. It's faint, but it's her.
VEGA ✉: This is Dr. Vega. We see your light. Your family knows we're coming for you. Hold on.
T2 (determined): We don't stop. She wouldn't stop for us.
**Card:** Dr. Vega and your team are locking on. *To be continued…*

### Epilogue · Rowan
🖼 r04_rowan_epilogue
NARRATION: While she waits, Rowan keeps a journal nobody in 1836 can quite explain. It is very detailed.
[if goliad_testimony] NARRATION: The Goliad survivor's words are in it, safe, ready to bring home.

### Epilogue · Morgan
🖼 m04_morgan_epilogue
NARRATION: While she waits, Morgan shows people how to clean water and wrap a cut. Simple things. 1836 things.
[if companion_saved] NARRATION: [companion] tells everyone who'll listen how she earned their trust.

### Epilogue · Ellis
🖼 e04_ellis_epilogue
NARRATION: While she waits, Ellis stacks copper and iron and salty cloth. A bigger battery means a brighter signal.
[if final_choice = give_device] NARRATION: She gave up her ride home in one second flat. She has not once called it a mistake.
NARRATION: "Stranded," she says, "is just a puzzle with a long timer."

**Recap lines:**
- [final_choice = give_device] *You chose to help instead of escape. Your team is coming for you.*
- [otherwise] *You didn't reach the window in time. Your team is locking on. To be continued…*

**Buttons:** Replay from San Jacinto · Back to the home screen

---

## ⭐ SECRET PAGE · "A Night Without Running" *(user decision D22)*

Shown after an Observer or Protector ending when the player has 4+ first-try ⭐s, before the recap. No scene, just one journal page:

- **Picture:** the owner's campfire drawing, taped into the journal as a sketch (her own style, on purpose).
- **Title:** A Night Without Running
- **Quote:** "I'll remember this. Not the battle. This."
- **Under it:** Sketched by [name], the night nobody was running.
- **History fact:** The Runaway Scrape lasted from March to late April 1836. When news of San Jacinto spread, families began to head home.
- **Badge:** 🏅 Master Historian · [n] ⭐ first-try science answers
- **Button:** Continue → the recap.

Everyone else's recap gets the hint: *There's a secret ending… earn more ⭐s and see Part 2 through.*

## RECAP SCREEN

**Heading:** YOUR JOURNEY
**Layout:** ending card · your girl's emblem · "Why this ending?" (the recap line) · key choices · 1836 science · counts · buttons

**Key choices** (one line each, built from what you did):

| When | Line |
|---|---|
| cover = traveler | You said you were a traveler. |
| cover = confused | You didn't know what to say. Will Carter walked you to town. |
| cover = fled | You ran from the riders. |
| cover = truth | You told the riders the truth. 🌀 |
| gonzales = cannon | You helped move the Gonzales cannon. |
| gonzales = supplies | You carried supplies at Gonzales. |
| gonzales = observe | You watched Gonzales from the shadows. |
| gonzales = approach | You crossed the river to hear the other side. |
| bexar = escort | You walked the Treviños through Béxar. |
| bexar = warn | You warned the fighters that a family was inside. |
| bexar = misdirect | You sent a whole patrol the wrong way. 🦊 |
| bexar = supplies | You shared your supplies with the Treviños. |
| bexar = refuse | You walked away from the Treviños. |
| letter = listened | You listened to Jonah's letter home. |
| courier_fate = safe | Jonah rode out of the Alamo with the letter. |
| courier_fate = injured | Jonah got out of the Alamo with you, hurt. |
| courier_fate = lost | Jonah stayed at the Alamo. 🕯 |
| checkpoint = end_here | You went home after the Alamo. |
| checkpoint = keep_going | You stayed to see how it ends. |
| goliad_testimony | You listened to a survivor at Goliad. 🦌 |
| montage = wagon | You freed a wagon on the Runaway Scrape. |
| montage = wounded | You cared for the sick and hurt on the river road. |
| montage = crossing (map) | You led everyone to a safer crossing. 🌀 |
| montage = crossing (Tomás) | You followed Tomás to a ford he knew. |
| montage = leave | You kept walking on the river road. |
| road = shared | You shared your food with Lucy and Isaac. |
| claim = credible | Captain Reed believed you. |
| claim = doubted | Captain Reed didn't believe you. |
| claim = exposed | You told Captain Reed what was going to happen. 🌀 |
| companion picked | You asked [companion] to stay close. |
| final = help | You went back for [companion]. |
| final = leave | You ran for the window. |
| final = hide | You saved [companion], and let them see the device. 🌀 |
| final = give_device | You used the compass's last power to save [companion]. |

**1836 science:** *You helped with science people already knew in 1836:* then one line per puzzle you got right first try, with a ⭐ (not 🌀 answers, not the tutorial puzzle).

**Counts:** Archive **x / 11** · Science Notebook **x / 7** · Endings found **x / 15**

**Closing line:** *History can't be changed. But you can choose how you witness it.*
**Buttons:** as listed under each ending.
