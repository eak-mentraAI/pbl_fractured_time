// Ending resolution and the recap screen (GAME_STATE §7, script 08 RECAP SCREEN). Pure.
import type { ContentPack, EndingId } from '../content/schema';
import { companionName } from './lines';
import type { Session } from './state';

export const ENDING_TITLES: Record<EndingId, { card: string; sub: string; emoji: string }> = {
  home_early: { card: 'HOME BEFORE THE END', sub: "You made it home. Texas's story kept going.", emoji: '🏠' },
  stuck: { card: 'CAUGHT IN THE RIPPLES', sub: 'You changed too much. Time snagged.', emoji: '🌀' },
  observer: { card: 'THE WITNESS', sub: 'You saw it all. You changed almost nothing.', emoji: '👁' },
  protector: { card: 'THE ONE WHO STAYED A MOMENT', sub: "You came home. Somebody is safe because you didn't hurry.", emoji: '🛡' },
  stranded: { card: 'THE WINDOW WILL OPEN AGAIN', sub: "The window closed. The rescue didn't stop.", emoji: '🌅' },
};

/** S2_RESOLVE_ENDING order: Stranded > Stuck > Protector > Observer. */
export function resolveEndingId(s: Session): EndingId {
  const st = s.state;
  if (st.extraction_result !== 'success') return 'stranded';
  if (st.timeline_risk >= 55) return 'stuck';
  if (st.companion_saved) return 'protector';
  return 'observer';
}

export type Recap = {
  ending: EndingId;
  card: string;
  sub: string;
  why: string;
  keyChoices: string[];
  rippleSources: string[];
  science: string[];
  counts: { records: number; notes: number };
  buttons: ('home' | 'replaySanJacinto')[];
  /** D22: the secret journal page is shown before the recap. */
  secretPage: boolean;
  /** D22: players who didn't earn the page get a hint. */
  secretHint: boolean;
  /** D24: the page is the gold version. */
  goldPage: boolean;
  stars: number;
};

/** First-try ⭐s this run: each puzzle counts once; the tutorial practice puzzle and 🌀 answers don't count. */
export function starCount(s: Session): number {
  return new Set(
    s.logs.puzzleLog.filter((p) => p.firstTry && p.result === 'correct' && p.puzzleId !== 'CHEM_INDICATOR').map((p) => p.puzzleId),
  ).size;
}

/** D22: a good Part 2 ending (Observer or Protector) with enough ⭐s earns the secret page. */
export function earnsSecretPage(pack: ContentPack, s: Session): boolean {
  const e = s.state.ending;
  return (e === 'observer' || e === 'protector') && starCount(s) >= pack.secretPage.starsNeeded;
}

/** D24: caught = Captain Reed questioned you (suspicion 70+ at camp), or someone saw the compass. */
export function wasCaught(s: Session): boolean {
  return s.state.device_exposed || s.logs.visitedNodes.includes('S1_INTERROGATION');
}

/** D24: the secret page turns gold with a ⭐ on every science question met this run, and never caught. */
export function earnsGoldPage(pack: ContentPack, s: Session): boolean {
  const met = new Set(s.logs.puzzleLog.filter((p) => p.puzzleId !== 'CHEM_INDICATOR').map((p) => p.puzzleId)).size;
  return earnsSecretPage(pack, s) && starCount(s) === met && !wasCaught(s);
}

const PUZZLE_LINES: Record<string, string> = {
  CHEM_POWDER: 'Dried wet gunpowder in the sun (physical change) ⭐',
  CHEM_INK: 'Wrote a secret message in lemon juice (chemical change) ⭐',
  CHEM_WOUNDS: 'Boiled the bandage cloths (cleaning with heat) ⭐',
  CHEM_WATER: 'Counted the atoms in 2H₂O (coefficients and subscripts) ⭐',
  CHEM_BATTERY: 'Balanced the rust equation (conservation of mass) ⭐',
  PHYS_SOUND: 'Counted from flash to boom (speed of sound) ⭐',
};

/**
 * §7 ending screen buttons, by ending: Stuck and Home Early → home only (so the next player can start);
 * the Part 2 endings (Stranded, Protector, Observer) → Replay from San Jacinto and home.
 */
export function endingButtons(ending: EndingId): Recap['buttons'] {
  return ending === 'stuck' || ending === 'home_early' ? ['home'] : ['replaySanJacinto', 'home'];
}

export function buildRecap(pack: ContentPack, s: Session): Recap {
  const st = s.state;
  const ending = st.ending as EndingId;
  const t = ENDING_TITLES[ending];
  const comp = companionName(s);
  const chose = (id: string) => s.logs.choiceLog.some((c) => c.optionId === id);
  const k: string[] = [];
  const cover: Record<string, string> = {
    traveler: 'You said you were a traveler.',
    confused: "You didn't know what to say. Will Carter walked you to town.",
    fled: 'You ran from the riders.',
    truth: 'You told the riders the truth. 🌀',
  };
  if (cover[st.cover_identity]) k.push(cover[st.cover_identity]!);
  const gon: Record<string, string> = {
    cannon: 'You helped move the Gonzales cannon.',
    supplies: 'You carried supplies at Gonzales.',
    observe: 'You watched Gonzales from the shadows.',
    approach: 'You crossed the river to hear the other side.',
  };
  if (gon[st.gonzales_choice]) k.push(gon[st.gonzales_choice]!);
  const bex: Record<string, string> = {
    escort: 'You walked the Treviños through Béxar.',
    warn: 'You warned the fighters that a family was inside.',
    misdirect: 'You sent a whole patrol the wrong way. 🦊',
    supplies: 'You shared your supplies with the Treviños.',
    refuse: 'You walked away from the Treviños.',
  };
  if (bex[st.bexar_choice]) k.push(bex[st.bexar_choice]!);
  if (chose('C3_LETTER_A')) k.push("You listened to Jonah's letter home.");
  const fate: Record<string, string> = {
    safe: 'Jonah rode out of the Alamo with the letter.',
    injured: 'Jonah got out of the Alamo with you, hurt.',
    lost: 'Jonah stayed at the Alamo. 🕯',
  };
  if (fate[st.courier_fate]) k.push(fate[st.courier_fate]!);
  if (st.checkpoint_choice === 'end_here') k.push('You went home after the Alamo.');
  if (st.checkpoint_choice === 'keep_going') k.push('You stayed to see how it ends.');
  if (st.historical_records.includes('goliad_testimony')) k.push('You listened to a survivor at Goliad. 🦌');
  const mon: Record<string, string> = {
    wagon: 'You freed a wagon on the Runaway Scrape.',
    wounded: 'You cared for the sick and hurt on the river road.',
    leave: 'You kept walking on the river road.',
  };
  if (st.montage_choice === 'crossing')
    k.push(chose('C4_AID_X_ford') ? 'You followed Tomás to a ford he knew.' : 'You led everyone to a safer crossing. 🌀');
  else if (mon[st.montage_choice]) k.push(mon[st.montage_choice]!);
  if (chose('M3_ROAD_A')) k.push('You shared your food with Lucy and Isaac.');
  const claim: Record<string, string> = {
    credible: 'Captain Reed believed you.',
    doubted: "Captain Reed didn't believe you.",
    exposed: 'You told Captain Reed what was going to happen. 🌀',
  };
  if (claim[st.knowledge_claim]) k.push(claim[st.knowledge_claim]!);
  if (s.logs.choiceLog.some((c) => c.choiceId === 'S1_COMPANION')) k.push(`You asked ${comp} to stay close.`);
  const fin: Record<string, string> = {
    help: `You went back for ${comp}.`,
    leave: 'You ran for the window.',
    hide: `You saved ${comp}, and let them see the device. 🌀`,
    give_device: `You used the compass's last power to save ${comp}.`,
  };
  if (fin[st.final_choice]) k.push(fin[st.final_choice]!);

  const rip: string[] = [];
  if (ending === 'stuck') {
    if (st.cover_identity === 'truth') rip.push('🌀 You told the riders the truth.');
    // The final P0_HIDE result: a fail that a second chance then fixed showed nobody the compass.
    const hideFail = [...s.logs.qteLog].reverse().find((q) => q.qteId === 'P0_HIDE')?.result === 'fail';
    if (hideFail) rip.push('🌀 Someone saw the compass glow.');
    if (chose('C3_COURIER_B')) rip.push('🌀 You warned Jonah what would happen.');
    if (s.logs.puzzleLog.some((p) => p.puzzleId === 'CHEM_WOUNDS' && p.result === 'ripple'))
      rip.push('🌀 You explained germs thirty years early.');
    if (chose('C4_AID_X')) rip.push('🌀 You led people with the compass map.');
    if (st.knowledge_claim === 'exposed') rip.push('🌀 You told Captain Reed the future.');
    if (st.final_choice === 'hide') rip.push(`🌀 You used the compass in front of ${comp}.`);
  }

  const science = s.logs.puzzleLog
    .filter((p) => p.firstTry && p.result === 'correct' && PUZZLE_LINES[p.puzzleId])
    .map((p) => PUZZLE_LINES[p.puzzleId]!);

  const why: Record<EndingId, string> = {
    home_early: "You made it home. But Texas's story wasn't over yet… Play Part 2 another time to see how it ends.",
    stuck: 'You changed too much. Time snagged, and you got stuck.',
    observer: 'You got home, and you kept the past the way it was. A true witness.',
    protector: `You got home, and you saved ${comp} on the way, without breaking history.`,
    stranded:
      st.final_choice === 'give_device'
        ? 'You chose to help instead of escape. Your team is coming for you.'
        : "You didn't reach the window in time. Your team is locking on. To be continued…",
  };
  return {
    ending,
    card: t.card,
    sub: t.sub,
    why: why[ending],
    keyChoices: k,
    rippleSources: rip,
    science,
    counts: { records: st.historical_records.length, notes: st.science_notes.length },
    buttons: endingButtons(ending),
    secretPage: earnsSecretPage(pack, s),
    secretHint: !earnsSecretPage(pack, s),
    goldPage: earnsGoldPage(pack, s),
    stars: starCount(s),
  };
}
