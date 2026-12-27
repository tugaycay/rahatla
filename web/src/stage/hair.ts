import * as THREE from 'three';
import type { HairStyle } from '../core/look';
import { LUMPS_GLSL } from './lumps';

interface Style {
  /** Modeldeki hangi saç yüzeyi kullanılıyor. */
  cap: string;
  /** Saç telinin tenden yüksekliği (metre). */
  length: number;
  /** Çevredeki tutam sayısı. */
  strands: number;
  /** Tellerin köke göre akış yönünde yatması. */
  lean: number;
  curl: number;
  /** Uçların düzensizliği; 0 kesik kenar. */
  ragged: number;
  /** Tellerin tutam hâlinde toplanması (0-1) ve bir tutamın köke göre sıra sayısı. */
  clump?: number;
  rows?: number;
  /** Yanlarda ve ensede kenara doğru kısalma (0-1). */
  taper?: number;
  /** 0 bütün kafa, 1 tepesi açık, 2 yalnızca orta şerit, 3 yanlar kısa, 4 seyrek tepe. */
  mask?: number;
}

const STYLES: Record<Exclude<HairStyle, 'yok'>, Style> = {
  kisa: { cap: 'kisa', length: 0.024, strands: 620, lean: 0.14, curl: 0.04, ragged: 0.035, taper: 0.72 },
  tepesi: { cap: 'kisa', length: 0.015, strands: 560, lean: 0.12, curl: 0.12, ragged: 0.04, taper: 0.45, mask: 1 },
  seyrek: { cap: 'kisa', length: 0.015, strands: 480, lean: 0.14, curl: 0.05, ragged: 0.05, taper: 0.6, mask: 4 },
  asker: { cap: 'kisa', length: 0.005, strands: 760, lean: 0.01, curl: 0, ragged: 0.03, taper: 0.3, clump: 0 },
  kivircik: { cap: 'kivircik', length: 0.034, strands: 330, lean: 0.05, curl: 1, ragged: 0.03, taper: 0.6, clump: 0.8, rows: 9 },
  afro: { cap: 'kivircik', length: 0.058, strands: 340, lean: 0.03, curl: 1.3, ragged: 0.03, taper: 0.35, clump: 0.12, rows: 10 },
  kabarik: { cap: 'kabarik', length: 0.026, strands: 600, lean: 0.14, curl: 0.10, ragged: 0.035, taper: 0.8 },
  yanlar: { cap: 'kabarik', length: 0.021, strands: 600, lean: 0.14, curl: 0.08, ragged: 0.035, taper: 0.5, mask: 3 },
  horoz: { cap: 'kabarik', length: 0.054, strands: 560, lean: 0.03, curl: 0, ragged: 0.12, clump: 0.1, mask: 2 },
  kut: { cap: 'kut', length: 0.012, strands: 700, lean: 0.10, curl: 0.05, ragged: 0.10, clump: 0.6, rows: 1.2 },
  uzun: { cap: 'uzun', length: 0.013, strands: 700, lean: 0.07, curl: 0.05, ragged: 0.14, clump: 0.6, rows: 1 },
  dalgali: { cap: 'uzun', length: 0.022, strands: 520, lean: 0.05, curl: 0.75, ragged: 0.18, clump: 0.75, rows: 1.2 },
  atkuyrugu: { cap: 'atkuyrugu', length: 0.006, strands: 720, lean: 0.09, curl: 0.03, ragged: 0.08, clump: 0.4, rows: 1 },
  topuz: { cap: 'topuz', length: 0.006, strands: 720, lean: 0.09, curl: 0.03, ragged: 0.08, clump: 0.4, rows: 1 },
};
const LAYERS = 16;

/** Her köşede, tellere dik ve kafayı dolanan yön. */
function acrossOf(geometry: THREE.BufferGeometry): THREE.BufferAttribute {
  const position = geometry.getAttribute('position'), uv = geometry.getAttribute('uv'), index = geometry.getIndex()!;
  const sum = new Float32Array(position.count * 3);
  const p = [0, 1, 2].map(() => new THREE.Vector3());
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => index.getX(i + k));
    [a, b, c].forEach((v, k) => p[k].fromBufferAttribute(position, v));
    const e1 = p[1].sub(p[0]), e2 = p[2].sub(p[0]);
    const v1 = uv.getY(b) - uv.getY(a), v2 = uv.getY(c) - uv.getY(a);
    const turn = Math.sign((uv.getX(b) - uv.getX(a)) * v2 - (uv.getX(c) - uv.getX(a)) * v1);
    const way = e1.multiplyScalar(v2).sub(e2.multiplyScalar(v1)).multiplyScalar(turn);
    if (way.lengthSq() < 1e-14) continue;
    way.normalize();
    for (const v of [a, b, c]) for (let k = 0; k < 3; k++) sum[v * 3 + k] += way.getComponent(k);
  }
  const out = new THREE.BufferAttribute(sum, 3);
  for (let i = 0; i < out.count; i++) {
    const way = p[0].fromBufferAttribute(out, i);
    if (way.lengthSq() < 1e-8) way.set(1, 0, 0);
    way.normalize();
    out.setXYZ(i, way.x, way.y, way.z);
  }
  return out;
}

/** Tellerin çıktığı tepe dönümü: dik yukarıdan arkaya doğru açı (radyan). Toplanmış saçta bağlandığı yerdir. */
const CROWN: Record<string, number> = { Sac_kisa: 0.80, Sac_kivircik: 0.75, Sac_kabarik: 0.85, Sac_atkuyrugu: 1.12, Sac_topuz: 0.95 };

/**
 * Kısa ve toplu saçta her köşenin tepe dönümüne göre yönü; w=1 ise teller bu yöne göre dizilir.
 * Böylece saç kafanın ortasından yelpaze gibi açılmaz, arkadaki dönümden öne ve yanlara yatar.
 */
function flowOf(name: string, geometry: THREE.BufferGeometry): THREE.BufferAttribute {
  const position = geometry.getAttribute('position'), index = geometry.getIndex()!;
  const flow = new THREE.BufferAttribute(new Float32Array(position.count * 4), 4);
  const tilt = CROWN[name];
  if (tilt === undefined) return flow;
  // Kuyruk ve topuz ayrı parçadır; onlar kendi tel yönünü korur. En kalabalık parça kafayı saran saçtır.
  const owner = Array.from({ length: position.count }, (_, i) => i);
  const find = (i: number): number => {
    while (owner[i] !== i) i = owner[i] = owner[owner[i]];
    return i;
  };
  const same = new Map<string, number>();
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 2e4)).join();
    const twin = same.get(key);
    if (twin === undefined) same.set(key, i);
    else owner[find(i)] = find(twin);
  }
  for (let i = 0; i < index.count; i += 3) for (const k of [1, 2]) owner[find(index.getX(i + k))] = find(index.getX(i));
  const sizes = new Map<number, number>();
  for (let i = 0; i < position.count; i++) sizes.set(find(i), (sizes.get(find(i)) ?? 0) + 1);
  const cap = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
  const box = new THREE.Box3(), p = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) if (find(i) === cap) box.expandByPoint(p.fromBufferAttribute(position, i));
  const middle = box.getCenter(new THREE.Vector3());
  middle.y = box.max.y - (box.max.z - box.min.z) * 0.5;
  // Dönüm tam ortada değil, hafif yandadır.
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0.10, Math.cos(tilt), -Math.sin(tilt)).normalize(), new THREE.Vector3(0, 1, 0));
  for (let i = 0; i < position.count; i++) {
    if (find(i) !== cap) continue;
    p.fromBufferAttribute(position, i).sub(middle).normalize().applyQuaternion(turn);
    flow.setXYZW(i, p.x, p.y, p.z, 1);
  }
  // Tellere dik yön de dönüme göre olmalı, ışık tutamların yanından doğru vursun.
  const across = geometry.getAttribute('aAcross'), back = turn.clone().invert();
  for (let i = 0; i < position.count; i++) {
    if (!flow.getW(i)) continue;
    p.set(flow.getZ(i), 0, -flow.getX(i));
    if (p.lengthSq() < 1e-6) p.set(1, 0, 0);
    p.normalize().applyQuaternion(back);
    across.setXYZ(i, p.x, p.y, p.z);
  }
  return flow;
}

const COMMON = `#include <common>
  varying vec2 vStrand; varying vec3 vEye; varying vec3 vHead; varying float vLump; varying vec3 vAcross; varying vec4 vFlow;
  uniform float uLayer, uStrands, uLean, uCurl, uRagged, uMask, uClump, uRows, uLength, uTaper;
  float strandX, tuftSide, tuftDeep, tuftNear;
  float rnd(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
  float wave(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + vec2(1, 1)), f.x), f.y); }
  vec3 tint;`;

/**
 * Saçı üst üste ince katmanlarla çizer. Her katmanda yalnızca o yüksekliğe ulaşan teller görünür;
 * böylece indirilecek doku olmadan tel tel, kenarı yumuşak bir saç oluşur.
 */
export class Hair {
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly shells: THREE.SkinnedMesh[] = [];
  private readonly shared = {
    uStrands: { value: 200 }, uLean: { value: 0.1 }, uCurl: { value: 0 }, uRagged: { value: 0.1 }, uLength: { value: 0.01 }, uMask: { value: 0 }, uClump: { value: 0 }, uRows: { value: 5 }, uTaper: { value: 0 },
  };
  private shown: HairStyle | null = null;
  private layers = LAYERS;

  constructor(private readonly caps: ReadonlyMap<string, THREE.SkinnedMesh>, lumps: { value: THREE.Vector4[] }) {
    Object.assign(this.shared, { uLumps: lumps });
    for (let i = 0; i <= LAYERS; i++) this.materials.push(this.material(i / LAYERS));
    for (const cap of caps.values()) {
      cap.material = this.materials[0];
      cap.geometry.setAttribute('aAcross', acrossOf(cap.geometry));
      cap.geometry.setAttribute('aFlow', flowOf(cap.name, cap.geometry));
    }
  }

  private material(layer: number): THREE.MeshStandardMaterial {
    const material = new THREE.MeshStandardMaterial({ roughness: 0.82, envMapIntensity: 0.45, side: layer ? THREE.FrontSide : THREE.DoubleSide });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.shared, { uLayer: { value: layer } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 vStrand; varying vec3 vEye; varying vec3 vHead; varying float vLump; varying vec3 vAcross; varying vec4 vFlow; attribute vec4 aFlow; attribute vec3 aAcross; uniform float uLayer, uLength;' + LUMPS_GLSL)
        .replace('#include <skinnormal_vertex>', `#include <skinnormal_vertex>
          vec3 across = aAcross;
          #ifdef USE_SKINNING
            across = (skinMatrix * vec4(across, 0.0)).xyz;
          #endif
          vAcross = normalMatrix * across;`)
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = aFlow; vStrand = vec2(uv.x, 1.0 - uv.y); // glTF dikey ekseni ters çevirir\n vHead = position; vec3 lumpSlope; vLump = lumpAt(position, lumpSlope); transformed += objectNormal * (uLayer * uLength + vLump * 0.0065);')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvEye = mvPosition.xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', COMMON)
        .replace('#include <color_fragment>', `#include <color_fragment>
          {
            // Tellerin yeri: s.x kafanın çevresinde, s.y kökten uca
            vec2 s = vStrand;
            float narrow = 0.0;
            if (vFlow.w > 0.5) {
              vec3 d = normalize(vFlow.xyz);
              float polar = acos(clamp(d.y, -1.0, 1.0));
              s = vec2(atan(d.x, d.z) / 6.28318 + 0.5 + 0.16 * exp(-polar * 3.2), polar * 0.5); // dönümde teller kıvrılarak açılır
              narrow = length(fwidth(d)) / (6.28318 * sin(polar) + 0.02) * uStrands;
            }
            strandX = s.x;
            float v = s.y - uLayer * uLean;
            float longHair = 1.0 - step(2.0, uRows); // uzun saçta tutamlar kesintisiz iner, dalga geniş olur
            float turn = s.x + uCurl * (longHair > 0.5
              ? 0.013 * smoothstep(0.12, 0.45, v) * sin(v * 34.0 + wave(vec2(s.x * 9.0, 1.0)) * 5.0)
              : 0.016 * sin(v * 46.0 + wave(s * vec2(24.0, 5.0)) * 9.0) + 0.012 * wave(s * vec2(40.0, 22.0)));
            // Uzun saçta yüzün yanındaki dar şerit yana doğru gerilir; teller orada yere göre dizilir
            float curtain = longHair * (1.0 - smoothstep(0.012, 0.05, 1.0 - abs(vStrand.x * 2.0 - 1.0)));
            turn += curtain * (abs(vHead.x) * 1.3 + vHead.z * 0.8);
            // İnce teller ve onları toplayan kalın tutamlar
            float fine = 1.0 - smoothstep(0.5, 1.5, vFlow.w > 0.5 ? narrow : fwidth(turn * uStrands)); // pikselden ince teller titremesin
            float cell = floor(turn * uStrands);
            float one = rnd(vec2(mod(cell, uStrands), 7.0));
            float inside = 1.0 - abs(fract(turn * uStrands) - 0.5) * 2.0;
            float lock = wave(vec2(turn * 34.0, v * 2.4)) * 0.6 + wave(vec2(turn * 95.0 + 9.0, v * 4.0)) * 0.4;
            // Teller uca doğru birleşip sivrilen tutamlar yapar; tutamlar kiremit gibi üst üste biner
            float tufts = floor(uStrands / 11.0);
            float tx = turn * tufts + (wave(vec2(turn * 30.0, v * mix(6.0, 1.5, longHair))) - 0.5) * 0.9;
            float tid = mod(floor(tx), tufts);
            float ty = v * uRows + rnd(vec2(tid, 31.0)) * 3.0;
            float tone = rnd(vec2(tid, longHair > 0.5 ? 3.0 : floor(ty) + 3.0));
            tuftSide = fract(tx) * 2.0 - 1.0;
            float along = longHair > 0.5 ? 0.6 : fract(ty);
            float taper = tuftSide * tuftSide * mix(0.35, 1.0, along);
            tuftNear = smoothstep(0.03, 0.22, s.y); // tepedeki dönüm noktasında tutam ayrılmaz
            tuftDeep = 1.0 - uClump * tuftNear * (0.75 * taper + 0.35 * (1.0 - smoothstep(0.0, 0.35, along)));
            float shade = mix(0.5, one, fine);
            inside = mix(0.75, inside, fine);
            float end = 1.0 - uRagged * (0.75 * one + 0.7 * lock);
            // Alın çizgisi cetvelle çizilmiş gibi durmasın
            float brow = (1.0 - longHair) * (1.0 - smoothstep(0.13, 0.22, 1.0 - abs(vStrand.x * 2.0 - 1.0)));
            end -= brow * (0.055 * wave(vec2(vHead.x * 95.0, 5.0)) + 0.03 * wave(vec2(vHead.x * 310.0, 8.0)));
            float height = (0.35 + 0.65 * one) * (0.55 + 0.6 * lock) * (1.0 - smoothstep(end - 0.22, end, vStrand.y) * 0.72) * mix(1.0, tuftDeep * (0.75 + 0.45 * tone), uClump);
            // Yanlarda ve ensede saç kenara doğru kısalır, tepedeki dönüm noktası dikilmez.
            float around = 1.0 - abs(vStrand.x * 2.0 - 1.0);
            height *= 1.0 - uTaper * smoothstep(0.30, 0.92, vStrand.y) * smoothstep(0.04, 0.30, around);
            height *= 0.62 + 0.38 * tuftNear;
            // Uzun saç yüzün kenarında incelir, alna basamak basamak binmez
            height *= mix(1.0, smoothstep(0.0, 0.03, around), longHair);
            // Saç çizgisinde teller seyrekleşir; kesik kenar kalmaz.
            float sparse = smoothstep(0.86, 1.0, vStrand.y);
            float fray = (1.0 - longHair) * smoothstep(end - 0.10, end, vStrand.y); // teller uca doğru incelir ve seyrekleşir
            if (inside < fray * 0.85) discard;
            if (longHair < 0.5 && rnd(vec2(mod(cell, uStrands), floor(v * 26.0 + one * 9.0))) < fray * 0.55) discard;
            if (uLayer > 0.0 && rnd(vec2(mod(cell, uStrands), floor(v * 40.0))) < sparse * 0.8) discard;
            if (vStrand.y > end) discard;
            // Şişliğin tepesinde saç aralanır, kabaran deri görünür.
            if (vLump > 0.5 + 0.4 * one) discard;
            // Yüzün önünden uzaklık (0 ön, 1 arka) ve tepeden aşağı konum
            float back = 1.0 - abs(vStrand.x * 2.0 - 1.0);
            float ragged = (one - 0.5) * 0.10 + (lock - 0.5) * 0.12;
            if (uMask > 0.5 && uMask < 1.5) {
              // Tepe ve alın açık; kulak üstünden enseye saç
              float start = mix(1.6, 0.56, smoothstep(0.10, 0.32, back + ragged * 0.6));
              if (vStrand.y < start + ragged * 1.6) discard;
              if (rnd(vec2(mod(cell, uStrands), floor(v * 200.0))) > smoothstep(start - 0.02, start + 0.16, vStrand.y + ragged)) discard;
              height *= smoothstep(start, start + 0.22, vStrand.y);
            } else if (uMask > 1.5 && uMask < 2.5) {
              float wide = 0.026 + ragged * 0.05;
              if (abs(vHead.x) > wide) { if (uLayer > 0.07) discard; }
              else height = max(height, 0.35 + 0.65 * one);
            } else if (uMask > 2.5 && uMask < 3.5) {
              float side = smoothstep(0.045, 0.062, abs(vHead.x) + ragged * 0.05) * smoothstep(0.35, 0.55, vStrand.y);
              height *= 1.0 - 0.72 * side;
            } else if (uMask > 3.5) {
              float bare = 1.0 - smoothstep(0.35, 0.75, vStrand.y - (1.0 - back) * 0.12);
              if (one * 0.75 + lock * 0.25 < bare * 0.82) discard;
            }
            if (uLayer > 0.0 && (height < uLayer || inside < uLayer * 0.75)) discard;
            // Kökler gölgede, uçlar ışıkta kalır
            tint = diffuseColor.rgb;
            diffuseColor.rgb *= mix(0.30 + 0.85 * uLayer, 0.80, longHair * (1.0 - smoothstep(0.0, 0.05, around))) * (0.66 + 0.60 * shade) * (0.72 + 0.56 * lock) * mix(1.0, 0.55 + 0.6 * tuftDeep, uClump) * mix(1.0, 0.8 + 0.4 * tone, uClump);
            diffuseColor.rgb *= 1.0 - 0.2 * curtain;
            // Uzun saçın yüzün yanından görünen iç tarafı gölgede ve düzdür
            if (!gl_FrontFacing) diffuseColor.rgb = tint * (0.20 + 0.10 * shade);
            // Teller arasında hafif sıcak ve soğuk ton farkı
            diffuseColor.rgb *= mix(vec3(0.95, 1.0, 1.06), vec3(1.10, 1.0, 0.88), rnd(vec2(mod(cell, uStrands), 19.0)) * fine + 0.5 * (1.0 - fine));
          }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {
            // Her tutam kendi yuvarlaklığını taşır
            normal = normalize(normal + normalize(vAcross + 1e-6) * tuftSide * tuftNear * uClump * 0.55);
          }`)
        .replace('#include <opaque_fragment>', `
          {
            // Saçın akış yönü boyunca uzanan ipeksi parlama
            vec3 along = normalize(cross(normal, vAcross) + 1e-6);
            vec3 halfway = normalize(normalize(vec3(0.2, 0.7, 0.65)) - normalize(vEye));
            float shift = (rnd(vec2(floor(strandX * uStrands), 3.0)) - 0.5) * 0.35;
            // İki parlama: üstte ince beyaz, altında saç renginde geniş
            float c = clamp(dot(along, halfway) + shift - 0.10, -1.0, 1.0);
            float c2 = clamp(dot(along, halfway) + shift * 1.4 + 0.14, -1.0, 1.0);
            float facing = max(dot(normal, halfway), 0.0) * (0.25 + 0.75 * uLayer) * (1.0 - uCurl * 0.45) * mix(1.0, tuftDeep, uClump);
            outgoingLight += (tint * 0.5 + 0.075) * pow(sqrt(1.0 - c * c), 90.0) * facing;
            outgoingLight += tint * 1.5 * pow(sqrt(1.0 - c2 * c2), 22.0) * facing;
            // Arkadan gelen ışık ince uçlardan geçer
            float edge = pow(1.0 - max(dot(normal, -normalize(vEye)), 0.0), 3.0);
            outgoingLight += (tint * 1.6 + 0.02) * edge * uLayer * 0.8 * min(1.0, 0.026 / uLength);
            if (!gl_FrontFacing) outgoingLight = diffuseColor.rgb * 0.55;
          }
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => 'sac-tel';
    return material;
  }

  set(style: HairStyle, color: string): void {
    for (const m of this.materials) m.color.set(color);
    if (style === this.shown) return;
    this.shown = style;
    for (const shell of this.shells.splice(0)) shell.removeFromParent();
    for (const [name, cap] of this.caps) cap.visible = style !== 'yok' && name === `Sac_${STYLES[style].cap}`;
    if (style === 'yok') return;
    const s = STYLES[style];
    this.shared.uStrands.value = s.strands;
    this.shared.uLean.value = s.lean;
    this.shared.uCurl.value = s.curl;
    this.shared.uRagged.value = s.ragged;
    this.shared.uLength.value = s.length;
    this.shared.uMask.value = s.mask ?? 0;
    this.shared.uClump.value = s.clump ?? 0.7;
    this.shared.uRows.value = s.rows ?? 5;
    this.shared.uTaper.value = s.taper ?? 0;
    this.build();
  }

  private build(): void {
    if (!this.shown || this.shown === 'yok') return;
    const cap = this.caps.get(`Sac_${STYLES[this.shown].cap}`);
    if (!cap) return;
    for (let i = 1; i <= LAYERS; i++) {
      if (i % Math.round(LAYERS / this.layers)) continue;
      const shell = new THREE.SkinnedMesh(cap.geometry, this.materials[i]);
      shell.bind(cap.skeleton, cap.bindMatrix);
      shell.position.copy(cap.position);
      shell.quaternion.copy(cap.quaternion);
      shell.scale.copy(cap.scale);
      shell.morphTargetInfluences = cap.morphTargetInfluences;
      shell.morphTargetDictionary = cap.morphTargetDictionary;
      shell.frustumCulled = false;
      cap.parent!.add(shell);
      this.shells.push(shell);
    }
  }

  /** Yavaş telefonda katman sayısını yarıya indirir. */
  lighten(): void {
    if (this.layers < LAYERS) return;
    this.layers = LAYERS / 2;
    for (const shell of this.shells.splice(0)) shell.removeFromParent();
    this.build();
  }

  dispose(): void {
    for (const m of this.materials) m.dispose();
  }

  /**
   * Saçın altında ve kenarında kalan derinin ne kadar saç renginde görüneceği (0-1).
   * Tel aralarından ve saç çizgisinden çıplak deri parlamasın diye kullanılır.
   */
  scalp(style: HairStyle, skin: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, low: number): Float32Array {
    const out = new Float32Array(skin.count);
    if (style === 'yok') return out;
    const { cap, mask } = STYLES[style];
    const geometry = this.caps.get(`Sac_${cap}`)!.geometry;
    const hair = geometry.getAttribute('position'), uv = geometry.getAttribute('uv');
    const CELL = 0.02;
    const cells = new Map<string, number[]>();
    const key = (x: number, y: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(y / CELL)},${Math.floor(z / CELL)}`;
    for (let i = 0; i < hair.count; i++) {
      const v = 1 - uv.getY(i), back = 1 - Math.abs(uv.getX(i) * 2 - 1);
      if (mask === 1 && v < 1.6 - 1.04 * THREE.MathUtils.smoothstep(back, 0.10, 0.32) + 0.10) continue; // tepesi açık
      const k = key(hair.getX(i), hair.getY(i), hair.getZ(i));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k)!.push(i);
    }
    for (let i = 0; i < skin.count; i++) {
      const x = skin.getX(i), y = skin.getY(i), z = skin.getZ(i);
      if (y < low) continue;
      let best = 1, near = 0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) {
        for (const j of cells.get(key(x + a * CELL, y + b * CELL, z + c * CELL)) ?? []) {
          const d = Math.hypot(hair.getX(j) - x, hair.getY(j) - y, hair.getZ(j) - z);
          if (d < best) { best = d; near = 1 - uv.getY(j); }
        }
      }
      out[i] = (1 - THREE.MathUtils.smoothstep(best, 0.003, 0.009)) * (mask === 4 ? 0.45 : 1)
        * (1 - 0.65 * THREE.MathUtils.smoothstep(near, 0.74, 0.97)); // saç çizgisine doğru ten rengine karışır
    }
    return out;
  }
}
