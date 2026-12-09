import * as THREE from 'three';
import { GAME, LANE_X } from '../../config/gameConfig';
import type { Obstacle } from '../logic/types';
import { MeshBuilder, wedgeGeometry } from './MeshBuilder';
import { glow, signTexture, stripeTexture, toon } from './materials';

const O = GAME.obstacles;
const CAR = O.trainCarLength;

const TRAIN_COLORS: { body: string; stripe: string; door: string }[] = [
  { body: '#e8eef7', stripe: '#2563eb', door: '#93c5fd' },
  { body: '#fff1dc', stripe: '#e11d48', door: '#fda4af' },
  { body: '#d9f99d', stripe: '#15803d', door: '#86efac' },
  { body: '#e2e8f0', stripe: '#f97316', door: '#fdba74' },
  { body: '#fde047', stripe: '#111827', door: '#fef9c3' }, // Express (schnell)
  { body: '#c4b5fd', stripe: '#6d28d9', door: '#ede9fe' }, // Bummelzug (langsam)
];

interface View {
  key: string;
  group: THREE.Group;
  blink?: THREE.Object3D[];
}

/**
 * Hindernis-Darstellung mit Object Pooling: jedes Modell wird einmal gebaut,
 * zu wenigen Meshes verschmolzen und danach immer wieder verwendet.
 */
export class ObstacleViews {
  readonly root = new THREE.Group();
  private pools = new Map<string, View[]>();
  private assigned = new Map<number, View[]>();
  private stamps = new Map<number, number>();
  private frame = 0;
  private shadows: boolean;

  constructor(shadows: boolean) {
    this.shadows = shadows;
  }

  setShadows(on: boolean) {
    this.shadows = on;
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = on;
    });
  }

  /** baut häufige Modelle vorab, damit es im Spiel nicht ruckelt */
  prewarm() {
    const keys: string[] = [];
    for (let v = 0; v < 6; v++) keys.push(`cab${v}`, `cab${v}`, `car${v}`, `car${v}`);
    for (let v = 0; v < 2; v++) keys.push(`hurdle${v}`, `hurdle${v}`, `overhead${v}`, `overhead${v}`);
    for (let v = 0; v < 3; v++) keys.push(`barrier${v}`, `barrier${v}`);
    keys.push('ramp', 'ramp');
    const tmp = keys.map((k) => this.acquire(k));
    tmp.forEach((v) => this.release(v));
  }

  clear() {
    for (const views of this.assigned.values()) views.forEach((v) => this.release(v));
    this.assigned.clear();
    this.stamps.clear();
  }

  update(obstacles: Obstacle[], playerD: number, time: number) {
    this.frame++;
    for (const o of obstacles) {
      if (o.destroyed) continue;
      if (o.front - playerD > 265 || o.front + o.length < playerD - 30) continue;
      let views = this.assigned.get(o.id);
      if (!views) {
        views = this.create(o);
        this.assigned.set(o.id, views);
      }
      this.stamps.set(o.id, this.frame);
      this.place(o, views, time);
    }
    for (const [id, views] of this.assigned) {
      if (this.stamps.get(id) !== this.frame) {
        views.forEach((v) => this.release(v));
        this.assigned.delete(id);
        this.stamps.delete(id);
      }
    }
  }

  private create(o: Obstacle): View[] {
    switch (o.kind) {
      case 'train': {
        const views: View[] = [];
        const v = Math.min(5, o.variant);
        for (let i = 0; i < o.cars; i++) views.push(this.acquire(i === 0 ? `cab${v}` : `car${v}`));
        return views;
      }
      case 'hurdle':
        return [this.acquire(`hurdle${o.variant % 2}`)];
      case 'overhead':
        return [this.acquire(`overhead${o.variant % 2}`)];
      case 'barrier':
        return [this.acquire(`barrier${o.variant % 3}`)];
      case 'ramp':
        return [this.acquire('ramp')];
    }
  }

  private place(o: Obstacle, views: View[], time: number) {
    const x = LANE_X(o.lane);
    for (let i = 0; i < views.length; i++) {
      const g = views[i].group;
      g.position.set(x, 0, -(o.front + i * (CAR + O.trainGap)));
      g.updateMatrix();
      const blink = views[i].blink;
      if (blink) {
        const on = Math.sin(time * 8 + o.id) > 0;
        for (const b of blink) b.visible = on;
      }
    }
  }

  private acquire(key: string): View {
    let pool = this.pools.get(key);
    if (!pool) {
      pool = [];
      this.pools.set(key, pool);
    }
    let v = pool.pop();
    if (!v) v = this.build(key);
    v.group.visible = true;
    return v;
  }

  private release(v: View) {
    v.group.visible = false;
    this.pools.get(v.key)!.push(v);
  }

  /* -------------------------------------------------------------- */
  /* Modellbau                                                        */
  /* -------------------------------------------------------------- */

  private build(key: string): View {
    const b = new MeshBuilder();
    const extras: THREE.Object3D[] = [];
    let blink: THREE.Object3D[] | undefined;

    if (key.startsWith('cab') || key.startsWith('car')) {
      const v = Number(key.slice(3));
      this.buildCar(b, TRAIN_COLORS[v], key.startsWith('cab'), v);
    } else if (key.startsWith('hurdle')) {
      const v = Number(key.slice(6));
      const stripe = toon('#ffffff', { map: stripeTexture(v ? '#facc15' : '#ef4444', v ? '#111827' : '#ffffff'), key: `h${v}` });
      const leg = toon('#475569');
      for (const s of [-1, 1]) {
        b.box(leg, s * 1.0, 0.5, -0.25, 0.12, 1.0, 0.12);
        b.box(leg, s * 1.0, 0.05, -0.25, 0.2, 0.1, 0.55);
      }
      b.add(new THREE.BoxGeometry(1, 1, 1), stripe, 0, 0.78, -0.25, 2.2, 0.42, 0.1, 0, 0, 0, [3, 1]);
      b.box(toon('#e2e8f0'), 0, 0.35, -0.25, 2.0, 0.08, 0.08);
    } else if (key.startsWith('overhead')) {
      const v = Number(key.slice(8));
      const post = toon('#64748b');
      for (const s of [-1, 1]) {
        b.box(post, s * 1.22, 1.45, -0.2, 0.16, 2.9, 0.16);
        b.box(post, s * 1.22, 0.06, -0.2, 0.4, 0.12, 0.5);
      }
      const board = toon('#ffffff', { map: stripeTexture('#facc15', '#111827'), key: 'ovh' });
      b.add(new THREE.BoxGeometry(1, 1, 1), board, 0, 1.9, -0.2, 2.3, 1.6, 0.16, 0, 0, 0, [3, 2]);
      if (v === 1) {
        b.add(new THREE.PlaneGeometry(1.6, 0.42), toon('#ffffff', { map: signTexture('DUCKEN!', '#dc2626'), key: 'duck' }), 0, 1.9, -0.11);
      }
      const lamps = new MeshBuilder();
      for (const s of [-1, 1]) lamps.sphere(glow('#fb923c'), s * 1.22, 3.0, -0.2, 0.13);
      const lampGroup = lamps.build();
      extras.push(lampGroup);
      blink = [lampGroup];
    } else if (key.startsWith('barrier')) {
      const v = Number(key.slice(7));
      if (v === 0) {
        b.box(toon('#cbd5e1'), 0, 0.45, -0.6, 2.3, 0.9, 1.0);
        b.box(toon('#94a3b8'), 0, 0.05, -0.6, 2.4, 0.1, 1.2);
        const panel = toon('#ffffff', { map: stripeTexture('#f97316', '#ffffff'), key: 'bar' });
        b.add(new THREE.BoxGeometry(1, 1, 1), panel, 0, 1.6, -0.6, 2.25, 1.4, 0.18, 0, 0, 0, [3, 2]);
        for (const s of [-1, 1]) b.box(toon('#334155'), s * 1.05, 1.6, -0.6, 0.12, 1.5, 0.25);
        const lamps = new MeshBuilder();
        lamps.sphere(glow('#facc15'), 0, 2.45, -0.6, 0.14);
        const lg = lamps.build();
        extras.push(lg);
        blink = [lg];
      } else if (v === 1) {
        const wood = toon('#c08552');
        const woodDark = toon('#8b5a2b');
        for (const [x, y, s] of [[-0.56, 0.56, 1.1], [0.56, 0.56, 1.1], [-0.3, 1.72, 1.2], [0.62, 1.6, 0.9]] as [number, number, number][]) {
          b.box(wood, x, y, -0.6, s, s, 1.1);
          b.box(woodDark, x, y, -0.04, s * 0.9, 0.1, 0.03);
          b.box(woodDark, x, y, -0.04, 0.1, s * 0.9, 0.03);
        }
      } else {
        const cont = toon('#f97316');
        b.box(cont, 0, 1.2, -0.6, 2.25, 2.3, 1.2);
        for (let i = -2; i <= 2; i++) b.box(toon('#ea580c'), i * 0.45, 1.2, 0.02, 0.12, 2.1, 0.06);
        b.box(toon('#7c2d12'), 0, 2.4, -0.6, 2.35, 0.12, 1.3);
        b.add(new THREE.PlaneGeometry(1.5, 0.38), toon('#ffffff', { map: signTexture('BAUSTELLE', '#facc15', '#111827'), key: 'bau' }), 0, 1.75, 0.06);
      }
    } else if (key === 'ramp') {
      const metal = toon('#9ca3af');
      b.geometry(wedgeGeometry(O.rampLength, O.trainHeight, 2.2), metal, 0, 0, 0);
      const stripe = toon('#ffffff', { map: stripeTexture('#facc15', '#111827'), key: 'rampstripe' });
      const len = Math.hypot(O.rampLength, O.trainHeight);
      const ang = Math.atan2(O.trainHeight, O.rampLength);
      for (const s of [-1, 1]) {
        b.add(new THREE.BoxGeometry(1, 1, 1), stripe, s * 1.02, O.trainHeight / 2 + 0.03, -O.rampLength / 2, 0.18, 0.06, len, ang, 0, 0, [1, 8]);
      }
      // Trittleisten
      for (let i = 1; i < 7; i++) {
        const z = -i;
        b.box(toon('#6b7280'), 0, (O.trainHeight * i) / O.rampLength + 0.03, z, 2.0, 0.05, 0.12);
      }
    }

    const group = b.build(this.shadows, false);
    for (const e of extras) group.add(e);
    group.matrixAutoUpdate = false;
    this.root.add(group);
    return { key, group, blink };
  }

  private buildCar(b: MeshBuilder, c: { body: string; stripe: string; door: string }, cab: boolean, v: number) {
    const body = toon(c.body);
    const stripe = toon(c.stripe);
    const door = toon(c.door);
    const dark = toon('#1f2937');
    const glass = toon('#1e3a5f', { emissive: '#3b82f6', emissiveIntensity: 0.15, key: 'glass' });
    const w = 2.3;
    const zc = -CAR / 2;
    // Fahrwerk
    b.box(dark, 0, 0.45, zc, 2.0, 0.5, CAR - 0.6);
    for (const bz of [-1.8, -CAR + 1.8]) {
      b.box(toon('#374151'), 0, 0.45, bz, 2.1, 0.35, 2.4);
      for (const s of [-1, 1]) for (const dz of [-0.75, 0.75]) b.cyl(toon('#111827'), s * 0.95, 0.38, bz + dz, 0.36, 0.18, 0, Math.PI / 2, true);
    }
    // Wagenkasten
    b.box(body, 0, 1.85, zc, w, 2.2, CAR);
    b.box(body, 0, 3.0, zc, w - 0.15, 0.2, CAR - 0.1);
    b.box(stripe, 0, 1.0, zc, w + 0.04, 0.28, CAR);
    b.box(stripe, 0, 2.86, zc, w + 0.04, 0.1, CAR);
    // Fenster und Türen
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const z = -1.6 - i * 3.4;
        b.box(glass, s * (w / 2 + 0.01), 2.15, z, 0.04, 0.75, 2.0);
      }
      for (const z of [-3.3, -6.7]) {
        b.box(door, s * (w / 2 + 0.02), 1.7, z, 0.04, 1.8, 1.1);
        b.box(glass, s * (w / 2 + 0.04), 2.1, z, 0.04, 0.6, 0.8);
      }
    }
    // Dachlinien
    b.box(toon('#94a3b8'), 0, 3.11, zc, 0.5, 0.02, CAR - 1);
    if (cab) {
      // Front (zeigt zum Spieler, z = 0)
      b.box(body, 0, 1.5, 0.12, w - 0.1, 1.5, 0.25);
      b.box(glass, 0, 2.35, 0.03, w - 0.4, 0.85, 0.06);
      b.box(stripe, 0, 0.95, 0.2, w, 0.35, 0.15);
      b.box(dark, 0, 0.55, 0.3, w - 0.3, 0.3, 0.3);
      const fast = v === 4;
      for (const s of [-1, 1]) {
        b.sphere(glow(fast ? '#ffffff' : '#fff7cc'), s * 0.75, 1.35, 0.27, fast ? 0.2 : 0.15);
        b.box(glow('#ef4444'), s * 0.75, 1.75, 0.26, 0.2, 0.08, 0.04);
      }
      b.add(new THREE.PlaneGeometry(1.1, 0.26), glow('#fbbf24'), 0, 2.95, 0.07);
    } else {
      // Kupplung zum nächsten Wagen
      b.box(dark, 0, 1.6, 0.25, 1.2, 1.8, 0.6);
    }
  }
}
