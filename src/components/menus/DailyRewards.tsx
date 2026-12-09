import { motion } from 'framer-motion';
import { DAILY_REWARDS } from '../../config/content';
import { audio } from '../../services/audio';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { GameButton } from '../ui/Button';
import { CoinIcon } from '../ui/CoinBadge';
import { Panel } from '../ui/Panel';

export function DailyRewards() {
  const setScreen = useGameStore((s) => s.setScreen);
  const toast = useGameStore((s) => s.toast);
  useProfileStore((s) => s.daily);
  const status = useProfileStore.getState().dailyStatus();
  const claim = useProfileStore((s) => s.claimDaily);

  const onClaim = () => {
    const r = DAILY_REWARDS[status.dayIndex];
    if (claim()) {
      audio.play('reward');
      const parts = [r.coins && `${r.coins} Münzen`, r.hoverboards && `${r.hoverboards}× Hoverboard`, r.megaStarts && `${r.megaStarts}× Mega-Start`].filter(Boolean);
      toast(`Erhalten: ${parts.join(', ')}`, '🎁');
    }
  };

  return (
    <Panel title="Tägliche Belohnung" icon="🎁" onClose={() => setScreen('menu')}>
      <p className="mb-3 text-sm opacity-75">
        Komm jeden Tag zurück! Deine Serie: <b>{status.streak} {status.streak === 1 ? 'Tag' : 'Tage'}</b>. Verpasst du einen Tag, beginnt der Kalender von vorn.
      </p>
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
        {DAILY_REWARDS.map((r, i) => {
          const claimedToday = !status.canClaim;
          const past = i < status.dayIndex || (claimedToday && i === status.dayIndex);
          const current = status.canClaim && i === status.dayIndex;
          return (
            <motion.div
              key={i}
              animate={current ? { y: [0, -4, 0] } : {}}
              transition={{ repeat: Infinity, duration: 1.2 }}
              className={`flex flex-col items-center gap-1 rounded-2xl border-4 p-2 text-center ${current ? 'border-[#ffb800] bg-[#fff7d6]' : past ? 'border-transparent bg-[#2ee6a6]/20' : 'border-transparent bg-white'} ${i === 6 ? 'col-span-2 sm:col-span-1' : ''}`}
            >
              <div className="text-xs font-bold opacity-70">Tag {i + 1}</div>
              <div className="text-2xl">{past ? '✅' : r.hoverboards || r.megaStarts ? '🎁' : '🪙'}</div>
              <div className="text-[11px] font-semibold leading-tight">
                {r.coins > 0 && <div className="flex items-center justify-center gap-0.5"><CoinIcon size={12} />{r.coins}</div>}
                {r.hoverboards > 0 && <div>🛹 ×{r.hoverboards}</div>}
                {r.megaStarts > 0 && <div>🚀 ×{r.megaStarts}</div>}
              </div>
            </motion.div>
          );
        })}
      </div>
      <div className="mt-5 flex justify-center">
        {status.canClaim ? (
          <GameButton size="lg" variant="green" silent onClick={onClaim}>Belohnung abholen</GameButton>
        ) : (
          <div className="rounded-2xl bg-[#2b1055]/10 px-4 py-3 text-center font-semibold">✓ Heute schon abgeholt – bis morgen!</div>
        )}
      </div>
    </Panel>
  );
}
