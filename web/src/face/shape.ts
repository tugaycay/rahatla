import type { Point } from './types';

/** Her yüz noktasının hazır kafaya göre kayması: [x0, y0, x1, y1, ...], pencere birimiyle (y aşağı). */
export type FaceShape = number[];

const GRID = 56;
const LOW = -0.6;
const HIGH = 1.6;
/** Komşu noktaların birbirini yumuşattığı uzaklık. */
const SOFT = 0.055;
/** Fotoğraf önden ve tek olduğu için abartılı kaymalar bu sınırda tutulur. */
const LIMIT = 0.085;

const soften = (v: number) => LIMIT * Math.tanh(v / LIMIT);

/** Kafadaki her noktanın yüzün öteki yanındaki eşi. */
function mirrorOf(head: readonly Point[]): number[] {
  return head.map((p) => {
    let best = 0, near = Infinity;
    head.forEach((q, i) => {
      const d = (1 - p.x - q.x) ** 2 + (p.y - q.y) ** 2;
      if (d < near) {
        near = d;
        best = i;
      }
    });
    return best;
  });
}

/**
 * Fotoğraftaki yüzün oranlarını hazır kafanınkiyle karşılaştırır.
 * Boyut, konum ve eğiklik çıkarılır; iki yanın ortalaması alındığı için başın hafif yana dönük olması şekli bozmaz.
 * head: 0-1 aralığında kafa noktaları.
 */
export function measureShape(photo: readonly Point[], head: readonly Point[]): FaceShape {
  const n = head.length;
  const middle = (points: readonly Point[]) => {
    let x = 0, y = 0;
    for (let i = 0; i < n; i++) {
      x += points[i].x / n;
      y += points[i].y / n;
    }
    return { x, y };
  };
  const from = middle(photo), to = middle(head);
  let a = 0, b = 0, size = 0;
  for (let i = 0; i < n; i++) {
    const px = photo[i].x - from.x, py = photo[i].y - from.y;
    const qx = head[i].x - to.x, qy = head[i].y - to.y;
    a += px * qx + py * qy;
    b += px * qy - py * qx;
    size += px * px + py * py;
  }
  a /= size;
  b /= size;
  const raw = photo.slice(0, n).map((p, i) => {
    const px = p.x - from.x, py = p.y - from.y;
    return { x: a * px - b * py + to.x - head[i].x, y: b * px + a * py + to.y - head[i].y };
  });
  const mirror = mirrorOf(head);
  return raw.flatMap((d, i) => {
    const m = raw[mirror[i]];
    return [soften((d.x - m.x) / 2), soften((d.y + m.y) / 2)].map((v) => Math.round(v * 1e5) / 1e5);
  });
}

/** Kayıttan gelen şeklin kullanılabilir olup olmadığını denetler. */
export const validShape = (shape: unknown, head: readonly Point[]): shape is FaceShape =>
  Array.isArray(shape) && shape.length === head.length * 2 && shape.every((v) => Number.isFinite(v) && Math.abs(v) <= LIMIT);

/** Noktalar arasındaki yerlerde kaymayı veren yumuşak alan (pencere birimi, y aşağı). */
export function shapeField(shape: FaceShape, head: readonly Point[]): (x: number, y: number) => [number, number] {
  const grid = new Float32Array(GRID * GRID * 2);
  const step = (HIGH - LOW) / (GRID - 1);
  for (let gy = 0; gy < GRID; gy++) {
    for (let gx = 0; gx < GRID; gx++) {
      const x = LOW + gx * step, y = LOW + gy * step;
      let near = Infinity;
      for (const p of head) near = Math.min(near, (p.x - x) ** 2 + (p.y - y) ** 2);
      let total = 0, dx = 0, dy = 0;
      head.forEach((p, i) => {
        // En yakın noktanın uzaklığı çıkarılır: yüzün dışında da en yakın kenarın kayması sürer.
        const w = Math.exp(-((p.x - x) ** 2 + (p.y - y) ** 2 - near) / (2 * SOFT * SOFT));
        total += w;
        dx += w * shape[i * 2];
        dy += w * shape[i * 2 + 1];
      });
      grid[(gy * GRID + gx) * 2] = dx / total;
      grid[(gy * GRID + gx) * 2 + 1] = dy / total;
    }
  }
  return (x, y) => {
    const fx = Math.min(GRID - 1.001, Math.max(0, (x - LOW) / step)), fy = Math.min(GRID - 1.001, Math.max(0, (y - LOW) / step));
    const ix = Math.floor(fx), iy = Math.floor(fy), u = fx - ix, v = fy - iy;
    const at = (k: number) => {
      const o = (iy * GRID + ix) * 2 + k;
      return (grid[o] * (1 - u) + grid[o + 2] * u) * (1 - v) + (grid[o + GRID * 2] * (1 - u) + grid[o + GRID * 2 + 2] * u) * v;
    };
    return [at(0), at(1)];
  };
}
