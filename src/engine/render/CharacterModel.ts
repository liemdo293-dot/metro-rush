import * as THREE from 'three';
import type { CharacterDef } from '../../config/content';
import { glow, toon } from './materials';

export type Pose = 'idle' | 'run' | 'jump' | 'roll' | 'fly' | 'surf' | 'crash' | 'wave';

const capsule = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 4, 10);

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** What PlayerView needs from any character model (procedural or GLB). */
export interface PlayerModel {
  readonly root: THREE.Group;
  readonly def: CharacterDef;
  animate(dt: number, pose: Pose, speed: number, opts?: { rollProgress?: number; vy?: number; lean?: number }): void;
  setSneakerGlow(on: boolean): void;
  dispose(): void;
}

interface Limb {
  upper: THREE.Group;
  lower: THREE.Group;
}

/**
 * Stilisierter Cartoon-Charakter aus Grundformen.
 * Modell schaut in +z; die Engine dreht ihn beim Laufen um 180°.
 */
export class CharacterModel implements PlayerModel {
  readonly root = new THREE.Group();
  /** dreht sich beim Rollen um die Körpermitte */
  private pivot = new THREE.Group();
  private hips = new THREE.Group();
  private torso = new THREE.Group();
  private head = new THREE.Group();
  private legL: Limb;
  private legR: Limb;
  private armL: Limb;
  private armR: Limb;
  private tail: THREE.Object3D | null = null;
  private pony: THREE.Object3D | null = null;
  shoeMaterial: THREE.MeshToonMaterial;
  private shoeGlow: THREE.MeshToonMaterial;
  private shoes: THREE.Mesh[] = [];
  readonly def: CharacterDef;

  private phase = 0;
  private time = 0;
  private rollAngle = 0;

  constructor(def: CharacterDef) {
    this.def = def;
    const skin = toon(def.skin);
    const top = toon(def.top);
    const accent = toon(def.topAccent);
    const pants = toon(def.pants);
    const hair = toon(def.hair);
    const accMat = toon(def.accessoryColor);
    this.shoeMaterial = toon(def.shoes);
    this.shoeGlow = toon('#4ade80', { emissive: '#22c55e', emissiveIntensity: 0.9, key: 'shoeglow' });
    const robot = def.accessory === 'robot';

    this.root.add(this.pivot);
    this.pivot.position.y = 0.55;
    this.pivot.add(this.hips);
    this.hips.position.y = 0.95 - 0.55;

    // Becken
    this.hips.add(mesh(new THREE.SphereGeometry(0.22, 12, 8), pants, 0, 0.02, 0));

    // Beine
    const makeLeg = (side: number): Limb => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.13, -0.02, 0);
      upper.add(mesh(capsule(0.1, 0.26), pants, 0, -0.2, 0));
      const lower = new THREE.Group();
      lower.position.y = -0.42;
      upper.add(lower);
      lower.add(mesh(capsule(0.085, 0.26), robot ? toon('#94a3b8') : pants, 0, -0.18, 0));
      const shoe = mesh(new THREE.BoxGeometry(0.2, 0.13, 0.32), this.shoeMaterial, 0, -0.39, 0.05);
      this.shoes.push(shoe);
      lower.add(shoe);
      lower.add(mesh(new THREE.BoxGeometry(0.21, 0.04, 0.33), toon('#f8fafc'), 0, -0.45, 0.05));
      this.hips.add(upper);
      return { upper, lower };
    };
    this.legL = makeLeg(-1);
    this.legR = makeLeg(1);

    // Oberkörper
    this.hips.add(this.torso);
    this.torso.position.y = 0.06;
    const body = mesh(capsule(0.25, 0.3), top, 0, 0.32, 0);
    body.scale.set(1.05, 1, 0.82);
    this.torso.add(body);
    // Akzent: Brust-Streifen / Logo
    if (robot) {
      this.torso.add(mesh(new THREE.BoxGeometry(0.28, 0.16, 0.05), glow(def.topAccent), 0, 0.38, 0.21));
    } else {
      const band = mesh(new THREE.TorusGeometry(0.235, 0.035, 6, 20), accent, 0, 0.22, 0);
      band.rotation.x = Math.PI / 2;
      band.scale.set(1.05, 0.82, 1);
      this.torso.add(band);
      this.torso.add(mesh(new THREE.CircleGeometry(0.08, 14), accent, 0, 0.42, 0.212));
    }
    // Rucksack
    this.torso.add(mesh(new THREE.BoxGeometry(0.34, 0.36, 0.16), accMat, 0, 0.34, -0.25));

    // Arme
    const makeArm = (side: number): Limb => {
      const upper = new THREE.Group();
      upper.position.set(side * 0.31, 0.53, 0);
      upper.add(mesh(capsule(0.075, 0.2), top, 0, -0.15, 0));
      const lower = new THREE.Group();
      lower.position.y = -0.32;
      upper.add(lower);
      lower.add(mesh(capsule(0.065, 0.18), robot ? toon('#94a3b8') : skin, 0, -0.12, 0));
      lower.add(mesh(robot ? new THREE.BoxGeometry(0.14, 0.14, 0.14) : new THREE.SphereGeometry(0.08, 10, 8), robot ? accMat : skin, 0, -0.27, 0));
      this.torso.add(upper);
      return { upper, lower };
    };
    this.armL = makeArm(-1);
    this.armR = makeArm(1);

    // Kopf
    this.torso.add(this.head);
    this.head.position.y = 0.72;
    if (robot) {
      this.head.add(mesh(new THREE.BoxGeometry(0.5, 0.44, 0.44), skin, 0, 0.2, 0));
      this.head.add(mesh(new THREE.BoxGeometry(0.42, 0.12, 0.05), glow(def.accessoryColor), 0, 0.24, 0.22));
      this.head.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.22), toon('#475569'), 0, 0.52, 0));
      this.head.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), glow('#f43f5e'), 0, 0.64, 0));
      this.head.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10), toon('#475569'), -0.27, 0.2, 0)).rotation.z = Math.PI / 2;
      this.head.add(mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 10), toon('#475569'), 0.27, 0.2, 0)).rotation.z = Math.PI / 2;
    } else {
      this.head.add(mesh(new THREE.SphereGeometry(0.3, 18, 14), skin, 0, 0.22, 0));
      // Ohren
      this.head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), skin, -0.29, 0.2, 0));
      this.head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), skin, 0.29, 0.2, 0));
      // Augen
      const white = toon('#ffffff');
      const pupil = toon('#111827');
      for (const s of [-1, 1]) {
        const eye = mesh(new THREE.SphereGeometry(0.065, 10, 8), white, s * 0.1, 0.25, 0.255);
        eye.scale.set(1, 1.2, 0.6);
        this.head.add(eye);
        this.head.add(mesh(new THREE.SphereGeometry(0.035, 8, 6), pupil, s * 0.1, 0.245, 0.29));
        // Augenbraue
        const brow = mesh(new THREE.BoxGeometry(0.09, 0.022, 0.02), hair, s * 0.1, 0.35, 0.27);
        brow.rotation.z = s * -0.15;
        this.head.add(brow);
      }
      // Mund (Grinsen)
      const mouth = mesh(new THREE.TorusGeometry(0.06, 0.014, 6, 12, Math.PI), toon('#7f1d1d'), 0, 0.13, 0.27);
      mouth.rotation.z = Math.PI;
      this.head.add(mouth);
      // Haare
      if (def.accessory !== 'helmet' && def.accessory !== 'dino') {
        const hairCap = mesh(new THREE.SphereGeometry(0.315, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 0.25, -0.02);
        hairCap.rotation.x = -0.25;
        this.head.add(hairCap);
      }
    }

    // Accessoires
    switch (def.accessory) {
      case 'cap': {
        this.head.add(mesh(new THREE.SphereGeometry(0.325, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), accMat, 0, 0.3, 0));
        const brim = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 16, 1, false, 0, Math.PI), accMat, 0, 0.32, 0.2);
        brim.rotation.y = -Math.PI / 2;
        brim.scale.z = 1.3;
        this.head.add(brim);
        this.head.add(mesh(new THREE.SphereGeometry(0.04, 8, 6), toon('#ffffff'), 0, 0.63, 0));
        break;
      }
      case 'ponytail': {
        const pony = new THREE.Group();
        pony.position.set(0, 0.42, -0.24);
        pony.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), accMat, 0, 0, 0));
        const tailMesh = mesh(capsule(0.09, 0.28), hair, 0, -0.2, -0.04);
        pony.add(tailMesh);
        this.head.add(pony);
        this.pony = pony;
        break;
      }
      case 'headphones': {
        const band = mesh(new THREE.TorusGeometry(0.33, 0.035, 8, 20, Math.PI), accMat, 0, 0.24, 0);
        this.head.add(band);
        for (const s of [-1, 1]) {
          const cup = mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 14), accMat, s * 0.32, 0.2, 0);
          cup.rotation.z = Math.PI / 2;
          this.head.add(cup);
        }
        break;
      }
      case 'dino': {
        this.head.add(mesh(new THREE.SphereGeometry(0.36, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62), accMat, 0, 0.22, -0.04));
        for (let i = 0; i < 4; i++) {
          const spike = mesh(new THREE.ConeGeometry(0.06, 0.16, 6), toon(def.topAccent), 0, 0.55 - i * 0.12, -0.12 - i * 0.07);
          spike.rotation.x = -0.6 - i * 0.25;
          this.head.add(spike);
        }
        for (const s of [-1, 1]) this.head.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), toon('#ffffff'), s * 0.12, 0.5, 0.22));
        const tail = new THREE.Group();
        tail.position.set(0, 0.05, -0.2);
        const tc = mesh(new THREE.ConeGeometry(0.12, 0.5, 8), accMat, 0, 0, -0.22);
        tc.rotation.x = -Math.PI / 2 - 0.4;
        tail.add(tc);
        this.hips.add(tail);
        this.tail = tail;
        break;
      }
      case 'helmet': {
        this.head.add(mesh(new THREE.SphereGeometry(0.37, 18, 14), toon(def.top), 0, 0.22, 0));
        const visor = mesh(new THREE.SphereGeometry(0.32, 16, 10, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.28, Math.PI * 0.38), toon('#1e1b4b', { emissive: '#312e81', emissiveIntensity: 0.4 }), 0, 0.22, 0.07);
        this.head.add(visor);
        this.head.add(mesh(new THREE.TorusGeometry(0.37, 0.03, 6, 24), accMat, 0, 0.22, 0)).rotation.y = Math.PI / 2;
        this.head.add(mesh(new THREE.SphereGeometry(0.06, 8, 6), glow(def.accessoryColor), 0.0, 0.62, 0));
        break;
      }
      case 'beanie': {
        this.head.add(mesh(new THREE.SphereGeometry(0.33, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), toon(def.top), 0, 0.27, -0.01));
        const rim = mesh(new THREE.TorusGeometry(0.31, 0.05, 8, 20), accMat, 0, 0.3, 0);
        rim.rotation.x = Math.PI / 2;
        this.head.add(rim);
        this.head.add(mesh(new THREE.SphereGeometry(0.09, 10, 8), accMat, 0, 0.62, 0));
        break;
      }
      default:
        break;
    }
  }

  setSneakerGlow(on: boolean) {
    for (const s of this.shoes) s.material = on ? this.shoeGlow : this.shoeMaterial;
  }

  /**
   * Animation. speed in m/s, progress (0…1) für Rollen, vy für Sprungphase.
   */
  animate(dt: number, pose: Pose, speed: number, opts: { rollProgress?: number; vy?: number; lean?: number } = {}) {
    this.time += dt;
    const st = this.def.style;
    const stride = 2.3 / st.stride;
    if (pose === 'run' || pose === 'surf') this.phase += (dt * speed * Math.PI * 2) / (stride * 2);
    else if (pose === 'idle' || pose === 'wave') this.phase += dt * 2;
    const ph = this.phase;
    const k = 1 - Math.exp(-dt * 18);

    // Zielwinkel
    let legLU = 0, legLL = 0, legRU = 0, legRL = 0;
    let armLU = 0, armLL = 0, armRU = 0, armRL = 0;
    let armLZ = 0.15, armRZ = -0.15;
    let torsoX = 0, torsoY = 0, headX = 0, headY = 0;
    let hipsY = 0.4, pivotX = 0, rootYaw = 0, hipsZ = 0;

    switch (pose) {
      case 'run': {
        const s = Math.sin(ph);
        const c = Math.cos(ph);
        legLU = s * 0.95;
        legRU = -s * 0.95;
        legLL = Math.max(0, -c) * 1.4 + 0.2;
        legRL = Math.max(0, c) * 1.4 + 0.2;
        armLU = -s * 0.9 * st.armSwing;
        armRU = s * 0.9 * st.armSwing;
        armLL = -1.1;
        armRL = -1.1;
        torsoX = 0.22;
        torsoY = s * 0.12;
        hipsY = 0.4 + Math.abs(c) * 0.07 * st.bounce;
        headX = -0.12;
        break;
      }
      case 'jump': {
        const up = (opts.vy ?? 0) > 0;
        legLU = up ? -1.0 : -0.5;
        legRU = up ? 0.4 : -0.2;
        legLL = up ? 1.7 : 0.9;
        legRL = up ? 0.6 : 0.4;
        armLU = -2.5;
        armRU = -2.3;
        armLZ = 0.5;
        armRZ = -0.5;
        armLL = -0.3;
        armRL = -0.3;
        torsoX = up ? 0.1 : -0.05;
        headX = -0.2;
        break;
      }
      case 'roll': {
        legLU = -1.9;
        legRU = -1.9;
        legLL = 2.3;
        legRL = 2.3;
        armLU = -1.2;
        armRU = -1.2;
        armLL = -1.8;
        armRL = -1.8;
        torsoX = 0.9;
        headX = 0.4;
        hipsY = 0.05;
        break;
      }
      case 'fly': {
        const s = Math.sin(this.time * 6);
        legLU = 0.3 + s * 0.15;
        legRU = 0.3 - s * 0.15;
        legLL = 0.5;
        legRL = 0.5;
        armLU = -0.4;
        armRU = -0.4;
        armLZ = 0.9;
        armRZ = -0.9;
        torsoX = 0.45;
        headX = -0.45;
        break;
      }
      case 'surf': {
        const s = Math.sin(this.time * 3);
        rootYaw = -1.1;
        legLU = -0.5;
        legRU = 0.5;
        legLL = 0.9;
        legRL = 0.9;
        armLZ = 1.25 + s * 0.1;
        armRZ = -1.25 + s * 0.1;
        armLL = -0.3;
        armRL = -0.3;
        torsoX = 0.25;
        torsoY = 1.0;
        headY = 0.9;
        hipsY = 0.3 + s * 0.02;
        break;
      }
      case 'crash': {
        legLU = -1.2;
        legRU = -0.6;
        legLL = 0.3;
        legRL = 0.3;
        armLU = -2.8;
        armRU = -2.4;
        armLZ = 0.9;
        armRZ = -0.9;
        torsoX = -0.5;
        headX = 0.3;
        hipsZ = 0.2;
        break;
      }
      case 'wave': {
        const s = Math.sin(this.time * 9);
        armRU = -2.6;
        armRZ = -0.5 + s * 0.35;
        armRL = -0.4;
        armLU = 0.1;
        armLL = -0.2;
        headY = 0.15;
        torsoY = -0.1;
        hipsY = 0.4 + Math.sin(this.time * 2) * 0.01;
        break;
      }
      case 'idle':
      default: {
        const b = Math.sin(this.time * 2.2);
        armLU = 0.05 + b * 0.04;
        armRU = 0.05 - b * 0.04;
        armLL = -0.25;
        armRL = -0.25;
        legLU = 0.02;
        legRU = -0.02;
        legLL = 0.05;
        legRL = 0.05;
        hipsY = 0.4 + b * 0.012;
        headY = Math.sin(this.time * 0.7) * 0.35;
        headX = Math.sin(this.time * 0.9) * 0.08;
        torsoX = 0.02;
        break;
      }
    }

    // Rollen: kompletter Salto um die Körpermitte
    if (pose === 'roll') {
      this.rollAngle = (opts.rollProgress ?? 0) * Math.PI * 2;
      pivotX = this.rollAngle;
      this.pivot.rotation.x = pivotX;
      this.pivot.position.y = 0.42;
    } else {
      this.pivot.rotation.x += (0 - this.pivot.rotation.x) * k;
      this.pivot.position.y += (0.55 - this.pivot.position.y) * k;
    }

    const lerp = (o: THREE.Object3D, axis: 'x' | 'y' | 'z', v: number) => {
      o.rotation[axis] += (v - o.rotation[axis]) * k;
    };
    lerp(this.legL.upper, 'x', -legLU);
    lerp(this.legR.upper, 'x', -legRU);
    lerp(this.legL.lower, 'x', legLL);
    lerp(this.legR.lower, 'x', legRL);
    lerp(this.armL.upper, 'x', armLU);
    lerp(this.armR.upper, 'x', armRU);
    lerp(this.armL.upper, 'z', -armLZ);
    lerp(this.armR.upper, 'z', -armRZ);
    lerp(this.armL.lower, 'x', armLL);
    lerp(this.armR.lower, 'x', armRL);
    lerp(this.torso, 'x', torsoX);
    lerp(this.torso, 'y', torsoY);
    lerp(this.head, 'x', headX);
    lerp(this.head, 'y', headY);
    lerp(this.hips, 'z', hipsZ + (opts.lean ?? 0) * 0.25);
    lerp(this.hips, 'y', rootYaw);
    this.hips.position.y += (hipsY - 0.55 + 0.55 - this.hips.position.y + (pose === 'roll' ? -0.0 : 0)) * k;

    if (this.pony) this.pony.rotation.x = 0.3 + Math.sin(ph * 2) * 0.35 * (pose === 'run' ? 1 : 0.2);
    if (this.tail) this.tail.rotation.y = Math.sin(ph) * 0.4;
  }

  dispose() {
    this.root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
    });
  }
}
