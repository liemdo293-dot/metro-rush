import * as THREE from 'three';
import { GAME } from '../../config/gameConfig';
import { mulberry32 } from '../logic/TrackGenerator';
import { GEO, MeshBuilder } from './MeshBuilder';
import { AD_COUNT, adTexture, glow, gravelTexture, signTexture, stripeTexture, tileTexture, toon, windowTexture } from './materials';

export const CHUNK_LENGTH = 40;
type ChunkType = 'city' | 'station' | 'tunnel' | 'bridge';

interface Chunk {
  type: ChunkType;
  group: THREE.Group;
  start: number;
  active: boolean;
}

const BUILDING_COLORS = ['#ff9f80', '#ffd37a', '#9fd8ff', '#b7a6ff', '#8ee6b5', '#ffb3d1', '#f5f0e6', '#ffc59e'];
const STATION_NAMES = ['HAFENBLICK', 'SONNENPARK', 'ZENTRUM', 'NEONALLEE', 'WOLKENHOF', 'KIRSCHBERG'];

/**
 * Prozedural zusammengesetzte Streckenabschnitte (Stadt, Bahnhof, Tunnel, Brücke).
 * Abschnitte werden vorab gebaut, zu wenigen Meshes verschmolzen und im Pool
 * wiederverwendet (Object Pooling) – zur Laufzeit entsteht kein neuer Müll.
 */
export class Environment {
  readonly root = new THREE.Group();
  private pools: Record<ChunkType, Chunk[]> = { city: [], station: [], tunnel: [], bridge: [] };
  private active: Chunk[] = [];
  private nextStart = -80;
  private sinceSpecial = 0;
  private rng = mulberry32(12345);
  private tunnelRun = 0;
  private lowDetail: boolean;

  constructor(lowDetail: boolean) {
    this.lowDetail = lowDetail;
    const build = (type: ChunkType, n: number, fn: (b: MeshBuilder, deco: MeshBuilder, seed: number) => void) => {
      for (let i = 0; i < n; i++) {
        const b = new MeshBuilder();
        const deco = new MeshBuilder();
        fn(b, deco, i * 977 + type.length * 31);
        const group = new THREE.Group();
        group.add(b.build(false, true));
        group.add(deco.build(!this.lowDetail, false));
        group.visible = false;
        group.matrixAutoUpdate = false;
        this.root.add(group);
        this.pools[type].push({ type, group, start: 0, active: false });
      }
    };
    build('city', 9, (b, d, s) => this.buildCity(b, d, s));
    build('station', 2, (b, d, s) => this.buildStation(b, d, s));
    build('tunnel', 3, (b, d, s) => this.buildTunnel(b, d, s));
    build('bridge', 2, (b, d, s) => this.buildBridge(b, d, s));
  }

  reset() {
    for (const c of this.active) this.release(c);
    this.active.length = 0;
    this.nextStart = -80;
    this.sinceSpecial = 0;
    this.tunnelRun = 0;
    this.rng = mulberry32((Math.random() * 1e9) | 0);
  }

  /** hält Abschnitte von (d - 60) bis (d + ahead) aktiv */
  update(playerD: number, ahead = 260) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const c = this.active[i];
      if (c.start + CHUNK_LENGTH < playerD - 60) {
        this.release(c);
        this.active.splice(i, 1);
      }
    }
    while (this.nextStart < playerD + ahead) {
      const type = this.chooseType();
      const c = this.acquire(type);
      if (!c) break;
      c.start = this.nextStart;
      c.group.position.set(0, 0, -c.start);
      c.group.updateMatrix();
      c.group.visible = true;
      this.active.push(c);
      this.nextStart += CHUNK_LENGTH;
    }
  }

  /** ist der Spieler gerade in einem Tunnel? (für Licht/Atmosphäre) */
  tunnelFactor(playerD: number): number {
    for (const c of this.active) {
      if (c.type === 'tunnel' && playerD > c.start + 2 && playerD < c.start + CHUNK_LENGTH - 2) return 1;
    }
    return 0;
  }

  private chooseType(): ChunkType {
    if (this.nextStart < 40) return 'city';
    if (this.tunnelRun > 0) {
      this.tunnelRun--;
      return 'tunnel';
    }
    this.sinceSpecial++;
    if (this.sinceSpecial < 4 || this.rng() < 0.45) return 'city';
    this.sinceSpecial = 0;
    const r = this.rng();
    if (r < 0.35) return 'station';
    if (r < 0.7) {
      this.tunnelRun = this.rng() < 0.5 ? 1 : 0;
      return 'tunnel';
    }
    return 'bridge';
  }

  private acquire(type: ChunkType): Chunk | null {
    const c = this.pools[type].find((x) => !x.active) ?? this.pools.city.find((x) => !x.active) ?? null;
    if (c) c.active = true;
    return c;
  }

  private release(c: Chunk) {
    c.active = false;
    c.group.visible = false;
  }

  /* -------------------------------------------------------------- */
  /* Bauteile                                                         */
  /* -------------------------------------------------------------- */

  private tracks(b: MeshBuilder, deck = false) {
    const L = CHUNK_LENGTH;
    const ballast = toon('#ffffff', { map: gravelTexture() });
    if (!deck) b.add(GEO.box, ballast, 0, -0.2, -L / 2, 9.8, 0.4, L, 0, 0, 0, [4, 16]);
    const rail = toon('#d7dbe4');
    const railBase = toon('#6b6f7a');
    const sleeper = toon('#7a5236');
    for (let lane = -1; lane <= 1; lane++) {
      const x = lane * GAME.laneWidth;
      for (const s of [-1, 1]) {
        b.box(railBase, x + s * 0.72, 0.05, -L / 2, 0.18, 0.1, L);
        b.box(rail, x + s * 0.72, 0.15, -L / 2, 0.1, 0.12, L);
      }
      for (let z = 0.6; z < L; z += 1.25) b.box(sleeper, x, 0.03, -z, 2.1, 0.1, 0.38);
    }
  }

  private lamp(d: MeshBuilder, x: number, z: number, side: number) {
    const pole = toon('#334155');
    d.cyl(pole, x, 2.6, z, 0.09, 5.2, 0, 0, true);
    d.box(pole, x - side * 0.6, 5.15, z, 1.3, 0.12, 0.12);
    d.box(toon('#1e293b'), x - side * 1.15, 5.0, z, 0.55, 0.18, 0.35);
    d.box(glow('#fff3c4'), x - side * 1.15, 4.89, z, 0.45, 0.05, 0.28);
  }

  private tree(d: MeshBuilder, x: number, z: number, s: number, rnd: () => number) {
    d.cyl(toon('#8b5a3c'), x, 1.1 * s, z, 0.16 * s, 2.2 * s, 0, 0, true);
    const leaf = toon(rnd() < 0.5 ? '#4cc96a' : '#34b35a');
    d.sphere(leaf, x, 2.8 * s, z, 1.15 * s, 0.9);
    d.sphere(leaf, x + 0.5 * s, 3.5 * s, z + 0.2, 0.8 * s, 0.9);
    d.sphere(toon('#6ee08a'), x - 0.4 * s, 3.3 * s, z - 0.3, 0.7 * s, 0.9);
  }

  private building(b: MeshBuilder, d: MeshBuilder, x: number, z: number, w: number, depth: number, h: number, rnd: () => number) {
    const color = BUILDING_COLORS[Math.floor(rnd() * BUILDING_COLORS.length)];
    const facade = toon(color, { map: windowTexture(rnd() < 0.3) });
    b.boxTiled(facade, x, h / 2, z, w, h, depth, 4);
    // Dachkante & Sockel
    b.box(toon('#5b5f6e'), x, h + 0.3, z, w + 0.5, 0.6, depth + 0.5);
    b.box(toon('#cfc7bb'), x, 0.6, z, w + 0.2, 1.2, depth + 0.2);
    if (!this.lowDetail) {
      // Dachaufbauten
      if (rnd() < 0.6) d.box(toon('#9aa3b5'), x + (rnd() - 0.5) * w * 0.5, h + 1.1, z + (rnd() - 0.5) * depth * 0.4, 2, 1.4, 2);
      if (rnd() < 0.35) {
        const tx = x + (rnd() - 0.5) * w * 0.4;
        const tz = z + (rnd() - 0.5) * depth * 0.4;
        d.cyl(toon('#a16207'), tx, h + 2.2, tz, 1, 2.2, 0, 0, true);
        d.cone(toon('#78350f'), tx, h + 3.7, tz, 1.15, 0.9);
        for (const s of [-0.6, 0.6]) d.cyl(toon('#57534e'), tx + s, h + 0.8, tz, 0.08, 1.4, 0, 0, true);
      }
    }
    // Markise am Erdgeschoss
    if (rnd() < 0.5) {
      const aw = toon('#ffffff', { map: stripeTexture(rnd() < 0.5 ? '#ef4444' : '#0ea5e9', '#ffffff', false) });
      const side = x > 0 ? -1 : 1;
      b.add(GEO.box, aw, x + side * (w / 2 + 0.6), 2.7, z, 1.4, 0.12, Math.min(depth, 8) * 0.8, 0, 0, side * 0.35, [1, 2]);
    }
  }

  private billboard(d: MeshBuilder, x: number, z: number, side: number, idx: number) {
    const pole = toon('#475569');
    d.cyl(pole, x, 3.2, z - 2, 0.14, 6.4, 0, 0, true);
    d.cyl(pole, x, 3.2, z + 2, 0.14, 6.4, 0, 0, true);
    d.box(toon('#1f2937'), x, 7.4, z, 0.3, 3.8, 7.4);
    const mat = toon('#ffffff', { map: adTexture(idx), emissive: '#ffffff', emissiveIntensity: 0.15, key: `ad${idx}` });
    // Werbefläche zeigt zur Strecke, leicht zur Kamera gedreht
    const plane = new THREE.PlaneGeometry(7, 3.5);
    d.add(plane, mat, x - side * 0.17, 7.4, z, 1, 1, 1, 0, -side * Math.PI / 2 + side * 0.25, 0);
    d.box(glow('#fef9c3'), x - side * 0.5, 9.45, z, 0.15, 0.1, 6.8);
  }

  private fence(d: MeshBuilder, x: number, z0: number, z1: number, color: string) {
    const m = toon(color);
    for (let z = z0; z <= z1; z += 2.5) d.box(m, x, 0.7, -z, 0.12, 1.4, 0.12);
    d.box(m, x, 1.35, -(z0 + z1) / 2, 0.08, 0.1, z1 - z0);
    d.box(m, x, 0.8, -(z0 + z1) / 2, 0.08, 0.08, z1 - z0);
  }

  private buildCity(b: MeshBuilder, d: MeshBuilder, seed: number) {
    const rnd = mulberry32(seed + 5);
    const L = CHUNK_LENGTH;
    this.tracks(b);
    const walk = toon('#c9c2b6');
    const curb = toon('#8b93a1');
    const grass = toon('#7ed37f');
    for (const s of [-1, 1]) {
      b.box(curb, s * 5.1, 0.2, -L / 2, 0.6, 0.6, L);
      b.box(walk, s * 7.2, 0.25, -L / 2, 3.6, 0.5, L);
      b.box(grass, s * 40, -0.1, -L / 2, 62, 0.2, L);
      b.box(toon('#9aa1ab'), s * 12.5, 0.02, -L / 2, 7, 0.1, L);
    }
    // Gebäude-Reihen
    for (const s of [-1, 1]) {
      let z = 0;
      while (z < L) {
        const w = 7 + rnd() * 7;
        const depth = 8 + rnd() * 5;
        const h = 8 + rnd() * 20;
        const zc = -(z + w / 2);
        this.building(b, d, s * (16 + depth / 2), zc, depth, w, h, rnd);
        z += w + 1 + rnd() * 3;
      }
      // zweite Reihe (Skyline)
      if (!this.lowDetail) {
        z = rnd() * 6;
        while (z < L) {
          const w = 10 + rnd() * 8;
          const h = 22 + rnd() * 26;
          this.building(b, d, s * (36 + rnd() * 8), -(z + w / 2), 12, w, h, rnd);
          z += w + 2;
        }
      }
    }
    // Zäune & Lampen
    const fenceColor = ['#f97316', '#0ea5e9', '#a855f7', '#22c55e'][Math.floor(rnd() * 4)];
    for (const s of [-1, 1]) {
      this.fence(d, s * 4.95, 0, L, fenceColor);
      for (let z = 6; z < L; z += 13.3) this.lamp(d, s * 5.6, -z, s);
    }
    // Bäume
    for (const s of [-1, 1]) {
      for (let z = 3 + rnd() * 5; z < L; z += 9 + rnd() * 8) {
        if (rnd() < 0.7) this.tree(d, s * (8.2 + rnd() * 0.8), -z, 0.8 + rnd() * 0.4, rnd);
      }
    }
    // Werbetafel
    if (rnd() < 0.75) {
      const s = rnd() < 0.5 ? -1 : 1;
      this.billboard(d, s * 10.5, -(10 + rnd() * 20), s, Math.floor(rnd() * AD_COUNT));
    }
    // Straßenbrücke über die Gleise
    if (rnd() < 0.3) {
      const z = -(14 + rnd() * 12);
      const concrete = toon('#b8b3ab');
      for (const s of [-1, 1]) {
        b.box(concrete, s * 5.6, 3.6, z, 1.2, 7.2, 3);
        b.box(concrete, s * 13, 3.6, z, 1.2, 7.2, 3);
      }
      b.box(concrete, 0, 7.9, z, 34, 1.4, 5);
      b.box(toon('#475569'), 0, 8.65, z, 34, 0.15, 4.2);
      const railM = toon('#ef4444');
      for (const zz of [z - 2.4, z + 2.4]) {
        d.box(railM, 0, 9.3, zz, 34, 0.12, 0.12);
        for (let x = -16; x <= 16; x += 2) d.box(railM, x, 9.0, zz, 0.1, 0.7, 0.1);
      }
      d.box(toon('#ffffff', { map: signTexture('U-BAHN 7'), key: 'u7' }), 0, 7.9, z + 2.52, 6, 1.1, 0.05);
    }
  }

  private buildStation(b: MeshBuilder, d: MeshBuilder, seed: number) {
    const rnd = mulberry32(seed + 11);
    const L = CHUNK_LENGTH;
    this.tracks(b);
    const plat = toon('#d6d3cf');
    const edge = toon('#ffffff', { map: stripeTexture('#facc15', '#1f2937'), key: 'edge' });
    const roof = toon('#2563eb');
    const pillar = toon('#e5e7eb');
    const name = STATION_NAMES[seed % STATION_NAMES.length];
    for (const s of [-1, 1]) {
      b.box(plat, s * 8.2, 0.55, -L / 2, 6.4, 1.1, L);
      b.add(GEO.box, edge, s * 5.1, 1.12, -L / 2, 0.5, 0.04, L, 0, 0, 0, [1, 20]);
      b.box(toon('#7ed37f'), s * 40, -0.1, -L / 2, 62, 0.2, L);
      // Säulen und Dach
      for (let z = 4; z < L; z += 9) {
        d.cyl(pillar, s * 7.6, 3.2, -z, 0.22, 4.2, 0, 0, true);
      }
      b.box(roof, s * 8.2, 5.4, -L / 2, 7.6, 0.35, L - 1);
      b.box(toon('#facc15'), s * 4.45, 5.25, -L / 2, 0.2, 0.5, L - 1);
      // Rückwand mit Fenstern
      b.boxTiled(toon('#fde7c8', { map: windowTexture(true) }), s * 13.5, 6, -L / 2, 3, 12, L, 4);
      b.box(toon('#5b5f6e'), s * 13.5, 12.3, -L / 2, 3.6, 0.6, L);
      // Bänke
      for (let z = 8; z < L; z += 14) {
        d.box(toon('#f97316'), s * 9.4, 1.55, -z, 0.6, 0.12, 2.4);
        d.box(toon('#f97316'), s * 9.7, 1.9, -z, 0.12, 0.6, 2.4);
        d.box(toon('#334155'), s * 9.4, 1.3, -z, 0.4, 0.4, 0.1);
      }
      // Stationsschild
      const sign = toon('#ffffff', { map: signTexture(name, '#1d4ed8'), key: `st${name}` });
      d.add(new THREE.PlaneGeometry(5, 1.25), sign, s * 7.3, 4.3, -L / 2, 1, 1, 1, 0, -s * Math.PI / 2, 0);
      d.box(toon('#1e293b'), s * 7.36, 4.3, -L / 2, 0.08, 1.35, 5.1);
      // Lampen unter dem Dach
      for (let z = 6; z < L; z += 8) d.box(glow('#fef3c7'), s * 6.6, 5.18, -z, 0.6, 0.06, 1.6);
      if (rnd() < 0.8) this.billboard(d, s * 12, -L / 2 + 10, s, Math.floor(rnd() * AD_COUNT));
    }
  }

  private buildTunnel(b: MeshBuilder, d: MeshBuilder, seed: number) {
    const rnd = mulberry32(seed + 23);
    const L = CHUNK_LENGTH;
    this.tracks(b);
    const wall = toon('#ffffff', { map: tileTexture(), key: 'tile' });
    const rock = toon('#8a7b6c');
    const rockDark = toon('#6f6356');
    const ceil = toon('#3f4a57');
    for (const s of [-1, 1]) {
      b.add(GEO.box, wall, s * 5.6, 3.5, -L / 2, 0.8, 7, L, 0, 0, 0, [10, 2]);
      b.box(rock, s * 24, 7, -L / 2, 36, 14, L);
    }
    b.box(ceil, 0, 7.4, -L / 2, 12, 0.8, L);
    b.box(rockDark, 0, 11, -L / 2, 12, 6.4, L);
    b.box(toon('#5fbf6a'), 0, 14.3, -L / 2, 84, 0.4, L);
    // Licht-Streifen
    for (let z = 3; z < L; z += 5) {
      d.box(glow('#fde68a'), 0, 6.98, -z, 0.25, 0.05, 2.4);
      for (const s of [-1, 1]) d.box(glow('#93c5fd'), s * 5.18, 2.4, -z, 0.05, 0.25, 1.6);
    }
    // Portale an beiden Enden
    const portal = toon('#ffffff', { map: stripeTexture('#facc15', '#111827'), key: 'portal' });
    for (const z of [0, -L]) {
      b.add(GEO.box, portal, 0, 8.2, z, 13.6, 1.0, 0.8, 0, 0, 0, [4, 1]);
      for (const s of [-1, 1]) b.box(toon('#94a3b8'), s * 6.4, 4, z, 1.2, 8, 1.2);
    }
    if (rnd() < 0.5) {
      // Rohre an der Wand
      for (const s of [-1, 1]) d.cyl(toon('#ef4444'), s * 5.05, 5.6, -L / 2, 0.12, L, Math.PI / 2, 0, true);
    }
  }

  private buildBridge(b: MeshBuilder, d: MeshBuilder, seed: number) {
    const rnd = mulberry32(seed + 41);
    const L = CHUNK_LENGTH;
    const deck = toon('#c7c2ba');
    b.box(toon('#ffffff', { map: gravelTexture() }), 0, -0.2, -L / 2, 10.4, 0.4, L);
    this.tracks(b, true);
    b.box(deck, 0, -1.2, -L / 2, 11.2, 1.6, L);
    b.box(toon('#e11d48'), 0, -2.05, -L / 2, 11.4, 0.2, L);
    // Wasser
    const water = toon('#38bdf8', { emissive: '#0ea5e9', emissiveIntensity: 0.15, key: 'water' });
    b.box(water, 0, -8, -L / 2, 200, 0.2, L);
    // Pfeiler
    for (const z of [8, 28]) {
      b.box(deck, 0, -5, -z, 6, 7, 3.2);
      b.box(toon('#94a3b8'), 0, -8, -z, 7, 0.6, 4);
    }
    // Stahlbogen-Fachwerk
    const steel = toon('#f97316');
    for (const s of [-1, 1]) {
      d.box(steel, s * 5.5, 0.7, -L / 2, 0.25, 0.25, L);
      for (let z = 0; z <= L; z += 5) {
        const h = 5 + Math.sin((z / L) * Math.PI) * 3.5;
        d.box(steel, s * 5.5, h / 2, -z, 0.35, h, 0.35);
        if (z < L) {
          const h2 = 5 + Math.sin(((z + 5) / L) * Math.PI) * 3.5;
          d.box(steel, s * 5.5, (h + h2) / 2, -z - 2.5, 0.3, 0.3, 5.1, 0, -Math.atan2(h2 - h, 5));
          d.box(steel, s * 5.5, h / 2, -z - 2.5, 0.18, 0.18, Math.hypot(5, h), 0, Math.atan2(h, 5));
        }
      }
    }
    // Möwen-artige Bojen und Boote zur Belebung
    for (let i = 0; i < 3; i++) {
      const x = (rnd() < 0.5 ? -1 : 1) * (14 + rnd() * 30);
      const z = -rnd() * L;
      d.box(toon('#ffffff'), x, -7.5, z, 2.2, 0.8, 5);
      d.box(toon(rnd() < 0.5 ? '#ef4444' : '#2563eb'), x, -6.9, z + 0.5, 1.6, 0.8, 2);
    }
  }
}
