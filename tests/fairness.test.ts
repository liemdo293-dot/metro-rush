import { describe, expect, it } from 'vitest';
import { RunSimulation } from '../src/engine/logic/RunSimulation';
import type { InputState } from '../src/engine/logic/types';

interface BotResult {
  distance: number;
  crashed: boolean;
  stumbles: number;
  coins: number;
  jumps: number;
  rolls: number;
  powerups: number;
  crashInfo?: string;
}

/** Bot, der ausschließlich dem vom Generator garantierten Pfad folgt. */
function runBot(seed: number, maxDistance: number, usePowerups = true): BotResult {
  const sim = new RunSimulation({ seed, recordPlan: true, upgradeLevels: { jetpack: 2, sneakers: 3 } });
  const input: InputState = { left: false, right: false, jump: false, roll: false, hoverboard: false };
  const dt = 1 / 60;
  let idx = 0;
  let stumbles = 0;
  let crashInfo: string | undefined;
  let steps = 0;
  while (sim.player.d < maxDistance && !sim.player.crashed && steps < 400_000) {
    steps++;
    input.left = input.right = input.jump = input.roll = false;
    const p = sim.player;
    const plan = sim.gen.plan;
    while (idx < plan.length - 1 && plan[idx].d <= p.d - 2.0) idx++;
    const row = plan[idx];
    if (row) {
      if (p.targetLane < row.lane) input.right = true;
      else if (p.targetLane > row.lane) input.left = true;
      const dist = row.d - p.d;
      if (row.action === 'jump' && p.grounded && dist < 4.2 && dist > 1.5) input.jump = true;
      if (row.action === 'roll' && !p.rolling && dist < 5.5 && dist > 1.2) input.roll = true;
    }
    if (!usePowerups) {
      for (const u of sim.powerups) u.collected = true;
    }
    sim.update(dt, input);
    for (const e of sim.events) {
      if (e.type === 'stumble') stumbles++;
      if (e.type === 'crash') {
        const o = e.obstacle;
        crashInfo = o
          ? `crash at d=${p.d.toFixed(1)} y=${p.y.toFixed(2)} x=${p.x.toFixed(2)} lane=${p.targetLane} rolling=${p.rolling} into ${o.kind} lane=${o.lane} start=${o.start.toFixed(1)} front=${o.front.toFixed(1)} len=${o.length.toFixed(1)} k=${o.k.toFixed(2)} row=${JSON.stringify(row)} jet=${sim.powerTimers.jetpack.toFixed(2)} sneak=${sim.powerTimers.sneakers.toFixed(2)}`
          : `crash (stumble) at d=${p.d.toFixed(1)}`;
      }
    }
  }
  return {
    distance: sim.player.d,
    crashed: sim.player.crashed,
    stumbles,
    coins: sim.stats.coins,
    jumps: sim.stats.jumps,
    rolls: sim.stats.rolls,
    powerups: sim.stats.powerups,
    crashInfo,
  };
}

describe('Faire Hindernisgenerierung', () => {
  const seeds = [1, 7, 42, 1337, 2024, 99991, 123456, 777];
  for (const seed of seeds) {
    it(`Bot überlebt 25 km auf dem garantierten Pfad (Seed ${seed})`, () => {
      const r = runBot(seed, 25_000);
      expect(r.crashInfo ?? 'ok').toBe('ok');
      expect(r.crashed).toBe(false);
      expect(r.stumbles).toBe(0);
      expect(r.distance).toBeGreaterThanOrEqual(25_000);
      expect(r.coins).toBeGreaterThan(500);
      expect(r.jumps).toBeGreaterThan(20);
      expect(r.rolls).toBeGreaterThan(20);
    });
  }

  it('Bot überlebt auch ohne Power-ups (Seed 5150)', () => {
    const r = runBot(5150, 25_000, false);
    expect(r.crashInfo ?? 'ok').toBe('ok');
    expect(r.stumbles).toBe(0);
  });
});

describe('Kernmechaniken', () => {
  const idle: InputState = { left: false, right: false, jump: false, roll: false, hoverboard: false };

  it('alle drei Spuren sind erreichbar', () => {
    const sim = new RunSimulation({ seed: 3 });
    sim.update(1 / 60, { ...idle, left: true });
    for (let i = 0; i < 30; i++) sim.update(1 / 60, idle);
    expect(sim.player.x).toBeCloseTo(-2.6, 3);
    sim.update(1 / 60, { ...idle, right: true });
    sim.update(1 / 60, { ...idle, right: true });
    for (let i = 0; i < 30; i++) sim.update(1 / 60, idle);
    expect(sim.player.x).toBeCloseTo(2.6, 3);
  });

  it('Sprung erreicht die konfigurierte Höhe und landet sauber', () => {
    const sim = new RunSimulation({ seed: 3 });
    sim.update(1 / 60, { ...idle, jump: true });
    let maxY = 0;
    let landed = false;
    for (let i = 0; i < 90; i++) {
      sim.update(1 / 60, idle);
      maxY = Math.max(maxY, sim.player.y);
      if (sim.events.some((e) => e.type === 'land')) landed = true;
    }
    expect(maxY).toBeGreaterThan(1.9);
    expect(maxY).toBeLessThan(2.3);
    expect(landed).toBe(true);
    expect(sim.player.y).toBe(0);
  });

  it('Rollen verkleinert die Hitbox für eine definierte Dauer', () => {
    const sim = new RunSimulation({ seed: 3 });
    sim.update(1 / 60, { ...idle, roll: true });
    expect(sim.playerHeight).toBeLessThan(1);
    for (let i = 0; i < 45; i++) sim.update(1 / 60, idle);
    expect(sim.playerHeight).toBeGreaterThan(1.5);
  });

  it('Frontalkollision mit einem Zug beendet den Lauf, Schutzschild verhindert sie einmalig', () => {
    for (const shield of [false, true]) {
      const sim = new RunSimulation({ seed: 3 });
      sim.obstacles.length = 0;
      sim.coins.length = 0;
      sim.obstacles.push({
        id: 9999, kind: 'train', lane: 0, start: 20, length: 10, k: 0, cars: 1, variant: 0,
        front: 20, passed: false, threatened: false, destroyed: false,
      });
      if (shield) sim.powerTimers.shield = 10;
      let crashed = false;
      for (let i = 0; i < 120 && !crashed; i++) {
        sim.update(1 / 60, idle);
        crashed = sim.player.crashed;
      }
      expect(crashed).toBe(!shield);
    }
  });

  it('Münzen werden eingesammelt und zählen Punkte', () => {
    const sim = new RunSimulation({ seed: 11 });
    for (let i = 0; i < 240; i++) sim.update(1 / 60, idle);
    expect(sim.stats.coins).toBeGreaterThan(5);
    expect(sim.score).toBeGreaterThan(sim.player.d);
  });

  it('Hoverboard wird verbraucht und schützt vor einem Crash', () => {
    const sim = new RunSimulation({ seed: 3, hoverboards: 1 });
    sim.obstacles.length = 0;
    sim.obstacles.push({
      id: 9998, kind: 'barrier', lane: 0, start: 25, length: 1.2, k: 0, cars: 1, variant: 0,
      front: 25, passed: false, threatened: false, destroyed: false,
    });
    sim.update(1 / 60, { ...idle, hoverboard: true });
    expect(sim.hoverboards).toBe(0);
    expect(sim.hoverboardActive).toBe(true);
    for (let i = 0; i < 120; i++) sim.update(1 / 60, idle);
    expect(sim.player.crashed).toBe(false);
    expect(sim.hoverboardActive).toBe(false);
  });
});
