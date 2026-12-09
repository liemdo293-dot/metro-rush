import { GameEngine } from '../engine/GameEngine';
import type { GameEvent } from '../engine/logic/types';
import { POWERUP_META } from '../config/gameConfig';
import { useGameStore } from '../store/useGameStore';
import { flushSave, useProfileStore } from '../store/useProfileStore';
import { audio } from './audio';

/**
 * Brücke zwischen 3D-Engine und React/Zustand.
 * Die Engine lebt außerhalb von React, damit der Game Loop keine Re-Renders auslöst.
 */
let engine: GameEngine | null = null;
let runStart = 0;
let pausedAt = 0;
let pausedTotal = 0;
let countdownTimer: ReturnType<typeof setInterval> | null = null;
let unsubProfile: (() => void) | null = null;

const ui = () => useGameStore.getState();
const profile = () => useProfileStore.getState();

function vibrate(pattern: number | number[]) {
  if (!profile().settings.haptics) return;
  try {
    navigator.vibrate?.(pattern);
  } catch {
    /* nicht unterstützt */
  }
}

function onEvent(e: GameEvent) {
  switch (e.type) {
    case 'coin': audio.coin(); break;
    case 'jump': audio.play(e.super ? 'superJump' : 'jump', { volume: 0.7 }); break;
    case 'land': audio.play('land', { volume: 0.6 }); break;
    case 'roll': audio.play('roll', { volume: 0.7 }); break;
    case 'laneChange': audio.play('lane', { volume: 0.5 }); break;
    case 'stumble': audio.play('stumble'); vibrate(40); break;
    case 'smash': audio.play('smash'); vibrate([30, 30, 30]); break;
    case 'crash': audio.play('crash'); vibrate(180); audio.duckMusic(true); break;
    case 'powerup':
      audio.play('powerup');
      ui().toast(`${POWERUP_META[e.power].name}!`, POWERUP_META[e.power].icon);
      vibrate(20);
      break;
    case 'hoverboardOn':
      audio.play('hoverboard');
      profile().consume('hoverboards');
      ui().toast('Hoverboard aktiv', '🛹');
      break;
    case 'hoverboardOff':
      if (e.broken) ui().toast('Hoverboard zerstört – du lebst!', '💥');
      break;
    default:
      break;
  }
}

export function attachEngine(container: HTMLElement): GameEngine {
  if (engine) return engine;
  const p = profile();
  engine = new GameEngine(
    container,
    {
      onHud: (h) => ui().setHud(h),
      onEvent,
      onGameOver: ({ stats }) => {
        const duration = (performance.now() - runStart - pausedTotal) / 1000;
        const report = profile().recordRun(stats, duration);
        flushSave();
        ui().setReport(report);
        ui().setScreen('gameover');
        audio.play(report.newHighscore ? 'reward' : 'gameover');
      },
      onPauseRequest: () => pauseGame(),
    },
    p.settings.quality,
  );
  engine.setCharacter(p.selectedCharacter);
  engine.setBoard(p.selectedBoard);
  engine.setTrail(p.selectedTrail);
  audio.apply(p.settings);

  unsubProfile = useProfileStore.subscribe((s, prev) => {
    if (!engine) return;
    if (s.selectedCharacter !== prev.selectedCharacter) engine.setCharacter(s.selectedCharacter, true);
    if (s.selectedBoard !== prev.selectedBoard) engine.setBoard(s.selectedBoard);
    if (s.selectedTrail !== prev.selectedTrail) engine.setTrail(s.selectedTrail);
    if (s.settings !== prev.settings) {
      audio.apply(s.settings);
      if (s.settings.quality !== prev.settings.quality) engine.setQualitySetting(s.settings.quality);
    }
  });
  ui().setEngineReady(true);
  return engine;
}

export function detachEngine() {
  unsubProfile?.();
  unsubProfile = null;
  engine?.dispose();
  engine = null;
}

export function getEngine() {
  return engine;
}

export function previewCharacter(id: string) {
  engine?.setCharacter(id, true);
}

export function setMenuView(v: 'home' | 'shop') {
  engine?.setMenuView(v);
}

export function startRun() {
  if (!engine) return;
  audio.init();
  audio.startMusic();
  audio.duckMusic(false);
  const p = profile();
  engine.setCharacter(p.selectedCharacter);
  engine.startRun({
    upgradeLevels: p.upgrades,
    hoverboards: p.inventory.hoverboards,
    baseMultiplier: p.missions.multiplier,
    megaStarts: p.inventory.megaStarts,
  });
  runStart = performance.now();
  pausedTotal = 0;
  ui().setReport(null);
  ui().setScreen('playing');
}

export function pauseGame() {
  if (!engine) return;
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
    ui().setCountdown(0);
    engine.pause();
  }
  if (engine.mode !== 'running' && engine.mode !== 'paused') return;
  engine.pause();
  pausedAt = performance.now();
  audio.duckMusic(true);
  ui().setScreen('paused');
}

/** Weiter mit 3-2-1-Countdown, damit niemand überrascht wird */
export function resumeGame() {
  if (!engine || engine.mode !== 'paused') return;
  ui().setScreen('playing');
  let n = 3;
  ui().setCountdown(n);
  countdownTimer = setInterval(() => {
    n--;
    if (n <= 0) {
      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = null;
      ui().setCountdown(0);
      pausedTotal += performance.now() - pausedAt;
      engine?.resume();
      audio.duckMusic(false);
    } else {
      ui().setCountdown(n);
      audio.play('click');
    }
  }, 600);
}

export function backToMenu() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
    ui().setCountdown(0);
  }
  engine?.toMenu();
  engine?.setMenuView('home');
  audio.duckMusic(false);
  ui().setScreen('menu');
}

export function useHoverboard() {
  engine?.useHoverboard();
}

export function useMegaStart() {
  if (engine?.useMegaStart()) {
    profile().consume('megaStarts');
    audio.play('powerup');
  }
}
