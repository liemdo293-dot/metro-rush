import * as THREE from 'three';
import { BOARDS, CHARACTERS, TRAILS } from '../config/content';
import { GAME, LANE_X, POWERUP_META, type PowerUpType } from '../config/gameConfig';
import { InputController } from './input/InputController';
import { RunSimulation, type RunOptions } from './logic/RunSimulation';
import type { GameEvent, Obstacle, RunStatsSnapshot } from './logic/types';
import { Environment } from './render/Environment';
import { FOG_COLOR, skyMaterial, toon } from './render/materials';
import { ObstacleViews } from './render/ObstacleViews';
import { Particles } from './render/Particles';
import { CoinViews, PowerUpViews } from './render/PickupViews';
import { PlayerView, type PlayerVisualState } from './render/PlayerView';
import type { Pose } from './render/CharacterModel';

export type Quality = 'low' | 'medium' | 'high';
export type QualitySetting = Quality | 'auto';
export type EngineMode = 'menu' | 'running' | 'paused' | 'crashed';
export type MenuView = 'home' | 'shop';

export interface HudPower {
  type: PowerUpType;
  remaining: number;
  total: number;
}

export interface HudSnapshot {
  score: number;
  coins: number;
  distance: number;
  multiplier: number;
  powers: HudPower[];
  hoverboardRemaining: number;
  hoverboards: number;
  megaStartOffer: boolean;
  fps: number;
  stumble: boolean;
}

export interface RunResult {
  stats: RunStatsSnapshot;
}

export interface EngineHooks {
  onHud: (h: HudSnapshot) => void;
  onEvent: (e: GameEvent) => void;
  onGameOver: (r: RunResult) => void;
  onPauseRequest: () => void;
  onQualityChange?: (q: Quality) => void;
}

export interface StartRunOptions extends RunOptions {
  megaStarts: number;
}

const POWER_TYPES: PowerUpType[] = ['magnet', 'jetpack', 'double', 'sneakers', 'shield'];

function detectMobile(): boolean {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.matchMedia('(pointer: coarse)').matches);
}

/**
 * Verbindet Spiellogik (RunSimulation) mit der Three.js-Darstellung.
 * React wird nur alle 100 ms über onHud benachrichtigt – nie im Frame-Takt.
 */
export class GameEngine {
  readonly renderer: THREE.WebGLRenderer;
  readonly input: InputController;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private sun: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private sky: THREE.Mesh;
  private clouds = new THREE.Group();
  private env: Environment;
  private obstacles: ObstacleViews;
  private coins = new CoinViews();
  private pickups = new PowerUpViews();
  private particles = new Particles();
  private player: PlayerView;
  private sim: RunSimulation | null = null;
  private hooks: EngineHooks;
  private container: HTMLElement;

  mode: EngineMode = 'menu';
  private menuView: MenuView = 'home';
  private time = 0;
  private last = performance.now();
  private hudTimer = 0;
  private crashTimer = 0;
  private gameOverSent = false;
  private shake = 0;
  private camBlend = 1;
  private camY = 0;
  private camX = 0;
  private wavePose = 0;
  private megaStarts = 0;
  private megaStartUsed = false;
  private menuDecor: Obstacle[];
  private tunnel = 0;
  private disposed = false;

  private qualitySetting: QualitySetting;
  quality: Quality;
  private fpsFrames = 0;
  private fpsTime = 0;
  fps = 60;
  private slowWindows = 0;

  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();

  constructor(container: HTMLElement, hooks: EngineHooks, quality: QualitySetting) {
    this.container = container;
    this.hooks = hooks;
    this.qualitySetting = quality;
    const mobile = detectMobile();
    this.quality = quality === 'auto' ? (mobile ? 'medium' : 'high') : quality;

    this.renderer = new THREE.WebGLRenderer({
      antialias: this.quality !== 'low',
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.touchAction = 'none';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost, false);

    this.camera = new THREE.PerspectiveCamera(GAME.camera.fov, 1, 0.3, 520);
    this.scene.fog = new THREE.Fog(FOG_COLOR, 75, 250);
    this.scene.background = new THREE.Color(FOG_COLOR);

    this.hemi = new THREE.HemisphereLight('#dff1ff', '#f3c9a1', 1.5);
    this.scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff4e0', 2.3);
    this.sun.shadow.camera.left = -16;
    this.sun.shadow.camera.right = 16;
    this.sun.shadow.camera.top = 34;
    this.sun.shadow.camera.bottom = -14;
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 90;
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    this.sky = new THREE.Mesh(new THREE.SphereGeometry(480, 24, 16), skyMaterial());
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
    this.buildClouds();
    this.scene.add(this.clouds);

    const lowDetail = this.quality === 'low' || (quality === 'auto' && mobile && (navigator.hardwareConcurrency ?? 4) <= 4);
    this.env = new Environment(lowDetail);
    this.scene.add(this.env.root);
    this.obstacles = new ObstacleViews(this.quality !== 'low');
    this.obstacles.prewarm();
    this.scene.add(this.obstacles.root);
    this.scene.add(this.coins.mesh, this.coins.ring);
    this.scene.add(this.pickups.root);
    this.scene.add(this.particles.points);
    this.player = new PlayerView(this.particles);
    this.scene.add(this.player.root);
    this.player.setCharacter(CHARACTERS[0]);
    this.player.setBoard(BOARDS[0]);

    this.menuDecor = [
      { id: -1, kind: 'train', lane: -1, start: 7, length: 20.6, k: 0, cars: 2, variant: 1, front: 7, passed: true, threatened: false, destroyed: false },
      { id: -2, kind: 'barrier', lane: 1, start: 16, length: 1.2, k: 0, cars: 1, variant: 0, front: 16, passed: true, threatened: false, destroyed: false },
      { id: -3, kind: 'hurdle', lane: 1, start: 30, length: 0.5, k: 0, cars: 1, variant: 0, front: 30, passed: true, threatened: false, destroyed: false },
    ];

    this.input = new InputController(container);
    this.input.onPause = () => this.hooks.onPauseRequest();

    this.applyQuality(this.quality);
    this.resize();
    window.addEventListener('resize', this.resize);
    window.addEventListener('orientationchange', this.resize);
    document.addEventListener('visibilitychange', this.onVisibility);

    this.env.update(0);
    this.renderer.setAnimationLoop(this.loop);
  }

  /* ---------------------------------------------------------------- */
  /* Öffentliche API                                                   */
  /* ---------------------------------------------------------------- */

  setCharacter(id: string, wave = false) {
    const def = CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
    if (this.player.model?.def.id !== def.id) this.player.setCharacter(def);
    if (wave) this.wavePose = 1.6;
  }

  setBoard(id: string) {
    this.player.setBoard(BOARDS.find((b) => b.id === id) ?? BOARDS[0]);
  }

  setTrail(id: string) {
    this.player.setTrail(TRAILS.find((t) => t.id === id) ?? TRAILS[0]);
  }

  setMenuView(v: MenuView) {
    this.menuView = v;
  }

  setQualitySetting(q: QualitySetting) {
    this.qualitySetting = q;
    this.slowWindows = 0;
    if (q !== 'auto') this.applyQuality(q);
  }

  startRun(opts: StartRunOptions) {
    this.resetWorld();
    this.sim = new RunSimulation(opts);
    this.megaStarts = opts.megaStarts;
    this.megaStartUsed = false;
    this.mode = 'running';
    this.camBlend = 0;
    this.crashTimer = 0;
    this.gameOverSent = false;
    this.input.clear();
    this.input.enabled = true;
    this.hudTimer = 0;
    this.sendHud();
  }

  useMegaStart(): boolean {
    const sim = this.sim;
    if (!sim || this.mode !== 'running' || this.megaStartUsed || this.megaStarts <= 0) return false;
    if (sim.time > GAME.megaStart.offerTime) return false;
    this.megaStartUsed = true;
    this.megaStarts--;
    sim.activateMegaStart(GAME.megaStart.duration);
    this.burst(POWERUP_META.jetpack.color, 40);
    this.sendHud();
    return true;
  }

  useHoverboard() {
    this.input.enabled && this.input.push('hoverboard');
  }

  pause() {
    if (this.mode !== 'running') return;
    this.mode = 'paused';
    this.input.enabled = false;
    this.input.clear();
  }

  resume() {
    if (this.mode !== 'paused') return;
    this.mode = 'running';
    this.last = performance.now();
    this.input.clear();
    this.input.enabled = true;
  }

  toMenu() {
    this.resetWorld();
    this.sim = null;
    this.mode = 'menu';
    this.input.enabled = false;
    this.camBlend = 1;
  }

  get runStats(): RunStatsSnapshot | null {
    return this.sim ? { ...this.sim.stats } : null;
  }

  dispose() {
    this.disposed = true;
    this.renderer.setAnimationLoop(null);
    window.removeEventListener('resize', this.resize);
    window.removeEventListener('orientationchange', this.resize);
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.input.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  /* ---------------------------------------------------------------- */

  private resetWorld() {
    this.env.reset();
    this.env.update(0);
    this.obstacles.clear();
    this.pickups.clear();
    this.particles.clear();
    this.coins.update([], 0, 0);
    this.shake = 0;
    this.tunnel = 0;
  }

  private buildClouds() {
    const mat = toon('#ffffff', { emissive: '#ffffff', emissiveIntensity: 0.35, key: 'cloud' });
    const geo = new THREE.IcosahedronGeometry(1, 1);
    for (let i = 0; i < 14; i++) {
      const c = new THREE.Group();
      const n = 3 + Math.floor(Math.random() * 3);
      for (let k = 0; k < n; k++) {
        const m = new THREE.Mesh(geo, mat);
        const s = 6 + Math.random() * 7;
        m.scale.set(s * 1.4, s * 0.75, s);
        m.position.set(k * 8 - n * 4, Math.random() * 3, Math.random() * 4);
        c.add(m);
      }
      const a = (i / 14) * Math.PI * 2;
      c.position.set(Math.cos(a) * 260, 70 + Math.random() * 60, Math.sin(a) * 260);
      c.lookAt(0, c.position.y, 0);
      (c.userData as { a: number }).a = a;
      this.clouds.add(c);
    }
  }

  private applyQuality(q: Quality) {
    this.quality = q;
    const dpr = window.devicePixelRatio || 1;
    const ratio = q === 'high' ? Math.min(dpr, 2) : q === 'medium' ? Math.min(dpr, 1.5) : 1;
    this.renderer.setPixelRatio(ratio);
    const shadows = q !== 'low';
    this.sun.castShadow = shadows;
    const size = q === 'high' ? 2048 : 1024;
    if (this.sun.shadow.mapSize.x !== size) {
      this.sun.shadow.mapSize.set(size, size);
      this.sun.shadow.map?.dispose();
      this.sun.shadow.map = null;
    }
    this.obstacles?.setShadows(shadows);
    this.particles.scale = q === 'low' ? 0.5 : 1;
    this.resize();
    this.hooks.onQualityChange?.(q);
  }

  private resize = () => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.particles.setPixelScale((h * this.renderer.getPixelRatio()) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))));
  };

  private onVisibility = () => {
    if (document.hidden && this.mode === 'running') this.hooks.onPauseRequest();
    this.last = performance.now();
  };

  private onContextLost = (e: Event) => {
    e.preventDefault();
    if (this.mode === 'running') this.hooks.onPauseRequest();
  };

  /* ---------------------------------------------------------------- */
  /* Hauptschleife                                                     */
  /* ---------------------------------------------------------------- */

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    this.trackFps(dt);

    if (this.mode === 'menu') this.updateMenu(dt);
    else this.updateRun(this.mode === 'paused' ? 0 : dt);

    this.particles.update(this.mode === 'paused' ? 0 : dt);
    this.updateSkyAndLight(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private trackFps(dt: number) {
    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 2) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
      if (this.qualitySetting === 'auto' && this.mode === 'running' && !document.hidden) {
        if (this.fps < 42) this.slowWindows++;
        else this.slowWindows = Math.max(0, this.slowWindows - 1);
        if (this.slowWindows >= 2 && this.quality !== 'low') {
          this.slowWindows = 0;
          this.applyQuality(this.quality === 'high' ? 'medium' : 'low');
        }
      }
    }
  }

  private updateMenu(dt: number) {
    this.env.update(0, 200);
    this.obstacles.update(this.menuDecor, 0, this.time);
    this.coins.update([], 0, this.time);

    if (this.wavePose > 0) this.wavePose -= dt;
    const vis: PlayerVisualState = {
      x: 0, y: 0, d: 0, pose: this.wavePose > 0 ? 'wave' : 'idle', speed: 0, vy: 0, rollProgress: 0, lean: 0,
      yaw: 0.25 + Math.sin(this.time * 0.4) * 0.12, hoverboard: false, jetpack: false, magnet: false,
      shield: false, sneakers: false, blink: false, grounded: true,
    };
    this.player.update(dt, vis, 0);

    const aspect = this.camera.aspect;
    const portrait = aspect < 1;
    const dist = portrait ? 5.6 : 5.6;
    const shop = this.menuView === 'shop';
    const sway = Math.sin(this.time * 0.25) * 0.4;
    this.camPos.set(1.2 + sway + (shop && !portrait ? -0.6 : 0), 1.8, dist);
    this.camTarget.set(shop && !portrait ? (aspect > 1.45 ? 2.1 : 1.35) : 0, shop && portrait ? 0.15 : portrait ? 1.05 : 1.3, 0);
    this.camera.fov = portrait ? 58 : 45;
    this.camera.updateProjectionMatrix();
    this.camera.position.lerp(this.camPos, Math.min(1, dt * 4));
    this.lookSmooth(this.camTarget, dt);
    this.followSun(0, 0);
  }

  private lookTarget = new THREE.Vector3(0, 1, -10);
  private lookSmooth(target: THREE.Vector3, dt: number) {
    this.lookTarget.lerp(target, Math.min(1, dt * 5));
    this.camera.lookAt(this.lookTarget);
  }

  private updateRun(dt: number) {
    const sim = this.sim;
    if (!sim) return;
    const p = sim.player;

    if (this.mode === 'running' && dt > 0) {
      sim.update(dt, this.input.consume());
      for (const e of sim.events) this.handleEvent(e);
    } else if (this.mode === 'crashed' && dt > 0) {
      this.crashTimer += dt;
      if (this.crashTimer > 1.3 && !this.gameOverSent) {
        this.gameOverSent = true;
        this.hooks.onGameOver({ stats: { ...sim.stats } });
      }
    }

    this.env.update(p.d);
    this.obstacles.update(sim.obstacles, p.d, this.time);
    this.coins.update(sim.coins, p.d, this.time);
    this.pickups.update(sim.powerups, p.d, this.time);
    this.tunnel += ((this.env.tunnelFactor(p.d)) - this.tunnel) * Math.min(1, dt * 3);

    // Darstellung des Spielers
    const crashed = this.mode === 'crashed';
    let pose: Pose = 'run';
    if (crashed) pose = 'crash';
    else if (p.rolling) pose = 'roll';
    else if (!p.grounded && sim.powerTimers.jetpack <= 0) pose = 'jump';
    const grace = p.graceTimer > 0 && !crashed;
    const vis: PlayerVisualState = {
      x: p.x,
      y: crashed ? p.y + Math.max(0, 0.6 - this.crashTimer) * 0.3 : p.y,
      d: crashed ? p.d - Math.min(1, this.crashTimer * 3) * 0.6 : p.d,
      pose,
      speed: crashed ? 0 : sim.speed,
      vy: p.vy,
      rollProgress: p.rolling ? 1 - p.rollTimer / GAME.player.rollDuration : 0,
      lean: Math.max(-1, Math.min(1, (LANE_X(p.targetLane) - p.x) / GAME.laneWidth)),
      yaw: Math.PI,
      hoverboard: sim.hoverboardActive,
      jetpack: sim.powerTimers.jetpack > 0,
      magnet: sim.powerTimers.magnet > 0,
      shield: sim.powerTimers.shield > 0,
      sneakers: sim.powerTimers.sneakers > 0,
      blink: grace && Math.floor(this.time * 14) % 2 === 0,
      grounded: p.grounded,
    };
    this.player.update(dt, vis, sim.groundY);
    this.updateRunCamera(dt, sim);

    if (this.mode === 'running') {
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.1;
        this.sendHud();
      }
    }
  }

  private updateRunCamera(dt: number, sim: RunSimulation) {
    const p = sim.player;
    const C = GAME.camera;
    const aspect = this.camera.aspect;
    const portrait = aspect < 1;
    const vfov = portrait ? 70 : C.fov;
    const halfTan = Math.tan(THREE.MathUtils.degToRad(vfov / 2));
    const dist = Math.max(C.distance, 8.2 / (2 * halfTan * aspect));
    const height = C.height * Math.pow(dist / C.distance, 0.65);
    const speedFov = Math.max(0, sim.speed - GAME.speed.start) * 0.35;
    const targetFov = vfov + speedFov + (sim.powerTimers.jetpack > 0 ? 4 : 0);
    this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 2);
    this.camera.updateProjectionMatrix();

    const jet = sim.powerTimers.jetpack > 0;
    const wantY = jet ? p.y * 0.85 : Math.max(sim.groundY * 0.8, p.y * 0.45);
    this.camY += (wantY - this.camY) * Math.min(1, dt * (jet ? 2.5 : 5));
    this.camX += (p.x * 0.78 - this.camX) * Math.min(1, dt * 9);

    this.camPos.set(this.camX, this.camY + height, -p.d + dist);
    this.camTarget.set(this.camX * 0.85, this.camY + 1.1, -p.d - C.lookAhead);

    if (this.camBlend < 1) {
      this.camBlend = Math.min(1, this.camBlend + dt * 1.6);
      const k = 1 - Math.pow(1 - this.camBlend, 3);
      this.camera.position.lerp(this.camPos, k);
      this.lookTarget.lerp(this.camTarget, k);
    } else {
      this.camera.position.copy(this.camPos);
      this.lookTarget.copy(this.camTarget);
    }
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.6);
      const a = this.shake * this.shake * 0.6;
      this.camera.position.x += (Math.random() - 0.5) * a;
      this.camera.position.y += (Math.random() - 0.5) * a;
    }
    this.camera.lookAt(this.lookTarget);
    this.followSun(p.x, p.d);
  }

  private followSun(x: number, d: number) {
    this.sun.position.set(x + 12, 28, -d + 6);
    this.sun.target.position.set(x, 0, -d - 10);
    this.sun.target.updateMatrixWorld();
  }

  private updateSkyAndLight(dt: number) {
    this.sky.position.copy(this.camera.position);
    this.clouds.position.set(this.camera.position.x, 0, this.camera.position.z);
    this.clouds.rotation.y += dt * 0.004;
    const t = this.tunnel;
    this.hemi.intensity = 1.5 - t * 0.75;
    this.sun.intensity = 2.3 - t * 1.7;
  }

  private sendHud() {
    const sim = this.sim;
    if (!sim) return;
    const powers: HudPower[] = [];
    for (const t of POWER_TYPES) {
      if (sim.powerTimers[t] > 0) powers.push({ type: t, remaining: sim.powerTimers[t], total: sim.powerDurations[t] });
    }
    this.hooks.onHud({
      score: Math.floor(sim.score),
      coins: sim.stats.coins,
      distance: Math.floor(sim.player.d),
      multiplier: sim.multiplier,
      powers,
      hoverboardRemaining: sim.hoverboardTimer,
      hoverboards: sim.hoverboards,
      megaStartOffer: !this.megaStartUsed && this.megaStarts > 0 && sim.time < GAME.megaStart.offerTime,
      fps: this.fps,
      stumble: sim.player.stumbleTimer > 0,
    });
  }

  private burst(color: string, count: number) {
    const p = this.sim?.player;
    if (!p) return;
    this.particles.emit(p.x, p.y + 1, -p.d, { count, color: [color, '#ffffff'], speed: 6, life: 0.6, size: 0.4, gravity: 2 });
  }

  private handleEvent(e: GameEvent) {
    const sim = this.sim!;
    const p = sim.player;
    switch (e.type) {
      case 'coin':
        this.particles.emit(e.x, e.y, -e.d, { count: 5, color: ['#ffe066', '#ffffff', '#ffb703'], speed: 3, life: 0.35, size: 0.3, gravity: 0, vz: -sim.speed * 0.8 });
        break;
      case 'land':
        this.particles.emit(p.x, p.y + 0.05, -p.d, { count: e.roof ? 10 : 6, color: ['#e7dccb', '#cbbfae'], speed: 2.5, life: 0.4, size: 0.4, gravity: 3 });
        break;
      case 'jump':
        if (e.super) this.particles.emit(p.x, p.y + 0.1, -p.d, { count: 14, color: ['#4ade80', '#bbf7d0'], speed: 4, life: 0.5, size: 0.35, gravity: 2 });
        break;
      case 'roll':
        this.particles.emit(p.x, p.y + 0.1, -p.d, { count: 6, color: ['#e7dccb'], speed: 2, life: 0.35, size: 0.35, gravity: 1, vz: 3 });
        break;
      case 'stumble':
        this.shake = Math.max(this.shake, 0.45);
        this.particles.emit(p.x, p.y + 1.2, -p.d, { count: 8, color: ['#fde047', '#ffffff'], speed: 3, life: 0.4, size: 0.3, gravity: 0 });
        break;
      case 'smash': {
        const o = e.obstacle;
        this.shake = Math.max(this.shake, 0.5);
        const x = LANE_X(o.lane);
        for (let i = 0; i < 3; i++) {
          this.particles.emit(x, 1 + i * 0.6, -(o.front + Math.min(o.length, 6) * 0.3 * i), {
            count: 14, color: ['#f97316', '#e5e7eb', '#facc15', '#64748b'], speed: 9, life: 0.8, size: 0.5, gravity: 14,
          });
        }
        break;
      }
      case 'crash':
        this.mode = 'crashed';
        this.input.enabled = false;
        this.crashTimer = 0;
        this.shake = 1;
        this.particles.emit(p.x, p.y + 1.3, -p.d, { count: 26, color: ['#fde047', '#ffffff', '#f97316'], speed: 7, life: 0.8, size: 0.45, gravity: 6 });
        this.sendHud();
        break;
      case 'powerup':
        this.burst(POWERUP_META[e.power].color, 30);
        break;
      case 'hoverboardOn':
        this.burst('#7dd3fc', 36);
        break;
      default:
        break;
    }
    this.hooks.onEvent(e);
  }
}
