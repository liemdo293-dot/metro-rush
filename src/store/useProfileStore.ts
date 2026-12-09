import { create } from 'zustand';
import { BOARDS, CHARACTERS, CONSUMABLES, DAILY_REWARDS, TRAILS, UPGRADE_COSTS, UPGRADE_MAX_LEVEL } from '../config/content';
import { GAME, type PowerUpType } from '../config/gameConfig';
import { DAILY_CHALLENGES, MISSION_TEMPLATES, type StatKey } from '../config/missions';
import type { RunStatsSnapshot } from '../engine/logic/types';
import {
  clearSave, createDefaultSave, dayDiff, generateMissionSet, hashString, loadSave, localDateKey,
  writeSave, type SaveData, type Settings,
} from '../services/storage';

export interface RunReport {
  stats: RunStatsSnapshot;
  newHighscore: boolean;
  previousHighscore: number;
  missionsCompleted: string[];
  challengeCompleted: boolean;
}

interface ProfileActions {
  spend: (amount: number) => boolean;
  buyCharacter: (id: string) => boolean;
  selectCharacter: (id: string) => void;
  buyBoard: (id: string) => boolean;
  selectBoard: (id: string) => void;
  buyTrail: (id: string) => boolean;
  selectTrail: (id: string) => void;
  buyUpgrade: (type: PowerUpType) => boolean;
  buyConsumable: (id: string) => boolean;
  consume: (item: 'hoverboards' | 'megaStarts') => void;
  recordRun: (stats: RunStatsSnapshot, durationSec: number) => RunReport;
  claimMission: (index: number) => number;
  dailyStatus: () => { canClaim: boolean; dayIndex: number; streak: number };
  claimDaily: () => boolean;
  todaysChallenge: () => (typeof DAILY_CHALLENGES)[number];
  claimChallenge: () => boolean;
  updateSettings: (s: Partial<Settings>) => void;
  resetProgress: () => void;
}

export type ProfileState = SaveData & ProfileActions & { recovered: boolean };

function statValue(stats: RunStatsSnapshot, key: StatKey): number {
  if (key === 'runs') return 1;
  return stats[key];
}

const initial = loadSave();

export const useProfileStore = create<ProfileState>()((set, get) => {
  /** Hilfsfunktion: Tages-Challenge auf heute rollen */
  const ensureChallengeDay = () => {
    const today = localDateKey();
    const d = get().daily;
    if (d.challengeDate !== today) {
      set({ daily: { ...d, challengeDate: today, challengeProgress: 0, challengeClaimed: false } });
    }
  };

  return {
    ...initial.data,
    recovered: initial.recovered,

    spend: (amount) => {
      if (amount < 0 || get().coins < amount) return false;
      set({ coins: get().coins - amount });
      return true;
    },

    buyCharacter: (id) => {
      const c = CHARACTERS.find((x) => x.id === id);
      if (!c || get().unlockedCharacters.includes(id) || !get().spend(c.price)) return false;
      set({ unlockedCharacters: [...get().unlockedCharacters, id], selectedCharacter: id });
      return true;
    },
    selectCharacter: (id) => {
      if (get().unlockedCharacters.includes(id)) set({ selectedCharacter: id });
    },

    buyBoard: (id) => {
      const b = BOARDS.find((x) => x.id === id);
      if (!b || get().unlockedBoards.includes(id) || !get().spend(b.price)) return false;
      set({ unlockedBoards: [...get().unlockedBoards, id], selectedBoard: id });
      return true;
    },
    selectBoard: (id) => {
      if (get().unlockedBoards.includes(id)) set({ selectedBoard: id });
    },

    buyTrail: (id) => {
      const t = TRAILS.find((x) => x.id === id);
      if (!t || get().unlockedTrails.includes(id) || !get().spend(t.price)) return false;
      set({ unlockedTrails: [...get().unlockedTrails, id], selectedTrail: id });
      return true;
    },
    selectTrail: (id) => {
      if (get().unlockedTrails.includes(id)) set({ selectedTrail: id });
    },

    buyUpgrade: (type) => {
      const lvl = get().upgrades[type];
      if (lvl >= UPGRADE_MAX_LEVEL || !get().spend(UPGRADE_COSTS[lvl])) return false;
      set({ upgrades: { ...get().upgrades, [type]: lvl + 1 } });
      return true;
    },

    buyConsumable: (id) => {
      const c = CONSUMABLES.find((x) => x.id === id);
      if (!c || !get().spend(c.price)) return false;
      const inv = get().inventory;
      set({ inventory: { ...inv, [c.item]: inv[c.item] + c.amount } });
      return true;
    },

    consume: (item) => {
      const inv = get().inventory;
      if (inv[item] > 0) set({ inventory: { ...inv, [item]: inv[item] - 1 } });
    },

    recordRun: (stats, durationSec) => {
      ensureChallengeDay();
      const s = get();
      const previousHighscore = s.highscore;
      const newHighscore = stats.score > s.highscore;

      // Missionen
      const missionsCompleted: string[] = [];
      const active = s.missions.active.map((m) => {
        const t = MISSION_TEMPLATES.find((x) => x.id === m.templateId);
        if (!t || m.claimed || m.progress >= m.target) return m;
        const v = statValue(stats, t.stat);
        const progress = t.scope === 'total' ? m.progress + v : Math.max(m.progress, v);
        if (progress >= m.target) missionsCompleted.push(t.text(m.target));
        return { ...m, progress: Math.min(progress, m.target) };
      });

      // Tages-Challenge (bester Lauf des Tages)
      const ch = get().todaysChallenge();
      const before = s.daily.challengeProgress;
      const chProgress = Math.max(before, statValue(stats, ch.stat));
      const challengeCompleted = before < ch.target && chProgress >= ch.target && !s.daily.challengeClaimed;

      const st = s.stats;
      set({
        coins: s.coins + stats.coins,
        highscore: Math.max(s.highscore, stats.score),
        missions: { ...s.missions, active },
        daily: { ...get().daily, challengeProgress: chProgress },
        stats: {
          ...st,
          runs: st.runs + 1,
          totalCoins: st.totalCoins + stats.coins,
          totalDistance: st.totalDistance + stats.distance,
          totalJumps: st.totalJumps + stats.jumps,
          totalRolls: st.totalRolls + stats.rolls,
          totalDodges: st.totalDodges + stats.dodges,
          totalPowerups: st.totalPowerups + stats.powerups,
          totalHoverboards: st.totalHoverboards + stats.hoverboards,
          totalRoofs: st.totalRoofs + stats.roofs,
          playTimeSec: st.playTimeSec + Math.round(durationSec),
          bestCoinsRun: Math.max(st.bestCoinsRun, stats.coins),
          bestDistance: Math.max(st.bestDistance, stats.distance),
        },
      });
      return { stats, newHighscore, previousHighscore, missionsCompleted, challengeCompleted };
    },

    claimMission: (index) => {
      const s = get();
      const m = s.missions.active[index];
      if (!m || m.claimed || m.progress < m.target) return 0;
      const active = s.missions.active.map((x, i) => (i === index ? { ...x, claimed: true } : x));
      let missions = { ...s.missions, active };
      if (active.every((x) => x.claimed)) {
        // Set abgeschlossen → dauerhafter Multiplikator + neues Set
        const next = s.missions.set + 1;
        missions = {
          set: next,
          multiplier: Math.min(GAME.score.maxMultiplier, s.missions.multiplier + 1),
          active: generateMissionSet(next),
        };
      }
      set({ coins: s.coins + m.reward, missions });
      return m.reward;
    },

    dailyStatus: () => {
      const { lastClaimDate, streak } = get().daily;
      const today = localDateKey();
      if (lastClaimDate === today) return { canClaim: false, dayIndex: (streak - 1 + 7) % 7, streak };
      const continued = lastClaimDate !== null && dayDiff(lastClaimDate, today) === 1;
      const effective = continued ? streak : 0;
      return { canClaim: true, dayIndex: effective % 7, streak: effective };
    },

    claimDaily: () => {
      const status = get().dailyStatus();
      if (!status.canClaim) return false;
      const r = DAILY_REWARDS[status.dayIndex];
      const s = get();
      set({
        coins: s.coins + r.coins,
        inventory: { hoverboards: s.inventory.hoverboards + r.hoverboards, megaStarts: s.inventory.megaStarts + r.megaStarts },
        daily: { ...s.daily, lastClaimDate: localDateKey(), streak: status.streak + 1 },
      });
      return true;
    },

    todaysChallenge: () => {
      const today = localDateKey();
      return DAILY_CHALLENGES[hashString(today) % DAILY_CHALLENGES.length];
    },

    claimChallenge: () => {
      ensureChallengeDay();
      const s = get();
      const ch = s.todaysChallenge();
      if (s.daily.challengeClaimed || s.daily.challengeProgress < ch.target) return false;
      set({ coins: s.coins + ch.reward, daily: { ...s.daily, challengeClaimed: true } });
      return true;
    },

    updateSettings: (patch) => set({ settings: { ...get().settings, ...patch } }),

    resetProgress: () => {
      clearSave();
      const fresh = createDefaultSave();
      fresh.settings = get().settings;
      set({ ...fresh, recovered: false });
    },
  };
});

/* ------------------------------------------------------------------ */
/* Persistenz: gebündelt speichern, beim Verlassen sofort sichern       */
/* ------------------------------------------------------------------ */

function snapshot(s: ProfileState): SaveData {
  return {
    version: s.version,
    coins: s.coins,
    highscore: s.highscore,
    unlockedCharacters: s.unlockedCharacters,
    selectedCharacter: s.selectedCharacter,
    unlockedBoards: s.unlockedBoards,
    selectedBoard: s.selectedBoard,
    unlockedTrails: s.unlockedTrails,
    selectedTrail: s.selectedTrail,
    upgrades: s.upgrades,
    inventory: s.inventory,
    missions: s.missions,
    daily: s.daily,
    settings: s.settings,
    stats: s.stats,
    createdAt: s.createdAt,
  };
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
export function flushSave() {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  writeSave(snapshot(useProfileStore.getState()));
}

useProfileStore.subscribe(() => {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 250);
});

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushSave();
  });
}
