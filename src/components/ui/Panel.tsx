import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { IconButton } from './Button';

export function Panel({ title, icon, onClose, children, footer, wide, right }: { title: string; icon?: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean; right?: boolean }) {
  return (
    <motion.div
      className={`absolute inset-0 z-30 flex items-end sm:items-center justify-center ${right ? 'lg:justify-end lg:pr-8 bg-[#1a0838]/30 lg:bg-transparent' : 'bg-[#1a0838]/55 backdrop-blur-[2px]'} safe-x`}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        role="dialog"
        aria-label={title}
        className={`glass w-full ${wide ? (right ? 'sm:max-w-3xl lg:max-w-[52%]' : 'sm:max-w-3xl') : 'sm:max-w-lg'} max-h-[88%] sm:max-h-[92%] flex flex-col rounded-t-[2rem] sm:rounded-[2rem] shadow-2xl border-4 border-white text-[#2b1055] safe-bottom`}
        initial={{ y: 80, scale: 0.96 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 80, scale: 0.96 }}
        transition={{ type: 'spring', stiffness: 380, damping: 32 }}
      >
        <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
          <h2 className="text-2xl sm:text-3xl font-bold flex items-center gap-2">
            {icon && <span aria-hidden>{icon}</span>}
            {title}
          </h2>
          <IconButton label="Schließen" onClick={onClose}>✕</IconButton>
        </div>
        <div className="scroll-area px-4 sm:px-5 pb-3 flex-1 min-h-0">{children}</div>
        {footer && <div className="px-5 pt-2">{footer}</div>}
      </motion.div>
    </motion.div>
  );
}

export function ProgressBar({ value, max, color = '#ff2d78' }: { value: number; max: number; color?: string }) {
  const pct = Math.max(0, Math.min(100, (value / Math.max(1, max)) * 100));
  return (
    <div className="h-3 w-full rounded-full bg-[#2b1055]/10 overflow-hidden">
      <motion.div className="h-full rounded-full" style={{ background: color }} initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.6, ease: 'easeOut' }} />
    </div>
  );
}
