// The only loop (ARCHITECTURE §6). Holds the session and profile, renders the current Request,
// turns UI callbacks into engine Events, shows toasts, saves, and runs QTEs.
import { resume, start, step, type Event, type Request, type RunOptions, type StepResult } from '../core/engine';
import type { Phase, Session } from '../core/state';
import { CHAPTERS } from '../content/index';
import type { CharacterId, ContentPack, RunMode, StageSpec, StoryNode } from '../content/schema';
import { dispatchAction } from '../presentation/ui/focus';
import { createStore, type Overlay, type Screen, type UiActions, type UiModel } from '../presentation/ui/model';
import { assetInfo } from '../presentation/ui/common';
import { SYSTEM, TITLE } from '../presentation/ui/text';
import type { Stage, StageCast, StageView } from '../presentation/stage/types';
import type { OfflineStatus } from '../offline/index';
import type { Profile, SaveStore, Settings, SlotId, SlotSummary } from '../storage/types';
import type { AudioService } from '../systems/audio/index';
import { DEFAULT_GAMEPAD_MAPPING } from '../systems/input/index';
import type { Action, ActionEvent, InputHub } from '../systems/input/types';
import { runQte } from '../systems/qte/index';
import type { QteRun, QteView } from '../systems/qte/types';
import type { Speech } from '../systems/speech/index';
import { applySettings, runOptions } from './settings';

export type DirectorDeps = {
  pack: ContentPack;
  saves: SaveStore;
  input: InputHub;
  stage: Stage;
  audio: AudioService;
  speech: Speech;
  profile: Profile;
};

const REGULAR_SLOTS: SlotId[] = [1, 2, 3];
const TOAST_MS = 3000;
const MAX_TOASTS = 2;
const QTE_RESULT_MS = 700;
const COMPANION_BODY: Record<string, string> = { courier: 'c01_jonah_body', tomas: 'c05_tomas_body', will: 'c07_will_body' };

const chapterOf = new Map<string, { id: string; title: string; first: StoryNode | undefined }>();
for (const c of CHAPTERS) {
  const first = c.nodes.find((n) => n.kind !== 'resolve');
  for (const n of c.nodes) chapterOf.set(n.id, { id: c.id, title: c.title, first });
}

export class Director implements UiActions {
  readonly ui;
  readonly qte = createStore<QteView | null>(null);
  private readonly d: DirectorDeps;
  private session: Session | null = null;
  private slot: SlotId = 1;
  private skipTut = false;
  private lastBg = 'u01_paper';
  private lastChapter = '';
  private qteRun: QteRun | undefined;
  private qteToken = 0;
  private qteRaf = 0;
  private qteSpec: Extract<Request, { kind: 'qte' }> | undefined;
  private toastQueue: string[] = [];
  private toastId = 1;
  private profileTimer = 0;
  private seen: Set<string>;

  constructor(deps: DirectorDeps) {
    this.d = deps;
    this.seen = new Set(deps.profile.seenDialogueIds);
    const initial: UiModel = {
      screen: 'boot',
      mode: 'full',
      character: 'rowan',
      overlays: [],
      request: null,
      seq: 0,
      session: null,
      profile: deps.profile,
      toasts: [],
      stamp: null,
      dateBanner: null,
      offline: { state: 'unsupported' },
      glyphs: deps.input.glyphs(),
      mapping: deps.input.getMapping(),
      gamepadConnected: false,
      continueLabel: null,
      overwriteLabel: '',
      speechAvailable: deps.speech.available,
      slots: [],
      message: null,
      remapping: null,
      hasSanJacinto: false,
    };
    this.ui = createStore<UiModel>(initial);
    const mapping = deps.profile.controllerMapping;
    if (Object.keys(mapping).length) deps.input.setMapping(mapping as Partial<Record<Action, number>>);
    this.patch({ mapping: deps.input.getMapping() });
    applySettings(deps.profile.settings, deps);

    deps.input.subscribe((e) => this.onAction(e));
    deps.input.onGlyphsChange((g) => this.patch({ glyphs: g }));
    deps.input.onConnectionChange((connected) => {
      this.patch({ gamepadConnected: connected });
      if (!connected && this.m.screen === 'play') this.openOverlay('controllerLost');
      if (connected && this.m.overlays.includes('controllerLost')) this.closeOverlay();
    });
    deps.speech.onAvailability((a) => this.patch({ speechAvailable: a }));
    document.addEventListener('visibilitychange', () => this.onVisibility());
  }

  // ---------------------------------------------------------------- model helpers

  private get m(): UiModel {
    return this.ui.get();
  }
  private patch(p: Partial<UiModel>): void {
    this.ui.set({ ...this.ui.get(), ...p });
  }
  private get profile(): Profile {
    return this.m.profile;
  }
  private setProfile(p: Profile): void {
    this.patch({ profile: p });
    window.clearTimeout(this.profileTimer);
    this.profileTimer = window.setTimeout(() => void this.d.saves.saveProfile(this.profile).catch(console.error), 400);
  }
  private get opts(): RunOptions {
    return runOptions(this.profile.settings);
  }

  setOffline(s: OfflineStatus): void {
    this.patch({ offline: s });
  }

  // ---------------------------------------------------------------- boot + title

  async boot(): Promise<void> {
    await this.goTitle();
  }

  private async refreshSlots(): Promise<SlotSummary[]> {
    const slots = await this.d.saves.list();
    const newest = [...slots].sort((x, y) => y.timestamp - x.timestamp)[0];
    const label = !newest
      ? null
      : newest.slot === 'checkpoint' || newest.nodeId === 'CHECKPOINT'
        ? TITLE.continueCheckpoint
        : TITLE.continue;
    this.patch({ slots, continueLabel: label, hasSanJacinto: slots.some((s) => s.slot === 'san_jacinto') });
    return slots;
  }

  private async goTitle(): Promise<void> {
    this.stopQte();
    this.d.speech.cancel();
    this.d.audio.stopLoops();
    this.session = null;
    this.lastChapter = '';
    this.patch({ screen: 'title', overlays: [], request: null, session: null, seq: this.m.seq + 1 });
    this.d.stage.show({ bg: 's01_title', cast: [], fx: [], transition: 'page' });
    this.d.audio.loop('music.title');
    await this.refreshSlots();
  }

  private setScreen(screen: Screen): void {
    this.patch({ screen });
  }

  newJourney(): void {
    this.setScreen('mode');
  }

  chooseMode(m: RunMode): void {
    this.patch({ mode: m, screen: 'select' });
    this.d.stage.show({ bg: 's02_select_bg', cast: [], fx: [], transition: 'ink' });
  }

  chooseCharacter(c: CharacterId): void {
    this.patch({ character: c, screen: 'confirm' });
  }

  confirmCharacter(yes: boolean): void {
    if (!yes) return this.setScreen('select');
    if (this.m.mode === 'full' && this.profile.tutorialCompleted) return this.setScreen('skipTutorial');
    void this.prepareStart(false);
  }

  skipTutorial(skip: boolean): void {
    void this.prepareStart(skip);
  }

  private async prepareStart(skip: boolean): Promise<void> {
    this.skipTut = skip;
    const slots = await this.refreshSlots();
    const empty = REGULAR_SLOTS.find((s) => !slots.some((x) => x.slot === s));
    if (empty !== undefined) {
      this.slot = empty;
      this.begin();
      return;
    }
    const oldest = slots.filter((x) => REGULAR_SLOTS.includes(x.slot)).sort((x, y) => x.timestamp - y.timestamp)[0]!;
    this.slot = oldest.slot;
    this.patch({ screen: 'overwrite', overwriteLabel: `${SYSTEM.slotNames[oldest.slot]}: ${oldest.label}` });
  }

  confirmOverwrite(yes: boolean): void {
    if (yes) this.begin();
    else void this.goTitle();
  }

  back(): void {
    const s = this.m.screen;
    if (s === 'mode' || s === 'overwrite') void this.goTitle();
    else if (s === 'select') this.setScreen('mode');
    else if (s === 'confirm' || s === 'skipTutorial') this.setScreen('select');
  }

  private begin(): void {
    const { character, mode } = this.m;
    const r = start(this.d.pack, character, mode, this.opts, this.skipTut);
    this.session = null;
    this.patch({ screen: 'play', overlays: [] });
    this.d.audio.stopLoops();
    this.apply(r, null);
  }

  continueGame(): void {
    const newest = [...this.m.slots].sort((x, y) => y.timestamp - x.timestamp)[0];
    if (newest) void this.loadSlot(newest.slot);
  }

  private async loadSlot(slot: SlotId): Promise<void> {
    const rec = await this.d.saves.load(slot);
    if (!rec) {
      this.patch({ message: 'That save could not be loaded.' });
      return;
    }
    let session = rec.session;
    if (session.nodeId !== '__END__' && !this.d.pack.nodes[session.nodeId]) session = this.restartChapter(session);
    if (REGULAR_SLOTS.includes(slot)) this.slot = slot;
    else {
      const slots = this.m.slots;
      const same = slots
        .filter((x) => REGULAR_SLOTS.includes(x.slot) && x.character === session.state.character_id)
        .sort((x, y) => y.timestamp - x.timestamp)[0];
      const empty = REGULAR_SLOTS.find((s) => !slots.some((x) => x.slot === s));
      this.slot = same?.slot ?? empty ?? 1;
    }
    const r = resume(this.d.pack, session, this.opts);
    this.stopQte();
    this.session = null;
    this.patch({ screen: 'play', overlays: [], character: session.state.character_id, mode: session.state.run_mode });
    this.apply(r, null);
  }

  /** A save whose node is gone (content changed) restarts at the first node of its chapter. */
  private restartChapter(saved: Session): Session {
    const s: Session = JSON.parse(JSON.stringify(saved)) as Session;
    const known = [...s.logs.visitedNodes].reverse().find((id) => chapterOf.has(id));
    const first: StoryNode = (known ? chapterOf.get(known)?.first : undefined) ?? this.d.pack.nodes[this.d.pack.startNode.fullSkipTutorial]!;
    let phase: Phase = { p: 'body' };
    if (first.kind === 'choice' && first.leadIn?.length) phase = { p: 'leadIn' };
    else if (first.kind === 'science') phase = first.leadIn?.length ? { p: 'leadIn' } : { p: 'cue' };
    else if (first.kind === 'qte') phase = first.leadIn?.length ? { p: 'leadIn' } : { p: 'qte', attempt: 1, usedRecovery: false, usedLabBoost: false };
    s.nodeId = first.id;
    s.phase = phase;
    s.after = undefined;
    s.interaction = undefined;
    s.pendingNotices = [];
    return s;
  }

  // ---------------------------------------------------------------- the loop

  send(ev: Event): void {
    const s = this.session;
    if (!s) return;
    let r: StepResult;
    try {
      r = step(this.d.pack, s, ev, this.opts);
    } catch (err) {
      console.error('[director] step failed', err);
      return;
    }
    this.apply(r, s);
  }

  private apply(r: StepResult, prev: Session | null): void {
    const s = r.session;
    this.session = s;
    for (const t of r.toasts) this.toast(t);

    // Journal stamps for new records / notes (not toasts).
    if (prev) {
      const newRec = s.state.historical_records.filter((x) => !prev.state.historical_records.includes(x));
      const newNote = s.state.science_notes.filter((x) => !prev.state.science_notes.includes(x));
      if (newRec.length) this.stamp('📜');
      else if (newNote.length) this.stamp('🧪');
      if (s.state.courier_fate === 'lost' && prev.state.courier_fate !== 'lost') this.stamp('🕯');
    }

    // Profile: tutorial, records and notes across runs, endings.
    let p = this.profile;
    const recs = new Set([...p.recordsSeen, ...s.state.historical_records]);
    const notes = new Set([...p.notesSeen, ...s.state.science_notes]);
    let changed = recs.size !== p.recordsSeen.length || notes.size !== p.notesSeen.length;
    p = { ...p, recordsSeen: [...recs].sort(), notesSeen: [...notes].sort() };
    if (!p.tutorialCompleted && prev?.nodeId === 'TUT_FIELD_RULE' && s.nodeId !== 'TUT_FIELD_RULE') {
      p = { ...p, tutorialCompleted: true };
      changed = true;
    }
    const req = r.request;
    if (req.kind === 'ending') {
      const key = `${s.state.character_id}:${req.ending}`;
      if (!p.endingsSeen.includes(key)) {
        p = { ...p, endingsSeen: [...p.endingsSeen, key].sort() };
        changed = true;
      }
      this.d.audio.loop(`music.ending_${req.ending}`);
    }
    if (changed) this.setProfile(p);

    // Saves.
    if (req.kind !== 'end') {
      if (r.saveHere) void this.save(this.slot, s);
      if (s.nodeId === 'CHECKPOINT' && prev?.nodeId !== 'CHECKPOINT') {
        void this.save('checkpoint', s).then(() => this.toast(SYSTEM.checkpointSaved));
      }
      if (s.nodeId === 'S2_ENTRY' && prev?.nodeId !== 'S2_ENTRY') {
        void this.save('san_jacinto', s).then(() => this.patch({ hasSanJacinto: true }));
      }
    }

    if (req.kind === 'end') {
      // The journey is over: its slot has nothing left to continue. Checkpoint / San Jacinto saves stay.
      void this.d.saves.remove(this.slot).finally(() => void this.goTitle());
      return;
    }

    // Chapter ambience.
    const chap = chapterOf.get(s.nodeId)?.id;
    if (chap && chap !== this.lastChapter) {
      this.lastChapter = chap;
      this.d.audio.loop(`ambience.${chap}`);
    }

    if ('stage' in req && req.stage) this.d.stage.show(this.resolveStage(req.stage));
    if (req.kind === 'qte') this.startQte(req);
    else this.stopQte();
    if (req.kind === 'choice' || req.kind === 'science' || req.kind === 'scienceCue') this.d.speech.cancel();
    this.patch({ request: req, session: s, seq: this.m.seq + 1 });
  }

  private async save(slot: SlotId, s: Session): Promise<void> {
    const ch = this.d.pack.characters[s.state.character_id].name;
    const chapter = chapterOf.get(s.nodeId)?.title ?? '';
    const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    try {
      await this.d.saves.save(slot, s, `${ch} · ${chapter} · ${date}`);
    } catch (err) {
      console.error('[director] save failed', err);
    }
  }

  // ---------------------------------------------------------------- stage

  private resolveStage(spec: StageSpec): StageView {
    const s = this.session;
    const ch = s ? this.d.pack.characters[s.state.character_id] : undefined;
    let bg = spec.bg;
    if (bg === 'CURRENT') bg = this.lastBg;
    else if (bg === 'EPILOGUE') bg = ch?.epilogueArt ?? this.lastBg;
    this.lastBg = bg;
    const cast: StageCast[] = [];
    for (const c of spec.cast ?? []) {
      const r = this.resolveCast(c.asset);
      if (r) cast.push({ ...r, at: c.at });
    }
    return {
      bg,
      fg: spec.fg,
      camera: spec.camera,
      cast,
      propCard: spec.propCard,
      fx: spec.fx ?? [],
      transition: spec.transition,
    };
  }

  private resolveCast(asset: string): Omit<StageCast, 'at'> | null {
    const s = this.session;
    if (!s) return null;
    const pack = this.d.pack;
    const figureOr = (body: string, card: string): Omit<StageCast, 'at'> =>
      assetInfo(body) ? { asset: body, as: 'figure' } : { asset: card, as: 'card' };
    if (asset === 'T1' || asset === 'T2') {
      const id = pack.characters[s.state.character_id].teammates[asset === 'T1' ? 0 : 1];
      const c = pack.characters[id];
      return figureOr(c.bodyArt, `${c.portraitPrefix}_neutral`);
    }
    if (asset === 'COMPANION') {
      const body = COMPANION_BODY[s.state.companion] ?? COMPANION_BODY.will!;
      return figureOr(body, body.replace(/^c0(\d)_(\w+)_body$/, (_m, n: string, who: string) => `c0${Number(n) + 1}_${who}_expressions_neutral`));
    }
    const kind = assetInfo(asset)?.kind;
    if (!kind) return null;
    return kind === 'cutout' || kind === 'group' ? { asset, as: 'figure' } : { asset, as: 'card' };
  }

  // ---------------------------------------------------------------- input

  private onAction(e: ActionEvent): void {
    if (e.down) {
      this.d.audio.unlock();
      this.d.speech.unlock();
    }
    if (this.m.remapping) return;
    if (e.down && this.m.overlays.includes('controllerLost')) {
      this.closeOverlay();
      return;
    }
    if (e.down && e.action === 'PAUSE') {
      if (this.m.screen === 'play' && this.m.request?.kind !== 'ending') {
        if (this.m.overlays.length) this.closeOverlay();
        else this.openOverlay('pause');
      }
      return;
    }
    if (this.qteRun && this.m.overlays.length === 0) {
      this.qteRun.input(e.action, e.down, e.t);
      return;
    }
    dispatchAction(e);
  }

  // ---------------------------------------------------------------- QTE

  private startQte(req: Extract<Request, { kind: 'qte' }>): void {
    this.stopQte();
    this.qteSpec = req;
    const st = this.profile.settings;
    const run = runQte(
      { ...req.spec, prompt: req.prompt || req.spec.prompt },
      { timerMultiplier: st.timerMultiplier, holdToConfirm: st.holdToConfirm, autoSucceed: st.autoSucceedQte },
      { now: () => performance.now() },
    );
    this.qteRun = run;
    const token = ++this.qteToken;
    if (this.m.overlays.length) run.pause();
    let lastCount: number | undefined;
    const loop = () => {
      if (token !== this.qteToken) return;
      run.tick();
      const v = run.view();
      if (v.countdown !== lastCount && v.countdown !== undefined) this.d.audio.play('qte.tick');
      lastCount = v.countdown;
      this.qte.set(v);
      this.qteRaf = requestAnimationFrame(loop);
    };
    loop();
    void run.result.then((ok) => {
      if (token !== this.qteToken) return;
      this.d.audio.play(ok ? 'qte.success' : 'qte.fail');
      window.setTimeout(() => {
        if (token !== this.qteToken) return;
        this.stopQte();
        this.send({ type: 'qteResult', success: ok });
      }, QTE_RESULT_MS);
    });
  }

  private stopQte(): void {
    this.qteToken++;
    cancelAnimationFrame(this.qteRaf);
    this.qteRun = undefined;
    this.qteSpec = undefined;
    if (this.qte.get()) this.qte.set(null);
  }

  private onVisibility(): void {
    if (document.visibilityState === 'hidden') {
      if (this.session && this.m.request?.kind !== 'ending') void this.save(this.slot, this.session);
      if (this.qteRun) {
        // A hidden page pauses the QTE; it restarts from its beginning on return.
        const spec = this.qteSpec;
        this.stopQte();
        this.qteSpec = spec;
      }
    } else if (this.qteSpec && !this.qteRun && this.m.request?.kind === 'qte') {
      this.startQte(this.qteSpec);
    }
  }

  // ---------------------------------------------------------------- overlays

  openOverlay(o: Overlay): void {
    if (this.m.overlays[this.m.overlays.length - 1] === o) return;
    const overlays = [...this.m.overlays.filter((x) => x !== o), o];
    this.qteRun?.pause();
    if (o === 'settings') void this.refreshSlots();
    this.patch({ overlays, message: null });
  }

  closeOverlay(): void {
    const overlays = this.m.overlays.slice(0, -1);
    this.patch({ overlays, remapping: null });
    if (!overlays.length) this.qteRun?.resume();
  }

  saveAndQuit(): void {
    const s = this.session;
    const done = s ? this.save(this.slot, s) : Promise.resolve();
    void done.then(() => this.goTitle());
  }

  recapButton(b: 'home' | 'replaySanJacinto'): void {
    if (b === 'home') this.send({ type: 'advanced' });
    else void this.loadSlot('san_jacinto');
  }

  // ---------------------------------------------------------------- settings + profile

  setSetting<K extends keyof Settings>(k: K, v: Settings[K]): void {
    const settings = { ...this.profile.settings, [k]: v };
    this.setProfile({ ...this.profile, settings });
    applySettings(settings, this.d);
    // Timer settings change what the current choice looks like: re-derive it.
    if (this.session && (k === 'timerPreset' || k === 'classroomMode') && this.m.request?.kind === 'choice') {
      const r = resume(this.d.pack, this.session, this.opts);
      this.patch({ request: r.request, seq: this.m.seq + 1 });
    }
  }

  markSeen(lineId: string): void {
    if (this.seen.has(lineId)) return;
    this.seen.add(lineId);
    this.setProfile({ ...this.profile, seenDialogueIds: [...this.seen] });
  }

  remap(action: Action): void {
    this.patch({ remapping: action });
    this.d.input
      .captureNextButton()
      .then((b) => {
        const mapping = { ...this.d.input.getMapping(), [action]: b };
        this.d.input.setMapping(mapping);
        const saved = this.d.input.getMapping() as Record<string, number>;
        this.setProfile({ ...this.profile, controllerMapping: saved });
        this.patch({ mapping: saved, remapping: null });
      })
      .catch(() => this.patch({ remapping: null }));
  }

  resetMapping(): void {
    this.d.input.setMapping(DEFAULT_GAMEPAD_MAPPING);
    this.setProfile({ ...this.profile, controllerMapping: {} });
    this.patch({ mapping: this.d.input.getMapping() });
  }

  exportSlot(slot: SlotId): void {
    void this.d.saves
      .exportSlot(slot)
      .then((json) => {
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = `fractured-time-${String(slot)}.json`;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      })
      .catch((err: Error) => this.patch({ message: err.message }));
  }

  importSlot(slot: SlotId, json: string): void {
    void this.d.saves
      .importSlot(slot, json)
      .then(() => this.refreshSlots())
      .then(() => this.patch({ message: 'Journey imported.' }))
      .catch((err: Error) => this.patch({ message: err.message }));
  }

  clearMessage(): void {
    this.patch({ message: null });
  }

  uiSound(hook: string): void {
    this.d.audio.play(hook);
  }

  // ---------------------------------------------------------------- toasts, stamps, banners

  toast(text: string): void {
    this.toastQueue.push(text);
    this.pumpToasts();
  }

  private pumpToasts(): void {
    while (this.m.toasts.length < MAX_TOASTS && this.toastQueue.length) {
      const t = { id: this.toastId++, text: this.toastQueue.shift()! };
      this.patch({ toasts: [...this.m.toasts, t] });
      this.d.audio.play('toast');
      window.setTimeout(() => {
        this.patch({ toasts: this.m.toasts.filter((x) => x.id !== t.id) });
        this.pumpToasts();
      }, TOAST_MS);
    }
  }

  stamp(text: string): void {
    const st = { id: this.toastId++, text };
    this.patch({ stamp: st });
    window.setTimeout(() => this.m.stamp?.id === st.id && this.patch({ stamp: null }), TOAST_MS);
  }

  dateBanner(text: string): void {
    const b = { id: this.toastId++, text };
    this.patch({ dateBanner: b });
    window.setTimeout(() => this.m.dateBanner?.id === b.id && this.patch({ dateBanner: null }), 4500);
  }

  // ---------------------------------------------------------------- test hooks

  debugState() {
    return {
      screen: this.m.screen,
      overlays: this.m.overlays,
      nodeId: this.session?.nodeId ?? null,
      phase: this.session?.phase ?? null,
      slot: this.slot,
      state: this.session?.state ?? null,
      profile: this.profile,
    };
  }
  debugRequest(): Request | null {
    return this.m.request;
  }
}
