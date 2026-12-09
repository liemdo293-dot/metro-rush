import { create } from 'zustand';
import type { HudSnapshot } from '../engine/GameEngine';
import type { RunReport } from './useProfileStore';

export type Screen = 'menu' | 'playing' | 'paused' | 'gameover' | 'shop' | 'missions' | 'daily' | 'settings';

export interface Toast {
  id: number;
  text: string;
  icon?: string;
}

interface GameUiState {
  screen: Screen;
  hud: HudSnapshot;
  report: RunReport | null;
  countdown: number;
  toasts: Toast[];
  engineReady: boolean;
  engineError: string | null;
  setScreen: (s: Screen) => void;
  setHud: (h: HudSnapshot) => void;
  setReport: (r: RunReport | null) => void;
  setCountdown: (n: number) => void;
  toast: (text: string, icon?: string) => void;
  setEngineReady: (v: boolean) => void;
  setEngineError: (e: string | null) => void;
}

export const EMPTY_HUD: HudSnapshot = {
  score: 0, coins: 0, distance: 0, multiplier: 1, powers: [], hoverboardRemaining: 0,
  hoverboards: 0, megaStartOffer: false, fps: 60, stumble: false,
};

let toastId = 1;

export const useGameStore = create<GameUiState>()((set, get) => ({
  screen: 'menu',
  hud: EMPTY_HUD,
  report: null,
  countdown: 0,
  toasts: [],
  engineReady: false,
  engineError: null,
  setScreen: (screen) => set({ screen }),
  setHud: (hud) => set({ hud }),
  setReport: (report) => set({ report }),
  setCountdown: (countdown) => set({ countdown }),
  toast: (text, icon) => {
    const id = toastId++;
    set({ toasts: [...get().toasts.slice(-2), { id, text, icon }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 2600);
  },
  setEngineReady: (engineReady) => set({ engineReady }),
  setEngineError: (engineError) => set({ engineError }),
}));
