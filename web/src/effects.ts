import type { Interaction, InteractionId } from './core/interactions';
import { pick } from './core/random';

export interface Spot {
  x: number;
  y: number;
}

const svg = (box: string, body: string) => `<svg viewBox="${box}" fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

/** Her telefonda aynı görünsün diye çizilen aletler. */
const DRAWN: Partial<Record<InteractionId, string>> = {
  sopa: svg('0 0 100 100', '<path d="M84 8c7-3 13 3 9 11L43 73 30 62z" fill="#d99a52" stroke="#5b3416" stroke-width="4"/><path d="M84 15 44 58" stroke="#f3c98d" stroke-width="5"/><path d="m39 69-23 20" stroke="#5b3416" stroke-width="13"/><path d="m39 69-23 20" stroke="#e4572e" stroke-width="7" stroke-dasharray="5 7"/><circle cx="13" cy="91" r="6" fill="#d99a52" stroke="#5b3416" stroke-width="4"/>'),
  terlik: svg('0 0 100 100', '<g transform="rotate(42 50 50)"><path d="M30 10c18-9 38 2 38 24 0 14-5 20-3 34 2 15-5 25-17 25S27 84 28 70c1-13-9-20-12-34C14 24 20 15 30 10z" fill="#3f78b5" stroke="#1f2a30" stroke-width="4"/><path d="M42 24c-2 12-13 20-22 24M42 24c6 12 14 17 24 19" stroke="#ffd166" stroke-width="10"/><circle cx="42" cy="23" r="4" fill="#1f2a30"/></g>'),
  gidiklama: svg('0 0 100 100', '<path d="M88 8C56 8 26 28 24 66l-4 8c30 2 62-18 68-66z" fill="#f28ab2" stroke="#7a2c4f" stroke-width="4"/><path d="M78 20C52 36 32 58 10 94M56 34l-4 20M42 48l-4 18M60 31l16 2" stroke="#7a2c4f" stroke-width="4"/>'),
  kirbac: svg('0 0 100 100', '<path d="M22 72C26 30 48 84 58 42S82 14 92 30" stroke="#7a4a24" stroke-width="7"/><path d="m10 92 14-22" stroke="#4a2a12" stroke-width="14"/>'),
};

export const iconOf = (action: Interaction) => DRAWN[action.id] ?? action.icon;

/** Ekranın üstünde uçan alet, yazı ve parçacıklar. */
export class Effects {
  constructor(private readonly layer: HTMLElement) {}

  private add(className: string, content: string, x: number, y: number): HTMLElement {
    const element = document.createElement('div');
    element.className = className;
    element.innerHTML = content;
    element.style.left = `${x}px`;
    element.style.top = `${y}px`;
    this.layer.append(element);
    return element;
  }

  private run(element: Element, frames: Keyframe[], ms: number, easing = 'ease-out'): void {
    element.animate(frames, { duration: ms, easing, fill: 'forwards' }).finished
      .catch(() => undefined).then(() => element.remove());
  }

  /** Alet, hitAt saniyesinde dokunulan noktaya değer. side 1: sağdan gelir. */
  approach(action: Interaction, goal: Spot, side: number, hitAt: number, straight = false): void {
    const wide = this.layer.clientWidth;
    const ms = hitAt * 1000;
    if (action.id === 'kirbac') {
      const from = side > 0 ? wide + 20 : -20;
      const line = this.add('kirbac-cizgi', '', 0, 0);
      const middle = (from + goal.x) / 2;
      line.innerHTML = `<svg><path d="M${from} ${goal.y + 90} C ${middle} ${goal.y - 190}, ${middle} ${goal.y + 130}, ${goal.x} ${goal.y}" fill="none" stroke="#7a4a24" stroke-width="8" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/></svg>`;
      line.querySelector('path')!.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: ms, easing: 'ease-in', fill: 'forwards' });
      this.run(line, [{ opacity: 1 }, { opacity: 1, offset: 0.7 }, { opacity: 0 }], ms + 260);
      return;
    }
    const icon = this.add('ucan', iconOf(action), goal.x, goal.y);
    const flip = side < 0 ? ' scaleX(-1)' : '';
    if (action.rub) {
      const frames: Keyframe[] = [];
      for (let i = 0; i < 7; i++) frames.push({ transform: `translate(${i % 2 ? 15 : -15}px, ${(i % 3) * 7}px) rotate(${i % 2 ? 14 : -14}deg)${flip}`, opacity: 1 });
      frames.push({ transform: `scale(.8)${flip}`, opacity: 0 });
      this.run(icon, frames, 620, 'linear');
      return;
    }
    if (straight && action.mark) {
      // Karşıdan: ekrandan karaktere doğru gider; sopa tepeden iner.
      const start = action.id === 'sopa' ? `translate(${side * 26}px, -190px) rotate(${side * -75}deg) scale(2)` : 'translateY(120px) scale(2.9)';
      const total = ms + 220;
      this.run(icon, [
        { transform: start, opacity: 0.45, easing: 'cubic-bezier(.6,0,.9,.6)' },
        { transform: 'scale(.95)', opacity: 1, offset: ms / total },
        { transform: 'scale(1.15)', opacity: 0 },
      ], total, 'linear');
      return;
    }
    if (action.id === 'sopa' || action.id === 'terlik') {
      // Sapından savrulur: ucu dokunulan noktaya gelir, sapı geldiği yanda kalır.
      icon.classList.add('savur');
      if (side > 0) icon.style.marginLeft = '94px';
      const mirror = side > 0 ? 'scaleX(-1) ' : '';
      const total = ms + 300;
      this.run(icon, [
        { transform: `${mirror}rotate(-70deg)`, opacity: 0.5, easing: 'cubic-bezier(.7,0,1,.7)' },
        { transform: `${mirror}rotate(29deg)`, opacity: 1, offset: ms / total },
        { transform: `${mirror}rotate(18deg)`, opacity: 1, offset: (ms + 170) / total },
        { transform: `${mirror}rotate(-20deg)`, opacity: 0 },
      ], total, 'linear');
      return;
    }
    const start = action.id === 'yumruk' || action.id === 'sarilma'
      ? 'translateY(170px) scale(2.1)' : `translate(${side * wide * 0.45}px, ${action.id === 'tekme' ? 60 : -30}px) rotate(${side * 50}deg)${flip}`;
    const total = ms + (action.mark ? 170 : 480);
    this.run(icon, [
      { transform: start, opacity: 0.4, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { transform: `scale(1)${flip}`, opacity: 1, offset: ms / total },
      { transform: `scale(1.12)${flip}`, opacity: 0 },
    ], total, 'linear');
  }

  /** Darbenin değdiği yerde çizgi film patlaması. */
  impact(at: Spot, strong: boolean): void {
    const points = Array.from({ length: 22 }, (_, i) => {
      const r = i % 2 ? 24 : 40 + Math.random() * 9;
      const a = (i / 22) * Math.PI * 2;
      return `${50 + Math.cos(a) * r},${50 + Math.sin(a) * r}`;
    }).join(' ');
    const star = this.add('patlama', svg('0 0 100 100', `<polygon points="${points}" fill="#fff" stroke="#f6c445" stroke-width="7"/>`), at.x, at.y);
    const size = strong ? 1.15 : 0.8;
    this.run(star, [
      { transform: 'scale(.2)', opacity: 1 }, { transform: `scale(${size})`, opacity: 0.95, offset: 0.35 }, { transform: `scale(${size * 1.25})`, opacity: 0 },
    ], 210);
  }

  /** Baygınken başın çevresinde dönen yıldızlar. Dönen işlev kaldırır. */
  halo(where: () => Spot & { size: number }): () => void {
    const ring = this.add('hale', Array.from({ length: 5 }, (_, i) => `<b>${i % 2 ? '🐦' : '⭐'}</b>`).join(''), 0, 0);
    let alive = true;
    const turn = (now: number) => {
      if (!alive) return;
      const { x, y, size } = where();
      ring.style.transform = `translate(${x}px, ${y - size * 0.5}px)`;
      [...ring.children].forEach((bit, i) => {
        const a = now / 420 + (i / 5) * Math.PI * 2;
        (bit as HTMLElement).style.transform = `translate(-50%, -50%) translate(${Math.cos(a) * size * 1.5}px, ${Math.sin(a) * size * 0.55}px) scale(${0.85 + 0.25 * Math.sin(a)})`;
      });
      requestAnimationFrame(turn);
    };
    requestAnimationFrame(turn);
    return () => {
      alive = false;
      ring.remove();
    };
  }

  burst(text: string, y: number, x: number, side: number): void {
    const word = this.add('yazi', text, 0, y);
    const margin = word.offsetWidth * 0.62 + 8;
    word.style.left = `${Math.min(this.layer.clientWidth - margin, Math.max(margin, x))}px`;
    const tilt = -side * 9;
    this.run(word, [
      { transform: `scale(.2) rotate(${tilt}deg)` }, { transform: `scale(1.2) rotate(${tilt}deg)`, offset: 0.2 },
      { transform: `scale(1) rotate(${tilt}deg)`, offset: 0.35 }, { transform: `scale(1) rotate(${tilt}deg)`, opacity: 1, offset: 0.75 },
      { transform: `scale(1.1) rotate(${tilt}deg)`, opacity: 0 },
    ], 850);
  }

  scatter(icons: readonly string[], x: number, y: number, count: number, reach: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const far = reach * (0.7 + Math.random() * 0.6);
      const bit = this.add('parca', pick(icons, Math.random), x, y);
      this.run(bit, [
        { transform: 'scale(.3)', opacity: 1 },
        { transform: `translate(${Math.cos(angle) * far}px, ${Math.sin(angle) * far - 25}px) scale(1.1) rotate(${angle * 40}deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${Math.cos(angle) * far * 1.15}px, ${Math.sin(angle) * far + 25}px) scale(.6)`, opacity: 0 },
      ], 900 + Math.random() * 300);
    }
  }
}
