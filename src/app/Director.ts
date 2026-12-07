// The only loop (ARCHITECTURE §6). Holds the session and profile, renders the current Request,
// turns UI callbacks into engine Events, shows toasts, saves, and runs QTEs.
import { resume, start, step, type Event, type Request, type RunOptions, type StepResult } from '../core/engine';
import type { Phase, Session } from '../core/state';
import { CHAPTERS } from '../content/index';
import type { CharacterId, ContentPack, RunMode, StageSpec, StoryNode } from '../content/schema';
import { dispatchAction } from '../presentation/ui/focus';
import { deviceText } from '../presentation/ui/present';
import { createStore, REVEAL_MS, type ChoiceClock, type Overlay, type Screen, type UiActions, type UiModel } from '../presentation/ui/model';
import { assetInfo } from '../presentation/ui/common';
import { SYSTEM, TITLE } from '../presentation/ui/text';
import type { Stage, StageCast, StageView } from '../presentation/stage/types';
import type { OfflineStatus } from '../offline/index';
import type { Profile, SaveRecord, SaveStore, Settings, SlotId, SlotSummary } from '../storage/types';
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
/** The choice timer never jumps more than this in one frame (a stalled or backgrounded page). */
const MAX_FRAME_MS = 100;
/** Requests whose answers ignore A/B/X/Y for REVEAL_MS after they appear (mashing through dialogue). */
const REVEAL_KINDS = new Set<Request['kind']>(['choice', 'prompt', 'contentNote', 'offerRecovery', 'science']);
const FACE_BUTTONS = new Set<Action>(['CONFIRM', 'EVADE', 'INTERACT', 'DEVICE']);
const LOAD_FAILED = 'That save could not be loaded.';
// New player-facing wording (D8 review list).
const STORAGE_NOTICE = 'Saving is not working on this iPad right now. You can play, but your journey will not be kept.';
const COMPANION_BODY: Record<string, string> = { courier: 'c01_jonah_body', tomas: 'c05_tomas_body', will: 'c07_will_body' };

type ResumeTry = () => StepResult | null;

const chapterOf = new Map<string, { id: string; title: string; first: StoryNode | undefined }>();
for (const c of CHAPTERS) {
  const first = c.nodes.find((n) => n.kind !== 'resolve');
  for (const n of c.nodes) chapterOf.set(n.id, { id: c.id, title: c.title, first });
}

export class Director implements UiActions {
  readonly ui;
  readonly qte = createStore<QteView | null>(null);
  /** The current choice's timer (the choice cards draw it). */
  readonly choice = createStore<ChoiceClock | null>(null);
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
  /** A/B/X/Y presses before this time (performance.now) are ignored: the decision is still being revealed. */
  private revealUntil = 0;
  private choiceRaf = 0;
  private choiceLast = 0;
  private hidden = false;
  private remapToken = 0;
  /** Saves that failed to load this session; Continue skips them. */
  private brokenSlots = new Set<SlotId>();
  /** A checkpoint / San Jacinto load waiting on the overwrite screen. */
  private pendingLoad: { tries: ResumeTry[]; from: SlotId } | null = null;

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
      portrait: false,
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
      if (!connected) this.cancelRemap();
      if (!connected && this.m.screen === 'play') this.openOverlay('controllerLost');
      if (connected && this.m.overlays.includes('controllerLost')) this.closeOverlay();
    });
    deps.speech.onAvailability((a) => this.patch({ speechAvailable: a }));
    document.addEventListener('visibilitychange', () => this.onVisibility());
    // Portrait is treated like an overlay: the rotate card covers the game, timers and QTEs stop, input is ignored.
    const mql = typeof window.matchMedia === 'function' ? window.matchMedia('(orientation: portrait)') : undefined;
    if (mql) {
      this.patch({ portrait: mql.matches });
      mql.addEventListener?.('change', () => this.setPortrait(mql.matches));
    }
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
    this.profileTimer = window.setTimeout(() => this.flushProfile(), 400);
  }
  /** Writes a pending profile change now (the page is being hidden and may be killed). */
  private flushProfile(): void {
    if (!this.profileTimer) return;
    window.clearTimeout(this.profileTimer);
    this.profileTimer = 0;
    void this.d.saves.saveProfile(this.profile).catch(console.error);
  }
  private now(): number {
    return performance.now();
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
    if (!this.d.saves.persistent) {
      this.patch({ message: STORAGE_NOTICE });
      this.toast(STORAGE_NOTICE);
    }
  }

  private async refreshSlots(): Promise<SlotSummary[]> {
    let slots: SlotSummary[] = [];
    try {
      slots = await this.d.saves.list();
    } catch (err) {
      console.error('[director] could not list saves', err);
    }
    const newest = this.newestLoadable(slots);
    const label = !newest
      ? null
      : newest.slot === 'checkpoint' || newest.nodeId === 'CHECKPOINT'
        ? TITLE.continueCheckpoint
        : TITLE.continue;
    this.patch({ slots, continueLabel: label, hasSanJacinto: slots.some((s) => s.slot === 'san_jacinto') });
    return slots;
  }

  private newestLoadable(slots: SlotSummary[]): SlotSummary | undefined {
    return slots.filter((x) => !this.brokenSlots.has(x.slot)).sort((x, y) => y.timestamp - x.timestamp)[0];
  }

  private async goTitle(): Promise<void> {
    this.pendingLoad = null;
    this.cancelRemap();
    this.stopChoiceClock();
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
    this.pendingLoad = null;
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
    const pending = this.pendingLoad;
    this.pendingLoad = null;
    if (!yes) void this.goTitle();
    else if (pending) this.enterLoaded(pending.tries, true, pending.from);
    else this.begin();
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
    const newest = this.newestLoadable(this.m.slots);
    if (newest) void this.loadSlot(newest.slot);
  }

  /**
   * Load a save. A regular slot keeps playing in that slot. The shared checkpoint / San Jacinto saves
   * start a journey in an empty regular slot; if there is none the overwrite screen asks first.
   * A save that won't resume restarts its chapter, then tries the backup, then shows a message.
   */
  private async loadSlot(slot: SlotId): Promise<void> {
    let rec: SaveRecord | null = null;
    try {
      rec = await this.d.saves.load(slot);
    } catch (err) {
      console.error('[director] load failed', err);
    }
    const tries = rec ? await this.resumeTries(slot, rec) : [];
    if (!tries.some((t) => t() !== null)) return this.loadFailed(slot);

    if (REGULAR_SLOTS.includes(slot)) {
      this.slot = slot;
      return this.enterLoaded(tries, false, slot);
    }
    if (this.session && this.m.request?.kind === 'ending' && REGULAR_SLOTS.includes(this.slot)) {
      // Replay from the ending: the finished journey's own slot is reused.
      return this.enterLoaded(tries, true, slot);
    }
    const slots = await this.refreshSlots();
    const empty = REGULAR_SLOTS.find((s) => !slots.some((x) => x.slot === s));
    if (empty !== undefined) {
      this.slot = empty;
      return this.enterLoaded(tries, true, slot);
    }
    const oldest = slots.filter((x) => REGULAR_SLOTS.includes(x.slot)).sort((x, y) => x.timestamp - y.timestamp)[0]!;
    this.slot = oldest.slot;
    this.pendingLoad = { tries, from: slot };
    this.stopChoiceClock();
    this.stopQte();
    this.session = null;
    this.patch({ screen: 'overwrite', overlays: [], request: null, session: null, overwriteLabel: `${SYSTEM.slotNames[oldest.slot]}: ${oldest.label}` });
  }

  /** Ways to get back into a save, in order: as saved, its chapter's start, then the same for the backup. */
  private async resumeTries(slot: SlotId, rec: SaveRecord): Promise<ResumeTry[]> {
    const forRecord = (r: SaveRecord): ResumeTry[] => [
      () =>
        this.tryResume(() => {
          const s = r.session;
          return s.nodeId !== '__END__' && !this.d.pack.nodes[s.nodeId] ? this.restartChapter(s) : s;
        }),
      () => this.tryResume(() => this.restartChapter(r.session)),
    ];
    let backup: SaveRecord | null = null;
    try {
      backup = await this.d.saves.loadBackup(slot);
    } catch (err) {
      console.error('[director] backup load failed', err);
    }
    return [...forRecord(rec), ...(backup ? forRecord(backup) : [])];
  }

  private tryResume(session: () => Session): StepResult | null {
    try {
      return resume(this.d.pack, session(), this.opts);
    } catch (err) {
      console.error('[director] resume failed', err);
      return null;
    }
  }

  /** Shows the first try that resumes and draws; if none does, back to the title with a message. */
  private enterLoaded(tries: ResumeTry[], saveNow: boolean, from: SlotId): void {
    for (const t of tries) {
      const r = t();
      if (!r) continue;
      const session = r.session;
      this.stopQte();
      this.session = null;
      this.patch({ screen: 'play', overlays: [], message: null, character: session.state.character_id, mode: session.state.run_mode });
      try {
        this.apply(r, null);
      } catch (err) {
        console.error('[director] could not show the loaded save', err);
        continue;
      }
      // A journey started from a shared save owns its regular slot from now on.
      if (saveNow && r.request.kind !== 'end' && r.request.kind !== 'ending') void this.save(this.slot, session);
      return;
    }
    void this.loadFailed(from);
  }

  private async loadFailed(slot: SlotId): Promise<void> {
    this.brokenSlots.add(slot);
    if (this.m.screen !== 'title') await this.goTitle();
    else await this.refreshSlots();
    this.patch({ message: LOAD_FAILED });
    this.toast(LOAD_FAILED);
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
    // The Director's clock is the one source for when a choice was made.
    const clock = this.choice.get();
    if (ev.type === 'chose' && clock) ev = { ...ev, atMs: Math.round(clock.elapsedMs) };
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
      const ch = s.state.character_id;
      if (req.recap.secretPage && !(p.secretPageSeen ?? []).includes(ch)) {
        p = { ...p, secretPageSeen: [...(p.secretPageSeen ?? []), ch].sort() };
        changed = true;
      }
      if (req.recap.goldPage && !(p.goldPageSeen ?? []).includes(ch)) {
        p = { ...p, goldPageSeen: [...(p.goldPageSeen ?? []), ch].sort() };
        changed = true;
      }
      this.d.audio.loop(`music.ending_${req.ending}`);
    }
    if (changed) this.setProfile(p);

    // Saves.
    if (req.kind !== 'end') {
      if (r.saveHere) void this.save(this.slot, s);
      // The shared saves are written only when play moves into these nodes, never when a save is loaded there.
      if (prev && s.nodeId === 'CHECKPOINT' && prev.nodeId !== 'CHECKPOINT') {
        void this.save('checkpoint', s).then(() => this.toast(SYSTEM.checkpointSaved));
      }
      if (prev && s.nodeId === 'S2_ENTRY' && prev.nodeId !== 'S2_ENTRY') {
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
    this.revealUntil = REVEAL_KINDS.has(req.kind) ? this.now() + REVEAL_MS : 0;
    this.patch({ request: req, session: s, seq: this.m.seq + 1 });
    if (req.kind === 'choice') this.startChoiceClock(req);
    else this.stopChoiceClock();
  }

  // ---------------------------------------------------------------- choice timer

  private choiceTotal(req: Extract<Request, { kind: 'choice' }>): number | null {
    return req.timerMs === null ? null : req.timerMs * this.profile.settings.timerMultiplier;
  }

  /** Starts a fresh clock for a new choice. The timer runs once the reveal is over and Read-to-me is quiet. */
  private startChoiceClock(req: Extract<Request, { kind: 'choice' }>): void {
    this.stopChoiceClock();
    this.choice.set({ seq: this.m.seq, shown: false, elapsedMs: 0, totalMs: this.choiceTotal(req) });
    this.choiceLast = this.now();
    this.choiceRaf = requestAnimationFrame(this.choiceTick);
  }

  private stopChoiceClock(): void {
    cancelAnimationFrame(this.choiceRaf);
    this.choiceRaf = 0;
    if (this.choice.get()) this.choice.set(null);
  }

  /** Timer settings changed mid-choice: keep the time already counted, apply the new length. */
  private refreshChoiceClock(): void {
    const c = this.choice.get();
    const req = this.m.request;
    if (!c || req?.kind !== 'choice') return;
    this.choice.set({ ...c, seq: this.m.seq, totalMs: this.choiceTotal(req) });
    if (!this.choiceRaf) {
      this.choiceLast = this.now();
      this.choiceRaf = requestAnimationFrame(this.choiceTick);
    }
  }

  /** Anything covering the choice stops its clock. */
  private choiceHeld(): boolean {
    return this.m.overlays.length > 0 || this.m.portrait || this.hidden || this.d.speech.speaking();
  }

  private readonly choiceTick = (): void => {
    const c = this.choice.get();
    if (!c) return;
    const t = this.now();
    const dt = Math.min(Math.max(0, t - this.choiceLast), MAX_FRAME_MS);
    this.choiceLast = t;
    let next = c;
    const shown = t >= this.revealUntil;
    if (shown !== c.shown) next = { ...next, shown };
    if (shown && next.totalMs !== null && !this.choiceHeld()) next = { ...next, elapsedMs: next.elapsedMs + dt };
    if (next !== c) this.choice.set(next);
    if (next.totalMs !== null && next.elapsedMs >= next.totalMs) {
      this.choiceRaf = 0;
      this.send({ type: 'chose', optionId: '', timedOut: true, atMs: Math.round(next.elapsedMs) });
      return;
    }
    // An untimed choice needs no more frames once it is shown (a timer switched on later restarts them).
    this.choiceRaf = shown && next.totalMs === null ? 0 : requestAnimationFrame(this.choiceTick);
  };

  private async save(slot: SlotId, s: Session): Promise<void> {
    const ch = this.d.pack.characters[s.state.character_id].name;
    const chapter = chapterOf.get(s.nodeId)?.title ?? '';
    const date = new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    try {
      await this.d.saves.save(slot, s, `${ch} · ${chapter} · ${date}`);
      this.brokenSlots.delete(slot);
    } catch (err) {
      console.error('[director] save failed', err);
    }
  }

  // ---------------------------------------------------------------- stage

  private resolveStage(spec: StageSpec): StageView {
    const s = this.session;
    const ch = s ? this.d.pack.characters[s.state.character_id] : undefined;
    let bg: string = spec.bg;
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
    // The rotate card covers everything; nothing underneath takes input.
    if (this.m.portrait) return;
    if (this.m.remapping) {
      // The hub swallows pad buttons while capturing. B / Esc from the keyboard (or touch) cancels.
      if (e.down && e.action === 'EVADE' && e.device !== 'gamepad') this.cancelRemap();
      return;
    }
    // Key-ups always reach a running QTE, even under an overlay, so nothing stays "held".
    if (this.qteRun && !e.down) this.qteRun.input(e.action, false, e.t);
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
      if (e.down) this.qteRun.input(e.action, true, e.t);
      return;
    }
    // A decision that is still appearing ignores answer buttons (mashing A through dialogue).
    if (e.down && FACE_BUTTONS.has(e.action) && this.m.overlays.length === 0 && this.now() < this.revealUntil) return;
    dispatchAction(e);
  }

  // ---------------------------------------------------------------- QTE

  private startQte(req: Extract<Request, { kind: 'qte' }>): void {
    this.stopQte();
    this.qteSpec = req;
    const st = this.profile.settings;
    const run = runQte(
      { ...req.spec, prompt: deviceText({ text: req.prompt || req.spec.prompt, byDevice: req.promptByDevice }, this.m.glyphs) },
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

  /** Stops a running QTE but remembers it; it restarts from its beginning when the game is back. */
  private suspendQte(): void {
    if (!this.qteRun) return;
    const spec = this.qteSpec;
    this.stopQte();
    this.qteSpec = spec;
  }

  private maybeRestartQte(): void {
    if (this.hidden || this.m.portrait) return;
    if (this.qteSpec && !this.qteRun && this.m.request?.kind === 'qte') this.startQte(this.qteSpec);
  }

  private onVisibility(): void {
    if (document.visibilityState === 'hidden') {
      this.hidden = true;
      this.flushProfile();
      if (this.session && this.m.request?.kind !== 'ending') void this.save(this.slot, this.session);
      // Coming back finds the game paused, not mid-timer.
      if (this.m.screen === 'play' && this.m.request && this.m.request.kind !== 'ending' && this.m.request.kind !== 'end' && !this.m.overlays.length) {
        this.openOverlay('pause');
      }
      this.suspendQte();
    } else {
      this.hidden = false;
      this.choiceLast = this.now();
      this.maybeRestartQte();
    }
  }

  private setPortrait(portrait: boolean): void {
    if (portrait === this.m.portrait) return;
    this.patch({ portrait });
    if (portrait) this.suspendQte();
    else {
      this.choiceLast = this.now();
      this.maybeRestartQte();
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
    this.cancelRemap();
    const overlays = this.m.overlays.slice(0, -1);
    this.patch({ overlays });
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
    if (k === 'timerPreset' || k === 'classroomMode' || k === 'timerMultiplier') this.refreshChoiceClock();
  }

  markSeen(lineId: string): void {
    if (this.seen.has(lineId)) return;
    this.seen.add(lineId);
    this.setProfile({ ...this.profile, seenDialogueIds: [...this.seen] });
  }

  /** One capture at a time: a second "Change" replaces the first. Closing Settings or B / Esc cancels. */
  remap(action: Action): void {
    const token = ++this.remapToken;
    this.patch({ remapping: action });
    this.d.input
      .captureNextButton()
      .then((b) => {
        if (token !== this.remapToken) return;
        const mapping = { ...this.d.input.getMapping(), [action]: b };
        this.d.input.setMapping(mapping);
        const saved = this.d.input.getMapping() as Record<string, number>;
        this.setProfile({ ...this.profile, controllerMapping: saved });
        this.patch({ mapping: saved, remapping: null });
      })
      .catch(() => {
        if (token === this.remapToken) this.patch({ remapping: null });
      });
  }

  private cancelRemap(): void {
    if (!this.m.remapping) return;
    this.remapToken++;
    this.d.input.cancelCapture();
    this.patch({ remapping: null });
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
