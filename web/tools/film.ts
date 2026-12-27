/** Geliştirme aracı: bir hareketi oyundaki gibi oynatıp ardışık karelerini yan yana çizer. */
import * as THREE from 'three';
import { defaultLook, type Look } from '../src/core/look';
import { DEFAULT_FACES } from '../src/face/defaultFace';
import { bakeDefault, headPoints, toCanvas, toTexture } from '../src/face/pipeline';
import { Character, type Gender } from '../src/stage/character';
import type { Reaction } from '../src/stage/reactions';

export async function film(rows: { data: Reaction; from: number; step: number; look?: Partial<Look>; weight?: number; g?: Gender }[], columns = 10, width = 95, ratio = 1.9): Promise<void> {
  document.getElementById('sayfa')?.remove();
  const page = document.createElement('div');
  page.id = 'sayfa';
  page.style.cssText = `position:fixed;inset:0;z-index:99;background:#fff;display:grid;grid-template-columns:repeat(${columns},${width}px);align-content:start`;
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(width * 2, width * 2 * ratio, false);
  for (const row of rows) {
    const g = row.g ?? 'erkek';
    const c = await Character.load(g);
    const baked = bakeDefault(DEFAULT_FACES[g === 'erkek' ? 0 : 1], g);
    c.setFace(toTexture(toCanvas(baked)), baked.skin);
    c.setShape(null, headPoints(g, 1));
    c.setLook({ ...defaultLook(g), ...row.look });
    c.setBuild({ height: 175, weight: row.weight ?? 72 });
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fbfb4);
    scene.add(c.root, new THREE.HemisphereLight(0xffffff, 0xb08a6a, 2));
    const sun = new THREE.DirectionalLight(0xffffff, 2);
    sun.position.set(1, 3, 3);
    scene.add(sun);
    const camera = new THREE.PerspectiveCamera(24, 1 / ratio, 0.1, 30);
    camera.position.set(0, 1.0, 5.3);
    for (let i = 0; i < 60; i++) c.update(1 / 60);
    let index = -1, time = 0, shot = 0;
    while (shot < columns) {
      while (index + 1 < row.data.keys.length && row.data.keys[index + 1].at <= time) {
        const key = row.data.keys[++index];
        c.target = key.pose;
        c.expression = key.face ?? {};
        c.stiffness = key.stiffness ?? 170;
      }
      c.update(1 / 60);
      time += 1 / 60;
      if (time < row.from + shot * row.step) continue;
      shot++;
      renderer.render(scene, camera);
      const out = document.createElement('canvas');
      out.width = width * 2;
      out.height = width * 2 * ratio;
      out.getContext('2d')!.drawImage(renderer.domElement, 0, 0);
      out.style.cssText = `width:${width}px;display:block`;
      page.append(out);
    }
    c.dispose();
  }
  document.body.append(page);
  renderer.dispose();
  renderer.forceContextLoss();
}
