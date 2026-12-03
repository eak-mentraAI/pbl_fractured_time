import type { Action } from '../../systems/input/types';

/** Actions shown on the controller remap screen, in a friendly order. */
export const ALL_ACTIONS_FOR_REMAP: { action: Action; label: string }[] = [
  { action: 'CONFIRM', label: 'A · Confirm / option A' },
  { action: 'EVADE', label: 'B · Back / option B' },
  { action: 'INTERACT', label: 'X · Open science / option X' },
  { action: 'DEVICE', label: 'Y · Compass / Hint / option Y' },
  { action: 'READ_ALOUD', label: '🔊 Read to me' },
  { action: 'PAUSE', label: 'Pause' },
  { action: 'NAV_UP', label: 'Up' },
  { action: 'NAV_DOWN', label: 'Down' },
  { action: 'NAV_LEFT', label: 'Left' },
  { action: 'NAV_RIGHT', label: 'Right' },
];
