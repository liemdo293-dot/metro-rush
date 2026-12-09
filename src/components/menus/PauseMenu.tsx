import { motion } from 'framer-motion';
import { backToMenu, resumeGame, startRun } from '../../services/gameController';
import { GameButton } from '../ui/Button';
import { SoundControls } from './Settings';

export function PauseMenu() {
  return (
    <motion.div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1a0838]/60 backdrop-blur-sm safe-x"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="glass w-full max-w-sm rounded-[2rem] border-4 border-white p-5 text-[#2b1055] shadow-2xl"
        initial={{ scale: 0.85 }} animate={{ scale: 1 }} exit={{ scale: 0.85 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
        <h2 className="mb-4 text-center text-4xl font-bold">Pause</h2>
        <div className="flex flex-col gap-3">
          <GameButton variant="green" size="lg" onClick={resumeGame}>▶ Weiter</GameButton>
          <GameButton variant="yellow" onClick={startRun}>↻ Neustart</GameButton>
          <GameButton variant="white" onClick={backToMenu}>⌂ Hauptmenü</GameButton>
        </div>
        <div className="mt-4 rounded-2xl bg-white p-3"><SoundControls /></div>
      </motion.div>
    </motion.div>
  );
}
