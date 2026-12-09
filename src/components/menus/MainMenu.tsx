import { motion } from 'framer-motion';
import { CHARACTERS } from '../../config/content';
import { setMenuView, startRun } from '../../services/gameController';
import { useInstallStore, installPrompt } from '../../services/install';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { GameButton, IconButton } from '../ui/Button';
import { CoinBadge } from '../ui/CoinBadge';

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className="select-none text-center leading-none">
      <div className={`${small ? 'text-4xl' : 'text-6xl sm:text-7xl'} font-bold tracking-wide text-outline`}>
        <span className="text-[#ffd23d]">METRO</span>
      </div>
      <div className={`${small ? 'text-3xl -mt-1' : 'text-5xl sm:text-6xl -mt-2'} font-bold tracking-[0.2em] text-outline`}>
        <span className="bg-gradient-to-b from-white to-[#ffd0e2] bg-clip-text text-transparent [text-shadow:none] drop-shadow-[0_4px_0_#2b1055]">RUSH</span>
      </div>
    </div>
  );
}

export function MainMenu({ dimmed }: { dimmed: boolean }) {
  const setScreen = useGameStore((s) => s.setScreen);
  const coins = useProfileStore((s) => s.coins);
  const highscore = useProfileStore((s) => s.highscore);
  const selected = useProfileStore((s) => s.selectedCharacter);
  const multiplier = useProfileStore((s) => s.missions.multiplier);
  const missions = useProfileStore((s) => s.missions.active);
  const dailyStatus = useProfileStore((s) => s.dailyStatus);
  const daily = useProfileStore((s) => s.daily);
  const challenge = useProfileStore((s) => s.todaysChallenge)();
  const installAvailable = useInstallStore((s) => s.available);
  const char = CHARACTERS.find((c) => c.id === selected) ?? CHARACTERS[0];

  const missionReady = missions.some((m) => !m.claimed && m.progress >= m.target);
  const challengeReady = !daily.challengeClaimed && daily.challengeProgress >= challenge.target && daily.challengeDate !== null;
  const dailyReady = dailyStatus().canClaim;

  const open = (s: 'shop' | 'missions' | 'daily' | 'settings') => {
    setMenuView(s === 'shop' ? 'shop' : 'home');
    setScreen(s);
  };

  return (
    <motion.div
      className="absolute inset-0 z-10 flex flex-col justify-between safe-top safe-bottom safe-x"
      initial={{ opacity: 0 }}
      animate={{ opacity: dimmed ? 0.35 : 1 }}
      exit={{ opacity: 0 }}
      style={{ pointerEvents: dimmed ? 'none' : 'auto' }}
    >
      {/* obere Leiste */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-2">
          <CoinBadge value={coins} />
          <div className="flex items-center gap-2 rounded-full bg-[#2b1055]/75 px-3 py-1 text-sm font-semibold backdrop-blur">
            🏆 <span className="tabular-nums">{highscore.toLocaleString('de-DE')}</span>
            <span className="ml-1 rounded-full bg-[#ff2d78] px-2 text-xs">x{multiplier}</span>
          </div>
        </div>
        <div className="flex gap-2">
          {installAvailable && (
            <IconButton label="App installieren" variant="green" onClick={() => void installPrompt.prompt()}>⬇️</IconButton>
          )}
          <IconButton label="Einstellungen" onClick={() => open('settings')}>⚙️</IconButton>
        </div>
      </div>

      <motion.div className="pointer-events-none -mt-2" initial={{ y: -30, scale: 0.9 }} animate={{ y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 14 }}>
        <Logo />
      </motion.div>

      <div className="flex-1" />

      {/* untere Leiste */}
      <div className="flex flex-col items-center gap-3">
        <div className="rounded-full bg-white/90 px-4 py-1 text-sm font-semibold text-[#2b1055] shadow-lg">
          {char.name} · <span className="opacity-70">{char.tagline}</span>
        </div>
        <motion.div animate={{ scale: [1, 1.04, 1] }} transition={{ repeat: Infinity, duration: 1.6, ease: 'easeInOut' }}>
          <GameButton variant="green" size="xl" className="w-64 sm:w-72" onClick={startRun} silent>
            ▶ SPIELEN
          </GameButton>
        </motion.div>
        <div className="grid w-full max-w-md grid-cols-3 gap-2 sm:gap-3">
          <MenuTile icon="🛒" label="Shop" variant="yellow" onClick={() => open('shop')} />
          <MenuTile icon="🎯" label="Missionen" variant="pink" badge={missionReady || challengeReady} onClick={() => open('missions')} />
          <MenuTile icon="🎁" label="Täglich" variant="blue" badge={dailyReady} onClick={() => open('daily')} />
        </div>
        <p className="hidden text-center text-xs text-white/85 sm:block [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]">
          ←/→ oder A/D: Spur · ↑/W/Leertaste: Springen · ↓/S: Rollen · E: Hoverboard · Esc: Pause
        </p>
        <p className="text-center text-xs text-white/85 sm:hidden [text-shadow:0_1px_2px_rgba(0,0,0,0.6)]">
          Wischen zum Steuern · Doppeltipp: Hoverboard
        </p>
      </div>
    </motion.div>
  );
}

function MenuTile({ icon, label, variant, onClick, badge }: { icon: string; label: string; variant: 'yellow' | 'pink' | 'blue'; onClick: () => void; badge?: boolean }) {
  return (
    <GameButton variant={variant} onClick={onClick} className="flex flex-col items-center !py-2 !text-sm sm:!text-base">
      <span className="text-2xl sm:text-3xl" aria-hidden>{icon}</span>
      {label}
      {badge && <span className="absolute -top-1.5 -right-1.5 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-[#ff2d78] text-xs text-white animate-bounce">!</span>}
    </GameButton>
  );
}
