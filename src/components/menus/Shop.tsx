import { motion } from 'framer-motion';
import { useState } from 'react';
import { BOARDS, CHARACTERS, CONSUMABLES, TRAILS, UPGRADEABLE, UPGRADE_COSTS, UPGRADE_MAX_LEVEL, type CharacterDef } from '../../config/content';
import { POWERUP_META, powerUpDuration } from '../../config/gameConfig';
import { audio } from '../../services/audio';
import { previewCharacter, setMenuView } from '../../services/gameController';
import { useGameStore } from '../../store/useGameStore';
import { useProfileStore } from '../../store/useProfileStore';
import { GameButton } from '../ui/Button';
import { CoinBadge, CoinIcon } from '../ui/CoinBadge';
import { Panel } from '../ui/Panel';

type Tab = 'characters' | 'boards' | 'items' | 'upgrades' | 'cosmetics';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'characters', label: 'Charaktere', icon: '🧑' },
  { id: 'boards', label: 'Boards', icon: '🛹' },
  { id: 'items', label: 'Power-ups', icon: '🚀' },
  { id: 'upgrades', label: 'Upgrades', icon: '⬆️' },
  { id: 'cosmetics', label: 'Kosmetik', icon: '✨' },
];

function Price({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-1 font-bold tabular-nums">
      <CoinIcon size={18} />
      {value.toLocaleString('de-DE')}
    </span>
  );
}

function Avatar({ c }: { c: CharacterDef }) {
  return (
    <div className="relative mx-auto h-20 w-16" aria-hidden>
      <div className="absolute bottom-0 left-1/2 h-10 w-12 -translate-x-1/2 rounded-t-2xl" style={{ background: c.top }} />
      <div className="absolute bottom-3 left-1/2 h-2 w-12 -translate-x-1/2" style={{ background: c.topAccent }} />
      <div className="absolute left-1/2 top-1 h-11 w-11 -translate-x-1/2 rounded-full border-2 border-white/60" style={{ background: c.accessory === 'robot' ? c.skin : c.skin, borderRadius: c.accessory === 'robot' ? '0.6rem' : '9999px' }} />
      <div className="absolute left-1/2 top-0 h-5 w-12 -translate-x-1/2 rounded-t-full" style={{ background: c.accessory === 'helmet' || c.accessory === 'dino' || c.accessory === 'cap' || c.accessory === 'beanie' ? c.accessoryColor : c.hair }} />
      <div className="absolute left-[22px] top-6 h-2 w-2 rounded-full bg-[#111827]" />
      <div className="absolute right-[22px] top-6 h-2 w-2 rounded-full bg-[#111827]" />
      {c.accessory === 'robot' && <div className="absolute left-1/2 top-5 h-2 w-9 -translate-x-1/2 rounded" style={{ background: c.accessoryColor }} />}
    </div>
  );
}

function Card({ selected, onClick, children, flash }: { selected?: boolean; onClick?: () => void; children: React.ReactNode; flash?: boolean }) {
  return (
    <motion.div
      layout
      onClick={onClick}
      animate={flash ? { scale: [1, 1.08, 1], rotate: [0, -2, 2, 0] } : { scale: 1 }}
      transition={{ duration: 0.45 }}
      className={`relative flex cursor-pointer flex-col gap-2 rounded-3xl border-4 bg-white p-3 shadow-md transition-colors ${selected ? 'border-[#2ee6a6]' : 'border-transparent hover:border-[#c4b5fd]'}`}
    >
      {children}
    </motion.div>
  );
}

export function Shop() {
  const [tab, setTab] = useState<Tab>('characters');
  const [flash, setFlash] = useState<string | null>(null);
  const setScreen = useGameStore((s) => s.setScreen);
  const toast = useGameStore((s) => s.toast);
  const p = useProfileStore();

  const close = () => {
    setMenuView('home');
    previewCharacter(useProfileStore.getState().selectedCharacter);
    setScreen('menu');
  };

  const buy = (key: string, ok: boolean, name: string) => {
    if (ok) {
      audio.play('purchase');
      setFlash(key);
      setTimeout(() => setFlash(null), 600);
      toast(`${name} gekauft!`, '🎉');
    } else {
      audio.play('error');
      toast('Nicht genug Münzen', '🪙');
    }
  };

  return (
    <Panel title="Shop" icon="🛒" onClose={close} wide right footer={null}>
      <div className="sticky top-0 z-10 -mx-1 mb-3 flex items-center justify-between gap-2 bg-gradient-to-b from-white via-white to-white/0 px-1 pb-2">
        <div className="scroll-area flex gap-1.5 overflow-x-auto" style={{ touchAction: 'pan-x' }}>
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                audio.play('click');
                setTab(t.id);
              }}
              className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold transition-colors ${tab === t.id ? 'bg-[#2b1055] text-white' : 'bg-[#2b1055]/10 text-[#2b1055] hover:bg-[#2b1055]/20'}`}
            >
              <span aria-hidden>{t.icon}</span> {t.label}
            </button>
          ))}
        </div>
        <CoinBadge value={p.coins} className="hidden shrink-0 sm:flex" />
      </div>
      <CoinBadge value={p.coins} className="mb-3 self-start sm:hidden inline-flex" />

      {tab === 'characters' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {CHARACTERS.map((c) => {
            const owned = p.unlockedCharacters.includes(c.id);
            const sel = p.selectedCharacter === c.id;
            return (
              <Card key={c.id} selected={sel} flash={flash === c.id} onClick={() => previewCharacter(c.id)}>
                <div className="rounded-2xl py-2" style={{ background: `linear-gradient(160deg, ${c.top}33, ${c.accessoryColor}44)` }}>
                  <Avatar c={c} />
                </div>
                <div className="text-center">
                  <div className="text-lg font-bold">{c.name}</div>
                  <div className="text-xs leading-tight opacity-70">{c.tagline}</div>
                </div>
                {sel ? (
                  <div className="rounded-2xl bg-[#2ee6a6]/20 py-2 text-center text-sm font-bold text-[#0b8a55]">✓ Ausgewählt</div>
                ) : owned ? (
                  <GameButton size="sm" variant="blue" onClick={(e) => { e.stopPropagation(); p.selectCharacter(c.id); }}>Auswählen</GameButton>
                ) : (
                  <GameButton size="sm" variant="yellow" silent onClick={(e) => { e.stopPropagation(); buy(c.id, p.buyCharacter(c.id), c.name); }}>
                    <Price value={c.price} />
                  </GameButton>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'boards' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {BOARDS.map((b) => {
            const owned = p.unlockedBoards.includes(b.id);
            const sel = p.selectedBoard === b.id;
            return (
              <Card key={b.id} selected={sel} flash={flash === b.id}>
                <div className="flex h-20 items-center justify-center rounded-2xl" style={{ background: `radial-gradient(circle, ${b.glow}55, transparent 70%)` }}>
                  <div className="relative h-6 w-24 rounded-full shadow-lg" style={{ background: b.deck, boxShadow: `0 8px 18px ${b.glow}` }}>
                    <div className="absolute inset-y-0 left-1/2 w-3 -translate-x-1/2" style={{ background: b.stripe }} />
                  </div>
                </div>
                <div className="text-center font-bold">{b.name}</div>
                {sel ? (
                  <div className="rounded-2xl bg-[#2ee6a6]/20 py-2 text-center text-sm font-bold text-[#0b8a55]">✓ Ausgewählt</div>
                ) : owned ? (
                  <GameButton size="sm" variant="blue" onClick={() => p.selectBoard(b.id)}>Auswählen</GameButton>
                ) : (
                  <GameButton size="sm" variant="yellow" silent onClick={() => buy(b.id, p.buyBoard(b.id), b.name)}><Price value={b.price} /></GameButton>
                )}
              </Card>
            );
          })}
          <p className="col-span-full text-sm opacity-70">Hoverboards schützen 30 Sekunden lang vor einem Crash. Aktivieren: Doppeltipp, Taste E oder der 🛹-Button im Spiel.</p>
        </div>
      )}

      {tab === 'items' && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {CONSUMABLES.map((c) => (
            <Card key={c.id} flash={flash === c.id}>
              <div className="flex items-center gap-3">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2b1055]/10 text-3xl">{c.icon}</div>
                <div className="flex-1">
                  <div className="font-bold">{c.name}</div>
                  <div className="text-sm opacity-70">{c.desc}</div>
                  <div className="text-xs font-semibold text-[#7c3aed]">Im Besitz: {p.inventory[c.item]}</div>
                </div>
                <GameButton size="sm" variant="yellow" silent onClick={() => buy(c.id, p.buyConsumable(c.id), c.name)}><Price value={c.price} /></GameButton>
              </div>
            </Card>
          ))}
        </div>
      )}

      {tab === 'upgrades' && (
        <div className="flex flex-col gap-3">
          {UPGRADEABLE.map((t) => {
            const lvl = p.upgrades[t];
            const max = lvl >= UPGRADE_MAX_LEVEL;
            const meta = POWERUP_META[t];
            return (
              <Card key={t} flash={flash === t}>
                <div className="flex items-center gap-3">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-2xl" style={{ background: `${meta.color}33` }}>{meta.icon}</div>
                  <div className="flex-1">
                    <div className="font-bold">{meta.name}</div>
                    <div className="text-xs opacity-70">{meta.desc} Dauer: {powerUpDuration(t, lvl).toFixed(1)} s{!max && ` → ${powerUpDuration(t, lvl + 1).toFixed(1)} s`}</div>
                    <div className="mt-1.5 flex gap-1">
                      {Array.from({ length: UPGRADE_MAX_LEVEL }).map((_, i) => (
                        <div key={i} className="h-2.5 flex-1 rounded-full" style={{ background: i < lvl ? meta.color : '#2b10551a' }} />
                      ))}
                    </div>
                  </div>
                  {max ? (
                    <div className="rounded-2xl bg-[#2ee6a6]/20 px-3 py-2 text-sm font-bold text-[#0b8a55]">MAX</div>
                  ) : (
                    <GameButton size="sm" variant="yellow" silent onClick={() => buy(t, p.buyUpgrade(t), `${meta.name}-Upgrade`)}><Price value={UPGRADE_COSTS[lvl]} /></GameButton>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {tab === 'cosmetics' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {TRAILS.map((t) => {
            const owned = p.unlockedTrails.includes(t.id);
            const sel = p.selectedTrail === t.id;
            return (
              <Card key={t.id} selected={sel} flash={flash === t.id}>
                <div className="flex h-16 items-center justify-center gap-1 rounded-2xl bg-[#2b1055]/85">
                  {t.colors.length ? t.colors.map((col, i) => <span key={i} className="h-4 w-4 rounded-full" style={{ background: col, boxShadow: `0 0 10px ${col}` }} />) : <span className="text-sm text-white/60">—</span>}
                </div>
                <div className="text-center font-bold">{t.name}</div>
                {sel ? (
                  <div className="rounded-2xl bg-[#2ee6a6]/20 py-2 text-center text-sm font-bold text-[#0b8a55]">✓ Aktiv</div>
                ) : owned ? (
                  <GameButton size="sm" variant="blue" onClick={() => p.selectTrail(t.id)}>Auswählen</GameButton>
                ) : (
                  <GameButton size="sm" variant="yellow" silent onClick={() => buy(t.id, p.buyTrail(t.id), t.name)}><Price value={t.price} /></GameButton>
                )}
              </Card>
            );
          })}
          <p className="col-span-full text-sm opacity-70">Laufspuren sind rein kosmetisch und folgen dir bei jedem Schritt.</p>
        </div>
      )}
    </Panel>
  );
}
