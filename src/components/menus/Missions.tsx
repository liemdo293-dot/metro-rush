import { DAILY_CHALLENGES, MISSION_TEMPLATES } from '../../config/missions';
import { audio } from '../../services/audio';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { GameButton } from '../ui/Button';
import { CoinIcon } from '../ui/CoinBadge';
import { Panel, ProgressBar } from '../ui/Panel';

export function Missions() {
  const setScreen = useGameStore((s) => s.setScreen);
  const toast = useGameStore((s) => s.toast);
  const missions = useProfileStore((s) => s.missions);
  const daily = useProfileStore((s) => s.daily);
  const claimMission = useProfileStore((s) => s.claimMission);
  const claimChallenge = useProfileStore((s) => s.claimChallenge);
  const challenge = useProfileStore((s) => s.todaysChallenge)();
  const today = new Date();
  const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const chProgress = daily.challengeDate === todayKey ? daily.challengeProgress : 0;
  const chClaimed = daily.challengeDate === todayKey && daily.challengeClaimed;

  const onClaim = (i: number) => {
    const before = useProfileStore.getState().missions.set;
    const reward = claimMission(i);
    if (reward > 0) {
      audio.play('reward');
      toast(`+${reward} Münzen`, '🪙');
      if (useProfileStore.getState().missions.set > before) toast(`Set geschafft! Multiplikator jetzt x${useProfileStore.getState().missions.multiplier}`, '🔥');
    }
  };

  return (
    <Panel title="Missionen" icon="🎯" onClose={() => setScreen('menu')}>
      <div className="mb-4 flex items-center justify-between rounded-3xl bg-gradient-to-r from-[#ff2d78] to-[#7c3aed] p-4 text-white shadow-lg">
        <div>
          <div className="text-sm opacity-90">Missions-Set {missions.set}</div>
          <div className="text-lg font-bold leading-tight">Schließe alle 3 ab → Multiplikator +1</div>
        </div>
        <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-2xl bg-white/20 text-2xl font-bold">
          x{missions.multiplier}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        {missions.active.map((m, i) => {
          const t = MISSION_TEMPLATES.find((x) => x.id === m.templateId);
          if (!t) return null;
          const done = m.progress >= m.target;
          return (
            <div key={`${m.templateId}-${i}`} className={`rounded-3xl bg-white p-4 shadow-md ${m.claimed ? 'opacity-60' : ''}`}>
              <div className="mb-2 flex items-start justify-between gap-3">
                <div>
                  <div className="font-bold leading-tight">{t.text(m.target)}</div>
                  <div className="text-xs opacity-60">{t.scope === 'run' ? 'In einem einzigen Lauf' : 'Über alle Läufe'}</div>
                </div>
                <div className="flex shrink-0 items-center gap-1 font-bold"><CoinIcon size={18} />{m.reward}</div>
              </div>
              <ProgressBar value={m.progress} max={m.target} color={done ? '#13c27a' : '#ff2d78'} />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm tabular-nums opacity-70">{Math.floor(m.progress).toLocaleString('de-DE')} / {m.target.toLocaleString('de-DE')}</span>
                {m.claimed ? (
                  <span className="text-sm font-bold text-[#0b8a55]">✓ Abgeholt</span>
                ) : (
                  <GameButton size="sm" variant={done ? 'green' : 'white'} disabled={!done} silent onClick={() => onClaim(i)}>
                    {done ? 'Abholen' : 'Läuft'}
                  </GameButton>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <h3 className="mb-2 mt-5 text-xl font-bold">☀️ Tages-Challenge</h3>
      <div className="rounded-3xl bg-gradient-to-br from-[#fff7d6] to-[#ffe0ef] p-4 shadow-md">
        <div className="mb-2 flex items-start justify-between gap-3">
          <div className="font-bold leading-tight">{challenge.text}</div>
          <div className="flex shrink-0 items-center gap-1 font-bold"><CoinIcon size={18} />{challenge.reward}</div>
        </div>
        <ProgressBar value={chProgress} max={challenge.target} color="#ffb800" />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-sm tabular-nums opacity-70">Bester Lauf heute: {Math.floor(chProgress).toLocaleString('de-DE')} / {challenge.target.toLocaleString('de-DE')}</span>
          {chClaimed ? (
            <span className="text-sm font-bold text-[#0b8a55]">✓ Abgeholt</span>
          ) : (
            <GameButton size="sm" variant={chProgress >= challenge.target ? 'green' : 'white'} disabled={chProgress < challenge.target} silent
              onClick={() => { if (claimChallenge()) { audio.play('reward'); toast(`+${challenge.reward} Münzen`, '☀️'); } }}>
              Abholen
            </GameButton>
          )}
        </div>
        <p className="mt-2 text-xs opacity-60">Jeden Tag um Mitternacht (Ortszeit) wartet eine neue Challenge – {DAILY_CHALLENGES.length} verschiedene im Wechsel.</p>
      </div>
    </Panel>
  );
}
