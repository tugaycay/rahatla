/**
 * Geliştirme aracı: gerçek kişiye ait olmayan, oranları değiştirilmiş yüzlerle benzerliği ölçer.
 * Fotoğraf ile karaktere oturan yüzün noktalarını karşılaştırır. Hata, yüz genişliğinin yüzdesidir.
 */
import * as THREE from 'three';
import { DEFAULT_FACES } from '../src/face/defaultFace';
import { detectFaces } from '../src/face/detector';
import { bakePhoto, headPoints, photoShape, toCanvas, toTexture } from '../src/face/pipeline';
import { bakeDefault } from '../src/face/pipeline';
import type { Point } from '../src/face/types';
import { defaultLook } from '../src/core/look';
import { Character, type Gender } from '../src/stage/character';

type Warp = (x: number, y: number) => [number, number];
export const WARPS: Record<string, Warp> = {
  genis: (x, y) => [x / 1.16, y], dar: (x, y) => [x / 0.86, y],
  koseli: (x, y) => [x / (1 + 0.2 * THREE.MathUtils.smoothstep(y, 0.05, 0.3)), y],
  sivri: (x, y) => [x / (1 - 0.2 * THREE.MathUtils.smoothstep(y, 0.05, 0.3)), y],
};

function shoot(c: Character, turn: number): HTMLCanvasElement {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fb4b8);
  c.root.rotation.y = turn;
  scene.add(c.root, new THREE.HemisphereLight(0xffffff, 0x9a8070, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(0.4, 1.4, 2);
  scene.add(sun);
  const { x, y, half } = c.window;
  const h = half * 1.7;
  const camera = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 10);
  camera.position.set(x, y, 3);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(800, 800, false);
  renderer.render(scene, camera);
  const out = document.createElement('canvas');
  out.width = out.height = 800;
  out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
  renderer.dispose();
  renderer.forceContextLoss();
  return out;
}

function bend(image: HTMLCanvasElement, warp: Warp): HTMLCanvasElement {
  const g = image.getContext('2d')!;
  const source = g.getImageData(0, 0, 800, 800);
  const out = document.createElement('canvas');
  out.width = out.height = 800;
  const to = new ImageData(800, 800);
  for (let y = 0; y < 800; y++) for (let x = 0; x < 800; x++) {
    const [u, v] = warp(x / 800 - 0.5, y / 800 - 0.5);
    const sx = Math.min(799, Math.max(0, Math.round((u + 0.5) * 800))), sy = Math.min(799, Math.max(0, Math.round((v + 0.5) * 800)));
    to.data.set(source.data.subarray((sy * 800 + sx) * 4, (sy * 800 + sx) * 4 + 4), (y * 800 + x) * 4);
  }
  out.getContext('2d')!.putImageData(to, 0, 0);
  return out;
}

/** İki yüzü üst üste koyar, kalan ortalama uzaklığı yüz genişliğinin yüzdesi olarak verir. */
export function difference(a: Point[], b: Point[]): number {
  const mean = (p: Point[]) => p.reduce((s, q) => ({ x: s.x + q.x / p.length, y: s.y + q.y / p.length }), { x: 0, y: 0 });
  const ma = mean(a), mb = mean(b);
  let c = 0, s = 0, n = 0;
  a.forEach((p, i) => {
    const px = p.x - ma.x, py = p.y - ma.y, qx = b[i].x - mb.x, qy = b[i].y - mb.y;
    c += px * qx + py * qy; s += px * qy - py * qx; n += px * px + py * py;
  });
  c /= n; s /= n;
  const total = a.reduce((sum, p, i) => {
    const px = p.x - ma.x, py = p.y - ma.y;
    return sum + Math.hypot(c * px - s * py + mb.x - b[i].x, s * px + c * py + mb.y - b[i].y);
  }, 0) / a.length;
  return +((100 * total) / Math.hypot(b[454].x - b[234].x, b[454].y - b[234].y)).toFixed(2);
}

export async function likeness(gender: Gender, warp: Warp, turn = 0, weight = 0): Promise<{ once: number; sonra: number; resimler: HTMLCanvasElement[] }> {
  const model = await Character.load(gender);
  const style = DEFAULT_FACES[gender === 'erkek' ? 0 : 1];
  const start = bakeDefault(style, gender);
  model.setFace(toTexture(toCanvas(start)), start.skin);
  model.setLook(defaultLook(gender));
  const photo = bend(shoot(model, turn), warp);
  const [points] = await detectFaces(photo);
  const baked = bakePhoto(photo, points, gender);
  model.setFace(toTexture(toCanvas(baked)), baked.skin);
  if (weight) model.setBuild({ height: 179, weight });
  const before = shoot(model, 0);
  model.setShape(photoShape(points, gender), headPoints(gender, 1));
  const after = shoot(model, 0);
  const result = { once: difference(points, (await detectFaces(before))[0]), sonra: difference(points, (await detectFaces(after))[0]), resimler: [photo, before, after] };
  model.dispose();
  return result;
}
