/** Geliştirme aracı: her giyside ızgara noktalarına dokunup yırtığın dokunulan yerden sapmasını ölçer. */
import * as THREE from 'three';
import { defaultLook, type Look } from '../src/core/look';
import type { ClothPoint } from '../src/core/rips';
import { Character, type Gender } from '../src/stage/character';
import { IDLE_ACTS } from '../src/stage/reactions';

export async function ripCheck(): Promise<string[]> {
  const out: string[] = [];
  for (const g of ['erkek', 'kadin'] as Gender[]) {
    const c = await Character.load(g);
    const cases: [Partial<Look>, number, number][] = [[{ top: 'mont' }, 74, 0], [{ top: 'tisort', pants: 'sort' }, 74, 0], [{ top: 'atlet', pants: 'etek' }, 60, 0], [{ top: 'kazak' }, 125, 0], [{ top: 'takim' }, 74, 1]];
    for (const [look, weight, posed] of cases) {
      c.setLook({ ...defaultLook(g), ...look });
      c.setBuild({ height: 175, weight });
      c.target = posed ? IDLE_ACTS.kizgin[0].keys[0].pose : {};
      for (let i = 0; i < 60; i++) c.update(0.03);
      c.root.updateMatrixWorld(true);
      const camera = new THREE.PerspectiveCamera(24, 375 / 812, 0.1, 30);
      camera.position.set(0, 1.18, 5);
      camera.updateMatrixWorld(true);
      camera.lookAt(0, 1.1, 0);
      camera.updateMatrixWorld(true);
      const meshes: THREE.SkinnedMesh[] = [];
      c.root.traverse((m) => m instanceof THREE.SkinnedMesh && m.visible && /^(Tisort|Pantolon|Etek)$/.test((m.material as THREE.Material).name) && meshes.push(m));
      const errors: number[] = [];
      let missed = 0, times = 0;
      for (let x = -0.4; x <= 0.4; x += 0.05) for (let y = -0.75; y <= 0.75; y += 0.04) {
        const caster = new THREE.Raycaster();
        caster.setFromCamera(new THREE.Vector2(x * 2, y), camera);
        for (const m of meshes) m.boundingSphere = m.boundingBox = null;
        const direct = caster.intersectObjects(meshes, false)[0];
        if (!direct) continue;
        const t = performance.now();
        const at: ClothPoint | null = c.clothUnder(caster.ray);
        times = Math.max(times, performance.now() - t);
        if (!at) {
          missed++;
          continue;
        }
        // Yırtığın dünyadaki yeri: en yakın köşenin çizildiği yer
        let best = Infinity;
        const w = new THREE.Vector3(), p = new THREE.Vector3(), rest = new THREE.Vector3(at.x, at.y, at.z);
        for (const m of meshes) {
          const position = m.geometry.getAttribute('position');
          if (((m.material as THREE.Material).name === 'Tisort') !== (at.on === 'ust')) continue;
          for (let i = 0; i < position.count; i++) {
            const d = p.fromBufferAttribute(position, i).distanceTo(rest);
            if (d < best) {
              best = d;
              m.getVertexPosition(i, w).applyMatrix4(m.matrixWorld);
            }
          }
        }
        errors.push(caster.ray.distanceToPoint(w) * 100);
      }
      errors.sort((a, b) => a - b);
      out.push(`${g} ${JSON.stringify(look)} kilo ${weight} duruş ${posed}: ${errors.length} nokta, bulunamayan ${missed}, orta ${errors[errors.length >> 1]?.toFixed(1)} cm, %95 ${errors[Math.floor(errors.length * 0.95)]?.toFixed(1)} cm, en çok ${errors.at(-1)?.toFixed(1)} cm, ${times.toFixed(0)} ms`);
    }
    c.dispose();
  }
  return out;
}
