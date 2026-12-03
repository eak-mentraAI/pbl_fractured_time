// Settings → RunOptions, and settings → the page (theme classes, stage, audio, speech). TECH_SPEC §14.
import type { RunOptions } from '../core/engine';
import type { Stage } from '../presentation/stage/types';
import type { Settings } from '../storage/types';
import type { AudioService } from '../systems/audio/index';
import type { Speech } from '../systems/speech/index';

/** Classroom mode = timers off + S_EXTRACT auto-succeeds (engine) + content notes on. */
export function runOptions(s: Settings): RunOptions {
  return {
    timersOff: s.timerPreset === 'relaxed' || s.classroomMode,
    classroomMode: s.classroomMode,
    contentNotes: s.contentNotes || s.classroomMode,
  };
}

export function applySettings(s: Settings, d: { stage: Stage; audio: AudioService; speech: Speech }): void {
  const root = document.documentElement;
  root.style.setProperty('--ts', String(s.textSize));
  root.classList.toggle('hc', s.highContrast);
  root.classList.toggle('rm', s.reducedMotion);
  d.stage.setReducedMotion(s.reducedMotion);
  d.audio.setVolumes(s.volumes);
  if (!s.readToMe) d.speech.cancel();
}
