import { BOARDS, CHARACTERS, TRAILS, UPGRADE_MAX_LEVEL } from '../config/content';
import type { PowerUpType } from '../config/gameConfig';
import { MISSION_TEMPLATES, missionReward, missionTarget } from '../config/missions';

export const SAVE_KEY = 'metro-rush:save';
export const BACKUP_KEY = 'metro-rush:save:backup';
export const CORRUPT_KEY = 'metro-rush:save:corrupt';
export const SAVE_VERSION = 2;

export type QualitySetting = 'auto' | 'low' | 'medium' | 'high';

export interface Settings {
  musicOn: boolean;
  sfxOn: boolean;
  musicVolume: number;
  sfxVolume: number;
  quality: QualitySetting;
  showFps: boolean;
  haptics: boolean;
}

export interface ActiveMission {
  templateId: string;
  target: number;
  progress: number;
  reward: number;
  claimed: boolean;
}

export interface Stats {
  runs: number;
  totalCoins: number;
  totalDistance: number;
  totalJumps: number;
  totalRolls: number;
  totalDodges: number;
  totalPowerups: number;
  totalHoverboards: number;
  totalRoofs: number;
  playTimeSec: number;
  bestCoinsRun: number;
  bestDistance: number;
}

export interface SaveData {
  version: number;
  coins: number;
  highscore: number;
  unlockedCharacters: string[];
  selectedCharacter: string;
  unlockedBoards: string[];
  selectedBoard: string;
  unlockedTrails: string[];
  selectedTrail: string;
  upgrades: Record<PowerUpType, number>;
  inventory: { hoverboards: number; megaStarts: number };
  missions: { set: number; multiplier: number; active: ActiveMission[] };
  daily: {
    lastClaimDate: string | null;
    streak: number;
    challengeDate: string | null;
    challengeProgress: number;
    challengeClaimed: boolean;
  };
  settings: Settings;
  stats: Stats;
  createdAt: number;
}

export const DEFAULT_SETTINGS: Settings = {
  musicOn: true,
  sfxOn: true,
  musicVolume: 0.55,
  sfxVolume: 0.8,
  quality: 'auto',
  showFps: false,
  haptics: true,
};

export function generateMissionSet(set: number, rnd: () => number = Math.random): ActiveMission[] {
  const pool = [...MISSION_TEMPLATES];
  const chosen: ActiveMission[] = [];
  const usedStats = new Set<string>();
  while (chosen.length < 3 && pool.length) {
    const idx = Math.floor(rnd() * pool.length);
    const t = pool.splice(idx, 1)[0];
    if (usedStats.has(t.stat) && pool.some((p) => !usedStats.has(p.stat))) continue;
    usedStats.add(t.stat);
    chosen.push({ templateId: t.id, target: missionTarget(t, set), progress: 0, reward: missionReward(set, chosen.length), claimed: false });
  }
  return chosen;
}

export function createDefaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    coins: 250,
    highscore: 0,
    unlockedCharacters: CHARACTERS.filter((c) => c.price === 0).map((c) => c.id),
    selectedCharacter: CHARACTERS[0].id,
    unlockedBoards: [BOARDS[0].id],
    selectedBoard: BOARDS[0].id,
    unlockedTrails: [TRAILS[0].id],
    selectedTrail: TRAILS[0].id,
    upgrades: { magnet: 0, jetpack: 0, double: 0, sneakers: 0, shield: 0 },
    inventory: { hoverboards: 2, megaStarts: 0 },
    missions: { set: 1, multiplier: 1, active: generateMissionSet(1) },
    daily: { lastClaimDate: null, streak: 0, challengeDate: null, challengeProgress: 0, challengeClaimed: false },
    settings: { ...DEFAULT_SETTINGS },
    stats: {
      runs: 0, totalCoins: 0, totalDistance: 0, totalJumps: 0, totalRolls: 0, totalDodges: 0,
      totalPowerups: 0, totalHoverboards: 0, totalRoofs: 0, playTimeSec: 0, bestCoinsRun: 0, bestDistance: 0,
    },
    createdAt: Date.now(),
  };
}

/* ------------------------------------------------------------------ */
/* Validierung: jeder Wert wird geprüft und notfalls ersetzt           */
/* ------------------------------------------------------------------ */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, def: number, min = 0, max = Number.MAX_SAFE_INTEGER) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
const int = (v: unknown, def: number, min = 0, max = Number.MAX_SAFE_INTEGER) => Math.floor(num(v, def, min, max));
const bool = (v: unknown, def: boolean) => (typeof v === 'boolean' ? v : def);
const str = (v: unknown, def: string | null) => (typeof v === 'string' ? v : def);
const idList = (v: unknown, valid: string[], required: string) => {
  const list = Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && valid.includes(x)) : [];
  if (!list.includes(required)) list.unshift(required);
  return Array.from(new Set(list));
};

export function sanitize(raw: unknown): SaveData {
  const def = createDefaultSave();
  if (!isObj(raw)) return def;

  const charIds = CHARACTERS.map((c) => c.id);
  const boardIds = BOARDS.map((b) => b.id);
  const trailIds = TRAILS.map((t) => t.id);
  // free characters (price 0) are always unlocked, also for older saves
  const unlockedCharacters = Array.from(new Set([...idList(raw.unlockedCharacters, charIds, charIds[0]), ...CHARACTERS.filter((c) => c.price === 0).map((c) => c.id)]));
  const unlockedBoards = idList(raw.unlockedBoards, boardIds, boardIds[0]);
  const unlockedTrails = idList(raw.unlockedTrails, trailIds, trailIds[0]);
  const selChar = str(raw.selectedCharacter, def.selectedCharacter)!;
  const selBoard = str(raw.selectedBoard, def.selectedBoard)!;
  const selTrail = str(raw.selectedTrail, def.selectedTrail)!;

  const up = isObj(raw.upgrades) ? raw.upgrades : {};
  const inv = isObj(raw.inventory) ? raw.inventory : {};
  const ms = isObj(raw.missions) ? raw.missions : {};
  const dl = isObj(raw.daily) ? raw.daily : {};
  const st = isObj(raw.settings) ? raw.settings : {};
  const stats = isObj(raw.stats) ? raw.stats : {};

  const validTemplates = new Set(MISSION_TEMPLATES.map((t) => t.id));
  let active: ActiveMission[] = Array.isArray(ms.active)
    ? ms.active
        .filter((m): m is Obj => isObj(m) && typeof m.templateId === 'string' && validTemplates.has(m.templateId))
        .map((m) => ({
          templateId: m.templateId as string,
          target: int(m.target, 100, 1),
          progress: num(m.progress, 0, 0),
          reward: int(m.reward, 200, 0, 100000),
          claimed: bool(m.claimed, false),
        }))
        .slice(0, 3)
    : [];
  const set = int(ms.set, 1, 1, 999);
  if (active.length !== 3) active = generateMissionSet(set);

  const quality = st.quality;
  const s = def.stats;

  return {
    version: SAVE_VERSION,
    coins: int(raw.coins, def.coins, 0, 1e9),
    highscore: int(raw.highscore, 0, 0, 1e12),
    unlockedCharacters,
    selectedCharacter: unlockedCharacters.includes(selChar) ? selChar : charIds[0],
    unlockedBoards,
    selectedBoard: unlockedBoards.includes(selBoard) ? selBoard : boardIds[0],
    unlockedTrails,
    selectedTrail: unlockedTrails.includes(selTrail) ? selTrail : trailIds[0],
    upgrades: {
      magnet: int(up.magnet, 0, 0, UPGRADE_MAX_LEVEL),
      jetpack: int(up.jetpack, 0, 0, UPGRADE_MAX_LEVEL),
      double: int(up.double, 0, 0, UPGRADE_MAX_LEVEL),
      sneakers: int(up.sneakers, 0, 0, UPGRADE_MAX_LEVEL),
      shield: int(up.shield, 0, 0, UPGRADE_MAX_LEVEL),
    },
    inventory: { hoverboards: int(inv.hoverboards, 0, 0, 9999), megaStarts: int(inv.megaStarts, 0, 0, 9999) },
    missions: { set, multiplier: int(ms.multiplier, 1, 1, 30), active },
    daily: {
      lastClaimDate: str(dl.lastClaimDate, null),
      streak: int(dl.streak, 0, 0, 100000),
      challengeDate: str(dl.challengeDate, null),
      challengeProgress: num(dl.challengeProgress, 0, 0),
      challengeClaimed: bool(dl.challengeClaimed, false),
    },
    settings: {
      musicOn: bool(st.musicOn, true),
      sfxOn: bool(st.sfxOn, true),
      musicVolume: num(st.musicVolume, DEFAULT_SETTINGS.musicVolume, 0, 1),
      sfxVolume: num(st.sfxVolume, DEFAULT_SETTINGS.sfxVolume, 0, 1),
      quality: quality === 'low' || quality === 'medium' || quality === 'high' || quality === 'auto' ? quality : 'auto',
      showFps: bool(st.showFps, false),
      haptics: bool(st.haptics, true),
    },
    stats: {
      runs: int(stats.runs, s.runs),
      totalCoins: int(stats.totalCoins, s.totalCoins),
      totalDistance: int(stats.totalDistance, s.totalDistance),
      totalJumps: int(stats.totalJumps, s.totalJumps),
      totalRolls: int(stats.totalRolls, s.totalRolls),
      totalDodges: int(stats.totalDodges, s.totalDodges),
      totalPowerups: int(stats.totalPowerups, s.totalPowerups),
      totalHoverboards: int(stats.totalHoverboards, s.totalHoverboards),
      totalRoofs: int(stats.totalRoofs, s.totalRoofs),
      playTimeSec: int(stats.playTimeSec, s.playTimeSec),
      bestCoinsRun: int(stats.bestCoinsRun, s.bestCoinsRun),
      bestDistance: int(stats.bestDistance, s.bestDistance),
    },
    createdAt: int(raw.createdAt, def.createdAt),
  };
}

/** Migrationen von älteren Speicherformaten */
export function migrate(raw: unknown): unknown {
  if (!isObj(raw)) return raw;
  const v = typeof raw.version === 'number' ? raw.version : 1;
  let data: Obj = { ...raw };
  if (v < 2) {
    // v1: { coins, highscore, characters: string[], character: string, hoverboards }
    data = {
      ...data,
      unlockedCharacters: data.unlockedCharacters ?? data.characters,
      selectedCharacter: data.selectedCharacter ?? data.character,
      inventory: data.inventory ?? { hoverboards: data.hoverboards ?? 0, megaStarts: 0 },
      version: 2,
    };
    delete data.characters;
    delete data.character;
    delete data.hoverboards;
  }
  return data;
}

function storage(): Storage | null {
  try {
    const s = window.localStorage;
    const k = '__mr_test__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}

export function parseSave(text: string | null): SaveData | null {
  if (!text) return null;
  try {
    return sanitize(migrate(JSON.parse(text)));
  } catch {
    return null;
  }
}

export function loadSave(): { data: SaveData; recovered: boolean } {
  const s = storage();
  if (!s) return { data: createDefaultSave(), recovered: false };
  const main = s.getItem(SAVE_KEY);
  const parsed = parseSave(main);
  if (parsed) return { data: parsed, recovered: false };
  if (main) {
    try {
      s.setItem(CORRUPT_KEY, main);
    } catch {
      /* ignorieren */
    }
  }
  const backup = parseSave(s.getItem(BACKUP_KEY));
  if (backup) return { data: backup, recovered: true };
  return { data: createDefaultSave(), recovered: !!main };
}

export function writeSave(data: SaveData): boolean {
  const s = storage();
  if (!s) return false;
  try {
    const prev = s.getItem(SAVE_KEY);
    if (prev && parseSave(prev)) s.setItem(BACKUP_KEY, prev);
    s.setItem(SAVE_KEY, JSON.stringify(data));
    return true;
  } catch {
    return false;
  }
}

export function clearSave() {
  const s = storage();
  if (!s) return;
  s.removeItem(SAVE_KEY);
  s.removeItem(BACKUP_KEY);
}

/* ------------------------------------------------------------------ */
/* Datum (lokale Zeit)                                                  */
/* ------------------------------------------------------------------ */

export function localDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function dayDiff(a: string, b: string): number {
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  const ta = Date.UTC(pa[0], pa[1] - 1, pa[2]);
  const tb = Date.UTC(pb[0], pb[1] - 1, pb[2]);
  return Math.round((tb - ta) / 86400000);
}

export function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
