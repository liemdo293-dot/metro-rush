import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { audio } from '../../services/audio';

type Variant = 'yellow' | 'green' | 'blue' | 'pink' | 'purple' | 'white' | 'red';

const VARIANTS: Record<Variant, { cls: string; shadow: string }> = {
  yellow: { cls: 'bg-gradient-to-b from-[#ffe45c] to-[#ffb800] text-[#5a2d00]', shadow: '#c27800' },
  green: { cls: 'bg-gradient-to-b from-[#5cf0a8] to-[#13c27a] text-white', shadow: '#0b8a55' },
  blue: { cls: 'bg-gradient-to-b from-[#62d3ff] to-[#1a8fff] text-white', shadow: '#0d5fb3' },
  pink: { cls: 'bg-gradient-to-b from-[#ff6fa5] to-[#ff2d78] text-white', shadow: '#b3124f' },
  purple: { cls: 'bg-gradient-to-b from-[#a78bfa] to-[#7c3aed] text-white', shadow: '#4c1d95' },
  white: { cls: 'bg-gradient-to-b from-white to-[#ece6ff] text-[#2b1055]', shadow: '#b9a8e8' },
  red: { cls: 'bg-gradient-to-b from-[#ff7a7a] to-[#e11d48] text-white', shadow: '#9f1239' },
};

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: ReactNode;
  silent?: boolean;
}

const SIZES = {
  sm: 'px-3 py-1.5 text-sm min-h-9',
  md: 'px-4 py-2.5 text-base min-h-11',
  lg: 'px-6 py-3 text-xl min-h-14',
  xl: 'px-10 py-4 text-3xl min-h-18',
};

export function GameButton({ variant = 'yellow', size = 'md', className = '', children, onClick, silent, style, ...rest }: Props) {
  const v = VARIANTS[variant];
  return (
    <button
      type="button"
      {...rest}
      onClick={(e) => {
        audio.init();
        if (!silent) audio.play('click');
        onClick?.(e);
      }}
      className={`btn-3d ${v.cls} ${SIZES[size]} cursor-pointer select-none ${className}`}
      style={{ ['--btn-shadow' as string]: v.shadow, ...style }}
    >
      {children}
    </button>
  );
}

export function IconButton({ label, children, onClick, variant = 'white', className = '', badge }: { label: string; children: ReactNode; onClick: () => void; variant?: Variant; className?: string; badge?: boolean }) {
  return (
    <GameButton variant={variant} onClick={onClick} aria-label={label} title={label} className={`!rounded-2xl !p-0 w-12 h-12 flex items-center justify-center text-2xl ${className}`}>
      {children}
      {badge && <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#ff2d78] border-2 border-white animate-pulse" />}
    </GameButton>
  );
}
