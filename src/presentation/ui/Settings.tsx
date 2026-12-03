// Settings (TECH_SPEC §14). Every change applies immediately and is saved in the profile.
import { useRef, useState } from 'preact/hooks';
import type { Settings as S, SlotId } from '../../storage/types';
import { ALL_ACTIONS_FOR_REMAP } from './remap';
import { Modal } from './Overlays';
import type { UiActions, UiModel } from './model';
import { SETTINGS_LABELS as L, SYSTEM } from './text';

function Seg<T extends string | number | boolean>(props: {
  label: string;
  value: T;
  options: { v: T; label: string }[];
  onPick: (v: T) => void;
  testid: string;
}) {
  return (
    <div class="setting-row" role="group" aria-label={props.label}>
      <span class="setting-label">{props.label}</span>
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
  return (
    <Modal m={m} z={z} title={L.heading} onClose={() => a.closeOverlay()} testid="settings" class="settings">
      <Seg label={L.timers} value={s.timerPreset} testid="set-timers" onPick={set('timerPreset')} options={[{ v: 'normal', label: L.normal }, { v: 'relaxed', label: L.relaxed }]} />
      <Seg label={L.classroom} value={s.classroomMode} testid="set-classroom" onPick={set('classroomMode')} options={ON_OFF} />
      <Seg label={L.contentNotes} value={s.contentNotes} testid="set-notes" onPick={set('contentNotes')} options={ON_OFF} />
      <Seg
        label={L.timerLength}
        value={s.timerMultiplier}
        testid="set-timerlen"
        onPick={set('timerMultiplier')}
        options={[
          { v: 1, label: '×1' },
          { v: 1.5, label: '×1.5' },
          { v: 2, label: '×2' },
        ]}
      />
      <Seg label={L.holdToConfirm} value={s.holdToConfirm} testid="set-hold" onPick={set('holdToConfirm')} options={ON_OFF} />
      <Seg label={L.autoSucceed} value={s.autoSucceedQte} testid="set-auto" onPick={set('autoSucceedQte')} options={ON_OFF} />
      <Seg
        label={L.textSize}
        value={s.textSize}
        testid="set-text"
        onPick={set('textSize')}
        options={[
          { v: 1, label: L.textSizes[0]! },
          { v: 1.25, label: L.textSizes[1]! },
          { v: 1.5, label: L.textSizes[2]! },
        ]}
      />
      <Seg label={L.highContrast} value={s.highContrast} testid="set-contrast" onPick={set('highContrast')} options={ON_OFF} />
      <Seg label={L.reducedMotion} value={s.reducedMotion} testid="set-motion" onPick={set('reducedMotion')} options={ON_OFF} />
      {m.speechAvailable && <Seg label={L.readToMe} value={s.readToMe} testid="set-read" onPick={set('readToMe')} options={ON_OFF} />}
      <Seg label={L.music} value={s.volumes.music} testid="set-music" onPick={(v) => a.setSetting('volumes', { ...s.volumes, music: v })} options={VOL} />
      <Seg label={L.sfx} value={s.volumes.sfx} testid="set-sfx" onPick={(v) => a.setSetting('volumes', { ...s.volumes, sfx: v })} options={VOL} />
      <Seg label={L.ambience} value={s.volumes.ambience} testid="set-amb" onPick={(v) => a.setSetting('volumes', { ...s.volumes, ambience: v })} options={VOL} />

      {/* Remapping needs a controller to press; without one the rows are hidden (04-F3). */}
      {m.gamepadConnected && <h3>{L.controls}</h3>}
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

      <h3>Saves</h3>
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
