import type { PowerUpType } from './gameConfig';

/* ------------------------------------------------------------------ */
/* Charaktere – eigenständige Designs                                  */
/* ------------------------------------------------------------------ */

export type Accessory = 'cap' | 'ponytail' | 'robot' | 'headphones' | 'dino' | 'helmet' | 'beanie';

export interface CharacterDef {
  id: string;
  name: string;
  tagline: string;
  price: number;
  skin: string;
  hair: string;
  top: string;
  topAccent: string;
  pants: string;
  shoes: string;
  accessory: Accessory;
  accessoryColor: string;
  /** Laufstil: Armschwung / Schrittfrequenz */
  style: { stride: number; bounce: number; armSwing: number };
  /** Optional GLB model (path relative to the site root). The procedural figure is the fallback. */
  glb?: string;
}

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'kai', name: 'Kai', tagline: 'Der Neue mit dem Turbo-Grinsen', price: 0,
    skin: '#f2c29b', hair: '#3b2416', top: '#ff7a18', topAccent: '#ffd166', pants: '#2f4b7c', shoes: '#ffffff',
    accessory: 'cap', accessoryColor: '#e63946', style: { stride: 1, bounce: 1, armSwing: 1 },
  },
  {
    // Free skin with a real 3D model; colors below are used for the shop card and the fallback figure
    id: 'traveler_glb', name: 'Der Reisende', tagline: 'Ein ruhiger Gast auf Weltreise', price: 0,
    skin: '#e0b48c', hair: '#2a1d14', top: '#4b6584', topAccent: '#f6b93b', pants: '#2c3e50', shoes: '#ecf0f1',
    accessory: 'beanie', accessoryColor: '#f6b93b', style: { stride: 1, bounce: 1, armSwing: 1 },
    glb: 'models/player_web.json',
  },
  {
    id: 'juna', name: 'Juna', tagline: 'Skaterin mit Bestzeit-Garantie', price: 2500,
    skin: '#c98e63', hair: '#1d1d2c', top: '#14b8a6', topAccent: '#f0fdfa', pants: '#3b0764', shoes: '#f472b6',
    accessory: 'ponytail', accessoryColor: '#f472b6', style: { stride: 1.05, bounce: 1.15, armSwing: 1.1 },
  },
  {
    id: 'mira', name: 'Mira', tagline: 'Hört den Beat – auch bei 30 m/s', price: 4000,
    skin: '#8d5a3b', hair: '#7c3aed', top: '#a855f7', topAccent: '#facc15', pants: '#111827', shoes: '#facc15',
    accessory: 'headphones', accessoryColor: '#facc15', style: { stride: 0.95, bounce: 1.25, armSwing: 0.9 },
  },
  {
    id: 'bolt', name: 'B0-LT', tagline: 'Wartungsroboter auf Abwegen', price: 6000,
    skin: '#cbd5e1', hair: '#64748b', top: '#64748b', topAccent: '#22d3ee', pants: '#334155', shoes: '#0f172a',
    accessory: 'robot', accessoryColor: '#22d3ee', style: { stride: 0.9, bounce: 0.6, armSwing: 0.8 },
  },
  {
    id: 'rex', name: 'Rex', tagline: 'Im Dino-Hoodie unaufhaltsam', price: 8000,
    skin: '#f5d0b0', hair: '#4a2c1a', top: '#22c55e', topAccent: '#fef08a', pants: '#14532d', shoes: '#f97316',
    accessory: 'dino', accessoryColor: '#16a34a', style: { stride: 1.1, bounce: 1.1, armSwing: 1.2 },
  },
  {
    id: 'nova', name: 'Nova', tagline: 'Testpilotin der Mondbahn', price: 12000,
    skin: '#eac0a0', hair: '#f8fafc', top: '#f8fafc', topAccent: '#ec4899', pants: '#e2e8f0', shoes: '#ec4899',
    accessory: 'helmet', accessoryColor: '#ec4899', style: { stride: 1, bounce: 0.9, armSwing: 1 },
  },
  {
    id: 'tao', name: 'Tao', tagline: 'Fahrradkurier im Winterlook', price: 16000,
    skin: '#e8b48a', hair: '#111827', top: '#ef4444', topAccent: '#fde68a', pants: '#1e3a8a', shoes: '#fde68a',
    accessory: 'beanie', accessoryColor: '#fde68a', style: { stride: 1.08, bounce: 1, armSwing: 1.05 },
  },
];

/* ------------------------------------------------------------------ */
/* Hoverboards                                                          */
/* ------------------------------------------------------------------ */

export interface BoardDef {
  id: string;
  name: string;
  price: number;
  deck: string;
  stripe: string;
  glow: string;
  particle: string;
}

export const BOARDS: BoardDef[] = [
  { id: 'classic', name: 'Classic', price: 0, deck: '#ef4444', stripe: '#ffffff', glow: '#7dd3fc', particle: '#bae6fd' },
  { id: 'neon', name: 'Neon Wave', price: 3000, deck: '#0f172a', stripe: '#22d3ee', glow: '#22d3ee', particle: '#a5f3fc' },
  { id: 'lava', name: 'Lava Rush', price: 5000, deck: '#7c2d12', stripe: '#f97316', glow: '#fb923c', particle: '#fde047' },
  { id: 'galaxy', name: 'Galaxy', price: 9000, deck: '#312e81', stripe: '#e879f9', glow: '#c084fc', particle: '#f5d0fe' },
];

/* ------------------------------------------------------------------ */
/* Kosmetik: Laufspuren                                                 */
/* ------------------------------------------------------------------ */

export interface TrailDef {
  id: string;
  name: string;
  price: number;
  colors: string[];
}

export const TRAILS: TrailDef[] = [
  { id: 'none', name: 'Keine Spur', price: 0, colors: [] },
  { id: 'sparks', name: 'Funken', price: 1500, colors: ['#fde047', '#fb923c'] },
  { id: 'bubbles', name: 'Seifenblasen', price: 2500, colors: ['#a5f3fc', '#f0abfc', '#ffffff'] },
  { id: 'rainbow', name: 'Regenbogen', price: 6000, colors: ['#ef4444', '#f97316', '#facc15', '#22c55e', '#3b82f6', '#a855f7'] },
];

/* ------------------------------------------------------------------ */
/* Upgrades                                                             */
/* ------------------------------------------------------------------ */

export const UPGRADE_MAX_LEVEL = 5;
export const UPGRADE_COSTS = [500, 1200, 2500, 5000, 9000];
export const UPGRADEABLE: PowerUpType[] = ['magnet', 'jetpack', 'double', 'sneakers', 'shield'];

/* ------------------------------------------------------------------ */
/* Verbrauchsgegenstände                                                */
/* ------------------------------------------------------------------ */

export interface ConsumableDef {
  id: 'hoverboard1' | 'hoverboard5' | 'megastart1' | 'megastart3';
  item: 'hoverboards' | 'megaStarts';
  amount: number;
  name: string;
  desc: string;
  price: number;
  icon: string;
}

export const CONSUMABLES: ConsumableDef[] = [
  { id: 'hoverboard1', item: 'hoverboards', amount: 1, name: 'Hoverboard', desc: '30 s Schutz vor einem Crash. Doppeltipp oder E.', price: 300, icon: '🛹' },
  { id: 'hoverboard5', item: 'hoverboards', amount: 5, name: 'Hoverboard x5', desc: 'Sparpaket – 5 Hoverboards.', price: 1250, icon: '🛹' },
  { id: 'megastart1', item: 'megaStarts', amount: 1, name: 'Mega-Start', desc: 'Starte den Lauf mit einem Jetpack-Flug.', price: 600, icon: '🚀' },
  { id: 'megastart3', item: 'megaStarts', amount: 3, name: 'Mega-Start x3', desc: 'Sparpaket – 3 Mega-Starts.', price: 1500, icon: '🚀' },
];

/* ------------------------------------------------------------------ */
/* Tägliche Belohnungen (7-Tage-Zyklus)                                 */
/* ------------------------------------------------------------------ */

export interface DailyRewardDef {
  coins: number;
  hoverboards: number;
  megaStarts: number;
}

export const DAILY_REWARDS: DailyRewardDef[] = [
  { coins: 100, hoverboards: 0, megaStarts: 0 },
  { coins: 200, hoverboards: 0, megaStarts: 0 },
  { coins: 0, hoverboards: 1, megaStarts: 0 },
  { coins: 400, hoverboards: 0, megaStarts: 0 },
  { coins: 600, hoverboards: 0, megaStarts: 0 },
  { coins: 0, hoverboards: 2, megaStarts: 1 },
  { coins: 1500, hoverboards: 1, megaStarts: 1 },
];
