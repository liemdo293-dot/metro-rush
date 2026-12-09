import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef } from 'react';
import { FatalScreen } from './components/ErrorBoundary';
import { HUD } from './components/hud/HUD';
import { DailyRewards } from './components/menus/DailyRewards';
import { GameOver } from './components/menus/GameOver';
import { MainMenu } from './components/menus/MainMenu';
import { Missions } from './components/menus/Missions';
import { PauseMenu } from './components/menus/PauseMenu';
import { Settings } from './components/menus/Settings';
import { Shop } from './components/menus/Shop';
import { installPrompt } from './services/install';
import { attachEngine, detachEngine } from './services/gameController';
import { useGameStore } from './store/useGameStore';
import { useProfileStore } from './store/useProfileStore';

export default function App() {
  const ref = useRef<HTMLDivElement>(null);
  const screen = useGameStore((s) => s.screen);
  const toasts = useGameStore((s) => s.toasts);
  const engineError = useGameStore((s) => s.engineError);

  useEffect(() => {
    document.getElementById('boot-splash')?.remove();
    installPrompt.listen();
    if (!ref.current) return;
    try {
      attachEngine(ref.current);
    } catch (err) {
      console.error(err);
      useGameStore.getState().setEngineError(
        'Dein Browser konnte die 3D-Grafik (WebGL) nicht starten. Bitte aktiviere die Hardwarebeschleunigung oder nutze einen aktuellen Browser.',
      );
    }
    if (useProfileStore.getState().recovered) {
      useGameStore.getState().toast('Spielstand wurde aus einer Sicherung wiederhergestellt', '💾');
    }
    return () => detachEngine();
  }, []);

  if (engineError) return <FatalScreen message={engineError} />;

  const inMenus = screen === 'menu' || screen === 'shop' || screen === 'missions' || screen === 'daily' || screen === 'settings';

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#2b1055] text-white">
      <div ref={ref} className="absolute inset-0" />

      {(screen === 'playing' || screen === 'paused') && <HUD />}
      <AnimatePresence>{inMenus && <MainMenu key="menu" dimmed={screen !== 'menu'} />}</AnimatePresence>
      <AnimatePresence>
        {screen === 'shop' && <Shop key="shop" />}
        {screen === 'missions' && <Missions key="missions" />}
        {screen === 'daily' && <DailyRewards key="daily" />}
        {screen === 'settings' && <Settings key="settings" />}
        {screen === 'paused' && <PauseMenu key="pause" />}
        {screen === 'gameover' && <GameOver key="gameover" />}
      </AnimatePresence>

      <div className="pointer-events-none absolute inset-x-0 top-24 z-50 flex flex-col items-center gap-2 px-4">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: -16, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="flex items-center gap-2 rounded-full bg-white/95 px-4 py-2 text-base font-semibold text-[#2b1055] shadow-xl"
            >
              {t.icon && <span aria-hidden>{t.icon}</span>}
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
