import { describe, expect, it } from 'vitest';
import { runOptions } from '../../src/app/settings';
import { defaultProfile } from '../../src/storage/index';
import { categoryOf, createAudio } from '../../src/systems/audio/index';
import { createSpeech, splitSentences } from '../../src/systems/speech/index';

describe('settings → RunOptions', () => {
  const base = defaultProfile(false).settings;

  it('normal timers, classroom off', () => {
    expect(runOptions(base)).toEqual({ timersOff: false, classroomMode: false, contentNotes: false });
  });

  it('relaxed timers turn timers off', () => {
    expect(runOptions({ ...base, timerPreset: 'relaxed' }).timersOff).toBe(true);
  });

  it('classroom mode = timers off + content notes on', () => {
    expect(runOptions({ ...base, classroomMode: true })).toEqual({ timersOff: true, classroomMode: true, contentNotes: true });
  });

  it('the class build profile starts in classroom mode', () => {
    expect(runOptions(defaultProfile(true).settings).classroomMode).toBe(true);
  });
});

describe('audio service', () => {
  it('maps hooks to volume categories', () => {
    expect(categoryOf('music.title')).toBe('music');
    expect(categoryOf('ambience.c1')).toBe('ambience');
    expect(categoryOf('qte.tick')).toBe('sfx');
  });

  it('is a silent no-op with no sound files and no AudioContext', () => {
    const a = createAudio(undefined);
    expect(() => {
      a.unlock();
      a.play('ui.confirm');
      a.loop('music.title');
      a.setVolumes({ music: 0, sfx: 1, ambience: 0.5 });
      a.stopLoops();
    }).not.toThrow();
  });
});

describe('read to me', () => {
  it('splits text into sentences', () => {
    expect(splitSentences('Watch. Sample. Touch nothing.')).toEqual(['Watch.', 'Sample.', 'Touch nothing.']);
    expect(splitSentences('¡Alto! Stop! "Who goes there?"')).toEqual(['¡Alto!', 'Stop!', '"Who goes there?"']);
  });

  it('is unavailable without speechSynthesis, and speak() still calls back', () => {
    const s = createSpeech(undefined);
    expect(s.available).toBe(false);
    let done = false;
    s.speak('Hello.', () => (done = true));
    expect(done).toBe(true);
  });
});
