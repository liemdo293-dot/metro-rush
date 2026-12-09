import { GAME, difficultyAt, speedAt, type PowerUpType } from '../../config/gameConfig';
import type { Coin, Obstacle, ObstacleKind, PlanAction, PlanRow, PowerUpPickup } from './types';

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface GenOutput {
  obstacles: Obstacle[];
  coins: Coin[];
  powerups: PowerUpPickup[];
}

interface Structure {
  lane: number;
  start: number;
  end: number;
  top: number;
  ramp: boolean;
}

const O = GAME.obstacles;
const G = GAME.generation;

export const OBSTACLE_DEPTH: Record<Exclude<ObstacleKind, 'train' | 'ramp'>, number> = {
  hurdle: 0.5,
  overhead: 0.4,
  barrier: 1.2,
};

export function trainLength(cars: number): number {
  return cars * O.trainCarLength + (cars - 1) * O.trainGap;
}

/**
 * Prozeduraler Streckengenerator mit Fairness-Garantie.
 *
 * Prinzip: Es gibt immer eine "sichere Spur". Sie wechselt pro Hindernisreihe
 * höchstens um eine Spur und nur in Spuren, die im Übergangsbereich frei sind.
 * In der sicheren Spur liegen ausschließlich Hindernisse, die mit genau einer
 * Aktion (Springen / Rollen / Rampe) überwindbar sind. Die Reihenabstände
 * wachsen mit dem Tempo, sodass Reaktionszeit und Sprungdauer immer reichen.
 * Fahrende Züge werden als Funktion der Spielerdistanz bewegt – dadurch ist
 * ihr Treffpunkt exakt planbar.
 */
export class TrackGenerator {
  plan: PlanRow[] = [];
  recordPlan = false;

  private rng: () => number = Math.random;
  private nextId = 1;
  private nextRowD = 0;
  private lastRowD = 0;
  private safeLane = 0;
  /** bis wohin eine Spur für den Spieler blockiert ist */
  private busy = [0, 0, 0];
  /** bis wohin in einer Spur nichts Neues platziert werden darf */
  private reserved = [0, 0, 0];
  private roofUntil = -1;
  private quietUntil = 0;
  private nextPowerD = 0;
  private structs: Structure[] = [];

  constructor(seed = Date.now()) {
    this.reset(seed);
  }

  reset(seed: number) {
    this.rng = mulberry32(seed);
    this.plan = [];
    this.nextId = 1;
    this.nextRowD = G.firstRow;
    this.lastRowD = 0;
    this.safeLane = 0;
    this.busy = [0, 0, 0];
    this.reserved = [0, 0, 0];
    this.roofUntil = -1;
    this.quietUntil = 0;
    this.nextPowerD = 150 + this.rng() * 80;
    this.structs = [];
  }

  /** Startbereich mit ein paar Münzen */
  seedStart(out: GenOutput) {
    for (let d = 14; d < G.firstRow - 6; d += GAME.coins.spacing) {
      out.coins.push(this.coin(0, d, 0.9));
    }
  }

  generate(playerD: number, out: GenOutput) {
    while (this.nextRowD < playerD + G.aheadDistance) {
      this.row(this.nextRowD, out);
    }
    if (this.structs.length > 40) {
      this.structs = this.structs.filter((s) => s.end > playerD - 50);
    }
  }

  newId() {
    return this.nextId++;
  }

  /* ---------------------------------------------------------------- */

  private pick<T>(arr: T[]): T {
    return arr[Math.floor(this.rng() * arr.length)];
  }

  private weighted<T extends string>(entries: [T, number][]): T {
    let total = 0;
    for (const [, w] of entries) total += w;
    let r = this.rng() * total;
    for (const [v, w] of entries) {
      r -= w;
      if (r <= 0) return v;
    }
    return entries[entries.length - 1][0];
  }

  private obstacle(kind: ObstacleKind, lane: number, start: number, length: number, k = 0, cars = 1): Obstacle {
    return {
      id: this.newId(),
      kind,
      lane,
      start,
      length,
      k,
      cars,
      variant: Math.floor(this.rng() * 4),
      front: start,
      passed: false,
      threatened: false,
      destroyed: false,
    };
  }

  private coin(lane: number, d: number, y: number): Coin {
    return { id: this.newId(), lane, d, y, x: lane * GAME.laneWidth, collected: false, attracted: false, sky: false };
  }

  /** Bodenhöhe der von hier generierten statischen Strukturen (Rampen, Zugdächer) */
  groundAt(lane: number, d: number): number {
    let h = 0;
    for (const s of this.structs) {
      if (s.lane !== lane || d < s.start || d > s.end) continue;
      const v = s.ramp ? (O.trainHeight * (d - s.start)) / (s.end - s.start) : s.top;
      if (v > h) h = v;
    }
    return h;
  }

  private coinLine(out: GenOutput, lane: number, from: number, to: number, avoidD = -999) {
    const idx = lane + 1;
    for (let d = from; d <= to; d += GAME.coins.spacing) {
      if (Math.abs(d - avoidD) < 3) continue;
      // nie Münzen in den Fahrweg eines fahrenden Zuges legen
      if (this.reserved[idx] > d && this.busy[idx] < this.reserved[idx] && !this.isStaticStructure(lane, d)) continue;
      out.coins.push(this.coin(lane, d, this.groundAt(lane, d) + 0.9));
    }
  }

  private isStaticStructure(lane: number, d: number) {
    return this.structs.some((s) => s.lane === lane && d >= s.start && d <= s.end);
  }

  private row(d: number, out: GenOutput) {
    const rng = this.rng;
    const v = speedAt(d);
    const diff = difficultyAt(d);
    const gap = Math.max(G.minRowGap, v * G.reactionTime) + rng() * G.rowGapRandom * (1 - 0.4 * diff);
    const nextD = d + gap;
    const prevD = this.lastRowD;

    /* 1) sichere Spur wählen -------------------------------------------- */
    let safe = this.safeLane;
    const onRoof = this.roofUntil > d;
    if (!onRoof && rng() < 0.5) {
      const cands = [safe - 1, safe + 1].filter(
        (l) => l >= -1 && l <= 1 && this.busy[l + 1] <= prevD + 1.3,
      );
      const calm = cands.filter((l) => this.reserved[l + 1] <= d);
      const pool = calm.length ? calm : cands;
      if (pool.length) safe = this.pick(pool);
    }
    this.safeLane = safe;
    const si = safe + 1;

    /* 2) Inhalt der sicheren Spur --------------------------------------- */
    let action: PlanAction = 'none';
    let depth = 0;
    let rampTrain = false;
    const canAct = !onRoof && d >= this.quietUntil && this.reserved[si] <= d && this.busy[si] <= d;
    if (canAct) {
      const r = rng();
      const pRamp = d > 140 ? 0.15 : 0;
      const pJump = 0.2 + 0.12 * diff;
      const pRoll = 0.16 + 0.12 * diff;
      if (r < pRamp) {
        rampTrain = true;
        const cars = 2 + Math.floor(rng() * (2 + diff * 2));
        const len = trainLength(cars);
        out.obstacles.push(this.obstacle('ramp', safe, d, O.rampLength));
        out.obstacles.push(this.obstacle('train', safe, d + O.rampLength, len, 0, cars));
        const end = d + O.rampLength + len;
        this.structs.push({ lane: safe, start: d, end: d + O.rampLength, top: O.trainHeight, ramp: true });
        this.structs.push({ lane: safe, start: d + O.rampLength, end, top: O.trainHeight, ramp: false });
        this.busy[si] = end;
        this.reserved[si] = end;
        this.roofUntil = end;
        this.quietUntil = end + v * 0.8;
      } else if (r < pRamp + pJump) {
        action = 'jump';
        depth = OBSTACLE_DEPTH.hurdle;
        out.obstacles.push(this.obstacle('hurdle', safe, d, depth));
      } else if (r < pRamp + pJump + pRoll) {
        action = 'roll';
        depth = OBSTACLE_DEPTH.overhead;
        out.obstacles.push(this.obstacle('overhead', safe, d, depth));
      }
      if (action !== 'none') {
        this.busy[si] = d + depth;
        this.reserved[si] = d + depth;
      }
    }
    if (this.recordPlan) this.plan.push({ d, lane: safe, action, depth });

    /* 3) Power-up -------------------------------------------------------- */
    let powerD = -999;
    if (d >= this.nextPowerD && action === 'none' && this.reserved[si] <= d + gap * 0.5 + 1) {
      powerD = d + gap * 0.45;
      const type = this.weighted<PowerUpType>([
        ['magnet', 0.26],
        ['double', 0.22],
        ['sneakers', 0.2],
        ['shield', 0.17],
        ['jetpack', 0.15],
      ]);
      out.powerups.push({
        id: this.newId(),
        type,
        lane: safe,
        d: powerD,
        y: this.groundAt(safe, powerD) + 1.0,
        collected: false,
      });
      const [a, b] = G.powerUpEvery;
      this.nextPowerD = d + a + rng() * (b - a);
    }

    /* 4) Münzen in der sicheren Spur ------------------------------------ */
    if (rng() < 0.82) {
      if (action === 'jump') {
        const n = 6;
        for (let i = 0; i < n; i++) {
          const t = i / (n - 1);
          const cd = d - 4 + t * 12.5;
          out.coins.push(this.coin(safe, cd, 0.9 + 2.0 * 4 * t * (1 - t)));
        }
        this.coinLine(out, safe, d + 11, nextD - 5, powerD);
      } else if (action === 'roll') {
        for (let cd = d - 5; cd <= d + 3; cd += GAME.coins.spacing) out.coins.push(this.coin(safe, cd, 0.55));
        this.coinLine(out, safe, d + 5.5, nextD - 5, powerD);
      } else {
        this.coinLine(out, safe, rampTrain ? d + 1 : d - 2, nextD - 5, powerD);
      }
    }

    /* 5) übrige Spuren ----------------------------------------------------- */
    let movingThisRow = 0;
    for (let lane = -1; lane <= 1; lane++) {
      if (lane === safe) continue;
      const i = lane + 1;
      if (this.reserved[i] > d || this.busy[i] > d) continue;
      const pHard = 0.42 + 0.38 * diff;
      if (rng() >= pHard) {
        if (rng() < 0.18) this.coinLine(out, lane, d + 2, d + 12);
        continue;
      }
      const kind = this.weighted<'barrier' | 'train' | 'moving' | 'hurdle' | 'overhead'>([
        ['barrier', 0.2],
        ['train', 0.32],
        ['moving', movingThisRow ? 0 : 0.1 + 0.2 * diff],
        ['hurdle', 0.14],
        ['overhead', 0.14],
      ]);
      if (kind === 'train') {
        const cars = 1 + Math.floor(rng() * (2 + diff * 2));
        const len = trainLength(cars);
        out.obstacles.push(this.obstacle('train', lane, d, len, 0, cars));
        this.structs.push({ lane, start: d, end: d + len, top: O.trainHeight, ramp: false });
        this.busy[i] = d + len;
        this.reserved[i] = d + len;
        if (len >= 20 && rng() < 0.4) {
          for (let cd = d + 2; cd < d + len - 1; cd += GAME.coins.spacing) out.coins.push(this.coin(lane, cd, O.trainHeight + 0.9));
        }
      } else if (kind === 'moving') {
        movingThisRow++;
        const fast = rng() < 0.3 + 0.4 * diff;
        const k = fast ? 0.55 + rng() * 0.2 : 0.22 + rng() * 0.12;
        const cars = 1 + Math.floor(rng() * 2.5);
        const len = trainLength(cars);
        const o = this.obstacle('train', lane, d, len, k, cars);
        o.variant = fast ? 4 : 5;
        out.obstacles.push(o);
        this.busy[i] = d + len / (1 + k);
        this.reserved[i] = d + len + k * (G.aheadDistance + 60);
      } else {
        const depthK = OBSTACLE_DEPTH[kind];
        out.obstacles.push(this.obstacle(kind, lane, d, depthK));
        this.busy[i] = d + depthK;
        this.reserved[i] = d + depthK;
      }
    }

    this.lastRowD = d;
    this.nextRowD = nextD;
  }
}
