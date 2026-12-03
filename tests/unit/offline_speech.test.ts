// FIX-5: offline readiness can always be retried, and "Read to me" never uses a network voice.
import { describe, expect, it } from 'vitest';
import { createVerifier, type OfflineStatus, type VerifyResult } from '../../src/offline/index';
import { createSpeech, pickLocalVoice } from '../../src/systems/speech/index';

describe('offline readiness check', () => {
  /** Timers run when flushed, so 30 tries take no real time. */
  function harness(results: (VerifyResult | Error)[]) {
    const statuses: OfflineStatus[] = [];
    const timers: (() => void)[] = [];
    let calls = 0;
    const v = createVerifier({
      verify: async () => {
        const r = results[Math.min(calls++, results.length - 1)]!;
        if (r instanceof Error) throw r;
        return r;
      },
      onStatus: (s) => statuses.push(s),
      setTimer: (fn) => timers.push(fn),
    });
    const flush = async () => {
      for (let i = 0; i < 1000; i++) {
        await Promise.resolve();
        await Promise.resolve();
        const t = timers.shift();
        if (!t) {
          await new Promise((r) => setTimeout(r, 0));
          if (!timers.length) return;
          continue;
        }
        t();
      }
    };
    return { v, statuses, flush, calls: () => calls };
  }
  const missing: VerifyResult = { type: 'VERIFY_RESULT', ok: false, missing: ['assets/a.webp'], total: 10 };
  const ok: VerifyResult = { type: 'VERIFY_RESULT', ok: true, missing: [], total: 10 };

  it('after 30 failed checks it is "not ready, can retry", and not stuck mid-check', async () => {
    const h = harness([missing]);
    await h.v.check();
    await h.flush();
    expect(h.calls()).toBe(30);
    const last = h.statuses.at(-1)!;
    expect(last.state).toBe('error');
    expect(typeof last.retry).toBe('function');
    expect(h.v.busy()).toBe(false);
  });

  it('retry starts a fresh round and can reach ready', async () => {
    const results: (VerifyResult | Error)[] = Array(30).fill(missing);
    results.push(ok);
    const h = harness(results);
    await h.v.check();
    await h.flush();
    expect(h.statuses.at(-1)!.state).toBe('error');
    h.statuses.at(-1)!.retry!();
    await h.flush();
    expect(h.statuses.at(-1)).toEqual({ state: 'ready', progress: 1 });
  });

  it('a check that throws also offers a retry', async () => {
    const h = harness([new Error('no worker'), ok]);
    await h.v.check();
    await h.flush();
    expect(h.statuses.at(-1)!.state).toBe('error');
    expect(h.v.busy()).toBe(false);
    h.statuses.at(-1)!.retry!();
    await h.flush();
    expect(h.statuses.at(-1)!.state).toBe('ready');
  });

  it('reports download progress while files are still missing', async () => {
    const h = harness([missing, ok]);
    await h.v.check();
    await h.flush();
    expect(h.statuses[0]).toEqual({ state: 'downloading', progress: 0.9 });
    expect(h.statuses.at(-1)!.state).toBe('ready');
  });
});

describe('Read to me uses only on-device voices', () => {
  const voice = (name: string, lang: string, localService: boolean) =>
    ({ name, lang, localService, default: false, voiceURI: name }) as SpeechSynthesisVoice;

  function fakeWindow(voices: SpeechSynthesisVoice[]) {
    const synth = {
      getVoices: () => voices,
      addEventListener: () => {},
      speak: () => {},
      cancel: () => {},
    };
    return {
      speechSynthesis: synth,
      SpeechSynthesisUtterance: class {
        constructor(public text: string) {}
      },
      setTimeout: () => 0,
    } as unknown as Window;
  }

  it('only non-local English voices: available is false (🔊 hidden)', () => {
    const s = createSpeech(fakeWindow([voice('Cloud US', 'en-US', false), voice('Cloud UK', 'en-GB', false), voice('Local FR', 'fr-FR', true)]));
    expect(s.available).toBe(false);
  });

  it('prefers a local en-US voice, then any local English voice, never a network one', () => {
    expect(pickLocalVoice([voice('Cloud US', 'en-US', false), voice('Local UK', 'en-GB', true)])?.name).toBe('Local UK');
    expect(pickLocalVoice([voice('Local UK', 'en-GB', true), voice('Local US', 'en-US', true)])?.name).toBe('Local US');
    expect(pickLocalVoice([voice('Cloud US', 'en-US', false)])).toBeNull();
    expect(pickLocalVoice([])).toBeNull();
  });

  it('a local English voice makes it available', () => {
    expect(createSpeech(fakeWindow([voice('Samantha', 'en-US', true)])).available).toBe(true);
  });
});
