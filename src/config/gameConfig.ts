/**
 * Zentrale Spielwerte. Alle Distanzen in Metern, Zeiten in Sekunden.
 * "Distanz" d wächst in Laufrichtung; im 3D-Raum gilt z = -d.
 */
export const GAME = {
  laneWidth: 2.6,
  laneCount: 3,

  speed: {
    start: 14,
    max: 31,
    /** Distanz, nach der ~63 % des Tempozuwachses erreicht sind */
    rampDistance: 2600,
  },

  player: {
    halfWidth: 0.36,
    halfDepth: 0.35,
    height: 1.7,
    rollHeight: 0.72,
    laneSwitchTime: 0.13,
    gravity: 52,
    jumpApex: 2.1,
    superJumpApex: 4.6,
    rollDuration: 0.62,
    rollCooldown: 0.08,
    fastFallSpeed: 32,
    coyoteTime: 0.1,
    jumpBuffer: 0.16,
    stepTolerance: 0.5,
    stumbleWindow: 3.2,
    jetpackHeight: 9,
    postJetpackGrace: 1.6,
    postHitGrace: 1.4,
  },

  obstacles: {
    trainHeight: 3.1,
    trainCarLength: 10,
    trainGap: 0.6,
    rampLength: 7,
    hurdleHeight: 1.0,
    overheadBottom: 1.05,
    overheadTop: 2.7,
    barrierHeight: 2.4,
    halfWidth: 1.1,
    /** Toleranz, damit knappe Situationen fair sind */
    forgiveness: 0.15,
  },

  generation: {
    firstRow: 70,
    aheadDistance: 230,
    behindDistance: 35,
    minRowGap: 15,
    reactionTime: 0.85,
    rowGapRandom: 9,
    powerUpEvery: [260, 420] as [number, number],
  },

  score: {
    perMeter: 1,
    perCoin: 5,
    dodgeBonus: 25,
    maxMultiplier: 30,
  },

  coins: {
    spacing: 2.4,
    pickupRadius: 0.95,
    magnetRadius: 8,
  },

  powerUps: {
    /** Basisdauer + Dauer pro Upgrade-Stufe */
    magnet: { base: 10, perLevel: 2.5 },
    jetpack: { base: 6.5, perLevel: 1.2 },
    double: { base: 12, perLevel: 3 },
    sneakers: { base: 10, perLevel: 2.5 },
    shield: { base: 14, perLevel: 3 },
  },

  hoverboard: {
    duration: 30,
    doubleTapWindow: 0.3,
  },

  megaStart: {
    duration: 7,
    offerTime: 5,
  },

  camera: {
    fov: 62,
    height: 4.3,
    distance: 7.4,
    lookAhead: 9,
  },
} as const;

export type PowerUpType = 'magnet' | 'jetpack' | 'double' | 'sneakers' | 'shield';

export const POWERUP_META: Record<PowerUpType, { name: string; color: string; icon: string; desc: string }> = {
  magnet: { name: 'Magnet', color: '#ff3b5c', icon: '🧲', desc: 'Zieht Münzen automatisch an.' },
  jetpack: { name: 'Jetpack', color: '#ffb703', icon: '🚀', desc: 'Flieg über die Strecke und sammle Münzen in der Luft.' },
  double: { name: '2x-Punkte', color: '#8b5cf6', icon: '✖️2', desc: 'Verdoppelt alle Punkte.' },
  sneakers: { name: 'Super-Sneaker', color: '#22c55e', icon: '👟', desc: 'Viel höhere Sprünge – sogar auf Züge.' },
  shield: { name: 'Schutzschild', color: '#38bdf8', icon: '🛡️', desc: 'Verhindert einmalig eine Kollision.' },
};

export const LANE_X = (lane: number) => lane * GAME.laneWidth;

export function speedAt(distance: number): number {
  const s = GAME.speed;
  return s.start + (s.max - s.start) * (1 - Math.exp(-distance / s.rampDistance));
}

/** 0 … 1 – wie schwer die Hindernisse aktuell generiert werden */
export function difficultyAt(distance: number): number {
  return Math.min(1, distance / 4500);
}

export function powerUpDuration(type: PowerUpType, level: number): number {
  const p = GAME.powerUps[type];
  return p.base + p.perLevel * level;
}
