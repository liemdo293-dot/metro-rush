export function CoinIcon({ size = 22 }: { size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex items-center justify-center rounded-full shrink-0"
      style={{
        width: size,
        height: size,
        background: 'radial-gradient(circle at 35% 30%, #fff6b0, #ffc93c 45%, #f59e0b 80%)',
        boxShadow: 'inset 0 -2px 0 rgba(180,83,9,0.6), 0 1px 0 rgba(0,0,0,0.2)',
      }}
    >
      <span className="block rounded-full border-2 border-[#fff1a8]/80" style={{ width: size * 0.55, height: size * 0.55 }} />
    </span>
  );
}

export function CoinBadge({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`flex items-center gap-2 rounded-full bg-[#2b1055]/80 pl-1.5 pr-4 py-1 text-white font-bold shadow-lg backdrop-blur ${className}`}>
      <CoinIcon size={26} />
      <span className="tabular-nums text-lg">{value.toLocaleString('de-DE')}</span>
    </div>
  );
}
