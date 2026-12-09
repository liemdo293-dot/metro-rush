import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { CharacterDef } from '../../config/content';
import { GAME } from '../../config/gameConfig';
import type { PlayerModel, Pose } from './CharacterModel';

/** Height of the procedural figure in the game (measured from its bounding box, in meters). */
export const STANDARD_FIGURE_HEIGHT = 2.37;
/** Height of the exported GLB figure in its own units (meters, feet at y=0). */
export const GLB_SOURCE_HEIGHT = 1.82;
/** Distance covered by one full run cycle of the clip (same stride as the procedural figure). */
const RUN_CYCLE_METERS = 4.6;
const FADE_TIME = 0.15;

type ClipName = 'run' | 'jump' | 'roll' | 'idle';

/* ------------------------------------------------------------------ */
/* Loading (cached: every URL is fetched and parsed only once)         */
/* ------------------------------------------------------------------ */

const cache = new Map<string, Promise<GLTF>>();

/** Builds the URL from the Vite base so the game works under any sub path. */
export function glbUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

/**
 * Packs a glTF JSON whose binary buffer is embedded as a base64 data URI into an in-memory GLB.
 * Loading it this way needs no fetch() of a data: or blob: URL, which strict
 * Content-Security-Policies (e.g. the claude.ai artifact viewer) block.
 */
function gltfJsonToGlb(json: { buffers?: { uri?: string; byteLength: number }[] }): ArrayBuffer | null {
  const buf = json.buffers?.[0];
  if (!buf?.uri?.startsWith('data:')) return null;
  const bin = atob(buf.uri.slice(buf.uri.indexOf(',') + 1));
  delete buf.uri;
  const enc = new TextEncoder();
  let jsonBytes = enc.encode(JSON.stringify(json));
  const jsonPad = (4 - (jsonBytes.length % 4)) % 4;
  const binLen = bin.length + ((4 - (bin.length % 4)) % 4);
  const total = 12 + 8 + jsonBytes.length + jsonPad + 8 + binLen;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  const bytes = new Uint8Array(out);
  view.setUint32(0, 0x46546c67, true); // 'glTF'
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonBytes.length + jsonPad, true);
  view.setUint32(16, 0x4e4f534a, true); // 'JSON'
  bytes.set(jsonBytes, 20);
  bytes.fill(0x20, 20 + jsonBytes.length, 20 + jsonBytes.length + jsonPad);
  let o = 20 + jsonBytes.length + jsonPad;
  view.setUint32(o, binLen, true);
  view.setUint32(o + 4, 0x004e4942, true); // 'BIN\0'
  o += 8;
  for (let i = 0; i < bin.length; i++) bytes[o + i] = bin.charCodeAt(i);
  jsonBytes = new Uint8Array(0);
  return out;
}

async function fetchGltf(url: string): Promise<GLTF> {
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  const loader = new GLTFLoader();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Modell nicht gefunden: ${url} (${res.status})`);
  if (url.endsWith('.glb')) return loader.parseAsync(await res.arrayBuffer(), base);
  const json = await res.json();
  const glb = gltfJsonToGlb(json);
  return loader.parseAsync(glb ?? JSON.stringify(json), base);
}

export function loadGlb(path: string): Promise<GLTF> {
  const url = glbUrl(path);
  let promise = cache.get(url);
  if (!promise) {
    promise = fetchGltf(url);
    promise.catch((err) => {
      console.warn('[METRO RUSH] 3D-Modell konnte nicht geladen werden – Ersatzfigur wird genutzt.', err);
      cache.delete(url);
    });
    cache.set(url, promise);
  }
  return promise;
}

/* ------------------------------------------------------------------ */
/* Model                                                               */
/* ------------------------------------------------------------------ */

/**
 * Character from a GLB file with run/jump/roll/idle clips.
 * The GLB faces -Z; the procedural figure faces +Z (the engine turns it by 180 degrees),
 * so the GLB is wrapped in a group that is turned by 180 degrees as well.
 */
export class GlbCharacterModel implements PlayerModel {
  readonly root = new THREE.Group();
  readonly def: CharacterDef;
  /** carries the sideways lean when changing lanes */
  private leanGroup = new THREE.Group();
  private mixer: THREE.AnimationMixer;
  private actions = new Map<ClipName, THREE.AnimationAction>();
  private current: ClipName | null = null;

  constructor(def: CharacterDef, gltf: GLTF) {
    this.def = def;
    // clone so the cached original stays untouched and several instances are possible
    const figure = cloneSkinned(gltf.scene);

    // Scale to the same height as the procedural figure, feet on the ground.
    // The exported model is 1.82 m tall with its feet at y=0. A Box3 of a freshly cloned
    // skinned mesh is unreliable (bone matrices are not updated yet), so use the known size.
    const scale = STANDARD_FIGURE_HEIGHT / GLB_SOURCE_HEIGHT;
    figure.scale.setScalar(scale);
    figure.position.y = 0;

    figure.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        // skinned meshes move away from their bind pose bounds, so never cull them
        mesh.frustumCulled = false;
      }
    });

    const facing = new THREE.Group();
    facing.rotation.y = Math.PI;
    facing.add(figure);
    this.leanGroup.add(facing);
    this.root.add(this.leanGroup);

    this.mixer = new THREE.AnimationMixer(figure);
    for (const name of ['run', 'jump', 'roll', 'idle'] as ClipName[]) {
      const clip = THREE.AnimationClip.findByName(gltf.animations, name);
      if (!clip) continue;
      const action = this.mixer.clipAction(clip);
      if (name === 'jump' || name === 'roll') {
        action.setLoop(THREE.LoopOnce, 1);
        action.clampWhenFinished = true;
      }
      this.actions.set(name, action);
    }
    this.play('idle');
  }

  /** Which clip belongs to which game pose. */
  static clipForPose(pose: Pose): ClipName {
    switch (pose) {
      case 'run': return 'run';
      case 'jump':
      case 'fly': return 'jump';
      case 'roll': return 'roll';
      default: return 'idle'; // idle, wave, surf (standing on the board), crash
    }
  }

  private play(name: ClipName) {
    if (this.current === name) return;
    const next = this.actions.get(name);
    if (!next) return;
    const prev = this.current ? this.actions.get(this.current) : undefined;
    next.reset().play();
    if (prev) prev.crossFadeTo(next, FADE_TIME, false);
    this.current = name;
  }

  animate(dt: number, pose: Pose, speed: number, opts: { rollProgress?: number; vy?: number; lean?: number } = {}) {
    const clipName = GlbCharacterModel.clipForPose(pose);
    this.play(clipName);
    const action = this.actions.get(clipName);

    if (action) {
      if (clipName === 'run') {
        // faster game speed = faster steps
        action.timeScale = THREE.MathUtils.clamp((speed / RUN_CYCLE_METERS) * action.getClip().duration, 0.7, 2.5);
      } else if (clipName === 'roll') {
        // the clip follows the roll timer of the game exactly
        action.timeScale = action.getClip().duration / GAME.player.rollDuration;
      }
    }
    this.mixer.update(dt);

    const k = 1 - Math.exp(-dt * 18);
    const lean = (opts.lean ?? 0) * 0.25;
    this.leanGroup.rotation.z += (lean - this.leanGroup.rotation.z) * k;
  }

  setSneakerGlow(_on: boolean) {
    // the GLB has no separate shoe material, so there is nothing to glow
  }

  dispose() {
    // geometry and textures are shared through the cache and must not be freed
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.mixer.getRoot());
  }
}
