import * as THREE from 'three';
import type { BoardDef, CharacterDef, TrailDef } from '../../config/content';
import { CharacterModel, type PlayerModel, type Pose } from './CharacterModel';
import { GlbCharacterModel, loadGlb } from './GlbCharacterModel';
import { glow, toon } from './materials';
import type { Particles } from './Particles';

export interface PlayerVisualState {
  x: number;
  y: number;
  d: number;
  pose: Pose;
  speed: number;
  vy: number;
  rollProgress: number;
  lean: number;
  yaw: number;
  hoverboard: boolean;
  jetpack: boolean;
  magnet: boolean;
  shield: boolean;
  sneakers: boolean;
  blink: boolean;
  grounded: boolean;
}

function buildBoard(def: BoardDef): THREE.Group {
  const g = new THREE.Group();
  const deck = toon(def.deck);
  const stripe = toon(def.stripe);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(0.72, 0.08, 1.3), deck, 0, 0, 0);
  for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.36, 0.36, 0.08, 20, 1, false, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI), deck, 0, 0, s * 0.65);
  add(new THREE.BoxGeometry(0.14, 0.09, 1.7), stripe, 0, 0.005, 0);
  const under = add(new THREE.BoxGeometry(0.6, 0.04, 1.4), glow(def.glow, 0.9), 0, -0.07, 0);
  under.castShadow = false;
  for (const s of [-1, 1]) {
    const jet = add(new THREE.CylinderGeometry(0.09, 0.12, 0.16, 10), toon('#334155'), s * 0.22, -0.1, -0.62);
    jet.rotation.x = Math.PI / 2;
  }
  return g;
}

function buildJetpack(): THREE.Group {
  const g = new THREE.Group();
  const body = toon('#f59e0b');
  for (const s of [-1, 1]) {
    const tank = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.38, 4, 10), body);
    tank.position.set(s * 0.15, 0, 0);
    tank.castShadow = true;
    g.add(tank);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.5, 10), glow('#fb923c', 0.9));
    flame.position.set(s * 0.15, -0.48, 0);
    flame.rotation.x = Math.PI;
    flame.name = 'flame';
    g.add(flame);
  }
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.1), toon('#334155'));
  strap.position.set(0, 0.1, 0.1);
  g.add(strap);
  return g;
}

/** Spielerfigur inklusive aller Power-up-Effekte */
export class PlayerView {
  readonly root = new THREE.Group();
  model: PlayerModel | null = null;
  private board: THREE.Group | null = null;
  private boardDef: BoardDef | null = null;
  private jetpack = buildJetpack();
  private magnetRing: THREE.Mesh;
  private shield: THREE.Mesh;
  private blob: THREE.Mesh;
  private trail: TrailDef | null = null;
  private trailTimer = 0;
  private boardTimer = 0;
  private time = 0;
  private particles: Particles;

  constructor(particles: Particles) {
    this.particles = particles;
    this.magnetRing = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 8, 32), glow('#ff3b5c', 0.8));
    this.magnetRing.rotation.x = Math.PI / 2;
    this.magnetRing.position.y = 1.0;
    this.root.add(this.magnetRing);
    const shieldMat = new THREE.MeshBasicMaterial({ color: '#7dd3fc', transparent: true, opacity: 0.28, depthWrite: false, blending: THREE.AdditiveBlending });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(1.2, 24, 16), shieldMat);
    this.shield.position.y = 0.95;
    this.root.add(this.shield);
    // weicher Kontaktschatten (auch ohne Schattenberechnung sichtbar)
    const blobTex = (() => {
      const c = document.createElement('canvas');
      c.width = c.height = 64;
      const ctx = c.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(0,0,0,0.45)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
      return new THREE.CanvasTexture(c);
    })();
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
    this.blob.rotation.x = -Math.PI / 2;
    this.root.add(this.blob);
  }

  /** Schatten-Blob liegt in Weltkoordinaten unter dem Spieler */
  readonly blobTarget = { y: 0 };

  setCharacter(def: CharacterDef) {
    this.mount(new CharacterModel(def));
    if (!def.glb) return;
    // The procedural figure is shown right away; it is replaced once the GLB is loaded.
    // If loading fails, it simply stays (fallback).
    loadGlb(def.glb)
      .then((gltf) => {
        if (this.model?.def.id !== def.id) return; // another character was chosen meanwhile
        if (this.model instanceof GlbCharacterModel) return;
        this.mount(new GlbCharacterModel(def, gltf));
      })
      .catch((err) => console.error(`GLB model for "${def.id}" could not be loaded, using fallback figure`, err));
  }

  /** Replaces the current model and moves jetpack and board over. */
  private mount(model: PlayerModel) {
    if (this.model) {
      this.root.remove(this.model.root);
      this.model.dispose();
    }
    this.model = model;
    this.root.add(model.root);
    model.root.add(this.jetpack);
    this.jetpack.position.set(0, 1.3, -0.36);
    if (this.board) model.root.add(this.board);
  }

  setBoard(def: BoardDef) {
    if (this.boardDef?.id === def.id && this.board) return;
    if (this.board) this.board.parent?.remove(this.board);
    this.board = buildBoard(def);
    this.boardDef = def;
    this.board.visible = false;
    this.model?.root.add(this.board);
  }

  setTrail(def: TrailDef) {
    this.trail = def.colors.length ? def : null;
  }

  update(dt: number, s: PlayerVisualState, groundY: number) {
    this.time += dt;
    const m = this.model;
    if (!m) return;
    this.root.position.set(s.x, s.y, -s.d);

    const onBoard = s.hoverboard && !s.jetpack;
    const pose: Pose = s.jetpack ? 'fly' : onBoard && s.pose === 'run' ? 'surf' : s.pose;
    m.animate(dt, pose, s.speed, { rollProgress: s.rollProgress, vy: s.vy, lean: s.lean });
    m.root.rotation.y = s.yaw;
    m.root.position.y = onBoard ? 0.32 + Math.sin(this.time * 5) * 0.04 : 0;
    m.root.visible = !s.blink;
    m.setSneakerGlow(s.sneakers);

    if (this.board) {
      this.board.visible = onBoard;
      this.board.position.set(0, -0.2, 0);
      this.board.rotation.set(0, 0, 0);
      if (onBoard && this.boardDef) {
        this.boardTimer -= dt;
        if (this.boardTimer <= 0) {
          this.boardTimer = 0.03;
          this.particles.emit(s.x, s.y + 0.15, -s.d + 0.8, { count: 2, color: [this.boardDef.particle, this.boardDef.glow], speed: 1.2, life: 0.45, size: 0.3, gravity: -1, vz: 4 });
        }
      }
    }

    this.jetpack.visible = s.jetpack;
    if (s.jetpack) {
      for (const c of this.jetpack.children) {
        if (c.name === 'flame') c.scale.set(1, 0.8 + Math.random() * 0.6, 1);
      }
      this.particles.emit(s.x, s.y + 0.7, -s.d + 0.45, { count: 3, color: ['#fde047', '#fb923c', '#ef4444'], speed: 1.5, life: 0.35, size: 0.4, gravity: 8, vz: 6 });
    }

    this.magnetRing.visible = s.magnet;
    if (s.magnet) {
      this.magnetRing.rotation.z = this.time * 4;
      const sc = 1 + Math.sin(this.time * 8) * 0.06;
      this.magnetRing.scale.set(sc, sc, sc);
    }

    this.shield.visible = s.shield;
    if (s.shield) {
      const sc = 1 + Math.sin(this.time * 5) * 0.05;
      this.shield.scale.set(sc, sc, sc);
      (this.shield.material as THREE.MeshBasicMaterial).opacity = 0.22 + Math.sin(this.time * 7) * 0.08;
    }

    // Kontaktschatten
    const h = Math.max(0, s.y - groundY);
    this.blob.position.y = groundY - s.y + 0.03;
    const bs = Math.max(0.3, 1 - h * 0.12);
    this.blob.scale.set(bs, bs, bs);
    (this.blob.material as THREE.MeshBasicMaterial).opacity = Math.max(0.15, 1 - h * 0.15);

    // Kosmetische Laufspur
    if (this.trail && s.pose !== 'idle' && s.pose !== 'crash' && s.speed > 1) {
      this.trailTimer -= dt;
      if (this.trailTimer <= 0) {
        this.trailTimer = 0.025;
        this.particles.emit(s.x, s.y + 0.25, -s.d + 0.4, { count: 2, color: this.trail.colors, speed: 0.8, life: 0.5, size: 0.28, gravity: -0.5, vz: 2 });
      }
    }
  }
}
