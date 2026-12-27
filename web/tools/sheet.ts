/** Geliştirme aracı: görünüşleri ve duruşları tek sayfada yan yana çizer. */
import * as THREE from 'three';
import { defaultLook, type Look } from '../src/core/look';
import { DEFAULT_FACES } from '../src/face/defaultFace';
import { bakeDefault, headPoints, toCanvas, toTexture } from '../src/face/pipeline';
import { Character, type Gender } from '../src/stage/character';
import type { Expression, PoseTarget } from '../src/stage/reactions';

export interface Cell {
  g?: Gender;
  look?: Partial<Look>;
  pose?: PoseTarget;
  face?: Expression;
  turn?: number;
  /** Görünen yükseklik aralığı (boyun oranı): [alt, üst]. */
  view?: [number, number];
  weight?: number;
  title?: string;
  setup?: (c: Character) => void;
}

export async function sheet(cells: Cell[], columns = 5, width = 190, ratio = 1.5): Promise<void> {
  document.getElementById('sayfa')?.remove();
  const page = document.createElement('div');
  page.id = 'sayfa';
  page.style.cssText = `position:fixed;inset:0;z-index:99;background:#fff;display:grid;grid-template-columns:repeat(${columns},${width}px);align-content:start;font:11px system-ui`;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.shadowMap.enabled = true;
  renderer.setSize(width * 2, width * 2 * ratio, false);
  const models = new Map<Gender, Character>();
  for (const cell of cells) {
    const g = cell.g ?? 'erkek';
    let c = models.get(g);
    if (!c) {
      c = await Character.load(g);
      const baked = bakeDefault(DEFAULT_FACES[g === 'erkek' ? 0 : 1], g);
      c.setFace(toTexture(toCanvas(baked)), baked.skin);
      c.setShape(null, headPoints(g, 1));
      models.set(g, c);
    }
    c.setLook({ ...defaultLook(g), ...cell.look });
    c.setBuild({ height: g === 'erkek' ? 179 : 164, weight: cell.weight ?? (g === 'erkek' ? 74 : 60) });
    c.damage.clear();
    c.target = cell.pose ?? {};
    c.expression = cell.face ?? {};
    c.stiffness = 170;
    cell.setup?.(c);
    for (let i = 0; i < 70; i++) c.update(0.03);
    c.root.rotation.y = cell.turn ?? 0;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x6f8f80);
    scene.add(c.root, new THREE.HemisphereLight(0xffffff, 0xd9b48f, 2));
    const sun = new THREE.DirectionalLight(0xfff1dd, 2.1);
    sun.position.set(1.1, 3.2, 3.4);
    const rim = new THREE.DirectionalLight(0xffd9ae, 2.4);
    rim.position.set(-1.8, 2.6, -2.4);
    scene.add(sun, rim);
    const [low, high] = (cell.view ?? [-0.03, 1.12]).map((v) => v * c.shownHeight);
    const camera = new THREE.PerspectiveCamera(24, 1 / ratio, 0.1, 30);
    camera.position.set(0, (low + high) / 2, (high - low) / 2 / Math.tan((12 * Math.PI) / 180));
    renderer.render(scene, camera);
    const out = document.createElement('canvas');
    out.width = width * 2;
    out.height = width * 2 * ratio;
    out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
    out.style.cssText = `width:${width}px;display:block`;
    const box = document.createElement('div');
    box.append(out, cell.title ?? '');
    page.append(box);
  }
  document.body.append(page);
  models.forEach((m) => m.dispose());
  renderer.dispose();
  renderer.forceContextLoss();
}
