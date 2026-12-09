import * as THREE from 'three';

const MAX = 900;

export interface EmitOptions {
  count: number;
  color: string | string[];
  speed?: number;
  spread?: number;
  up?: number;
  life?: number;
  size?: number;
  gravity?: number;
  /** zusätzliche Bewegung in z (z. B. mit dem Spieler mitlaufen) */
  vz?: number;
}

/**
 * Ein einziges Partikelsystem (Points + eigener Shader) für alle Effekte:
 * Münzfunkeln, Crash-Trümmer, Jetpack-Flammen, Hoverboard-Spur usw.
 */
export class Particles {
  readonly points: THREE.Points;
  private pos = new Float32Array(MAX * 3);
  private vel = new Float32Array(MAX * 3);
  private col = new Float32Array(MAX * 3);
  private alpha = new Float32Array(MAX);
  private size = new Float32Array(MAX);
  private life = new Float32Array(MAX);
  private maxLife = new Float32Array(MAX);
  private grav = new Float32Array(MAX);
  private baseSize = new Float32Array(MAX);
  private cursor = 0;
  private tmpColor = new THREE.Color();
  private geo: THREE.BufferGeometry;
  scale = 1;

  constructor() {
    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    this.geo.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { pxScale: { value: 300 } },
      vertexShader: /* glsl */ `
        attribute float alpha; attribute float size; attribute vec3 color;
        uniform float pxScale;
        varying float vA; varying vec3 vC;
        void main() {
          vA = alpha; vC = color;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = size * pxScale / max(0.1, -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main() {
          vec2 p = gl_PointCoord - 0.5;
          float d = length(p);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.0, d) * vA;
          gl_FragColor = vec4(vC * (0.7 + 0.6 * (0.5 - d)), a);
        }`,
    });
    this.points = new THREE.Points(this.geo, mat);
    this.points.frustumCulled = false;
  }

  setPixelScale(v: number) {
    (this.points.material as THREE.ShaderMaterial).uniforms.pxScale.value = v;
  }

  emit(x: number, y: number, z: number, o: EmitOptions) {
    const count = Math.max(1, Math.round(o.count * this.scale));
    const colors = Array.isArray(o.color) ? o.color : [o.color];
    const speed = o.speed ?? 4;
    const spread = o.spread ?? 0.3;
    for (let n = 0; n < count; n++) {
      const i = this.cursor;
      this.cursor = (this.cursor + 1) % MAX;
      const i3 = i * 3;
      this.pos[i3] = x + (Math.random() - 0.5) * spread;
      this.pos[i3 + 1] = y + (Math.random() - 0.5) * spread;
      this.pos[i3 + 2] = z + (Math.random() - 0.5) * spread;
      // gleichmäßig in einer Kugel streuen
      const u = Math.random() * 2 - 1;
      const t = Math.random() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u);
      const s = speed * (0.4 + Math.random() * 0.6);
      this.vel[i3] = r * Math.cos(t) * s;
      this.vel[i3 + 1] = Math.abs(u) * s * 0.6 + (o.up ?? 0);
      this.vel[i3 + 2] = r * Math.sin(t) * s + (o.vz ?? 0);
      this.tmpColor.set(colors[n % colors.length]);
      this.col[i3] = this.tmpColor.r;
      this.col[i3 + 1] = this.tmpColor.g;
      this.col[i3 + 2] = this.tmpColor.b;
      const life = (o.life ?? 0.6) * (0.7 + Math.random() * 0.5);
      this.life[i] = life;
      this.maxLife[i] = life;
      this.grav[i] = o.gravity ?? 6;
      this.baseSize[i] = (o.size ?? 0.35) * (0.7 + Math.random() * 0.6);
      this.alpha[i] = 1;
      this.size[i] = this.baseSize[i];
    }
  }

  update(dt: number) {
    for (let i = 0; i < MAX; i++) {
      if (this.life[i] <= 0) {
        if (this.alpha[i] !== 0) {
          this.alpha[i] = 0;
          this.size[i] = 0;
        }
        continue;
      }
      this.life[i] -= dt;
      const i3 = i * 3;
      this.vel[i3 + 1] -= this.grav[i] * dt;
      this.pos[i3] += this.vel[i3] * dt;
      this.pos[i3 + 1] += this.vel[i3 + 1] * dt;
      this.pos[i3 + 2] += this.vel[i3 + 2] * dt;
      const k = Math.max(0, this.life[i] / this.maxLife[i]);
      this.alpha[i] = k;
      this.size[i] = this.baseSize[i] * (0.4 + 0.6 * k);
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.alpha.needsUpdate = true;
    this.geo.attributes.size.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
  }
}
