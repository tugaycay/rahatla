import * as THREE from 'three';
import type { Beard as BeardStyle } from '../core/look';
import type { Point } from '../face/types';

interface Style {
  length: number;
  /** Aşağı sarkma. */
  hang: number;
  layers: number;
  /** Tellerin sıklığı, 0-1. */
  dense: number;
}

const STYLES: Record<Exclude<BeardStyle, 'yok'>, Style> = {
  kirli: { length: 0.0016, hang: 0, layers: 2, dense: 0.5 },
  biyik: { length: 0.007, hang: 0.35, layers: 8, dense: 1 },
  pos: { length: 0.014, hang: 0.55, layers: 10, dense: 1 },
  keci: { length: 0.018, hang: 0.7, layers: 10, dense: 1 },
  cember: { length: 0.009, hang: 0.4, layers: 8, dense: 1 },
  cene: { length: 0.010, hang: 0.5, layers: 8, dense: 1 },
  tam: { length: 0.013, hang: 0.5, layers: 10, dense: 1 },
  uzunsakal: { length: 0.046, hang: 0.85, layers: 14, dense: 1 },
};
const MAX = 14;
const SIZE = 256;

/** Yüz noktalarından sakal bölgesini çizer. Parlaklık telin boyudur. */
function drawMask(style: BeardStyle, head: readonly Point[]): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#000';
  g.fillRect(0, 0, SIZE, SIZE);
  if (style === 'yok') return canvas;
  const p = (i: number) => ({ x: head[i].x * SIZE, y: head[i].y * SIZE });
  const wide = p(454).x - p(234).x;
  const mid = p(152).x;
  const mouth = { left: p(61), right: p(291), top: p(0), low: p(17), nose: p(2) };
  const shape = (points: [number, number][], blur: number, level = 1) => {
    g.filter = `blur(${blur * wide}px)`;
    g.fillStyle = `rgba(255,255,255,${level})`;
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.fill();
  };
  const both = (half: [number, number][]): [number, number][] => [...half, ...half.map(([x, y]) => [2 * mid - x, y] as [number, number]).reverse()];
  const lipY = (mouth.left.y + mouth.right.y) / 2;
  const chin = p(152).y;
  const moustache = (droop: number, extra: number) => shape(both([
    [mid, mouth.nose.y + (mouth.top.y - mouth.nose.y) * 0.25], [mouth.right.x - wide * 0.03, mouth.top.y - wide * 0.015],
    [mouth.right.x + wide * (0.025 + extra), lipY + droop * wide], [mouth.right.x - wide * 0.02, lipY + droop * wide * 0.8], [mouth.right.x - wide * 0.05, lipY - wide * 0.012], [mid, mouth.top.y + wide * 0.012],
  ]), 0.012);
  const goatee = (spread: number) => shape(both([
    [mid, mouth.low.y + wide * 0.03], [mid + spread * wide, mouth.low.y + wide * 0.06], [mid + spread * wide * 1.15, chin - wide * 0.03], [mid + spread * wide * 0.8, chin + wide * 0.10], [mid, chin + wide * 0.13],
  ]), 0.018);
  /** Kulaktan çeneye inen sakal; cheek yanakta ne kadar yükseldiği. */
  const jaw = (cheek: number, level: number) => {
    const ear = p(454), corner = p(397), low = p(378);
    const half: [number, number][] = [
      [ear.x + wide * 0.04, ear.y - wide * 0.10], [ear.x - wide * 0.045, ear.y - wide * 0.06], [ear.x - wide * (0.06 + cheek * 0.35), ear.y + wide * 0.16],
      [corner.x - wide * (0.05 + cheek * 0.8), corner.y - wide * (0.02 + cheek * 0.75)], [mouth.right.x + wide * 0.03, lipY + wide * (0.09 - cheek * 0.45)],
      [mouth.right.x - wide * 0.03, mouth.low.y + wide * 0.05], [mid, mouth.low.y + wide * 0.045],
      [mid, chin + wide * 0.17], [low.x, low.y + wide * 0.17], [corner.x + wide * 0.09, corner.y + wide * 0.10], [ear.x + wide * 0.05, ear.y + wide * 0.10],
    ];
    // İki yan ayrı çizilir, yoksa kulaktan kulağa gözlerin üstü de dolar.
    shape(half, 0.018, level);
    shape(half.map(([x, y]) => [2 * mid - x, y]), 0.018, level);
  };
  if (style === 'biyik') moustache(0.015, 0);
  if (style === 'pos') moustache(0.10, 0.03);
  if (style === 'keci') goatee(0.09);
  if (style === 'cember') {
    moustache(0.05, 0.01);
    goatee(0.13);
    for (const s of [1, -1]) shape([[mid + s * (mouth.right.x - mid - wide * 0.005), lipY], [mid + s * (mouth.right.x - mid + wide * 0.05), lipY], [mid + s * wide * 0.17, chin], [mid + s * wide * 0.09, chin - wide * 0.03]], 0.012);
  }
  if (style === 'cene') jaw(-0.06, 1);
  if (style === 'kirli' || style === 'tam' || style === 'uzunsakal') {
    jaw(0.10, 1);
    moustache(0.06, 0.02);
  }
  // Dudaklar her zaman açık kalır.
  g.filter = `blur(${0.008 * wide}px)`;
  g.fillStyle = '#000';
  g.beginPath();
  g.ellipse(mid, (mouth.top.y + mouth.low.y) / 2 + wide * 0.004, (mouth.right.x - mouth.left.x) * 0.5, (mouth.low.y - mouth.top.y) * 0.56, 0, 0, Math.PI * 2);
  g.fill();
  if (style === 'uzunsakal') {
    // Yanlar kısa, çene uzun
    g.filter = 'none';
    g.globalCompositeOperation = 'multiply';
    const fade = g.createLinearGradient(0, lipY - wide * 0.1, 0, chin);
    fade.addColorStop(0, '#484848');
    fade.addColorStop(1, '#fff');
    g.fillStyle = fade;
    g.fillRect(0, 0, SIZE, SIZE);
  }
  return canvas;
}

/** Yüz ağının çene bölgesini kullanan sakal; ağız açılınca ve yüz şekli değişince onunla birlikte hareket eder. */
export class Beard {
  private readonly geometry = new THREE.BufferGeometry();
  private readonly shells: THREE.SkinnedMesh[] = [];
  private readonly mask = new THREE.CanvasTexture(document.createElement('canvas'));
  private readonly shared = {
    uMask: { value: this.mask }, uLength: { value: 0.01 }, uHang: { value: 0 }, uDense: { value: 1 }, uLayers: { value: 1 }, uFine: { value: 1 },
  };
  private readonly materials: THREE.MeshStandardMaterial[] = [];

  /** skin: aFace koordinatları yazılmış ten ağı. */
  constructor(private readonly skin: THREE.SkinnedMesh, backLimit: number, private readonly damage: { value: THREE.Texture }) {
    const source = skin.geometry;
    for (const name in source.attributes) this.geometry.setAttribute(name, source.attributes[name]);
    Object.assign(this.geometry.morphAttributes, source.morphAttributes);
    this.geometry.morphTargetsRelative = source.morphTargetsRelative;
    const face = source.getAttribute('aFace'), position = source.getAttribute('position'), index = source.getIndex()!;
    const keep: number[] = [];
    for (let i = 0; i < index.count; i += 3) {
      const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      if (ids.every((v) => face.getX(v) > 0.12 && face.getX(v) < 0.88 && face.getY(v) > -0.02 && face.getY(v) < 0.66 && position.getZ(v) > backLimit)) keep.push(...ids);
    }
    this.geometry.setIndex(keep);
    for (let i = 1; i <= MAX; i++) this.materials.push(this.material(i));
  }

  private material(layer: number): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared, { uDamage: this.damage, uIndex: { value: layer } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec3 aFace; varying vec2 vSpot; varying vec3 vRest;
          uniform float uIndex, uLayers, uLength, uHang; uniform sampler2D uMask, uDamage;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vSpot = aFace.xy; vRest = position;
          {
            float up = uIndex / uLayers;
            float grow = texture2D(uMask, aFace.xy).r;
            vec3 way = normalize(mix(objectNormal, vec3(0.0, -1.0, 0.25), uHang * up));
            transformed += way * up * uLength * grow + normal * (0.0006 + texture2D(uDamage, aFace.xy).b * aFace.z * 0.012);
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec2 vSpot; varying vec3 vRest;
          uniform float uIndex, uLayers, uDense, uFine; uniform sampler2D uMask;
          float rnd(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            float up = uIndex / uLayers;
            float grow = texture2D(uMask, vSpot).r;
            // Çenenin yanında da sık kalsın diye genişlik derinlikle birlikte ölçülür.
            float across = vRest.x + sign(vRest.x) * (0.12 - vRest.z) * 0.8;
            vec2 grid = vec2(across * 1150.0 * uFine + sin(vRest.y * 190.0) * 0.5, vRest.y * 260.0 * uFine * uFine + up * 1.5);
            float one = rnd(floor(grid));
            float round = 1.0 - length(fract(grid) - 0.5) * 1.25;
            if (grow < 0.06 || one > uDense * smoothstep(0.04, 0.45, grow)) discard;
            if (round < up * 0.7 || 0.45 + 0.55 * one / max(uDense, 0.01) < up) discard;
            diffuseColor.rgb *= (0.45 + 0.65 * up) * (0.75 + 0.5 * one);
          }`);
    };
    material.customProgramCacheKey = () => 'sakal';
    return material;
  }

  set(style: BeardStyle, color: string, head: readonly Point[]): void {
    for (const shell of this.shells.splice(0)) shell.removeFromParent();
    if (style === 'yok') return;
    const s = STYLES[style];
    for (const m of this.materials) m.color.set(color);
    this.mask.image = drawMask(style, head);
    this.mask.needsUpdate = true;
    this.shared.uLength.value = s.length;
    this.shared.uHang.value = s.hang;
    this.shared.uDense.value = s.dense;
    this.shared.uFine.value = style === 'kirli' ? 1.7 : 1;
    this.shared.uLayers.value = s.layers;
    for (let i = 0; i < s.layers; i++) {
      const shell = new THREE.SkinnedMesh(this.geometry, this.materials[i]);
      shell.bind(this.skin.skeleton, this.skin.bindMatrix);
      shell.position.copy(this.skin.position);
      shell.quaternion.copy(this.skin.quaternion);
      shell.scale.copy(this.skin.scale);
      shell.morphTargetInfluences = this.skin.morphTargetInfluences;
      shell.morphTargetDictionary = this.skin.morphTargetDictionary;
      shell.frustumCulled = false;
      this.skin.parent!.add(shell);
      this.shells.push(shell);
    }
  }

  /** Yüz şekli değişince ekran kartındaki kopya yenilenir. */
  refresh(): void {
    this.geometry.dispose();
  }

  dispose(): void {
    this.geometry.dispose();
    this.mask.dispose();
    for (const m of this.materials) m.dispose();
  }
}
