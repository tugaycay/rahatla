import * as THREE from 'three';

interface Mark {
  x: number;
  y: number;
  size: number;
  red: number;
  purple: number;
  swell: number;
}

const SIZE = 128;
const MAX_MARKS = 28;

/** Yüzde biriken kızarma, morarma ve şişme. Doku kanalları: R kızarma, G morarma, B şişme. */
export class Damage {
  private marks: Mark[] = [];
  private readonly data = new Uint8Array(SIZE * SIZE * 4);
  readonly texture = new THREE.DataTexture(this.data, SIZE, SIZE);
  private wait = 0;
  private dirty = false;

  constructor() {
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
  }

  /** Toplam hasar, 0 ile 1 arasında. */
  get level(): number {
    return Math.min(1, this.marks.reduce((sum, m) => sum + m.red * 0.25 + m.purple * 0.7, 0) / 3);
  }

  hit(x: number, y: number, mark: Omit<Mark, 'x' | 'y'>): void {
    // Saça veya başın yanına gelen darbenin izi de yüzün görünen kenarına çekilir.
    const dx = (x - 0.5) / 0.25, dy = (y - 0.43) / 0.26;
    const far = Math.hypot(dx, dy);
    if (far > 1) {
      x = 0.5 + (dx / far) * 0.25;
      y = 0.43 + (dy / far) * 0.26;
    }
    this.marks.push({ x, y, ...mark });
    if (this.marks.length > MAX_MARKS) this.marks.shift();
    this.wait = 0;
    this.dirty = true;
  }

  /** Öpme ve sarılma izleri hızla iyileştirir. */
  soothe(amount: number): void {
    for (const m of this.marks) {
      m.red *= 1 - amount;
      m.purple *= 1 - amount;
      m.swell *= 1 - amount;
    }
    this.dirty = true;
  }

  clear(): void {
    this.marks = [];
    this.wait = 0;
    this.dirty = true;
  }

  update(dt: number): void {
    if (!this.marks.length && !this.dirty) return;
    for (const m of this.marks) {
      m.red *= Math.exp(-dt / 60);
      m.purple *= Math.exp(-dt / 600);
      m.swell *= Math.exp(-dt / 600);
    }
    this.marks = this.marks.filter((m) => m.red + m.purple + m.swell > 0.03);
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 0.25;
    this.dirty = this.marks.length > 0;
    this.draw();
  }

  private draw(): void {
    const { data, marks } = this;
    data.fill(0);
    const total = new Float32Array(SIZE * SIZE * 3);
    for (const m of marks) {
      const reach = m.size * 1.75;
      const x0 = Math.max(0, Math.floor((m.x - reach) * SIZE)), x1 = Math.min(SIZE - 1, Math.ceil((m.x + reach) * SIZE));
      const y0 = Math.max(0, Math.floor((m.y - reach) * SIZE)), y1 = Math.min(SIZE - 1, Math.ceil((m.y + reach) * SIZE));
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const dx = ((x + 0.5) / SIZE - m.x) / m.size, dy = ((y + 0.5) / SIZE - m.y) / m.size;
          // Kenarı düzensiz olsun, daire gibi durmasın.
          const angle = Math.atan2(dy, dx);
          const d = Math.hypot(dx, dy) * (1 + 0.08 * Math.sin(angle * 2 + m.x * 40) + 0.05 * Math.sin(angle * 5 + m.y * 60));
          const soft = Math.max(0, Math.exp(-2.1 * d * d) - 0.01); // kenarı deriye karışır
          const o = (y * SIZE + x) * 3;
          total[o] += m.red * soft;
          total[o + 1] += m.purple * soft;
          total[o + 2] += m.swell * soft;
        }
      }
    }
    // Üst üste binen izler doygunluğa yaklaşır, taşmaz.
    for (let i = 0; i < SIZE * SIZE; i++) for (let k = 0; k < 3; k++) data[i * 4 + k] = 255 * (1 - Math.exp(-1.25 * total[i * 3 + k]));
    this.texture.needsUpdate = true;
  }

  dispose(): void {
    this.texture.dispose();
  }
}
