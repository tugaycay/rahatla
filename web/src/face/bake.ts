import type { Pixels, Point, Rgb, Triangle } from './types';

/** Yüzün dış çizgisi (MediaPipe nokta numaraları, sırayla). */
const OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377,
  152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];
/** Ten renginin okunduğu yerler: yanaklar, alın, burun sırtı. */
const SKIN_POINTS = [50, 280, 205, 425, 101, 330, 151, 108, 337, 195];
const LOW = 48;

export interface BakedFace {
  pixels: Pixels;
  skin: Rgb;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const smoothstep = (t: number) => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};
const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1];

export function readSkin(photo: Pixels, face: readonly Point[]): Rgb {
  const width = Math.hypot(face[454].x - face[234].x, face[454].y - face[234].y);
  const reach = Math.max(1, Math.round(width * 0.02));
  const channels: number[][] = [[], [], []];
  for (const index of SKIN_POINTS) {
    const { x, y } = face[index];
    for (let dy = -reach; dy <= reach; dy++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const px = clamp(Math.round(x) + dx, 0, photo.width - 1);
        const py = clamp(Math.round(y) + dy, 0, photo.height - 1);
        const at = (py * photo.width + px) * 4;
        for (let c = 0; c < 3; c++) channels[c].push(photo.data[at + c]);
      }
    }
  }
  return channels.map(median) as Rgb;
}

/** Fotoğraftaki yüzü üçgen üçgen esnetip 3D kafanın yüz düzenine taşır. */
export function warpFace(
  photo: Pixels, from: readonly Point[], to: readonly Point[], triangles: readonly Triangle[], size: number,
): Pixels {
  const out = new Uint8ClampedArray(size * size * 4);
  const { data, width, height } = photo;
  for (const [ia, ib, ic] of triangles) {
    const a = to[ia], b = to[ib], c = to[ic];
    const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
    if (Math.abs(area) < 1e-6) continue;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x)));
    const x1 = Math.min(size - 1, Math.ceil(Math.max(a.x, b.x, c.x)));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y)));
    const y1 = Math.min(size - 1, Math.ceil(Math.max(a.y, b.y, c.y)));
    const p = from[ia], q = from[ib], r = from[ic];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cx = x + 0.5, cy = y + 0.5;
        const wb = ((cx - a.x) * (c.y - a.y) - (c.x - a.x) * (cy - a.y)) / area;
        const wc = ((b.x - a.x) * (cy - a.y) - (cx - a.x) * (b.y - a.y)) / area;
        const wa = 1 - wb - wc;
        if (wa < -0.001 || wb < -0.001 || wc < -0.001) continue;
        const sx = clamp(p.x * wa + q.x * wb + r.x * wc - 0.5, 0, width - 1.001);
        const sy = clamp(p.y * wa + q.y * wb + r.y * wc - 0.5, 0, height - 1.001);
        const ix = Math.floor(sx), iy = Math.floor(sy);
        const fx = sx - ix, fy = sy - iy;
        const s = (iy * width + ix) * 4;
        const right = ix + 1 < width ? 4 : 0;
        const down = iy + 1 < height ? width * 4 : 0;
        const o = (y * size + x) * 4;
        for (let k = 0; k < 3; k++) {
          const top = data[s + k] * (1 - fx) + data[s + right + k] * fx;
          const bottom = data[s + down + k] * (1 - fx) + data[s + down + right + k] * fx;
          out[o + k] = top * (1 - fy) + bottom * fy;
        }
        out[o + 3] = 255;
      }
    }
  }
  return { data: out, width: size, height: size };
}

/** Yüzün yumuşatılmış genel ışık haritası; boş yerler komşularından dolar. */
function lightMap(face: Pixels): Float32Array {
  const cell = face.width / LOW;
  let map = new Float32Array(LOW * LOW * 4);
  for (let y = 0; y < face.height; y++) {
    for (let x = 0; x < face.width; x++) {
      const s = (y * face.width + x) * 4;
      if (!face.data[s + 3]) continue;
      const o = (Math.floor(y / cell) * LOW + Math.floor(x / cell)) * 4;
      for (let k = 0; k < 3; k++) map[o + k] += face.data[s + k];
      map[o + 3] += 1;
    }
  }
  // Ağırlıklı kutu bulanıklığı: ağırlık kanalı da bulanıklaştığı için kenarlar kararmaz.
  for (let pass = 0; pass < 3; pass++) {
    for (const step of [4, LOW * 4]) {
      const next = new Float32Array(map.length);
      for (let i = 0; i < LOW * LOW; i++) {
        const along = step === 4 ? i % LOW : Math.floor(i / LOW);
        for (let d = -2; d <= 2; d++) {
          if (along + d < 0 || along + d >= LOW) continue;
          for (let k = 0; k < 4; k++) next[i * 4 + k] += map[i * 4 + d * step + k];
        }
      }
      map = next;
    }
  }
  for (let i = 0; i < map.length; i += 4) {
    const weight = map[i + 3] || 1;
    for (let k = 0; k < 3; k++) map[i + k] /= weight;
  }
  return map;
}

/** Her hücre için yüz çizgisine işaretli uzaklık (içerisi artı). */
function edgeDistance(oval: readonly Point[], size: number): Float32Array {
  const map = new Float32Array(LOW * LOW * 4);
  const cell = size / LOW;
  for (let gy = 0; gy < LOW; gy++) {
    for (let gx = 0; gx < LOW; gx++) {
      const x = (gx + 0.5) * cell, y = (gy + 0.5) * cell;
      let nearest = Infinity;
      let inside = false;
      for (let i = 0, j = oval.length - 1; i < oval.length; j = i++) {
        const a = oval[j], b = oval[i];
        const dx = b.x - a.x, dy = b.y - a.y;
        const t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
        nearest = Math.min(nearest, Math.hypot(a.x + dx * t - x, a.y + dy * t - y));
        if (a.y > y !== b.y > y && x < a.x + ((y - a.y) / dy) * dx) inside = !inside;
      }
      map[(gy * LOW + gx) * 4] = inside ? nearest : -nearest;
    }
  }
  return map;
}

function sampleLow(map: Float32Array, x: number, y: number, size: number, channel: number): number {
  const fx = clamp((x / size) * LOW - 0.5, 0, LOW - 1.001);
  const fy = clamp((y / size) * LOW - 0.5, 0, LOW - 1.001);
  const ix = Math.floor(fx), iy = Math.floor(fy);
  const u = fx - ix, v = fy - iy;
  const i = (iy * LOW + ix) * 4 + channel;
  return (map[i] * (1 - u) + map[i + 4] * u) * (1 - v) + (map[i + LOW * 4] * (1 - u) + map[i + LOW * 4 + 4] * u) * v;
}

/**
 * Yüz dokusunu üretir: esnetir, ışık farkını azaltır, kenarları cilde karıştırır.
 * Kenara yaklaştıkça yüzün genel rengi ten rengine eşitlenir; böylece dikiş izi kalmaz.
 */
export function bakeFace(
  photo: Pixels, from: readonly Point[], to: readonly Point[], triangles: readonly Triangle[], size: number,
): BakedFace {
  const skin = readSkin(photo, from);
  const pixels = warpFace(photo, from, to, triangles, size);
  const light = lightMap(pixels);
  const oval = OVAL.map((i) => to[i]);
  const distance = edgeDistance(oval, size);
  const faceWidth = Math.hypot(to[454].x - to[234].x, to[454].y - to[234].y);
  const feather = faceWidth * 0.13;
  const { data } = pixels;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const o = (y * size + x) * 4;
      if (!data[o + 3]) continue;
      const depth = sampleLow(distance, x, y, size, 0);
      const flatten = 0.3 + 0.7 * (1 - smoothstep(depth / (feather * 2.4)));
      for (let k = 0; k < 3; k++) {
        const ratio = clamp(skin[k] / Math.max(1, sampleLow(light, x, y, size, k)), 0.45, 2.2);
        data[o + k] = data[o + k] * (1 + (ratio - 1) * flatten);
      }
      data[o + 3] = 255 * smoothstep((depth - faceWidth * 0.01) / feather);
    }
  }
  return { pixels, skin };
}
