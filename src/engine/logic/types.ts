import type { PowerUpType } from '../../config/gameConfig';

export type ObstacleKind = 'hurdle' | 'overhead' | 'barrier' | 'train' | 'ramp';

export interface Obstacle {
  id: number;
  kind: ObstacleKind;
  /** -1 links, 0 Mitte, 1 rechts */
  lane: number;
  /** Vorderkante (Distanz) für statische Objekte bzw. Treffpunkt bei fahrenden Zügen */
  start: number;
  length: number;
  /** Fahrende Züge: Geschwindigkeitsverhältnis Zug/Spieler (0 = steht) */
  k: number;
  cars: number;
  variant: number;
  /** Laufzeit: aktuelle Vorderkante */
  front: number;
  passed: boolean;
  threatened: boolean;
  destroyed: boolean;
}

export interface Coin {
  id: number;
  lane: number;
  d: number;
  y: number;
  /** Laufzeit: x/y/d-Position beim Magnet-Anziehen */
  x: number;
  collected: boolean;
  attracted: boolean;
  sky: boolean;
}

export interface PowerUpPickup {
  id: number;
  type: PowerUpType;
  lane: number;
  d: number;
  y: number;
  collected: boolean;
}

export type PlanAction = 'none' | 'jump' | 'roll';

/** Garantierter Pfad – wird für die Fairness-Prüfung (Bot-Test) aufgezeichnet */
export interface PlanRow {
  d: number;
  lane: number;
  action: PlanAction;
  depth: number;
}

export type GameEvent =
  | { type: 'coin'; x: number; y: number; d: number }
  | { type: 'jump'; super: boolean }
  | { type: 'land'; roof: boolean }
  | { type: 'roll' }
  | { type: 'laneChange'; dir: number }
  | { type: 'stumble' }
  | { type: 'crash'; obstacle: Obstacle | null }
  | { type: 'smash'; obstacle: Obstacle; by: 'shield' | 'hoverboard' | 'grace' }
  | { type: 'powerup'; power: PowerUpType }
  | { type: 'powerupEnd'; power: PowerUpType }
  | { type: 'hoverboardOn' }
  | { type: 'hoverboardOff'; broken: boolean }
  | { type: 'dodge'; obstacle: Obstacle };

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  roll: boolean;
  hoverboard: boolean;
}

export interface RunStatsSnapshot {
  coins: number;
  distance: number;
  jumps: number;
  rolls: number;
  dodges: number;
  powerups: number;
  score: number;
  hoverboards: number;
  roofs: number;
}
