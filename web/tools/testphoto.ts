/** Geliştirme aracı: gerçek kişiye ait olmayan, eğik ve yandan ışıklı bir deneme fotoğrafı üretir. */
import * as THREE from 'three';
import { defaultLook, type Look } from '../src/core/look';
import { DEFAULT_FACES } from '../src/face/defaultFace';
import { bakeDefault, toCanvas, toTexture } from '../src/face/pipeline';
import { Character, type Gender } from '../src/stage/character';

export async function testPhoto(gender: Gender, style: number, turn = 0.15, tilt = 0.12, count = 1, look: Partial<Look> = {}): Promise<File> {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6f7f63);
  for (let i = 0; i < count; i++) {
    const c = await Character.load(gender);
    const baked = bakeDefault(DEFAULT_FACES[(style + i) % 3], gender);
    c.setFace(toTexture(toCanvas(baked)), baked.skin);
    c.setLook({ ...defaultLook(gender), ...look });
    c.root.rotation.set(0, turn, tilt);
    c.root.position.x = (i - (count - 1) / 2) * 0.55;
    scene.add(c.root);
  }
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.1));
  const lamp = new THREE.DirectionalLight(0xffd9a0, 3);
  lamp.position.set(3, 1.6, 1.5);
  scene.add(lamp);
  const camera = new THREE.PerspectiveCamera(22, 0.75, 0.1, 10);
  camera.position.set(-0.15, 1.5, 2.2);
  camera.lookAt(count > 1 ? 0 : -0.15, 1.5, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(1200, 1600, false);
  renderer.render(scene, camera);
  const blob = await new Promise<Blob>((r) => renderer.domElement.toBlob((b) => r(b!), 'image/jpeg', 0.85));
  renderer.dispose();
  return new File([blob], 'deneme.jpg', { type: 'image/jpeg' });
}
