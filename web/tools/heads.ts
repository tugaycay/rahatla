/**
 * Geliştirme aracı: her karakterin kafasını önden çizer, yüz noktalarını bulur ve
 * src/face/heads.json dosyasına yazar. Karakter modeli değişince yeniden açılmalıdır.
 */
import * as THREE from 'three';
import { detectFaces } from '../src/face/detector';
import { Character, type Gender } from '../src/stage/character';

const SIZE = 1024;
const MARGIN = 1.7;
const result: Record<string, number[]> = {};

for (const gender of ['erkek', 'kadin'] as Gender[]) {
  const c = await Character.load(gender);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x9fb4b8);
  scene.add(c.root, new THREE.HemisphereLight(0xffffff, 0x806050, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(0.5, 1.2, 2);
  scene.add(sun);
  const { x, y, half } = c.window;
  const h = half * MARGIN;
  const camera = new THREE.OrthographicCamera(-h, h, h, -h, 0.1, 10);
  camera.position.set(x, y, 3);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(SIZE, SIZE, false);
  renderer.render(scene, camera);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  g.drawImage(renderer.domElement, 0, 0);
  const faces = await detectFaces(canvas);
  document.title = `${gender}: ${faces.length} yüz`;
  if (faces.length !== 1) throw new Error(`${gender}: ${faces.length} yüz bulundu`);
  result[gender] = faces[0].flatMap((p) => [
    +((p.x / SIZE - 0.5) * MARGIN + 0.5).toFixed(5), +((p.y / SIZE - 0.5) * MARGIN + 0.5).toFixed(5),
  ]);
  g.fillStyle = '#e00';
  for (const p of faces[0]) g.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  canvas.style.cssText = 'width:46vw';
  document.body.append(canvas);
}
await fetch('/__heads', { method: 'POST', body: JSON.stringify(result) });
document.title = 'tamam';
