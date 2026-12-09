import { AnimatePresence, motion } from 'framer-motion';
import { POWERUP_META } from '../../config/gameConfig';
import { GAME } from '../../config/gameConfig';
import { pauseGame, useHoverboard, useMegaStart } from '../../services/gameController';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { CoinIcon } from '../ui/CoinBadge';

function Ring({ value, color, children }: { value: number; color: string; children: React.ReactNode }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-14 w-14">
      <svg viewBox="0 0 56 56" className="absolute inset-0 -rotate-90">
        <circle cx="28" cy="28" r={r} fill="rgba(43,16,85,0.75)" stroke="rgba(255,255,255,0.25)" strokeWidth="5" />
        <circle cx="28" cy="28" r={r} fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-xl">{children}</div>
    </div>
  );
}

export function HUD() {
  const hud = useGameStore((s) => s.hud);
  const screen = useGameStore((s) => s.screen);
  const countdown = useGameStore((s) => s.countdown);
  const showFps = useProfileStore((s) => s.settings.showFps);
  const megaStarts = useProfileStore((s) => s.inventory.megaStarts);

  return (
    <div className="pointer-events-none absolute inset-0 z-20 safe-top safe-x safe-bottom flex flex-col justify-between">
      {/* oben */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 rounded-2xl bg-[#2b1055]/75 px-3 py-1.5 backdrop-blur">
            <span className="text-2xl font-bold tabular-nums sm:text-3xl" aria-label="Punkte">{hud.score.toLocaleString('de-DE')}</span>
            <motion.span key={hud.multiplier} initial={{ scale: 1.6 }} animate={{ scale: 1 }} className={`rounded-full px-2 text-sm font-bold ${hud.multiplier > 1 ? 'bg-[#8b5cf6]' : 'bg-white/20'}`}>
              x{hud.multiplier}
            </motion.span>
          </div>
          <div className="flex items-center gap-2 self-start rounded-full bg-[#2b1055]/75 py-1 pl-1 pr-3 backdrop-blur">
            <CoinIcon size={22} />
            <span className="font-bold tabular-nums">{hud.coins}</span>
          </div>
          <div className="self-start rounded-full bg-[#2b1055]/60 px-3 py-0.5 text-sm font-semibold tabular-nums">{hud.distance.toLocaleString('de-DE')} m</div>
          {showFps && <div className="self-start rounded bg-black/50 px-2 text-xs">{hud.fps} FPS</div>}
        </div>
        <button
          type="button"
          aria-label="Pause"
          onClick={pauseGame}
          className="btn-3d pointer-events-auto flex h-12 w-12 items-center justify-center bg-gradient-to-b from-white to-[#ece6ff] text-2xl text-[#2b1055]"
          style={{ ['--btn-shadow' as string]: '#b9a8e8' }}
        >
          ❚❚
        </button>
      </div>

      {/* Mitte: Countdown / Hinweise */}
      <div className="pointer-events-none flex flex-1 items-center justify-center">
        <AnimatePresence>
          {countdown > 0 && (
            <motion.div key={countdown} initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="text-8xl font-bold text-outline">
              {countdown}
            </motion.div>
          )}
          {hud.stumble && countdown === 0 && screen === 'playing' && (
            <motion.div key="stumble" initial={{ opacity: 0 }} animate={{ opacity: [0.6, 1, 0.6] }} exit={{ opacity: 0 }} transition={{ repeat: Infinity, duration: 0.6 }} className="rounded-full bg-[#e11d48]/85 px-4 py-1 text-lg font-bold">
              ⚠ Vorsicht – noch ein Stolpern!
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* unten */}
      <div className="flex items-end justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <AnimatePresence>
            {hud.powers.map((p) => (
              <motion.div key={p.type} initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} title={POWERUP_META[p.type].name}>
                <Ring value={p.remaining / p.total} color={POWERUP_META[p.type].color}>
                  <span aria-hidden>{POWERUP_META[p.type].icon}</span>
                </Ring>
              </motion.div>
            ))}
            {hud.hoverboardRemaining > 0 && (
              <motion.div key="board" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} title="Hoverboard">
                <Ring value={hud.hoverboardRemaining / GAME.hoverboard.duration} color="#7dd3fc">🛹</Ring>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="flex flex-col items-end gap-2">
          <AnimatePresence>
            {hud.megaStartOffer && megaStarts > 0 && (
              <motion.button
                type="button"
                initial={{ x: 80 }}
                animate={{ x: 0 }}
                exit={{ x: 120, opacity: 0 }}
                onClick={useMegaStart}
                className="btn-3d pointer-events-auto bg-gradient-to-b from-[#ffe45c] to-[#ffb800] px-4 py-2 text-[#5a2d00]"
                style={{ ['--btn-shadow' as string]: '#c27800' }}
              >
                🚀 Mega-Start ({megaStarts})
              </motion.button>
            )}
          </AnimatePresence>
          <button
            type="button"
            aria-label="Hoverboard aktivieren"
            disabled={hud.hoverboards <= 0 || hud.hoverboardRemaining > 0}
            onClick={useHoverboard}
            className="btn-3d pointer-events-auto relative flex h-14 w-14 items-center justify-center bg-gradient-to-b from-[#62d3ff] to-[#1a8fff] text-2xl"
            style={{ ['--btn-shadow' as string]: '#0d5fb3' }}
          >
            🛹
            <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center rounded-full border-2 border-white bg-[#ff2d78] px-1 text-xs font-bold">{hud.hoverboards}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
