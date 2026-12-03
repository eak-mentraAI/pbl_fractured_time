// Audio service (TECH_SPEC §10). Event hooks, three volume categories, Safari unlock on first gesture.
// The game ships with NO sound files: a hook with no sound registered is a silent no-op.
//
// Hooks: ui.confirm, toast, qte.tick, qte.success, qte.fail, skip, chapter.card,
//        ambience.<location>, music.<cue>

export type VolumeCategory = 'music' | 'sfx' | 'ambience';
export type Volumes = Record<VolumeCategory, number>;

export interface AudioService {
  /** Fire a hook. Missing sounds are ignored. */
  play(hook: string): void;
  /** Start a looping bed (music.* or ambience.*); replaces the current one in that category. */
  loop(hook: string): void;
  stopLoops(): void;
  setVolumes(v: Volumes): void;
  /** Call from the first user gesture (Safari needs an AudioContext resumed inside a tap). */
  unlock(): void;
  /** Register a sound file for a hook (M3). */
  register(hook: string, url: string): void;
}

export const categoryOf = (hook: string): VolumeCategory =>
  hook.startsWith('music.') ? 'music' : hook.startsWith('ambience.') ? 'ambience' : 'sfx';

export function createAudio(win: Window | undefined = typeof window !== 'undefined' ? window : undefined): AudioService {
  const urls = new Map<string, string>();
  const buffers = new Map<string, AudioBuffer>();
  const loops = new Map<VolumeCategory, { hook: string; src: AudioBufferSourceNode }>();
  let ctx: AudioContext | null = null;
  let gains: Record<VolumeCategory, GainNode> | null = null;
  let volumes: Volumes = { music: 0.8, sfx: 0.8, ambience: 0.6 };

  const Ctor = (win as (Window & { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }) | undefined)
    ?.AudioContext ?? (win as (Window & { webkitAudioContext?: typeof AudioContext }) | undefined)?.webkitAudioContext;

  const ensure = (): boolean => {
    if (ctx) return true;
    if (!Ctor) return false;
    try {
      ctx = new Ctor();
      const mk = (v: number) => {
        const g = ctx!.createGain();
        g.gain.value = v;
        g.connect(ctx!.destination);
        return g;
      };
      gains = { music: mk(volumes.music), sfx: mk(volumes.sfx), ambience: mk(volumes.ambience) };
      return true;
    } catch {
      ctx = null;
      return false;
    }
  };

  const load = async (hook: string): Promise<AudioBuffer | null> => {
    const b = buffers.get(hook);
    if (b) return b;
    const url = urls.get(hook);
    if (!url || !ctx) return null;
    try {
      const res = await fetch(url);
      const buf = await ctx.decodeAudioData(await res.arrayBuffer());
      buffers.set(hook, buf);
      return buf;
    } catch {
      return null;
    }
  };

  const start = (hook: string, loop: boolean) => {
    if (!urls.has(hook) || !ctx || !gains) return; // no sound file: silent no-op
    const cat = categoryOf(hook);
    void load(hook).then((buf) => {
      if (!buf || !ctx || !gains) return;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.loop = loop;
      src.connect(gains[cat]);
      src.start();
      if (loop) loops.set(cat, { hook, src });
    });
  };

  return {
    play(hook) {
      start(hook, false);
    },
    loop(hook) {
      const cat = categoryOf(hook);
      const cur = loops.get(cat);
      if (cur?.hook === hook) return;
      cur?.src.stop();
      loops.delete(cat);
      start(hook, true);
    },
    stopLoops() {
      for (const l of loops.values()) l.src.stop();
      loops.clear();
    },
    setVolumes(v) {
      volumes = { ...v };
      if (gains) for (const k of ['music', 'sfx', 'ambience'] as const) gains[k].gain.value = volumes[k];
    },
    unlock() {
      if (!ensure() || !ctx) return;
      if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    },
    register(hook, url) {
      urls.set(hook, url);
    },
  };
}
