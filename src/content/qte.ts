// QTE specs and starting numbers (GAME_STATE §5, §5d; TECH_SPEC §8). Tune in playtest.
import type { QteId, QteSpec } from './schema';

export const qtes: Record<QteId, QteSpec> = {
  TUT_PRACTICE: { id: 'TUT_PRACTICE', pattern: 'sequence', category: 'practice', prompt: 'Press each arrow as it lights up!', inputs: 3, perInputMs: 2000 },
  P0_HIDE: { id: 'P0_HIDE', pattern: 'sequence', category: 'stealth', prompt: 'Hide! Press each arrow as it lights up.', inputs: 4, perInputMs: 1500 },
  C1_CANNON: { id: 'C1_CANNON', pattern: 'rhythm', category: 'physical', prompt: 'Push! Tap left, right, left, right.', totalMs: 10000, presses: 20 },
  C1_SNEAK: { id: 'C1_SNEAK', pattern: 'stealth', category: 'stealth', prompt: 'Hold to move. Freeze when they look!', totalMs: 15000, pressTargetMs: 600 },
  C2_STREETS: { id: 'C2_STREETS', pattern: 'sequence', category: 'stealth', prompt: 'Slip through the streets. Press each arrow.', inputs: 4, perInputMs: 1500 },
  C2_TRICK: { id: 'C2_TRICK', pattern: 'timed_press', category: 'trick', prompt: 'Speak up at just the right moment!', totalMs: 8000, presses: 1, pressTargetMs: 400 },
  C3_ESCAPE: { id: 'C3_ESCAPE', pattern: 'staged', category: 'escape', prompt: 'Get out! Follow the arrows, then jump.', stages: 3, inputs: 3, perInputMs: 1500, pressTargetMs: 400 },
  C4_WAGON: { id: 'C4_WAGON', pattern: 'rhythm', category: 'physical', prompt: 'Heave! Tap left, right, left, right.', totalMs: 10000, presses: 20 },
  C4_CROSSING: { id: 'C4_CROSSING', pattern: 'timed_press', category: 'physical', prompt: 'Hold the rope. Step when the current eases.', totalMs: 15000, presses: 5, pressTargetMs: 400 },
  S_TRICK: { id: 'S_TRICK', pattern: 'timed_press', category: 'trick', prompt: 'Talk your way past. Speak at just the right moment!', totalMs: 8000, presses: 1, pressTargetMs: 400 },
  S_RECON: { id: 'S_RECON', pattern: 'stealth', category: 'stealth', prompt: 'Hold to move. Freeze when they look!', totalMs: 15000, pressTargetMs: 600 },
  S_HELP: { id: 'S_HELP', pattern: 'rhythm', category: 'physical', prompt: 'Pull! Tap left, right, left, right.', totalMs: 8000, presses: 20 },
  S_EXTRACT: { id: 'S_EXTRACT', pattern: 'staged', category: 'escape', prompt: 'Run for the window!', stages: 3, inputs: 3, perInputMs: 1500, pressTargetMs: 400 },
};
