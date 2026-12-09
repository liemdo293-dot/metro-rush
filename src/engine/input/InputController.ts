import { GAME } from '../../config/gameConfig';
import type { InputState } from '../logic/types';

type Action = 'left' | 'right' | 'jump' | 'roll' | 'hoverboard';

/**
 * Tastatur + Wischgesten. Gesten werden bereits beim Überschreiten der
 * Schwelle ausgelöst (nicht erst beim Loslassen) → minimale Verzögerung.
 * Aktionen werden gepuffert, sodass schnelle Doppel-Wischer nicht verloren gehen.
 */
export class InputController {
  private queue: Action[] = [];
  private state: InputState = { left: false, right: false, jump: false, roll: false, hoverboard: false };
  private start: { x: number; y: number; t: number; id: number } | null = null;
  private consumed = false;
  private lastTap = 0;
  private el: HTMLElement;
  enabled = false;
  onPause: (() => void) | null = null;

  constructor(el: HTMLElement) {
    this.el = el;
    window.addEventListener('keydown', this.onKey);
    el.addEventListener('pointerdown', this.onDown, { passive: false });
    window.addEventListener('pointermove', this.onMove, { passive: false });
    window.addEventListener('pointerup', this.onUp, { passive: false });
    window.addEventListener('pointercancel', this.onCancel);
    el.addEventListener('touchmove', this.preventScroll, { passive: false });
    el.addEventListener('contextmenu', this.preventDefault);
  }

  dispose() {
    window.removeEventListener('keydown', this.onKey);
    this.el.removeEventListener('pointerdown', this.onDown);
    window.removeEventListener('pointermove', this.onMove);
    window.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('pointercancel', this.onCancel);
    this.el.removeEventListener('touchmove', this.preventScroll);
    this.el.removeEventListener('contextmenu', this.preventDefault);
  }

  push(a: Action) {
    if (!this.enabled) return;
    if (this.queue.length < 4) this.queue.push(a);
  }

  clear() {
    this.queue.length = 0;
    this.start = null;
  }

  /** liefert pro Frame höchstens eine Aktion je Typ; Rest bleibt gepuffert */
  consume(): InputState {
    const s = this.state;
    s.left = s.right = s.jump = s.roll = s.hoverboard = false;
    const rest: Action[] = [];
    let laneUsed = false;
    for (const a of this.queue) {
      if (a === 'left' || a === 'right') {
        if (laneUsed) {
          rest.push(a);
          continue;
        }
        laneUsed = true;
      }
      if (s[a]) rest.push(a);
      else s[a] = true;
    }
    this.queue = rest;
    return s;
  }

  private preventScroll = (e: TouchEvent) => {
    if (e.cancelable) e.preventDefault();
  };

  private preventDefault = (e: Event) => e.preventDefault();

  private onKey = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
    switch (e.code) {
      case 'ArrowLeft':
      case 'KeyA':
        this.push('left');
        break;
      case 'ArrowRight':
      case 'KeyD':
        this.push('right');
        break;
      case 'ArrowUp':
      case 'KeyW':
      case 'Space':
        this.push('jump');
        break;
      case 'ArrowDown':
      case 'KeyS':
        this.push('roll');
        break;
      case 'KeyE':
      case 'ShiftLeft':
      case 'ShiftRight':
        this.push('hoverboard');
        break;
      case 'Escape':
      case 'KeyP':
        if (this.enabled) this.onPause?.();
        return;
      default:
        return;
    }
    if (this.enabled) e.preventDefault();
  };

  private onDown = (e: PointerEvent) => {
    if (!this.enabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    this.start = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    this.consumed = false;
    if (e.cancelable) e.preventDefault();
  };

  private threshold() {
    return Math.max(18, Math.min(42, Math.min(window.innerWidth, window.innerHeight) * 0.045));
  }

  private onMove = (e: PointerEvent) => {
    const s = this.start;
    if (!s || this.consumed || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x;
    const dy = e.clientY - s.y;
    const th = this.threshold();
    if (Math.abs(dx) < th && Math.abs(dy) < th) return;
    if (Math.abs(dx) > Math.abs(dy)) this.push(dx > 0 ? 'right' : 'left');
    else this.push(dy < 0 ? 'jump' : 'roll');
    this.consumed = true;
  };

  private onUp = (e: PointerEvent) => {
    const s = this.start;
    if (!s || e.pointerId !== s.id) return;
    this.start = null;
    if (this.consumed) return;
    const dt = performance.now() - s.t;
    if (dt > 280) return;
    const now = performance.now();
    if (now - this.lastTap < GAME.hoverboard.doubleTapWindow * 1000) {
      this.push('hoverboard');
      this.lastTap = 0;
    } else {
      this.lastTap = now;
    }
  };

  private onCancel = () => {
    this.start = null;
  };
}
