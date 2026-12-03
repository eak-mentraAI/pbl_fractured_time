// Settings (TECH_SPEC §14). Every change applies immediately and is saved in the profile.
import { useRef, useState } from 'preact/hooks';
import type { Settings as S, SlotId } from '../../storage/types';
import { ALL_ACTIONS_FOR_REMAP } from './remap';
import { HelpButton, HelpText } from './common';
import { Modal } from './Overlays';
import type { UiActions, UiModel } from './model';
import { SETTINGS_LABELS as L, SETTING_HELP as HELP, SYSTEM } from './text';

/** Which "?" explanation is open (one at a time), shared by the rows of one screen. */
type Help = { open: string | null; toggle: (id: string) => void };

function Seg<T extends string | number | boolean>(props: {
  label: string;
  value: T;
  options: { v: T; label: string }[];
  onPick: (v: T) => void;
  testid: string;
  help: string;
  h: Help;
}) {
  const id = `help-${props.testid}`;
  const open = props.h.open === id;
  return (
    <>
      <div class={`setting-row${open ? ' help-open' : ''}`} role="group" aria-label={props.label}>
        <span class="setting-name">
          <span class="setting-label">{props.label}</span>
          <HelpButton label={props.label} open={open} onToggle={() => props.h.toggle(id)} controls={`${id}-text`} testid={id} />
        </span>
        <span class="segs">
        {props.options.map((o) => (
          <button
            key={String(o.v)}
            class={`seg${props.value === o.v ? ' on' : ''}`}
            aria-pressed={props.value === o.v}
            data-testid={`${props.testid}-${String(o.v)}`}
            onClick={() => props.onPick(o.v)}
          >
            {o.label}
          </button>
        ))}
        </span>
      </div>
      <HelpText id={`${id}-text`} text={props.help} open={open} />
    </>
  );
}

/** A section heading with its "?" and explanation. */
function HelpHeading(props: { title: string; id: string; text: string; h: Help }) {
  const open = props.h.open === props.id;
  return (
    <>
      <h3 class="help-heading">
        {props.title}
        <HelpButton label={props.title} open={open} onToggle={() => props.h.toggle(props.id)} controls={`${props.id}-text`} testid={props.id} />
      </h3>
      <HelpText id={`${props.id}-text`} text={props.text} open={open} />
    </>
  );
}

const ON_OFF = [
  { v: true, label: 'On' },
  { v: false, label: 'Off' },
];
const VOL = [0, 0.25, 0.5, 0.75, 1].map((v) => ({ v, label: v === 0 ? 'Off' : `${Math.round(v * 100)}%` }));
const SLOTS: SlotId[] = [1, 2, 3, 'san_jacinto', 'checkpoint'];

export function SettingsScreen({ m, a, z }: { m: UiModel; a: UiActions; z: number }) {
  const s = m.profile.settings;
  const set = <K extends keyof S>(k: K) => (v: S[K]) => a.setSetting(k, v);
  const [slot, setSlot] = useState<SlotId>(1);
  const file = useRef<HTMLInputElement>(null);
  const [helpOpen, setHelpOpen] = useState<string | null>(null);
  const h: Help = { open: helpOpen, toggle: (id) => setHelpOpen((cur) => (cur === id ? null : id)) };
  // B / Esc closes an open explanation first, then Settings.
  const back = () => (helpOpen ? setHelpOpen(null) : a.closeOverlay());
  return (
    <Modal m={m} z={z} title={L.heading} onClose={() => a.closeOverlay()} onBack={back} testid="settings" class="settings">
      <Seg label={L.timers} value={s.timerPreset} testid="set-timers" help={HELP.timers} h={h} onPick={set('timerPreset')} options={[{ v: 'normal', label: L.normal }, { v: 'relaxed', label: L.relaxed }]} />
      <Seg label={L.classroom} value={s.classroomMode} testid="set-classroom" help={HELP.classroom} h={h} onPick={set('classroomMode')} options={ON_OFF} />
      <Seg label={L.contentNotes} value={s.contentNotes} testid="set-notes" help={HELP.contentNotes} h={h} onPick={set('contentNotes')} options={ON_OFF} />
      <Seg
        label={L.timerLength}
        value={s.timerMultiplier}
        testid="set-timerlen" help={HELP.timerLength} h={h}
        onPick={set('timerMultiplier')}
        options={[
          { v: 1, label: '×1' },
          { v: 1.5, label: '×1.5' },
          { v: 2, label: '×2' },
        ]}
      />
      <Seg label={L.holdToConfirm} value={s.holdToConfirm} testid="set-hold" help={HELP.holdToConfirm} h={h} onPick={set('holdToConfirm')} options={ON_OFF} />
      <Seg label={L.autoSucceed} value={s.autoSucceedQte} testid="set-auto" help={HELP.autoSucceed} h={h} onPick={set('autoSucceedQte')} options={ON_OFF} />
      <Seg
        label={L.textSize}
        value={s.textSize}
        testid="set-text" help={HELP.textSize} h={h}
        onPick={set('textSize')}
        options={[
          { v: 1, label: L.textSizes[0]! },
          { v: 1.25, label: L.textSizes[1]! },
          { v: 1.5, label: L.textSizes[2]! },
        ]}
      />
      <Seg label={L.highContrast} value={s.highContrast} testid="set-contrast" help={HELP.highContrast} h={h} onPick={set('highContrast')} options={ON_OFF} />
      <Seg label={L.reducedMotion} value={s.reducedMotion} testid="set-motion" help={HELP.reducedMotion} h={h} onPick={set('reducedMotion')} options={ON_OFF} />
      {m.speechAvailable && <Seg label={L.readToMe} value={s.readToMe} testid="set-read" help={HELP.readToMe} h={h} onPick={set('readToMe')} options={ON_OFF} />}
      <Seg label={L.music} value={s.volumes.music} testid="set-music" help={HELP.music} h={h} onPick={(v) => a.setSetting('volumes', { ...s.volumes, music: v })} options={VOL} />
      <Seg label={L.sfx} value={s.volumes.sfx} testid="set-sfx" help={HELP.sfx} h={h} onPick={(v) => a.setSetting('volumes', { ...s.volumes, sfx: v })} options={VOL} />
      <Seg label={L.ambience} value={s.volumes.ambience} testid="set-amb" help={HELP.ambience} h={h} onPick={(v) => a.setSetting('volumes', { ...s.volumes, ambience: v })} options={VOL} />

      {/* Remapping needs a controller to press; without one the rows are hidden (04-F3). */}
      {m.gamepadConnected && <HelpHeading title={L.controls} id="help-set-controls" text={HELP.controls} h={h} />}
      <div class="remap" hidden={!m.gamepadConnected}>
        {ALL_ACTIONS_FOR_REMAP.map(({ action, label }) => (
          <div class="setting-row" key={action}>
            <span class="setting-label">{label}</span>
            <span class="segs">
              <span class="btn-index">Button {m.mapping[action] ?? '—'}</span>
              <button class="seg" data-testid={`remap-${action}`} onClick={() => a.remap(action)}>
                {m.remapping === action ? 'Press a button…' : 'Change'}
              </button>
            </span>
          </div>
        ))}
        <button class="menu-btn" onClick={() => a.resetMapping()}>
          Reset controls
        </button>
      </div>

      <HelpHeading title="Saves" id="help-set-saves" text={HELP.saves} h={h} />
      <div class="setting-row">
        <span class="segs wrap">
          {SLOTS.map((sl) => {
            const sum = m.slots.find((x) => x.slot === sl);
            return (
              <button key={String(sl)} class={`seg${slot === sl ? ' on' : ''}`} aria-pressed={slot === sl} onClick={() => setSlot(sl)}>
                {SYSTEM.slotNames[sl]}: {sum ? sum.label : SYSTEM.empty}
              </button>
            );
          })}
        </span>
      </div>
      <div class="row">
        <button class="menu-btn" data-testid="export-slot" disabled={!m.slots.some((x) => x.slot === slot)} onClick={() => a.exportSlot(slot)}>
          Export this journey
        </button>
        <button class="menu-btn" data-testid="import-slot" onClick={() => file.current?.click()}>
          Import a journey
        </button>
        <input
          ref={file}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = (e.currentTarget as HTMLInputElement).files?.[0];
            if (f) a.importSlot(slot, await f.text());
            (e.currentTarget as HTMLInputElement).value = '';
          }}
        />
      </div>
      {m.message && (
        <p class="message" role="status">
          {m.message}
        </p>
      )}
    </Modal>
  );
}
