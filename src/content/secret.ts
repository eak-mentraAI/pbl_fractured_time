// The secret journal page (user decision D22, 4 Dec 2026; GAME_STATE §7 "Secret page"). Pure data.
import type { SecretPage } from './schema';

export const secretPage: SecretPage = {
  starsNeeded: 4,
  // The campfire pencil sketch (art/drawings): AI-made at the owner's request, approved 6 Dec 2026.
  art: 'k01_campfire_sketch',
  title: 'A Night Without Running',
  quote: "I'll remember this. Not the battle. This.",
  // History teacher to check (TODO §0 D22).
  fact: 'The Runaway Scrape lasted from March to late April 1836. When news of San Jacinto spread, families began to head home.',
  badge: 'Master Historian',
  hint: "There's a secret ending… earn more ⭐s and see Part 2 through.",
  // D24 (6 Dec 2026): the gold version.
  goldBadge: 'Unseen Scientist',
  goldLine: 'A ⭐ on every science question, and nobody caught you.',
  goldHint: "There's a gold page too… Earn a ⭐ on every science question. Don't let Captain Reed question you, or anyone see your compass.",
};
