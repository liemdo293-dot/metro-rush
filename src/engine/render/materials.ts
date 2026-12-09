import * as THREE from 'three';

/* Toon-Shading mit 4 Stufen → Cartoon-Look */
let gradient: THREE.DataTexture | null = null;
function gradientMap(): THREE.DataTexture {
  if (!gradient) {
    const data = new Uint8Array([95, 165, 220, 255]);
    gradient = new THREE.DataTexture(data, data.length, 1, THREE.RedFormat);
    gradient.minFilter = THREE.NearestFilter;
    gradient.magFilter = THREE.NearestFilter;
    gradient.generateMipmaps = false;
    gradient.needsUpdate = true;
  }
  return gradient;
}

export interface ToonOptions {
  emissive?: string;
  emissiveIntensity?: number;
  map?: THREE.Texture | null;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
  key?: string;
}

const cache = new Map<string, THREE.Material>();

export function toon(color: string, opts: ToonOptions = {}): THREE.MeshToonMaterial {
  const key = `toon|${color}|${opts.emissive ?? ''}|${opts.emissiveIntensity ?? ''}|${opts.map?.uuid ?? ''}|${opts.transparent ?? ''}|${opts.opacity ?? ''}|${opts.side ?? ''}|${opts.key ?? ''}`;
  let m = cache.get(key) as THREE.MeshToonMaterial | undefined;
  if (!m) {
    m = new THREE.MeshToonMaterial({
      color: new THREE.Color(color),
      gradientMap: gradientMap(),
      map: opts.map ?? null,
      transparent: !!opts.transparent,
      opacity: opts.opacity ?? 1,
      side: opts.side ?? THREE.FrontSide,
    });
    if (opts.emissive) {
      m.emissive = new THREE.Color(opts.emissive);
      m.emissiveIntensity = opts.emissiveIntensity ?? 1;
    }
    cache.set(key, m);
  }
  return m;
}

/** unbeleuchtetes Material für Leuchtelemente (Lampen, Scheinwerfer) */
export function glow(color: string, opacity = 1): THREE.MeshBasicMaterial {
  const key = `glow|${color}|${opacity}`;
  let m = cache.get(key) as THREE.MeshBasicMaterial | undefined;
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color), transparent: opacity < 1, opacity, depthWrite: opacity >= 1 });
    cache.set(key, m);
  }
  return m;
}

/* ------------------------------------------------------------------ */
/* Prozedurale Canvas-Texturen – alles lokal, offline verfügbar        */
/* ------------------------------------------------------------------ */

const texCache = new Map<string, THREE.Texture>();

function canvasTexture(key: string, w: number, h: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void, repeat = false): THREE.Texture {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, w, h);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
  }
  texCache.set(key, t);
  return t;
}

export function windowTexture(lit: boolean): THREE.Texture {
  return canvasTexture(`windows${lit}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f4f1ec';
    ctx.fillRect(0, 0, w, h);
    // Fassadenlinien
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    for (let y = 0; y < h; y += 8) ctx.fillRect(0, y, w, 1);
    // 2x2 Fenster pro Kachel
    for (let i = 0; i < 2; i++) {
      for (let j = 0; j < 2; j++) {
        const x = 12 + i * 64;
        const y = 12 + j * 64;
        ctx.fillStyle = '#dcd6cc';
        ctx.fillRect(x - 4, y - 4, 48, 48);
        const warm = lit && (i + j * 2) % 3 === 0;
        const g = ctx.createLinearGradient(x, y, x + 40, y + 40);
        g.addColorStop(0, warm ? '#ffe9a8' : '#5b7fb6');
        g.addColorStop(1, warm ? '#f7b955' : '#2c3e66');
        ctx.fillStyle = g;
        ctx.fillRect(x, y, 40, 40);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath();
        ctx.moveTo(x + 4, y + 36);
        ctx.lineTo(x + 18, y + 4);
        ctx.lineTo(x + 26, y + 4);
        ctx.lineTo(x + 12, y + 36);
        ctx.fill();
        ctx.fillStyle = '#e8e2d8';
        ctx.fillRect(x + 19, y, 2, 40);
      }
    }
  }, true);
}

export function gravelTexture(): THREE.Texture {
  return canvasTexture('gravel', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#9a8c7e';
    ctx.fillRect(0, 0, w, h);
    let s = 7;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 900; i++) {
      const v = 110 + Math.floor(r() * 90);
      ctx.fillStyle = `rgb(${v},${v - 10},${v - 22})`;
      ctx.fillRect(r() * w, r() * h, 2 + r() * 3, 2 + r() * 3);
    }
  }, true);
}

export function stripeTexture(a: string, b: string, diagonal = true): THREE.Texture {
  return canvasTexture(`stripe${a}${b}${diagonal}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = a;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = b;
    if (diagonal) {
      for (let i = -h; i < w + h; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 32, 0);
        ctx.lineTo(i + 32 + h, h);
        ctx.lineTo(i + h, h);
        ctx.fill();
      }
    } else {
      for (let x = 0; x < w; x += 64) ctx.fillRect(x, 0, 32, h);
    }
  }, true);
}

export function tileTexture(): THREE.Texture {
  return canvasTexture('tiles', 128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#5a6b7d';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) {
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = (x + y) % 64 === 0 ? '#6f8297' : '#63768a';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
  }, true);
}

const ADS: { bg: [string, string]; title: string; sub: string; fg: string; shape: 'bolt' | 'pizza' | 'cloud' | 'logo' }[] = [
  { bg: ['#ff3d77', '#ff9a3d'], title: 'ZAPP!', sub: 'ENERGY SODA', fg: '#ffffff', shape: 'bolt' },
  { bg: ['#ffd23d', '#ff7b3d'], title: 'PIXEL PIZZA', sub: 'In 8 Bit geliefert', fg: '#3b1d0f', shape: 'pizza' },
  { bg: ['#3dc3ff', '#5b5bff'], title: 'NIMBUS AIR', sub: 'Flieg leichter.', fg: '#ffffff', shape: 'cloud' },
  { bg: ['#2b1055', '#7c3aed'], title: 'METRO RUSH', sub: 'Lauf. Spring. Rutsch.', fg: '#ffe066', shape: 'logo' },
];

export const AD_COUNT = ADS.length;

export function adTexture(i: number): THREE.Texture {
  const ad = ADS[i % ADS.length];
  return canvasTexture(`ad${i}`, 512, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, ad.bg[0]);
    g.addColorStop(1, ad.bg[1]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    for (let k = 0; k < 6; k++) {
      ctx.beginPath();
      ctx.arc(60 + k * 90, 230 - (k % 2) * 40, 50 + k * 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Symbol
    ctx.save();
    ctx.translate(410, 128);
    ctx.fillStyle = ad.fg;
    if (ad.shape === 'bolt') {
      ctx.beginPath();
      ctx.moveTo(10, -90); ctx.lineTo(-50, 10); ctx.lineTo(-5, 10); ctx.lineTo(-20, 90); ctx.lineTo(50, -15); ctx.lineTo(5, -15); ctx.closePath();
      ctx.fill();
    } else if (ad.shape === 'pizza') {
      ctx.fillStyle = '#ffe28a';
      ctx.beginPath(); ctx.moveTo(-60, -70); ctx.lineTo(60, -70); ctx.lineTo(0, 85); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c2410c'; ctx.fillRect(-64, -84, 128, 20);
      ctx.fillStyle = '#dc2626';
      [[-20, -40], [18, -30], [0, 5], [-8, 40]].forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x, y, 12, 0, 7); ctx.fill(); });
    } else if (ad.shape === 'cloud') {
      ctx.beginPath();
      ctx.arc(-35, 10, 35, 0, 7); ctx.arc(10, -15, 45, 0, 7); ctx.arc(50, 15, 32, 0, 7); ctx.fillRect(-35, 10, 85, 37);
      ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 70, 0, 7); ctx.fill();
      ctx.fillStyle = '#ff2d78';
      ctx.beginPath(); ctx.moveTo(-22, -40); ctx.lineTo(38, 0); ctx.lineTo(-22, 40); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.fillStyle = ad.fg;
    ctx.font = '900 64px Fredoka, system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(ad.title, 30, 100, 330);
    ctx.font = '600 30px Fredoka, system-ui, sans-serif';
    ctx.fillText(ad.sub, 32, 165, 330);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, w - 10, h - 10);
  });
}

export function signTexture(text: string, bg = '#1d4ed8', fg = '#ffffff'): THREE.Texture {
  return canvasTexture(`sign${text}${bg}`, 512, 128, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = '800 70px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 4, w - 40);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, w - 16, h - 16);
  });
}

export function textBadgeTexture(text: string, bg: string, fg: string): THREE.Texture {
  return canvasTexture(`badge${text}${bg}`, 128, 128, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    ctx.font = '900 72px Fredoka, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 4);
  });
}

export function skyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color('#3aa8ff') },
      mid: { value: new THREE.Color('#9fdcff') },
      bottom: { value: new THREE.Color('#ffe1b8') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vPos;
      void main() {
        vPos = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
      varying vec3 vPos;
      void main() {
        float h = vPos.y;
        vec3 c = h > 0.12 ? mix(mid, top, smoothstep(0.12, 0.65, h)) : mix(bottom, mid, smoothstep(-0.05, 0.12, h));
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}

export const FOG_COLOR = '#ffe4c4';
