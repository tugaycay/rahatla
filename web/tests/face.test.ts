import { FaceLandmarker } from '@mediapipe/tasks-vision';
import { describe, expect, it } from 'vitest';
import { bakeFace, warpFace } from '../src/face/bake';
import { faceTriangles } from '../src/face/detector';
import heads from '../src/face/heads.json';
import { findProblem } from '../src/face/quality';
import { measureShape, shapeField, validShape } from '../src/face/shape';
import type { Pixels, Point } from '../src/face/types';

const SIZE = 256;
const head = (heads as unknown as Record<string, number[]>).erkek;
const face: Point[] = Array.from({ length: head.length / 2 }, (_, i) => ({
  x: head[i * 2] * SIZE, y: head[i * 2 + 1] * SIZE,
}));

function photo(width: number, height: number, color: (x: number, y: number) => number[]): Pixels {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set([...color(x, y), 255], (y * width + x) * 4);
  return { data, width, height };
}
const at = (p: Pixels, x: number, y: number) => [...p.data.slice((Math.round(y) * p.width + Math.round(x)) * 4).slice(0, 4)];

describe('yüz ağı', () => {
  it('her üçlü gerçekten bir üçgendir', () => {
    const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
    expect(edges.length % 3).toBe(0);
    for (let i = 0; i < edges.length; i += 3) {
      expect(edges[i].end).toBe(edges[i + 1].start);
      expect(edges[i + 1].end).toBe(edges[i + 2].start);
      expect(edges[i + 2].end).toBe(edges[i].start);
    }
    expect(Math.max(...faceTriangles().flat())).toBeLessThan(face.length);
  });
});

describe('yüz aktarımı', () => {
  it('eğik ve farklı boyuttaki fotoğrafta her noktayı kendi yerine taşır', () => {
    const turn = 0.25, scale = 1.7;
    const from = face.map((p) => ({
      x: 330 + scale * (Math.cos(turn) * (p.x - 128) - Math.sin(turn) * (p.y - 128)),
      y: 330 + scale * (Math.sin(turn) * (p.x - 128) + Math.cos(turn) * (p.y - 128)),
    }));
    const source = photo(660, 660, (x, y) => [x * 0.38, y * 0.38, 90]);
    const out = warpFace(source, from, face, faceTriangles(), SIZE);
    for (const i of [1, 50, 280, 151, 199, 195]) {
      const [r, g, , a] = at(out, face[i].x, face[i].y);
      expect(a).toBe(255);
      expect(Math.abs(r - from[i].x * 0.38)).toBeLessThan(3);
      expect(Math.abs(g - from[i].y * 0.38)).toBeLessThan(3);
    }
    // Gözlerin ve dudak arasının içi de dolu olmalı.
    for (const [a, b] of [[33, 133], [362, 263], [78, 308]]) {
      expect(at(out, (face[a].x + face[b].x) / 2, (face[a].y + face[b].y) / 2)[3]).toBe(255);
    }
  });

  it('kenarda saydamlaşır ve yandan ışığı ten rengine yaklaştırır', () => {
    const lit = photo(SIZE, SIZE, (x) => [120 + x * 0.4, 90 + x * 0.3, 70 + x * 0.25]);
    const { pixels, skin } = bakeFace(lit, face, face, faceTriangles(), SIZE);
    expect(at(pixels, 2, 2)[3]).toBe(0);
    expect(at(pixels, face[1].x, face[1].y)[3]).toBe(255);
    const inset = (i: number) => ({ x: face[i].x * 0.86 + face[1].x * 0.14, y: face[i].y });
    const l = inset(234), r = inset(454);
    const before = Math.abs(at(lit, l.x, l.y)[0] - at(lit, r.x, r.y)[0]);
    const after = Math.abs(at(pixels, l.x, l.y)[0] - at(pixels, r.x, r.y)[0]);
    expect(after).toBeLessThan(before * 0.35);
    expect(Math.abs(at(pixels, l.x, l.y)[0] - skin[0])).toBeLessThan(15);
  });
});

describe('fotoğraf kontrolü', () => {
  it('düz yüzü kabul eder; küçük, yandan ve ağzı açık yüzü reddeder', () => {
    const big = face.map((p) => ({ x: p.x * 2, y: p.y * 2 }));
    expect(findProblem(big)).toBeNull();
    expect(findProblem(big.map((p) => ({ x: p.x * 0.1, y: p.y * 0.1 })))).toBe('kucuk');
    expect(findProblem(big.map((p, i) => (i === 1 ? { ...p, x: p.x + 90 } : p)))).toBe('yandan');
    expect(findProblem(big.map((p, i) => (i === 14 ? { ...p, y: p.y + 60 } : p)))).toBe('agiz-acik');
  });
});

describe('yüz şekli', () => {
  const unit = face.map((p) => ({ x: p.x / SIZE, y: p.y / SIZE }));
  const move = (points: Point[], turn: number, scale: number) => points.map((p) => ({
    x: 400 + scale * (Math.cos(turn) * p.x - Math.sin(turn) * p.y), y: 90 + scale * (Math.sin(turn) * p.x + Math.cos(turn) * p.y),
  }));
  const width = (s: number[]) => s[454 * 2] - s[234 * 2];
  const jaw = (s: number[]) => s[397 * 2] - s[172 * 2];

  it('aynı yüz, büyütülse ve eğilse de şekli değiştirmez', () => {
    for (const v of measureShape(move(unit, 0.3, 900), unit)) expect(Math.abs(v)).toBeLessThan(0.006);
  });

  it('geniş yüzü genişletir, dar yüzü daraltır, geniş çeneyi ayırt eder', () => {
    const stretch = (k: number) => measureShape(move(unit.map((p) => ({ x: p.x * k, y: p.y })), 0.1, 700), unit);
    expect(width(stretch(1.15))).toBeGreaterThan(0.025);
    expect(width(stretch(0.88))).toBeLessThan(-0.025);
    const square = measureShape(move(unit.map((p) => ({ x: 0.5 + (p.x - 0.5) * (p.y > 0.62 ? 1.2 : 1), y: p.y })), 0, 700), unit);
    expect(jaw(square)).toBeGreaterThan(width(square) + 0.03);
  });

  it('hafif yana dönük fotoğraf iki yanı eşit bırakır', () => {
    const turned = measureShape(move(unit.map((p) => ({ x: p.x + 0.12 * (p.x - 0.5) ** 2, y: p.y })), 0, 700), unit);
    expect(Math.abs(turned[454 * 2] + turned[234 * 2])).toBeLessThan(0.004);
  });

  it('alan noktalardaki kaymayı izler, bozuk kayıt reddedilir', () => {
    const shape = measureShape(move(unit.map((p) => ({ x: p.x * 1.15, y: p.y })), 0, 700), unit);
    const field = shapeField(shape, unit);
    for (const i of [234, 454, 152, 1]) expect(Math.abs(field(unit[i].x, unit[i].y)[0] - shape[i * 2])).toBeLessThan(0.012);
    expect(validShape(shape, unit)).toBe(true);
    expect(validShape([1, 2], unit)).toBe(false);
    expect(validShape(shape.map(() => NaN), unit)).toBe(false);
  });
});
