import * as THREE from 'three';
import { MAX_RIPS } from '../core/rips';
import { BRUISES_GLSL } from './bruises';
import { PATTERNS, type Pattern, type Top, TOPS } from '../core/look';

export interface FabricUniforms {
  uSecond: { value: THREE.Color };
  uPattern: { value: number };
  /** Üst giysi türü (TOPS sırası) ve kolun bittiği yer: 0 omuz, 1 dirsek, 2 bilek. */
  uKind: { value: number };
  uSleeve: { value: number };
  /** Yırtıklar: yer ve yarı uzunluk; eğimleri ayrı. */
  uRips: { value: THREE.Vector4[] };
  uTilts: { value: number[] };
  /** Yırtık pantolonun altındaki ten ve donun başladığı yükseklik. */
  uUnder: { value: THREE.Color };
  uBoxer: { value: number };
  /** Kol yırtığından görünen ten. */
  uBare: { value: THREE.Color };
  /** Montun kabarıklığı (metre). */
  uPuff: { value: number };
  /** Pantolonun kesildiği yükseklik. */
  uCut: { value: number };
}

/** Kumaşın açık kenarlarına (yaka, kol, etek) uzaklığı her köşeye yazar; dikişler buradan çizilir. */
function addEdgeDistance(geometry: THREE.BufferGeometry): void {
  const position = geometry.getAttribute('position');
  const index = geometry.getIndex()!;
  // Aynı noktadaki köşeler tek sayılır, yoksa her kesik kenar açık sanılır.
  const ids = new Map<string, number>();
  const same = new Uint32Array(position.count);
  for (let i = 0; i < position.count; i++) {
    const key = [position.getX(i), position.getY(i), position.getZ(i)].map((v) => Math.round(v * 1e5)).join();
    if (!ids.has(key)) ids.set(key, i);
    same[i] = ids.get(key)!;
  }
  const edges = new Map<number, [number, number, number]>();
  for (let i = 0; i < index.count; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = same[index.getX(i + k)], b = same[index.getX(i + ((k + 1) % 3))];
      const key = Math.min(a, b) * position.count + Math.max(a, b);
      const edge = edges.get(key);
      if (edge) edge[2]++;
      else edges.set(key, [a, b, 1]);
    }
  }
  const border = new Set<number>();
  for (const [a, b, count] of edges.values()) if (count === 1) border.add(a).add(b);
  const values = new Float32Array(position.count).fill(1);
  for (let i = 0; i < position.count; i++) {
    for (const b of border) {
      const d = Math.hypot(position.getX(i) - position.getX(b), position.getY(i) - position.getY(b), position.getZ(i) - position.getZ(b));
      if (d < values[i]) values[i] = d;
    }
  }
  geometry.setAttribute('aEdge', new THREE.BufferAttribute(values, 1));
}

const HEAD = `#include <common>
  varying vec3 vRest; varying float vEdge; varying vec2 vArm;
  uniform vec4 uRips[${MAX_RIPS}]; uniform float uTilts[${MAX_RIPS}];
  uniform vec3 uSecond; uniform float uPattern, uKind, uSleeve, uCut;
  float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
  float grain(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
  // Uzakta titreşmesin diye kenarları piksel boyuna göre yumuşatılmış çizgi
  float stripe(float x, float width) { float w = fwidth(x) + 0.001; float t = abs(fract(x) - 0.5) * 2.0;
    return 1.0 - smoothstep(width - w * 2.0, width + w * 2.0, t); }`;

const SHIRT = `#include <color_fragment>
  {
    vec3 base = diffuseColor.rgb;
    bool isTank = uKind > 0.5 && uKind < 1.5;
    if (isTank ? vArm.y > 0.42 : vArm.x > uSleeve) discard;
    float cuff = isTank ? 1.0 : (uSleeve - vArm.x) * 0.27; // kol ağzına uzaklık, metre
    float h = (vRest.y - uLow) / uSize;
    float front = step(0.0, vRest.z);
    float chest = smoothstep(0.62, 0.625, h) * (1.0 - smoothstep(0.76, 0.765, h));
    if (uPattern > 0.5 && uPattern < 1.5) base = mix(base, uSecond, stripe(vRest.y * 24.0, 0.42));
    else if (uPattern < 2.5 && uPattern > 1.5) base = mix(base, uSecond, chest);
    else if (uPattern < 3.5 && uPattern > 2.5) base = mix(base, uSecond, smoothstep(0.0, 0.004, abs(vRest.x) - uArm + (h - 0.8) * 0.12));
    else if (uPattern < 4.5 && uPattern > 3.5) {
      base = mix(base, uSecond, 0.45 * stripe(vRest.x * 13.0, 0.4)); base = mix(base, uSecond, 0.45 * stripe(vRest.y * 13.0, 0.4));
      base = mix(base, vec3(0.02), 0.5 * stripe(vRest.x * 13.0 + 0.5, 0.07)); base = mix(base, vec3(0.02), 0.5 * stripe(vRest.y * 13.0 + 0.5, 0.07));
    } else if (uPattern > 4.5) {
      vec2 g = vRest.xy * 21.0; g.x += 0.5 * mod(floor(g.y), 2.0); float d = distance(fract(g), vec2(0.5));
      base = mix(base, uSecond, 1.0 - smoothstep(0.24 - fwidth(g.y), 0.24 + fwidth(g.y), d));
    }
    // Ribana yaka ve dikişler
    bool knit = uKind > 3.5 && uKind < 5.5; // kazak ve kapüşonlu
    float band = knit ? 0.032 : 0.013;
    float near = min(vEdge, vArm.x > 0.0 ? cuff : 1.0);
    if (uKind < 5.5) {
      float rib = 1.0 - smoothstep(band, band + 0.002, near);
      base = mix(base, base * (knit ? 0.72 + 0.2 * stripe((vRest.x + vRest.z) * 130.0, 0.5) : 0.78), rib);
      base *= 1.0 - 0.3 * (1.0 - smoothstep(0.0012, 0.003, abs(near - band - 0.001)));
    }
    if (uKind > 3.5 && uKind < 4.5) base *= 0.86 + 0.14 * stripe(vRest.x * 95.0 + 0.3 * sin(vRest.y * 420.0), 0.6); // örgü
    if (uKind > 1.5 && uKind < 3.5 && vArm.x < 0.0) {
      // Düğme bandı; poloda yalnızca üstte
      float open = uKind > 2.5 ? 1.0 : step(0.74, h);
      float placket = open * front * (1.0 - smoothstep(0.014, 0.0155, abs(vRest.x)));
      base = mix(base, base * 0.93, placket);
      base *= 1.0 - 0.3 * open * front * (1.0 - smoothstep(0.0008, 0.002, abs(abs(vRest.x) - 0.015)));
      vec2 button = vec2(vRest.x, (fract(vRest.y / 0.075) - 0.5) * 0.075);
      base = mix(base, vec3(0.92, 0.9, 0.84), open * front * (1.0 - smoothstep(0.0045, 0.0055, length(button))));
    }
    if (uKind > 2.5 && uKind < 3.5) { // gömlek cebi
      vec2 q = abs(vec2(vRest.x - 0.075, h - 0.66)) - vec2(0.034, 0.062);
      base *= 1.0 - 0.28 * front * step(vArm.x, 0.0) * (1.0 - smoothstep(0.001, 0.0025, abs(max(q.x, q.y * uSize))));
    }
    if (uKind > 4.5 && uKind < 5.5) { // kanguru cep ve ipler
      float y = h - 0.10, half_ = 0.125 - max(0.0, y - 0.10) * 0.28;
      float edge = max(abs(vRest.x) - half_, max(-y, y - 0.24) * uSize);
      base *= 1.0 - 0.35 * front * step(vArm.x, 0.0) * (1.0 - smoothstep(0.0015, 0.0035, abs(edge)));
      float cord = (1.0 - smoothstep(0.003, 0.0042, abs(abs(vRest.x) - 0.034))) * step(0.74, h) * step(h, 0.93);
      base = mix(base, vec3(0.93), cord * front * step(vArm.x, 0.0));
    }
    if (uKind > 6.5 && uKind < 7.5) { // şişme mont: dikiş boğumları ve fermuar
      float q = vArm.x > 0.0 ? vArm.x * 4.2 : vRest.y * 15.0;
      float seam = abs(fract(q + 0.5) - 0.5);
      base = diffuseColor.rgb * (0.95 - 0.4 * (1.0 - smoothstep(0.0, 0.16, seam)) * (vArm.x > 0.0 ? smoothstep(0.02, 0.24, vArm.x) * smoothstep(0.02, 0.12, abs(vArm.x - 1.0)) : 1.0 - smoothstep(0.02, 0.4, vArm.y)));
      float zip = front * step(vArm.x, 0.0) * (1.0 - smoothstep(0.006, 0.007, abs(vRest.x)));
      base = mix(base, vec3(0.75) * (0.6 + 0.4 * stripe(vRest.y * 220.0, 0.5)), zip);
    }
    if (uKind > 7.5) { // deri ceket: önü açık, içinde beyaz tişört, çapraz fermuar
      float x = vRest.x, body = front * step(vArm.x, 0.0);
      float open = 0.022 + max(0.0, h - 0.35) * 0.085;
      base = diffuseColor.rgb * (0.85 + 0.25 * grain(vRest.xy * 90.0));
      float lapel = body * (1.0 - smoothstep(open + 0.034, open + 0.036, abs(x))) * step(0.55, h);
      base *= 1.0 + 0.35 * lapel;
      base *= 1.0 - 0.6 * body * (1.0 - smoothstep(0.001, 0.0028, abs(abs(x) - open - 0.035))) * step(0.55, h);
      base = mix(base, vec3(0.62), body * (1.0 - smoothstep(0.002, 0.0032, abs(abs(x) - open - 0.002))));
      base = mix(base, vec3(0.62), body * (1.0 - smoothstep(0.002, 0.003, abs((h - 0.30) * uSize - (abs(x) - 0.10) * 0.8))) * step(0.075, abs(x)) * step(abs(x), 0.13));
      base = mix(base, vec3(0.92, 0.92, 0.9), body * (1.0 - smoothstep(open - 0.001, open + 0.001, abs(x))));
    }
    if (uKind > 5.5 && uKind < 6.5) { // takım: V yaka, beyaz gömlek, kravat, ceket yakası
      base = diffuseColor.rgb * (0.9 + 0.12 * stripe(vRest.x * 60.0, 0.12));
      float v = max(0.0, h - 0.48) * 0.17;
      float x = abs(vRest.x);
      float body = front * step(vArm.x, 0.0);
      float inside = body * (1.0 - smoothstep(v - 0.001, v + 0.001, x)) * step(0.48, h);
      float lapel = body * (1.0 - smoothstep(v + 0.040, v + 0.042, x + max(0.0, h - 0.80) * 0.12)) * step(0.48, h);
      base = mix(base, diffuseColor.rgb * 0.78, lapel);
      base *= 1.0 - 0.5 * lapel * (1.0 - smoothstep(0.0012, 0.003, abs(x - v - 0.039 + max(0.0, h - 0.80) * 0.12)));
      base = mix(base, vec3(0.93, 0.93, 0.91), inside);
      float tie = inside * (1.0 - smoothstep(0.0, 0.0015, x - 0.012 - (0.93 - h) * 0.028));
      base = mix(base, uSecond * (0.85 + 0.3 * stripe((vRest.y + vRest.x) * 45.0, 0.5)), tie);
      base *= 1.0 - 0.6 * body * (1.0 - smoothstep(0.001, 0.0025, x)) * step(h, 0.48);
      vec2 button = vec2(vRest.x + 0.012, (h - 0.40) * uSize);
      base = mix(base, vec3(0.05), body * (1.0 - smoothstep(0.006, 0.0075, min(length(button), length(button + vec2(0.0, 0.085))))));
      base = mix(base, vec3(0.93), step(0.0, vArm.x) * (1.0 - smoothstep(0.012, 0.0135, cuff)));
    }
    diffuseColor.rgb = base * (0.93 + 0.14 * grain(vRest.xy * 420.0));
  }`;

const PANTS = `#include <color_fragment>
  {
    if (vRest.y < uCut) discard;
    float edge = uCut > 0.0 ? min(vEdge, vRest.y - uCut) : vEdge;
    vec3 base = diffuseColor.rgb;
    if (uPattern < 0.5) {
      float weave = grain(vec2(vRest.x * 900.0, vRest.y * 90.0)) * 0.6 + grain(vRest.xy * vec2(260.0, 900.0)) * 0.4;
      float worn = 1.0 - smoothstep(0.03, 0.11, distance(vec2(abs(vRest.x), vRest.y), uKnee));
      float thigh = (1.0 - smoothstep(0.02, 0.06, abs(abs(vRest.x) - uKnee.x))) * smoothstep(uKnee.y, uKnee.y + 0.12, vRest.y);
      base = base * (0.78 + 0.44 * weave) + vec3(0.035, 0.04, 0.045) * (worn + thigh * 0.7) * step(0.0, vRest.z + 0.02);
      float seam = 1.0 - smoothstep(0.001, 0.0032, abs(vRest.z + 0.012));
      base = mix(base, vec3(0.62, 0.40, 0.16), 0.55 * seam * step(uKnee.x, abs(vRest.x)) * stripe(vRest.y * 120.0, 0.6));
      base = mix(base, vec3(0.62, 0.40, 0.16), 0.5 * (1.0 - smoothstep(0.0008, 0.002, abs(edge - 0.014))));
    } else if (uPattern > 1.5) {
      float side = 1.0 - smoothstep(0.013, 0.015, abs(vRest.z + 0.012));
      base = mix(base, vec3(0.9), side * step(uKnee.x, abs(vRest.x)));
      base = mix(base, base * 0.7, 1.0 - smoothstep(0.028, 0.032, edge));
    } else base *= 1.0 - 0.25 * (1.0 - smoothstep(0.0012, 0.003, abs(edge - 0.018)));
    diffuseColor.rgb = base * (0.94 + 0.12 * grain(vRest.xy * 500.0));
  }`;

const SHOES = `#include <color_fragment>
  {
    vec3 base = diffuseColor.rgb;
    float sole = 1.0 - smoothstep(0.016, 0.019, vRest.y);
    float top = smoothstep(0.02, 0.05, vRest.y);
    float lace = stripe(vRest.z * 55.0 + vRest.y * 20.0, 0.38) * smoothstep(uKnee.y, uKnee.y + 0.004, vRest.z) * (1.0 - smoothstep(uKnee.y + 0.055, uKnee.y + 0.06, vRest.z))
      * (1.0 - smoothstep(0.017, 0.02, abs(abs(vRest.x) - uKnee.x))) * top;
    float swoosh = (1.0 - smoothstep(0.006, 0.008, abs(vRest.y - 0.045 + (vRest.z - 0.03) * 0.3))) * step(0.026, abs(abs(vRest.x) - uKnee.x));
    base = mix(base, uSecond, max(lace, swoosh));
    base = mix(base, vec3(0.93), sole);
    base *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.0025, abs(vRest.y - 0.0185)));
    diffuseColor.rgb = base;
  }`;

/** Yaka, kapüşon ve etek: düz kumaş. */
const PLAIN = `#include <color_fragment>
  diffuseColor.rgb *= 0.92 + 0.14 * grain(vRest.xy * 420.0);`;

/** Yırtıklar. under: yırtığın içinden görüneni "under" değişkenine yazan kod. */
const rips = (under: string) => `
  {
    vec3 base = diffuseColor.rgb;
    for (int i = 0; i < ${MAX_RIPS}; i++) {
      float len = uRips[i].w;
      if (len <= 0.0) continue;
      vec3 d = vRest - uRips[i].xyz;
      if (dot(d, d) > len * len * 1.3 + 0.0003) continue;
      vec3 way = vec3(sin(uTilts[i]), cos(uTilts[i]), 0.0);
      float along = dot(d, way);
      float off = length(d - along * way);
      float hand = sign(dot(d, vec3(way.y, -way.x, 0.0)) + d.z * 0.3);
      float jag = grain(vec2(along * 95.0 + float(i) * 7.0, hand * 3.0)) * 0.55 + grain(vec2(along * 260.0, hand * 5.0 + 1.0)) * 0.25;
      float open = (0.36 * len) * max(0.0, 1.0 - (along * along) / (len * len)) * (0.55 + jag);
      if (off > open + 0.012 || abs(along) > len) continue;
      float inner = 1.0 - smoothstep(open - 0.0012, open, off);
      vec3 under;
      ${under}
      under *= 0.45 + 0.55 * smoothstep(0.0, 0.012, open - off); // kenar gölgesi
      float thread = step(0.80, grain(vec2(along * 700.0, hand * 9.0))) * (1.0 - smoothstep(open - 0.008, open - 0.002, off)) * step(open - 0.009, off);
      vec3 lip = mix(base, base * 1.35 + 0.05, 1.0 - smoothstep(open, open + 0.003, off));
      lip *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.009, abs(off - open - 0.006)));
      base = mix(lip, mix(under, base * 0.9, thread), inner);
    }
    diffuseColor.rgb = base;
  }`;
/** Montun içinden dolgu, öteki üst giysilerin altından atlet görünür. */
const UNDER_TOP = `
      if (uKind > 6.5 && uKind < 7.5) under = vec3(0.96, 0.95, 0.92) * (0.70 + 0.35 * grain(vRest.xy * 150.0));
      else if (vArm.x > 0.12) under = bruised(uBare, vRest); // atlet kolsuzdur, kolda ten görünür
      else {
        // Fitilli pamuklu atlet
        float rib = abs(fract(vRest.x * 150.0) - 0.5) * 2.0;
        under = uUnder * (0.74 + 0.26 * smoothstep(0.05, 0.6, rib)) * (0.94 + 0.10 * grain(vRest.xy * 420.0));
      }`;
/** Bacakta ten, yukarıda puantiyeli uzun don görünür. */
const UNDER_PANTS = `
      vec2 dot_ = (fract(vRest.xy * vec2(34.0)) - 0.5);
      under = vRest.y > uBoxer ? mix(vec3(0.93, 0.92, 0.88), vec3(0.80, 0.16, 0.20), 1.0 - smoothstep(0.20, 0.26, length(dot_))) : bruised(uUnder, vRest);`;

export type FabricKind = 'tisort' | 'pantolon' | 'ayakkabi' | 'etek' | 'duz';

/** Köşenin koldaki yeri (0 omuz, 1 dirsek, 2 bilek; kolda değilse -1) ve kola bağlılığı. */
export function addArmPosition(mesh: THREE.SkinnedMesh, spot: (bone: string) => THREE.Vector3): void {
  const { geometry, skeleton } = mesh;
  const position = geometry.getAttribute('position'), index = geometry.getAttribute('skinIndex'), weight = geometry.getAttribute('skinWeight');
  const isArm = skeleton.bones.map((b) => /(Left|Right)(Arm|ForeArm|Hand)/.test(b.name));
  const isShoulder = skeleton.bones.map((b) => /Shoulder/.test(b.name));
  const joints = (['Left', 'Right'] as const).map((s) => [spot(`${s}Arm`), spot(`${s}ForeArm`), spot(`${s}Hand`)]);
  const neck = spot('Neck').y;
  const values = new Float32Array(position.count * 2);
  const p = new THREE.Vector3(), axis = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    let arm = 0, shoulder = 0;
    for (let k = 0; k < 4; k++) {
      const bone = index.getComponent(i, k), w = weight.getComponent(i, k);
      if (isArm[bone]) arm += w;
      if (isShoulder[bone]) shoulder += w;
    }
    const [a, e, h] = joints[p.x > 0 ? 0 : 1];
    const along = (from: THREE.Vector3, to: THREE.Vector3) => axis.subVectors(to, from).dot(p.clone().sub(from)) / axis.lengthSq();
    const lower = along(e, h);
    const onArm = arm > 0.5 || (arm + shoulder > 0.5 && Math.abs(p.x) > 0.085 && p.y < neck - 0.02);
    values[i * 2] = onArm ? Math.max(0, lower > 0 ? 1 + lower : Math.min(1, along(a, e))) : -1;
    values[i * 2 + 1] = arm;
  }
  geometry.setAttribute('aArm', new THREE.BufferAttribute(values, 2));
}

/** Malzemeye doku dosyası kullanmadan kumaş, kot veya ayakkabı görünümü ekler. */
export function addFabric(
  material: THREE.MeshStandardMaterial, meshes: readonly THREE.Mesh[], kind: FabricKind, marks: THREE.Vector2, shared: Record<string, THREE.IUniform> = {},
): FabricUniforms {
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    if (kind === 'tisort' || kind === 'pantolon') addEdgeDistance(mesh.geometry);
    else mesh.geometry.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(mesh.geometry.getAttribute('position').count).fill(1), 1));
    if (!mesh.geometry.hasAttribute('aArm')) mesh.geometry.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(mesh.geometry.getAttribute('position').count * 2).fill(-1), 2));
    mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox!);
  }
  const uniforms = { uSecond: { value: new THREE.Color('#f4efe4') }, uPattern: { value: 0 }, uKind: { value: 0 }, uSleeve: { value: 0.62 }, uPuff: { value: 0 }, uRips: { value: Array.from({ length: MAX_RIPS }, () => new THREE.Vector4(0, 0, 0, 0)) }, uTilts: { value: Array(MAX_RIPS).fill(0) }, uCut: { value: -1 }, uUnder: { value: new THREE.Color() }, uBare: { value: new THREE.Color() }, uBoxer: { value: marks.y + 0.2 } };
  const size = box.max.y - box.min.y;
  const constants = {
    uLow: { value: box.min.y }, uSize: { value: size }, uArm: { value: size * 0.27 }, uKnee: { value: marks },
  };
  const body = { tisort: SHIRT + rips(UNDER_TOP), pantolon: PANTS + rips(UNDER_PANTS), etek: PLAIN + rips(UNDER_PANTS), ayakkabi: SHOES, duz: PLAIN }[kind];
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, constants, shared);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aEdge; attribute vec2 aArm; varying vec3 vRest; varying float vEdge; varying vec2 vArm; uniform float uPuff;\n  // Omuz ve dirsek geçişinde boğum olmaz, yoksa dikişler kırılır.\n  float seamless(vec2 arm) { return arm.x > 0.0 ? smoothstep(0.02, 0.24, arm.x) * smoothstep(0.02, 0.12, abs(arm.x - 1.0)) : 1.0 - smoothstep(0.02, 0.4, arm.y); }\n  float quilt(vec3 p, vec2 arm) { return arm.x > 0.0 ? arm.x * 4.2 : p.y * 15.0; }')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position; vEdge = aEdge; vArm = aArm;\ntransformed += objectNormal * uPuff * (0.30 + 0.70 * mix(0.8, sqrt(abs(sin(3.14159 * quilt(position, aArm)))), seamless(aArm))) * smoothstep(0.0, 0.05, aEdge);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `${HEAD}\nuniform float uLow, uSize, uArm; uniform vec2 uKnee; uniform vec3 uUnder, uBare; uniform float uBoxer;${BRUISES_GLSL}`)
      .replace('#include <color_fragment>', body);
  };
  material.customProgramCacheKey = () => `kumas-${kind}`;
  return uniforms;
}

export const topNumber = (top: Top) => TOPS.findIndex((t) => t.id === top);
export const SLEEVES: Record<Top, number> = { tisort: 0.62, atlet: 0, polo: 0.62, gomlek: 1.9, kazak: 1.92, kapusonlu: 1.92, takim: 1.9, mont: 1.92, deri: 1.9 };

export const patternNumber = (pattern: Pattern) => PATTERNS.findIndex((p) => p.id === pattern);

/** Yırtıktan görünen atletin rengi: giysinin bütün renklerinden en çok ayrılan. */
export function undershirt(colors: readonly THREE.Color[]): THREE.Color {
  const apart = (a: THREE.Color, b: THREE.Color) => {
    const [x, y] = [a, b].map((c) => c.getRGB({ r: 0, g: 0, b: 0 }, THREE.SRGBColorSpace));
    return Math.hypot(x.r - y.r, x.g - y.g, x.b - y.b);
  };
  const score = (c: THREE.Color) => Math.min(...colors.map((other) => apart(c, other)));
  return ['#efeeea', '#989da3'].map((c) => new THREE.Color(c)).sort((a, b) => score(b) - score(a))[0];
}

/** Açık renkte koyu, koyu renkte açık ikinci renk. */
export function partnerColor(color: string): THREE.Color {
  const main = new THREE.Color(color);
  const light = main.getHSL({ h: 0, s: 0, l: 0 }).l;
  return new THREE.Color(light > 0.75 ? '#2f4a66' : '#f4efe4');
}
