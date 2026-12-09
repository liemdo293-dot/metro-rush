import { motion } from 'framer-motion';
import { useEffect, useState } from 'react';
import { MISSION_TEMPLATES } from '../../config/missions';
import { backToMenu, startRun } from '../../services/gameController';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { GameButton } from '../ui/Button';
import { CoinIcon } from '../ui/CoinBadge';
import { ProgressBar } from '../ui/Panel';

function useCountUp(target: number, ms = 900) {
  const [v, setV] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return v;
}

export function GameOver() {
  const report = useGameStore((s) => s.report);
  const highscore = useProfileStore((s) => s.highscore);
  const missions = useProfileStore((s) => s.missions);
  const score = useCountUp(report?.stats.score ?? 0);
  if (!report) return null;
  const s = report.stats;

  return (
    <motion.div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1a0838]/65 backdrop-blur-sm safe-x safe-top safe-bottom"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="glass scroll-area max-h-full w-full max-w-md rounded-[2rem] border-4 border-white p-5 text-[#2b1055] shadow-2xl"
        initial={{ y: 60, scale: 0.8, rotate: -3 }} animate={{ y: 0, scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
        <motion.h2 className="text-center text-4xl font-bold text-[#ff2d78]" initial={{ scale: 2, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 0.1 }}>
          Game Over
        </motion.h2>

        {report.newHighscore && (
          <motion.div className="mx-auto mt-2 w-fit rounded-full bg-gradient-to-r from-[#ffd23d] to-[#ff7a18] px-4 py-1 font-bold text-white shadow-lg"
            initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1], rotate: [0, -6, 6, 0] }} transition={{ delay: 0.5, duration: 0.6 }}>
            🏆 Neuer Rekord!
          </motion.div>
        )}

        <div className="mt-3 text-center">
          <div className="text-sm font-semibold opacity-60">Punkte</div>
          <div className="text-6xl font-bold tabular-nums">{score.toLocaleString('de-DE')}</div>
          <div className="text-sm opacity-70">Bestwert: {highscore.toLocaleString('de-DE')}</div>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl bg-white p-2 shadow"><div className="flex items-center justify-center gap-1 text-xl font-bold"><CoinIcon size={18} />{s.coins}</div><div className="text-xs opacity-60">Münzen</div></div>
          <div className="rounded-2xl bg-white p-2 shadow"><div className="text-xl font-bold tabular-nums">{s.distance.toLocaleString('de-DE')} m</div><div className="text-xs opacity-60">Distanz</div></div>
          <div className="rounded-2xl bg-white p-2 shadow"><div className="text-xl font-bold">{s.dodges}</div><div className="text-xs opacity-60">Ausgewichen</div></div>
        </div>

        {report.missionsCompleted.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[#2ee6a6]/20 p-3 text-sm">
            <div className="font-bold text-[#0b8a55]">🎯 Mission geschafft!</div>
            {report.missionsCompleted.map((m) => <div key={m}>✓ {m}</div>)}
            <div className="text-xs opacity-70">Belohnung im Missionsmenü abholen.</div>
          </div>
        )}
        {report.challengeCompleted && (
          <div className="mt-2 rounded-2xl bg-[#ffd23d]/30 p-3 text-sm font-bold">☀️ Tages-Challenge geschafft! Jetzt abholen.</div>
        )}

        <div className="mt-3 flex flex-col gap-2">
          {missions.active.map((m, i) => {
            const t = MISSION_TEMPLATES.find((x) => x.id === m.templateId);
            if (!t) return null;
            return (
              <div key={i} className="text-xs">
                <div className="mb-0.5 flex justify-between gap-2"><span className="font-semibold">{t.text(m.target)}</span><span className="tabular-nums opacity-70">{Math.floor(m.progress)}/{m.target}</span></div>
                <ProgressBar value={m.progress} max={m.target} color={m.progress >= m.target ? '#13c27a' : '#ff2d78'} />
              </div>
            );
          })}
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <GameButton variant="green" size="lg" onClick={startRun} silent>↻ Nochmal!</GameButton>
          <GameButton variant="white" onClick={backToMenu}>⌂ Hauptmenü</GameButton>
        </div>
      </motion.div>
    </motion.div>
  );
}
