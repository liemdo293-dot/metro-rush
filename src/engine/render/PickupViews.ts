import * as THREE from 'three';
import { POWERUP_META, type PowerUpType } from '../../config/gameConfig';
import type { Coin, PowerUpPickup } from '../logic/types';
import { LANE_X } from '../../config/gameConfig';
import { glow, textBadgeTexture, toon } from './materials';

const MAX_COINS = 450;

/** Alle Münzen in einem einzigen InstancedMesh → 1 Draw Call */
export class CoinViews {
  readonly mesh: THREE.InstancedMesh;
  private dummy = new THREE.Object3D();

  constructor() {
    const geo = new THREE.CylinderGeometry(0.42, 0.42, 0.11, 22);
    geo.rotateX(Math.PI / 2);
    const mat = toon('#ffc93c', { emissive: '#ff9f1c', emissiveIntensity: 0.35, key: 'coin' });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX_COINS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    // Innerer Ring als zweites Instanced-Detail wäre teurer – stattdessen ein Prägering per Geometrie
    const ring = new THREE.TorusGeometry(0.3, 0.035, 6, 20);
    const ringMesh = new THREE.InstancedMesh(ring, toon('#fff1a8', { key: 'coinring' }), MAX_COINS);
    ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ringMesh.frustumCulled = false;
    ringMesh.count = 0;
    this.ring = ringMesh;
  }

  readonly ring: THREE.InstancedMesh;

  update(coins: Coin[], playerD: number, time: number) {
    let n = 0;
    const d = this.dummy;
    for (const c of coins) {
      if (c.collected) continue;
      const ahead = c.d - playerD;
      if (ahead > 200 || (ahead < -1.2 && !c.attracted)) continue;
      if (n >= MAX_COINS) break;
      d.position.set(c.x, c.y, -c.d);
      d.rotation.set(0, time * 3.2 + c.d * 0.15, 0);
      const s = c.attracted ? 0.8 : 1;
      d.scale.set(s, s, s);
      d.updateMatrix();
      this.mesh.setMatrixAt(n, d.matrix);
      this.ring.setMatrixAt(n, d.matrix);
      n++;
    }
    this.mesh.count = n;
    this.ring.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.ring.instanceMatrix.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */

function buildPowerUpModel(type: PowerUpType): THREE.Group {
  const g = new THREE.Group();
  const color = POWERUP_META[type].color;
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  switch (type) {
    case 'magnet': {
      const red = toon('#ef4444');
      const arc = add(new THREE.TorusGeometry(0.32, 0.12, 8, 18, Math.PI), red, 0, 0.05, 0);
      arc.rotation.z = Math.PI;
      for (const s of [-1, 1]) {
        add(new THREE.CylinderGeometry(0.12, 0.12, 0.3, 10), red, s * 0.32, 0.2, 0);
        add(new THREE.CylinderGeometry(0.125, 0.125, 0.14, 10), toon('#e5e7eb'), s * 0.32, 0.41, 0);
      }
      break;
    }
    case 'jetpack': {
      const body = toon('#f59e0b');
      for (const s of [-1, 1]) {
        add(new THREE.CapsuleGeometry(0.15, 0.35, 4, 10), body, s * 0.18, 0, 0);
        add(new THREE.ConeGeometry(0.12, 0.2, 10), glow('#fb923c'), s * 0.18, -0.38, 0).rotation.x = Math.PI;
      }
      add(new THREE.BoxGeometry(0.2, 0.4, 0.18), toon('#334155'), 0, 0, -0.05);
      break;
    }
    case 'double': {
      const box = add(new THREE.BoxGeometry(0.62, 0.62, 0.62), toon('#ffffff', { map: textBadgeTexture('2x', '#8b5cf6', '#ffffff'), key: 'twox' }));
      box.rotation.set(0.3, 0.5, 0);
      break;
    }
    case 'sneakers': {
      const shoe = toon('#22c55e');
      add(new THREE.BoxGeometry(0.34, 0.2, 0.62), shoe, 0, -0.05, 0);
      add(new THREE.BoxGeometry(0.34, 0.3, 0.3), shoe, 0, 0.18, -0.14);
      add(new THREE.BoxGeometry(0.36, 0.07, 0.66), toon('#ffffff'), 0, -0.17, 0);
      for (const s of [-1, 1]) {
        const wing = add(new THREE.ConeGeometry(0.1, 0.4, 4), toon('#fef08a'), s * 0.24, 0.2, -0.1);
        wing.rotation.z = s * -1.2;
      }
      break;
    }
    case 'shield': {
      add(new THREE.IcosahedronGeometry(0.28, 0), toon('#38bdf8', { emissive: '#0ea5e9', emissiveIntensity: 0.5, key: 'shieldcore' }));
      const bubble = add(new THREE.SphereGeometry(0.45, 16, 12), glow('#7dd3fc', 0.35));
      bubble.castShadow = false;
      break;
    }
  }
  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.04, 6, 32), glow(color, 0.85));
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = -0.7;
  g.add(ringMesh);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(0.62, 24), glow(color, 0.25));
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.69;
  g.add(halo);
  return g;
}

export class PowerUpViews {
  readonly root = new THREE.Group();
  private pools = new Map<PowerUpType, THREE.Group[]>();
  private assigned = new Map<number, THREE.Group>();
  private stamp = new Map<number, number>();
  private frame = 0;

  clear() {
    for (const [id, g] of this.assigned) this.releaseGroup(id, g);
    this.assigned.clear();
  }

  update(pickups: PowerUpPickup[], playerD: number, time: number) {
    this.frame++;
    for (const u of pickups) {
      if (u.collected || u.d - playerD > 220 || u.d < playerD - 1.5) continue;
      let g = this.assigned.get(u.id);
      if (!g) {
        g = this.acquire(u.type);
        g.userData.type = u.type;
        this.assigned.set(u.id, g);
      }
      this.stamp.set(u.id, this.frame);
      g.position.set(LANE_X(u.lane), u.y + Math.sin(time * 3 + u.id) * 0.15, -u.d);
      g.rotation.y = time * 1.8;
    }
    for (const [id, g] of this.assigned) {
      if (this.stamp.get(id) !== this.frame) {
        this.releaseGroup(id, g);
        this.assigned.delete(id);
      }
    }
  }

  private releaseGroup(id: number, g: THREE.Group) {
    g.visible = false;
    this.pools.get(g.userData.type as PowerUpType)?.push(g);
    this.stamp.delete(id);
  }

  private acquire(type: PowerUpType): THREE.Group {
    let pool = this.pools.get(type);
    if (!pool) {
      pool = [];
      this.pools.set(type, pool);
    }
    let g = pool.pop();
    if (!g) {
      g = buildPowerUpModel(type);
      this.root.add(g);
    }
    g.visible = true;
    return g;
  }
}

export { buildPowerUpModel };
