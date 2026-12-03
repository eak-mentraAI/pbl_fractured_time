// "Read to me" (TECH_SPEC §10): a thin speechSynthesis wrapper.
// The voice is chosen after `voiceschanged` (with a fallback poll), the first speak() must come from a tap,
// long text is split into sentences, and `available` is false when the device has no on-device English
// voice (hide 🔊). Network voices are never used.

export interface Speech {
  readonly available: boolean;
  onAvailability(fn: (available: boolean) => void): () => void;
  /** Speak text now, cancelling anything already speaking. */
  speak(text: string, onDone?: () => void): void;
  cancel(): void;
  speaking(): boolean;
  /** Call from the first user gesture (iOS needs speech to start inside a tap). */
  unlock(): void;
}

/** Split into sentences so long text does not stall on some voices. */
export function splitSentences(text: string): string[] {
  const parts = text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?…])\s+(?=["“'‘(¡¿A-Z0-9])/u)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : [];
}

/** Emoji and symbols read badly; drop them before speaking. */
function clean(text: string): string {
  return text.replace(/[\p{Extended_Pictographic}\u{FE0F}]/gu, '').replace(/\s+/g, ' ').trim();
}

/**
 * The voice to read with: an English voice that runs on the device. Offline means offline, so a
 * network voice (localService false, which sends the text to a server) is never used, even as a
 * fallback. Returns null when there is none, and then `available` is false and 🔊 is hidden.
 */
export function pickLocalVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const local = voices.filter((v) => v.localService === true && /^en(-|_|$)/i.test(v.lang));
  return local.find((v) => /^en[-_]US$/i.test(v.lang)) ?? local[0] ?? null;
}

export function createSpeech(win: Window | undefined = typeof window !== 'undefined' ? window : undefined): Speech {
  const synth = win?.speechSynthesis;
  const Utter = (win as (Window & { SpeechSynthesisUtterance?: typeof SpeechSynthesisUtterance }) | undefined)
    ?.SpeechSynthesisUtterance;
  let voice: SpeechSynthesisVoice | null = null;
  let available = false;
  let unlocked = false;
  let busy = false;
  let token = 0;
  const subs = new Set<(a: boolean) => void>();

  const pickVoice = () => {
    if (!synth) return;
    voice = pickLocalVoice(synth.getVoices());
    const next = !!voice;
    if (next !== available) {
      available = next;
      for (const fn of [...subs]) fn(available);
    }
  };

  if (synth && Utter) {
    pickVoice();
    synth.addEventListener?.('voiceschanged', pickVoice);
    // Some Safari versions never fire voiceschanged: poll a few times.
    let tries = 0;
    const poll = () => {
      if (available || ++tries > 10) return;
      pickVoice();
      win?.setTimeout(poll, 500);
    };
    win?.setTimeout(poll, 300);
  }

  return {
    get available() {
      return available;
    },
    onAvailability(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    unlock() {
      if (unlocked || !synth || !Utter) return;
      unlocked = true;
      try {
        const u = new Utter(' ');
        u.volume = 0;
        synth.speak(u);
      } catch {
        // Not allowed yet; the next tap will try again.
        unlocked = false;
      }
    },
    speak(text, onDone) {
      if (!synth || !Utter || !available) {
        onDone?.();
        return;
      }
      synth.cancel();
      const my = ++token;
      const parts = splitSentences(clean(text));
      if (!parts.length) {
        onDone?.();
        return;
      }
      busy = true;
      let i = 0;
      const next = () => {
        if (my !== token) return;
        if (i >= parts.length) {
          busy = false;
          onDone?.();
          return;
        }
        const u = new Utter(parts[i++]!);
        if (voice) u.voice = voice;
        u.rate = 0.95;
        u.onend = next;
        u.onerror = () => {
          if (my !== token) return;
          busy = false;
          onDone?.();
        };
        synth.speak(u);
      };
      next();
    },
    cancel() {
      token++;
      busy = false;
      synth?.cancel();
    },
    speaking: () => busy,
  };
}
