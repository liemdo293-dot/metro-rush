import { Howl, Howler } from 'howler';

/**
 * Sound-System auf Howler.js-Basis.
 * Alle Sounds und die Musik werden beim Start prozedural synthetisiert und als
 * WAV-Data-URI an Howler übergeben → keine externen Dateien, voll offlinefähig,
 * und fehlende Audiodateien können das Spiel nie zum Absturz bringen.
 */
export type SfxName =
  | 'coin' | 'jump' | 'superJump' | 'land' | 'roll' | 'crash' | 'powerup' | 'click'
  | 'hoverboard' | 'gameover' | 'stumble' | 'smash' | 'purchase' | 'reward' | 'lane' | 'error';

const SR = 22050;

type Wave = 'sine' | 'square' | 'saw' | 'tri' | 'noise';

function osc(w: Wave, phase: number): number {
  const p = phase - Math.floor(phase);
  switch (w) {
    case 'sine': return Math.sin(p * Math.PI * 2);
    case 'square': return p < 0.5 ? 0.8 : -0.8;
    case 'saw': return p * 2 - 1;
    case 'tri': return 1 - 4 * Math.abs(p - 0.5);
    case 'noise': return Math.random() * 2 - 1;
  }
}

interface ToneOpts {
  wave?: Wave;
  f0: number;
  f1?: number;
  dur: number;
  vol?: number;
  at?: number;
  attack?: number;
  /** Exponent der Abklingkurve */
  curve?: number;
  lowpass?: number;
}

function addTone(buf: Float32Array, o: ToneOpts) {
  const start = Math.floor((o.at ?? 0) * SR);
  const len = Math.floor(o.dur * SR);
  const vol = o.vol ?? 0.5;
  const attack = Math.max(1, Math.floor((o.attack ?? 0.005) * SR));
  const curve = o.curve ?? 1.6;
  let phase = 0;
  let lp = 0;
  const a = o.lowpass ? Math.min(1, (2 * Math.PI * o.lowpass) / SR) : 1;
  for (let i = 0; i < len && start + i < buf.length; i++) {
    const t = i / len;
    const f = o.f1 !== undefined ? o.f0 + (o.f1 - o.f0) * t : o.f0;
    phase += f / SR;
    let s = osc(o.wave ?? 'sine', phase);
    lp += a * (s - lp);
    s = lp;
    const env = (i < attack ? i / attack : 1) * Math.pow(1 - t, curve);
    buf[start + i] += s * env * vol;
  }
}

function render(dur: number, fn: (b: Float32Array) => void): Float32Array {
  const b = new Float32Array(Math.ceil(dur * SR));
  fn(b);
  return b;
}

function toWavDataUri(samples: Float32Array): string {
  // weiches Limiting
  let peak = 0;
  for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i]));
  const norm = peak > 0.95 ? 0.95 / peak : 1;
  const bytes = new Uint8Array(44 + samples.length * 2);
  const v = new DataView(bytes.buffer);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); w(8, 'WAVE');
  w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, SR, true); v.setUint32(28, SR * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * norm));
    v.setInt16(44 + i * 2, s * 32767, true);
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return 'data:audio/wav;base64,' + btoa(bin);
}

const note = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

function synthSfx(): Record<SfxName, Float32Array> {
  return {
    coin: render(0.22, (b) => {
      addTone(b, { wave: 'square', f0: note(83), dur: 0.06, vol: 0.25, lowpass: 5000 });
      addTone(b, { wave: 'square', f0: note(88), dur: 0.16, vol: 0.25, at: 0.05, lowpass: 5000 });
    }),
    jump: render(0.25, (b) => addTone(b, { wave: 'square', f0: 260, f1: 620, dur: 0.22, vol: 0.22, lowpass: 2500, curve: 1 })),
    superJump: render(0.4, (b) => {
      addTone(b, { wave: 'square', f0: 300, f1: 1100, dur: 0.35, vol: 0.2, lowpass: 3000, curve: 1 });
      addTone(b, { wave: 'sine', f0: 600, f1: 1600, dur: 0.3, vol: 0.2, at: 0.05 });
    }),
    land: render(0.15, (b) => {
      addTone(b, { wave: 'noise', f0: 1, dur: 0.1, vol: 0.35, lowpass: 600, curve: 2.5 });
      addTone(b, { wave: 'sine', f0: 140, f1: 60, dur: 0.12, vol: 0.4 });
    }),
    roll: render(0.35, (b) => addTone(b, { wave: 'noise', f0: 1, dur: 0.33, vol: 0.35, lowpass: 1400, attack: 0.05, curve: 1.2 })),
    lane: render(0.12, (b) => addTone(b, { wave: 'noise', f0: 1, dur: 0.1, vol: 0.18, lowpass: 2500, attack: 0.02 })),
    crash: render(0.8, (b) => {
      addTone(b, { wave: 'noise', f0: 1, dur: 0.6, vol: 0.7, lowpass: 2200, curve: 2 });
      addTone(b, { wave: 'sine', f0: 120, f1: 35, dur: 0.5, vol: 0.7 });
      addTone(b, { wave: 'square', f0: 400, f1: 90, dur: 0.4, vol: 0.15, lowpass: 1500 });
    }),
    stumble: render(0.3, (b) => {
      addTone(b, { wave: 'noise', f0: 1, dur: 0.18, vol: 0.4, lowpass: 1200, curve: 2 });
      addTone(b, { wave: 'sine', f0: 220, f1: 110, dur: 0.25, vol: 0.4 });
    }),
    smash: render(0.6, (b) => {
      addTone(b, { wave: 'noise', f0: 1, dur: 0.5, vol: 0.55, lowpass: 3500, curve: 2.2 });
      addTone(b, { wave: 'square', f0: 900, f1: 200, dur: 0.3, vol: 0.12, lowpass: 3000 });
    }),
    powerup: render(0.55, (b) => {
      [72, 76, 79, 84].forEach((n, i) => addTone(b, { wave: 'square', f0: note(n), dur: 0.14, vol: 0.18, at: i * 0.08, lowpass: 4000 }));
      addTone(b, { wave: 'sine', f0: note(96), dur: 0.25, vol: 0.12, at: 0.3 });
    }),
    hoverboard: render(0.7, (b) => {
      addTone(b, { wave: 'saw', f0: 120, f1: 520, dur: 0.6, vol: 0.18, lowpass: 1800, curve: 1 });
      addTone(b, { wave: 'noise', f0: 1, dur: 0.5, vol: 0.2, lowpass: 3000, attack: 0.1 });
    }),
    click: render(0.06, (b) => addTone(b, { wave: 'square', f0: 1200, f1: 900, dur: 0.05, vol: 0.18, lowpass: 4000, curve: 3 })),
    error: render(0.25, (b) => {
      addTone(b, { wave: 'square', f0: 220, dur: 0.1, vol: 0.18, lowpass: 2000 });
      addTone(b, { wave: 'square', f0: 165, dur: 0.12, vol: 0.18, at: 0.11, lowpass: 2000 });
    }),
    purchase: render(0.6, (b) => {
      [79, 84, 88, 91].forEach((n, i) => addTone(b, { wave: 'tri', f0: note(n), dur: 0.2, vol: 0.3, at: i * 0.07 }));
      addTone(b, { wave: 'square', f0: note(96), dur: 0.2, vol: 0.08, at: 0.3, lowpass: 5000 });
    }),
    reward: render(0.9, (b) => {
      [72, 76, 79, 84, 88].forEach((n, i) => addTone(b, { wave: 'tri', f0: note(n), dur: 0.3, vol: 0.28, at: i * 0.09 }));
      addTone(b, { wave: 'sine', f0: note(96), dur: 0.4, vol: 0.15, at: 0.45 });
    }),
    gameover: render(1.2, (b) => {
      [67, 64, 60, 55].forEach((n, i) => addTone(b, { wave: 'tri', f0: note(n), dur: 0.35, vol: 0.32, at: i * 0.2 }));
    }),
  };
}

/** Eigene, schlichte Loop-Komposition: 8 Takte, 124 BPM */
function synthMusic(): Float32Array {
  const bpm = 124;
  const beat = 60 / bpm;
  const bars = 8;
  const dur = bars * 4 * beat;
  // Akkordgrundtöne (MIDI) je Takt – I, vi, IV, V, I, iii, IV, V in F-Dur
  const roots = [53, 50, 46, 48, 53, 45, 46, 48];
  const chordTypes = [[0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7], [0, 4, 7], [0, 3, 7], [0, 4, 7], [0, 4, 7]];
  // Melodie: [Takt, Achtel, MIDI, Länge in Achteln]
  const melody: [number, number, number, number][] = [
    [0, 0, 77, 2], [0, 2, 79, 1], [0, 3, 81, 2], [0, 6, 79, 2],
    [1, 0, 77, 1], [1, 1, 74, 1], [1, 2, 76, 2], [1, 4, 77, 3],
    [2, 0, 74, 2], [2, 2, 77, 2], [2, 4, 81, 2], [2, 6, 82, 2],
    [3, 0, 84, 3], [3, 3, 82, 1], [3, 4, 81, 2], [3, 6, 79, 2],
    [4, 0, 81, 2], [4, 2, 84, 1], [4, 3, 86, 2], [4, 6, 84, 2],
    [5, 0, 81, 1], [5, 1, 79, 1], [5, 2, 77, 2], [5, 4, 76, 3],
    [6, 0, 77, 2], [6, 2, 81, 2], [6, 4, 84, 1], [6, 5, 82, 1], [6, 6, 81, 2],
    [7, 0, 79, 2], [7, 2, 77, 1], [7, 3, 79, 1], [7, 4, 76, 4],
  ];
  return render(dur, (b) => {
    const e = beat / 2;
    for (let bar = 0; bar < bars; bar++) {
      const t0 = bar * 4 * beat;
      const root = roots[bar];
      // Drums
      for (let q = 0; q < 4; q++) {
        const t = t0 + q * beat;
        if (q % 2 === 0) addTone(b, { wave: 'sine', f0: 150, f1: 45, dur: 0.18, vol: 0.55, at: t, curve: 2 });
        else addTone(b, { wave: 'noise', f0: 1, dur: 0.14, vol: 0.28, at: t, lowpass: 4500, curve: 2.5 });
        addTone(b, { wave: 'noise', f0: 1, dur: 0.04, vol: 0.08, at: t + e, lowpass: 9000, curve: 3 });
        addTone(b, { wave: 'noise', f0: 1, dur: 0.03, vol: 0.05, at: t, lowpass: 9000, curve: 3 });
      }
      // Bass (Achtel, Oktavsprung)
      for (let i = 0; i < 8; i++) {
        const n = root - 12 + (i % 2 === 1 ? 12 : 0);
        addTone(b, { wave: 'saw', f0: note(n), dur: e * 0.9, vol: 0.16, at: t0 + i * e, lowpass: 700, curve: 1.2 });
      }
      // Akkord-Stabs auf den Offbeats
      for (const off of [1, 3, 5, 7]) {
        for (const iv of chordTypes[bar]) {
          addTone(b, { wave: 'square', f0: note(root + 12 + iv), dur: e * 0.6, vol: 0.035, at: t0 + off * e, lowpass: 2200, curve: 2 });
        }
      }
    }
    for (const [bar, eighth, n, len] of melody) {
      const t = bar * 4 * beat + eighth * e;
      addTone(b, { wave: 'tri', f0: note(n), dur: len * e * 0.95, vol: 0.14, at: t, attack: 0.01, curve: 0.8 });
      addTone(b, { wave: 'square', f0: note(n), dur: len * e * 0.9, vol: 0.03, at: t, lowpass: 3000, curve: 1 });
    }
  });
}

export interface AudioSettings {
  musicOn: boolean;
  sfxOn: boolean;
  musicVolume: number;
  sfxVolume: number;
}

class AudioService {
  private sfx = new Map<SfxName, Howl>();
  private music: Howl | null = null;
  private initialized = false;
  private failed = false;
  private settings: AudioSettings = { musicOn: true, sfxOn: true, musicVolume: 0.55, sfxVolume: 0.8 };
  private wantMusic = false;
  private coinPitch = 0;
  private lastCoin = 0;

  /** Erst nach der ersten Nutzerinteraktion aufrufen (Autoplay-Regeln) */
  init() {
    if (this.initialized || this.failed) return;
    this.initialized = true;
    try {
      const sounds = synthSfx();
      (Object.keys(sounds) as SfxName[]).forEach((name) => {
        this.sfx.set(name, new Howl({ src: [toWavDataUri(sounds[name])], format: ['wav'], volume: 1, pool: name === 'coin' ? 8 : 3 }));
      });
      // Musik etwas verzögert erzeugen, damit der erste Klick nicht hängt
      setTimeout(() => {
        try {
          this.music = new Howl({ src: [toWavDataUri(synthMusic())], format: ['wav'], loop: true, volume: 0 });
          if (this.wantMusic) this.startMusic();
        } catch (err) {
          console.warn('[audio] Musik konnte nicht erzeugt werden', err);
        }
      }, 60);
    } catch (err) {
      this.failed = true;
      console.warn('[audio] Audio nicht verfügbar – Spiel läuft stumm weiter.', err);
    }
  }

  apply(s: AudioSettings) {
    this.settings = s;
    if (this.music) {
      this.music.volume(s.musicOn ? s.musicVolume * 0.6 : 0);
      if (!s.musicOn && this.music.playing()) this.music.pause();
      if (s.musicOn && this.wantMusic && !this.music.playing()) this.music.play();
    }
  }

  play(name: SfxName, opts: { rate?: number; volume?: number } = {}) {
    if (!this.settings.sfxOn || this.failed) return;
    const h = this.sfx.get(name);
    if (!h) return;
    try {
      const id = h.play();
      h.volume(this.settings.sfxVolume * (opts.volume ?? 1), id);
      if (opts.rate) h.rate(opts.rate, id);
    } catch {
      /* Audio-Fehler nie bis ins Spiel durchreichen */
    }
  }

  /** Münzen: Tonhöhe steigt bei schnellen Folgen */
  coin() {
    const now = performance.now();
    this.coinPitch = now - this.lastCoin < 350 ? Math.min(this.coinPitch + 1, 8) : 0;
    this.lastCoin = now;
    this.play('coin', { rate: 1 + this.coinPitch * 0.035, volume: 0.6 });
  }

  startMusic() {
    this.wantMusic = true;
    if (!this.music || !this.settings.musicOn) return;
    try {
      if (!this.music.playing()) this.music.play();
      this.music.fade(this.music.volume(), this.settings.musicVolume * 0.6, 600);
    } catch {
      /* ignorieren */
    }
  }

  duckMusic(on: boolean) {
    if (!this.music || !this.settings.musicOn) return;
    this.music.volume(this.settings.musicVolume * (on ? 0.25 : 0.6));
  }

  muteAll(muted: boolean) {
    Howler.mute(muted);
  }
}

export const audio = new AudioService();
