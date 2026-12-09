import { GAME, LANE_X, powerUpDuration, speedAt, type PowerUpType } from '../../config/gameConfig';
import { TrackGenerator } from './TrackGenerator';
import type { Coin, GameEvent, InputState, Obstacle, PowerUpPickup, RunStatsSnapshot } from './types';

const P = GAME.player;
const O = GAME.obstacles;
const POWER_TYPES: PowerUpType[] = ['magnet', 'jetpack', 'double', 'sneakers', 'shield'];

export interface PlayerState {
  d: number;
  x: number;
  y: number;
  vy: number;
  lane: number;
  targetLane: number;
  prevLane: number;
  grounded: boolean;
  rolling: boolean;
  rollTimer: number;
  rollCooldown: number;
  coyote: number;
  jumpBuffer: number;
  stumbleTimer: number;
  graceTimer: number;
  crashed: boolean;
  /** für Animation: 0…1 Fortschritt im Sprung */
  airTime: number;
  superJump: boolean;
}

export interface RunOptions {
  seed?: number;
  upgradeLevels?: Partial<Record<PowerUpType, number>>;
  hoverboards?: number;
  baseMultiplier?: number;
  recordPlan?: boolean;
}

interface Box {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minD: number;
  maxD: number;
}

/** Vorderkante eines (ggf. fahrenden) Hindernisses bei Spielerdistanz p */
export function frontAt(o: Obstacle, p: number): number {
  return o.k > 0 ? o.start + o.k * (o.start - p) : o.start;
}

/**
 * Komplette, renderer-unabhängige Spiellogik eines Laufs.
 * Wird von der 3D-Engine jede Frame aufgerufen und im Test headless simuliert.
 */
export class RunSimulation {
  readonly gen: TrackGenerator;
  obstacles: Obstacle[] = [];
  coins: Coin[] = [];
  powerups: PowerUpPickup[] = [];
  events: GameEvent[] = [];

  player: PlayerState;
  speed: number = GAME.speed.start;
  time = 0;
  score = 0;
  baseMultiplier: number;
  hoverboards: number;
  hoverboardTimer = 0;
  powerTimers: Record<PowerUpType, number> = { magnet: 0, jetpack: 0, double: 0, sneakers: 0, shield: 0 };
  powerDurations: Record<PowerUpType, number> = { magnet: 1, jetpack: 1, double: 1, sneakers: 1, shield: 1 };
  stats: RunStatsSnapshot = { coins: 0, distance: 0, jumps: 0, rolls: 0, dodges: 0, powerups: 0, score: 0, hoverboards: 0, roofs: 0 };

  private levels: Partial<Record<PowerUpType, number>>;
  private ground = 0;
  get groundY(): number {
    return this.ground;
  }
  private prev: { x: number; y: number; d: number; h: number } = { x: 0, y: 0, d: 0, h: P.height };
  private bounceImmunity = 0;
  private wasOnRoof = false;

  constructor(opts: RunOptions = {}) {
    this.gen = new TrackGenerator(opts.seed ?? (Date.now() ^ (Math.random() * 1e9)));
    this.gen.recordPlan = !!opts.recordPlan;
    this.levels = opts.upgradeLevels ?? {};
    this.hoverboards = opts.hoverboards ?? 0;
    this.baseMultiplier = Math.max(1, opts.baseMultiplier ?? 1);
    this.player = {
      d: 0, x: 0, y: 0, vy: 0, lane: 0, targetLane: 0, prevLane: 0,
      grounded: true, rolling: false, rollTimer: 0, rollCooldown: 0, coyote: 0, jumpBuffer: 0,
      stumbleTimer: 0, graceTimer: 0, crashed: false, airTime: 0, superJump: false,
    };
    const out = { obstacles: this.obstacles, coins: this.coins, powerups: this.powerups };
    this.gen.seedStart(out);
    this.gen.generate(0, out);
  }

  get multiplier(): number {
    return this.baseMultiplier * (this.powerTimers.double > 0 ? 2 : 1);
  }

  get playerHeight(): number {
    return this.player.rolling ? P.rollHeight : P.height;
  }

  get hoverboardActive(): boolean {
    return this.hoverboardTimer > 0;
  }

  get shielded(): boolean {
    return this.powerTimers.shield > 0;
  }

  /* -------------------------------------------------------------- */
  /* Öffentliche Aktionen                                            */
  /* -------------------------------------------------------------- */

  activateMegaStart(duration: number) {
    this.startPower('jetpack', duration);
  }

  /* -------------------------------------------------------------- */
  /* Hauptupdate                                                     */
  /* -------------------------------------------------------------- */

  update(dt: number, input: InputState) {
    this.events.length = 0;
    const p = this.player;
    if (p.crashed) return;
    dt = Math.min(dt, 1 / 30);
    this.time += dt;

    this.handleInput(input);

    // Unterschritte verhindern das "Durchtunneln" dünner Hindernisse bei hohem Tempo
    this.speed = speedAt(p.d);
    const steps = Math.max(1, Math.ceil((this.speed * dt) / 0.25));
    const h = dt / steps;
    for (let i = 0; i < steps && !p.crashed; i++) this.step(h);

    this.updateTimers(dt);
    if (!p.crashed) this.updatePickups(dt);
    this.gen.generate(p.d, { obstacles: this.obstacles, coins: this.coins, powerups: this.powerups });
    this.cleanup();
    this.stats.distance = Math.floor(p.d);
    this.stats.score = Math.floor(this.score);
  }

  private handleInput(input: InputState) {
    const p = this.player;
    if (input.left) this.changeLane(-1);
    if (input.right) this.changeLane(1);
    if (input.jump) {
      if (!this.tryJump()) p.jumpBuffer = P.jumpBuffer;
    }
    if (input.roll) this.tryRoll();
    if (input.hoverboard) this.tryHoverboard();
  }

  private changeLane(dir: number) {
    const p = this.player;
    const next = Math.max(-1, Math.min(1, p.targetLane + dir));
    if (next === p.targetLane) return;
    p.prevLane = p.targetLane;
    p.targetLane = next;
    this.events.push({ type: 'laneChange', dir });
  }

  private tryJump(): boolean {
    const p = this.player;
    if (this.powerTimers.jetpack > 0) return false;
    if (!(p.grounded || p.coyote > 0)) return false;
    const apex = this.powerTimers.sneakers > 0 ? P.superJumpApex : P.jumpApex;
    p.vy = Math.sqrt(2 * P.gravity * apex);
    p.grounded = false;
    p.coyote = 0;
    p.jumpBuffer = 0;
    p.rolling = false;
    p.rollTimer = 0;
    p.airTime = 0;
    p.superJump = apex > P.jumpApex;
    this.stats.jumps++;
    this.events.push({ type: 'jump', super: p.superJump });
    return true;
  }

  private tryRoll() {
    const p = this.player;
    if (this.powerTimers.jetpack > 0) return;
    if (p.rollCooldown > 0 && p.grounded) return;
    if (!p.grounded) p.vy = Math.min(p.vy, -P.fastFallSpeed);
    p.jumpBuffer = 0;
    p.rolling = true;
    p.rollTimer = P.rollDuration;
    this.stats.rolls++;
    this.events.push({ type: 'roll' });
  }

  private tryHoverboard() {
    if (this.hoverboardTimer > 0 || this.hoverboards <= 0 || this.player.crashed) return;
    this.hoverboards--;
    this.hoverboardTimer = GAME.hoverboard.duration;
    this.stats.hoverboards++;
    this.events.push({ type: 'hoverboardOn' });
  }

  private startPower(type: PowerUpType, duration?: number) {
    const dur = duration ?? powerUpDuration(type, this.levels[type] ?? 0);
    this.powerTimers[type] = dur;
    this.powerDurations[type] = dur;
    if (type === 'jetpack') {
      const p = this.player;
      p.rolling = false;
      p.rollTimer = 0;
      this.spawnSkyCoins(p.d + 14, p.d + speedAt(p.d) * dur - 8);
    }
    this.events.push({ type: 'powerup', power: type });
  }

  private spawnSkyCoins(from: number, to: number) {
    let lane = this.player.targetLane;
    let nextSwitch = from + 20;
    for (let d = from; d < to; d += GAME.coins.spacing) {
      if (d > nextSwitch) {
        const options = [lane - 1, lane + 1].filter((l) => l >= -1 && l <= 1);
        lane = options[Math.floor(Math.random() * options.length)];
        nextSwitch = d + 18 + Math.random() * 14;
      }
      this.coins.push({
        id: this.gen.newId(), lane, d, y: P.jetpackHeight + 0.75, x: LANE_X(lane),
        collected: false, attracted: false, sky: true,
      });
    }
  }

  /* -------------------------------------------------------------- */

  private step(h: number) {
    const p = this.player;
    this.prev.x = p.x;
    this.prev.y = p.y;
    this.prev.d = p.d;
    this.prev.h = this.playerHeight;

    p.d += this.speed * h;
    this.updateObstacles();

    // Spurwechsel
    const tx = LANE_X(p.targetLane);
    const maxDx = (GAME.laneWidth / P.laneSwitchTime) * h;
    const dx = tx - p.x;
    p.x += Math.abs(dx) <= maxDx ? dx : Math.sign(dx) * maxDx;
    p.lane = Math.round(p.x / GAME.laneWidth);

    // Rollen
    if (p.rollTimer > 0) {
      p.rollTimer -= h;
      if (p.rollTimer <= 0) {
        p.rolling = false;
        p.rollCooldown = P.rollCooldown;
      }
    }
    if (p.rollCooldown > 0) p.rollCooldown -= h;

    // Vertikal
    if (this.powerTimers.jetpack > 0) {
      p.y += (P.jetpackHeight - p.y) * Math.min(1, h * 3.5);
      p.vy = 0;
      p.grounded = false;
    } else {
      const wasGrounded = p.grounded;
      p.vy -= P.gravity * (p.rolling && !p.grounded ? 1.6 : 1) * h;
      p.y += p.vy * h;
      p.airTime += h;
      this.ground = this.groundHeight();
      if (p.y <= this.ground) {
        const landed = !wasGrounded;
        p.y = this.ground;
        p.vy = 0;
        p.grounded = true;
        p.coyote = P.coyoteTime;
        if (landed) {
          const roof = this.ground > 2;
          this.events.push({ type: 'land', roof });
          if (p.jumpBuffer > 0) this.tryJump();
        }
      } else if (wasGrounded && p.y - this.ground > 0.05) {
        // über eine Kante gelaufen
        p.grounded = false;
        p.airTime = 0;
      }
      if (p.grounded) p.airTime = 0;
      const onRoof = p.grounded && this.ground > 2;
      if (onRoof && !this.wasOnRoof) this.stats.roofs++;
      this.wasOnRoof = onRoof;
      if (!p.grounded && p.coyote > 0) p.coyote -= h;
      if (p.jumpBuffer > 0) p.jumpBuffer -= h;
    }

    this.collide();

    // Punkte für Distanz
    this.score += this.speed * h * GAME.score.perMeter * this.multiplier;
  }

  private updateObstacles() {
    const p = this.player;
    for (const o of this.obstacles) {
      o.front = frontAt(o, p.d);
      if (o.passed || o.kind === 'ramp') continue;
      const ahead = o.front - p.d;
      if (ahead > 0 && ahead < 18 && Math.abs(p.x - LANE_X(o.lane)) < 1.25) o.threatened = true;
      if (o.front + o.length < p.d - P.halfDepth) {
        o.passed = true;
        if (o.threatened && !o.destroyed) {
          this.stats.dodges++;
          this.score += GAME.score.dodgeBonus * this.multiplier;
          this.events.push({ type: 'dodge', obstacle: o });
        }
      }
    }
  }

  private groundHeight(): number {
    const p = this.player;
    let g = 0;
    const limit = p.y + P.stepTolerance;
    for (const o of this.obstacles) {
      if (o.destroyed) continue;
      if (o.front > p.d + 2 || o.front + o.length < p.d - 2) continue;
      if (Math.abs(p.x - LANE_X(o.lane)) > O.halfWidth + 0.15) continue;
      if (p.d < o.front - 0.2 || p.d > o.front + o.length + 0.3) continue;
      let top = -1;
      if (o.kind === 'train') top = O.trainHeight;
      else if (o.kind === 'barrier') top = O.barrierHeight;
      else if (o.kind === 'ramp') top = O.trainHeight * Math.max(0, Math.min(1, (p.d - o.front) / o.length));
      if (top >= 0 && top <= limit && top > g) g = top;
    }
    return g;
  }

  private obstacleBox(o: Obstacle, front: number, out: Box): boolean {
    const lx = LANE_X(o.lane);
    const f = O.forgiveness;
    let w: number = O.halfWidth;
    let minY = 0;
    let maxY = 0;
    switch (o.kind) {
      case 'hurdle': maxY = O.hurdleHeight; break;
      case 'overhead': minY = O.overheadBottom; maxY = O.overheadTop; break;
      case 'barrier': maxY = O.barrierHeight; break;
      case 'train': maxY = O.trainHeight; w = 1.15; break;
      default: return false;
    }
    out.minX = lx - w + f;
    out.maxX = lx + w - f;
    out.minY = minY > 0 ? minY + f : 0;
    out.maxY = maxY - f;
    out.minD = front + f * 0.5;
    out.maxD = front + o.length - f * 0.5;
    return true;
  }

  private box: Box = { minX: 0, maxX: 0, minY: 0, maxY: 0, minD: 0, maxD: 0 };
  private boxPrev: Box = { minX: 0, maxX: 0, minY: 0, maxY: 0, minD: 0, maxD: 0 };

  private collide() {
    const p = this.player;
    if (this.powerTimers.jetpack > 0 && p.y > O.trainHeight + 0.5) return;
    const hw = P.halfWidth;
    const hd = P.halfDepth;
    const ph = this.playerHeight;
    for (const o of this.obstacles) {
      if (o.destroyed) continue;
      if (o.front > p.d + 3 || o.front + o.length < p.d - 3) continue;

      if (o.kind === 'ramp') {
        // seitlich gegen eine hohe Rampe → abprallen
        const lx = LANE_X(o.lane);
        if (Math.abs(p.x - lx) < O.halfWidth + hw - 0.2 && p.d > o.front && p.d < o.front + o.length) {
          const rh = O.trainHeight * ((p.d - o.front) / o.length);
          if (p.y < rh - 0.6 && Math.abs(this.prev.x - lx) >= O.halfWidth + hw - 0.2) this.lateral(o, lx);
        }
        continue;
      }

      const b = this.box;
      if (!this.obstacleBox(o, o.front, b)) continue;
      const overlapX = p.x + hw > b.minX && p.x - hw < b.maxX;
      const overlapD = p.d + hd > b.minD && p.d - hd < b.maxD;
      const overlapY = p.y + ph > b.minY && p.y < b.maxY;
      if (!(overlapX && overlapD && overlapY)) continue;

      const walkable = o.kind === 'train' || o.kind === 'barrier';
      if (walkable && p.y >= b.maxY + O.forgiveness - P.stepTolerance) continue;

      const bp = this.boxPrev;
      this.obstacleBox(o, frontAt(o, this.prev.d), bp);
      const pX = this.prev.x + hw > bp.minX && this.prev.x - hw < bp.maxX;
      const pD = this.prev.d + hd > bp.minD && this.prev.d - hd < bp.maxD;

      if (pD && !pX) {
        this.lateral(o, LANE_X(o.lane));
        continue;
      }
      if (this.bounceImmunity > 0 && pD) continue;
      this.hit(o);
      if (p.crashed) return;
    }
  }

  private lateral(o: Obstacle, lx: number) {
    const p = this.player;
    const w = o.kind === 'train' ? 1.15 : O.halfWidth;
    const fromLeft = this.prev.x < lx;
    p.x = fromLeft ? lx - w + O.forgiveness - P.halfWidth - 0.02 : lx + w - O.forgiveness + P.halfWidth + 0.02;
    p.targetLane = Math.max(-1, Math.min(1, o.lane + (fromLeft ? -1 : 1)));
    p.prevLane = p.targetLane;
    this.bounceImmunity = 0.25;
    if (p.stumbleTimer > 0 && !(this.hoverboardActive || this.shielded || p.graceTimer > 0)) {
      this.crash(o);
      return;
    }
    p.stumbleTimer = P.stumbleWindow;
    this.events.push({ type: 'stumble' });
  }

  private hit(o: Obstacle) {
    const p = this.player;
    if (p.graceTimer > 0) {
      o.destroyed = true;
      this.events.push({ type: 'smash', obstacle: o, by: 'grace' });
      return;
    }
    if (this.powerTimers.shield > 0) {
      o.destroyed = true;
      this.powerTimers.shield = 0;
      p.graceTimer = P.postHitGrace;
      this.events.push({ type: 'smash', obstacle: o, by: 'shield' });
      this.events.push({ type: 'powerupEnd', power: 'shield' });
      return;
    }
    if (this.hoverboardTimer > 0) {
      o.destroyed = true;
      this.hoverboardTimer = 0;
      p.graceTimer = P.postHitGrace;
      this.events.push({ type: 'smash', obstacle: o, by: 'hoverboard' });
      this.events.push({ type: 'hoverboardOff', broken: true });
      return;
    }
    this.crash(o);
  }

  private crash(o: Obstacle | null) {
    const p = this.player;
    p.crashed = true;
    this.speed = 0;
    this.stats.score = Math.floor(this.score);
    this.events.push({ type: 'crash', obstacle: o });
  }

  private updateTimers(dt: number) {
    const p = this.player;
    if (p.stumbleTimer > 0) p.stumbleTimer -= dt;
    if (p.graceTimer > 0) p.graceTimer -= dt;
    if (this.bounceImmunity > 0) this.bounceImmunity -= dt;
    if (this.hoverboardTimer > 0) {
      this.hoverboardTimer -= dt;
      if (this.hoverboardTimer <= 0) {
        this.hoverboardTimer = 0;
        this.events.push({ type: 'hoverboardOff', broken: false });
      }
    }
    for (const t of POWER_TYPES) {
      if (this.powerTimers[t] <= 0) continue;
      this.powerTimers[t] -= dt;
      if (this.powerTimers[t] <= 0) {
        this.powerTimers[t] = 0;
        if (t === 'jetpack') {
          p.graceTimer = Math.max(p.graceTimer, GAME.player.postJetpackGrace);
          p.vy = 0;
        }
        this.events.push({ type: 'powerupEnd', power: t });
      }
    }
  }

  private updatePickups(dt: number) {
    const p = this.player;
    const cy = p.y + this.playerHeight * 0.5;
    const magnet = this.powerTimers.magnet > 0;
    const mr = GAME.coins.magnetRadius;
    for (const c of this.coins) {
      if (c.collected) continue;
      const ahead = c.d - p.d;
      if (ahead > mr + 2 || (ahead < -3 && !c.attracted)) continue;
      if (magnet && !c.attracted && ahead < mr && ahead > -2 && (!c.sky || this.powerTimers.jetpack > 0)) c.attracted = true;
      if (c.attracted) {
        const k = Math.min(1, dt * 14);
        c.x += (p.x - c.x) * k;
        c.y += (cy - c.y) * k;
        c.d += (p.d - c.d) * k;
      }
      const dx = Math.abs(c.x - p.x);
      const dy = Math.abs(c.y - cy);
      const dd = Math.abs(c.d - p.d);
      if (dx < 0.9 && dy < this.playerHeight * 0.5 + 0.55 && dd < 0.9) {
        c.collected = true;
        this.stats.coins++;
        this.score += GAME.score.perCoin * this.multiplier;
        this.events.push({ type: 'coin', x: c.x, y: c.y, d: c.d });
      }
    }
    for (const u of this.powerups) {
      if (u.collected) continue;
      if (Math.abs(u.d - p.d) > 1.2) continue;
      if (Math.abs(LANE_X(u.lane) - p.x) < 1.1 && Math.abs(u.y - cy) < 1.6) {
        u.collected = true;
        this.stats.powerups++;
        this.startPower(u.type);
      }
    }
  }

  private cleanup() {
    const d = this.player.d;
    const behind = GAME.generation.behindDistance;
    compact(this.obstacles, (o) => o.front + o.length > d - behind);
    compact(this.coins, (c) => !c.collected && c.d > d - 8);
    compact(this.powerups, (u) => !u.collected && u.d > d - 8);
  }
}

function compact<T>(arr: T[], keep: (v: T) => boolean) {
  let w = 0;
  for (let r = 0; r < arr.length; r++) {
    const v = arr[r];
    if (keep(v)) arr[w++] = v;
  }
  arr.length = w;
}
