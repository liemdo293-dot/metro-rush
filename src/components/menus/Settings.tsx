import { useState } from 'react';
import type { QualitySetting } from '../../services/storage';
import { installPrompt, isIos, useInstallStore } from '../../services/install';
import { getEngine } from '../../services/gameController';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { GameButton } from '../ui/Button';
import { Panel } from '../ui/Panel';

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 py-2">
      <span className="font-semibold">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className={`relative h-8 w-14 rounded-full transition-colors ${value ? 'bg-[#13c27a]' : 'bg-[#2b1055]/20'}`}
      >
        <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all ${value ? 'left-7' : 'left-1'}`} />
      </button>
    </label>
  );
}

export function SoundControls() {
  const settings = useProfileStore((s) => s.settings);
  const update = useProfileStore((s) => s.updateSettings);
  return (
    <div className="flex flex-col">
      <Toggle label="🎵 Musik" value={settings.musicOn} onChange={(v) => update({ musicOn: v })} />
      <input type="range" min={0} max={1} step={0.05} value={settings.musicVolume} aria-label="Musiklautstärke" disabled={!settings.musicOn}
        onChange={(e) => update({ musicVolume: Number(e.target.value) })} className="mb-2 w-full" />
      <Toggle label="🔊 Soundeffekte" value={settings.sfxOn} onChange={(v) => update({ sfxOn: v })} />
      <input type="range" min={0} max={1} step={0.05} value={settings.sfxVolume} aria-label="Effektlautstärke" disabled={!settings.sfxOn}
        onChange={(e) => update({ sfxVolume: Number(e.target.value) })} className="w-full" />
    </div>
  );
}

const QUALITIES: { id: QualitySetting; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Niedrig' },
  { id: 'medium', label: 'Mittel' },
  { id: 'high', label: 'Hoch' },
];

export function Settings() {
  const setScreen = useGameStore((s) => s.setScreen);
  const toast = useGameStore((s) => s.toast);
  const settings = useProfileStore((s) => s.settings);
  const stats = useProfileStore((s) => s.stats);
  const highscore = useProfileStore((s) => s.highscore);
  const update = useProfileStore((s) => s.updateSettings);
  const reset = useProfileStore((s) => s.resetProgress);
  const install = useInstallStore();
  const [confirm, setConfirm] = useState(false);
  const fmt = (n: number) => n.toLocaleString('de-DE');
  const current = getEngine()?.quality;

  return (
    <Panel title="Einstellungen" icon="⚙️" onClose={() => setScreen('menu')}>
      <section className="mb-4 rounded-3xl bg-white p-4 shadow-md">
        <h3 className="mb-1 text-lg font-bold">Sound</h3>
        <SoundControls />
      </section>

      <section className="mb-4 rounded-3xl bg-white p-4 shadow-md">
        <h3 className="mb-2 text-lg font-bold">Grafik & Steuerung</h3>
        <div className="mb-1 grid grid-cols-4 gap-1.5">
          {QUALITIES.map((q) => (
            <button key={q.id} type="button" onClick={() => update({ quality: q.id })}
              className={`rounded-xl py-2 text-sm font-semibold ${settings.quality === q.id ? 'bg-[#2b1055] text-white' : 'bg-[#2b1055]/10'}`}>
              {q.label}
            </button>
          ))}
        </div>
        <p className="mb-2 text-xs opacity-60">„Auto“ senkt die Qualität automatisch, wenn dein Gerät ins Stocken gerät.{current && ` Aktuell: ${current === 'high' ? 'Hoch' : current === 'medium' ? 'Mittel' : 'Niedrig'}.`}</p>
        <Toggle label="FPS anzeigen" value={settings.showFps} onChange={(v) => update({ showFps: v })} />
        <Toggle label="Vibration" value={settings.haptics} onChange={(v) => update({ haptics: v })} />
      </section>

      <section className="mb-4 rounded-3xl bg-white p-4 shadow-md">
        <h3 className="mb-2 text-lg font-bold">Statistik</h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
          {[
            ['Highscore', fmt(highscore)],
            ['Läufe', fmt(stats.runs)],
            ['Weitester Lauf', `${fmt(stats.bestDistance)} m`],
            ['Gesamtstrecke', `${fmt(stats.totalDistance)} m`],
            ['Münzen gesammelt', fmt(stats.totalCoins)],
            ['Meiste Münzen/Lauf', fmt(stats.bestCoinsRun)],
            ['Sprünge', fmt(stats.totalJumps)],
            ['Rollen', fmt(stats.totalRolls)],
            ['Ausgewichen', fmt(stats.totalDodges)],
            ['Power-ups', fmt(stats.totalPowerups)],
            ['Spielzeit', `${Math.floor(stats.playTimeSec / 60)} min`],
          ].map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="opacity-70">{k}</dt>
              <dd className="text-right font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="mb-4 rounded-3xl bg-white p-4 shadow-md">
        <h3 className="mb-2 text-lg font-bold">App</h3>
        {install.installed ? (
          <p className="text-sm">✓ METRO RUSH ist als App installiert und läuft auch offline.</p>
        ) : install.available ? (
          <GameButton variant="green" onClick={() => void installPrompt.prompt()}>⬇️ Als App installieren</GameButton>
        ) : (
          <p className="text-sm opacity-75">
            {isIos()
              ? 'Installieren auf dem iPhone/iPad: Teilen-Symbol antippen → „Zum Home-Bildschirm“.'
              : 'Installieren: Im Browser-Menü „App installieren“ bzw. „Zum Startbildschirm hinzufügen“ wählen. Nach dem ersten Laden läuft das Spiel auch offline.'}
          </p>
        )}
      </section>

      <section className="mb-2 rounded-3xl bg-white p-4 shadow-md">
        <h3 className="mb-2 text-lg font-bold">Spielstand</h3>
        {!confirm ? (
          <GameButton variant="red" size="sm" onClick={() => setConfirm(true)}>Fortschritt zurücksetzen</GameButton>
        ) : (
          <div className="flex flex-col gap-2">
            <p className="text-sm font-semibold text-[#be123c]">Wirklich alles löschen? Münzen, Charaktere, Highscore und Missionen gehen verloren.</p>
            <div className="flex gap-2">
              <GameButton variant="red" size="sm" onClick={() => { reset(); setConfirm(false); toast('Spielstand zurückgesetzt', '🧹'); }}>Ja, löschen</GameButton>
              <GameButton variant="white" size="sm" onClick={() => setConfirm(false)}>Abbrechen</GameButton>
            </div>
          </div>
        )}
      </section>
      <p className="mb-2 text-center text-xs opacity-50">METRO RUSH v1.0 · Spielstand-Format v2</p>
    </Panel>
  );
}
