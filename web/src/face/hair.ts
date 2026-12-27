import type { HairStyle } from '../core/look';
import { readSkin } from './bake';
import type { Pixels, Point, Rgb } from './types';

export interface HairGuess {
  style: HairStyle;
  color: string;
}

const gap = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const median = (v: number[]) => v.sort((a, b) => a - b)[v.length >> 1];
const hex = (c: Rgb) => `#${c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;

/** Yüzün çevresine bakarak saç rengini ve en yakın modeli tahmin eder. Kesin değildir, oyuncu değiştirebilir. */
export function guessHair(photo: Pixels, face: readonly Point[], gender: 'erkek' | 'kadin'): HairGuess | null {
  const skin = readSkin(photo, face);
  const top = face[10], chin = face[152];
  const up = { x: top.x - chin.x, y: top.y - chin.y };
  const across = { x: face[454].x - face[234].x, y: face[454].y - face[234].y };
  /** Yüze göre konum: v alından yukarı (yüz boyu), u yana (yüz eni). */
  const read = (u: number, v: number): Rgb | null => {
    const channels: number[][] = [[], [], []];
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const x = Math.round(top.x + up.x * (v + j * 0.012) + across.x * (u + i * 0.015));
        const y = Math.round(top.y + up.y * (v + j * 0.012) + across.y * (u + i * 0.015));
        if (x < 0 || y < 0 || x >= photo.width || y >= photo.height) continue;
        for (let k = 0; k < 3; k++) channels[k].push(photo.data[(y * photo.width + x) * 4 + k]);
      }
    }
    return channels[0].length ? (channels.map(median) as Rgb) : null;
  };
  // Her sütunda alından yukarı çıkıp tenden ayrılan ilk rengi arar; açık alın saçsız sayılmasın.
  const columns = [-0.2, -0.12, -0.04, 0.04, 0.12, 0.2].map((u) => [0.05, 0.09, 0.13, 0.17, 0.21].map((v) => read(u, v)).filter((c) => c !== null));
  if (columns.filter((c) => c.length >= 3).length < 4) return null; // kafanın üstü fotoğrafta yok
  const covered = columns.flatMap((c) => c.filter((p) => gap(p, skin) > 52).slice(0, 2));
  if (columns.filter((c) => c.some((p) => gap(p, skin) > 52)).length < 3) return { style: 'yok', color: '#2a1a12' };
  const color = [0, 1, 2].map((k) => median(covered.map((c) => c[k]))) as Rgb;
  const same = (c: Rgb | null) => c !== null && gap(c, color) < 48;
  const share = (spots: [number, number][]) => spots.filter(([u, v]) => same(read(u, v))).length / spots.length;
  // Çene hizasında, yüzün iki yanında da saç varsa uzundur.
  const levels = [-0.75, -0.85, -0.95];
  const left = share(levels.flatMap((v) => [-0.6, -0.68].map((u) => [u, v] as [number, number])));
  const right = share(levels.flatMap((v) => [0.6, 0.68].map((u) => [u, v] as [number, number])));
  // Kısa saç alından yüz boyunun yarısı kadar yükselmez, kabarık saç yükselir.
  const tall = [-0.1, 0, 0.1].flatMap((u) => [0.5, 0.55].map((v) => read(u, v)));
  const high = tall.filter((c) => c !== null && gap(c, color) < 55).length / tall.length;
  const style: HairStyle = Math.min(left, right) > 0.4 ? 'kut' : gender === 'kadin' ? 'atkuyrugu' : high > 0.6 ? 'kabarik' : 'kisa';
  // 3D ışık rengi biraz açar; telafi için hafif koyulaştırılır.
  return { style, color: hex(color.map((c) => c * 0.88) as Rgb) };
}
