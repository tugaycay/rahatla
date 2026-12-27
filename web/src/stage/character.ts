import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { Zone } from '../core/interactions';
import { type Look, PANTS } from '../core/look';
import { type FaceShape, shapeField } from '../face/shape';
import type { Point, Rgb } from '../face/types';
import { Bruises, BRUISES_GLSL } from './bruises';
import { Damage } from './damage';
import { Lumps, LUMPS_GLSL } from './lumps';
import { Hands, type Reach } from './hands';
import type { ClothPoint, Rip } from '../core/rips';
import { Beard } from './beard';
import { addArmPosition, addFabric, type FabricUniforms, partnerColor, patternNumber, SLEEVES, topNumber, undershirt } from './fabric';
import { Hair } from './hair';
import type { Expression, PoseBone, PoseTarget } from './reactions';

export type Gender = 'erkek' | 'kadin';

export interface FaceWindow {
  x: number;
  y: number;
  half: number;
}

interface FaceUniforms {
  /** Dudağın yüz dokusundaki yeri: orta nokta ve yarı boyutlar. */
  uLips: { value: THREE.Vector4 };
  uFace: { value: THREE.Texture | null };
  uFaceOn: { value: number };
  uBlush: { value: number };
  uDamage: { value: THREE.Texture };
  uTears: { value: number };
  uTime: { value: number };
  uLumps: { value: THREE.Vector4[] };
  uFaceSize: { value: number };
  uHair: { value: THREE.Color };
  /** Giysinin örttüğü ten: kolun nereye kadarı, bacağın hangi yükseklikten yukarısı. */
  uCover: { value: THREE.Vector3 };
  uEyes: { value: THREE.Vector4 };
  uCheeks: { value: THREE.Vector4 };
}

/** Dokunulan yer. u ve v yüz dokusundaki konumdur. */
export interface Touch {
  zone: Zone;
  side: 1 | -1;
  u: number;
  v: number;
  /** Tam ortaya dokunuldu: darbe sağdan soldan değil karşıdan gelir. */
  straight?: boolean;
  /** Kafa derisinde değdiği yer, hareketsiz duruştaki ağa göre. */
  spot?: THREE.Vector3;
  /** Boyundan aşağıda değen ten noktası. */
  flesh?: THREE.Vector3;
}

export interface Build {
  /** Santimetre. */
  height: number;
  /** Kilogram. */
  weight: number;
}

export const defaultBuild = (gender: Gender): Build => (gender === 'erkek' ? { height: 179, weight: 74 } : { height: 164, weight: 60 });

/** Dokunma için gövdenin kaba kapsülleri: iki kemik ve yarıçap. */
const PARTS: readonly (readonly [Zone, string, string, number])[] = [
  ['govde', 'Hips', 'Neck', 0.155],
  ['kol', 'LeftArm', 'LeftForeArm', 0.07], ['kol', 'LeftForeArm', 'LeftHand', 0.06],
  ['kol', 'RightArm', 'RightForeArm', 0.07], ['kol', 'RightForeArm', 'RightHand', 0.06],
  ['kol', 'LeftHand', 'LeftHandMiddle3', 0.055], ['kol', 'RightHand', 'RightHandMiddle3', 0.055],
  ['bacak', 'LeftUpLeg', 'LeftLeg', 0.1], ['bacak', 'LeftLeg', 'LeftFoot', 0.085],
  ['bacak', 'RightUpLeg', 'RightLeg', 0.1], ['bacak', 'RightLeg', 'RightFoot', 0.085],
];

interface Joint {
  bone: THREE.Bone;
  rest: THREE.Quaternion;
  toLocal: THREE.Quaternion;
  toWorld: THREE.Quaternion;
  angle: THREE.Vector3;
  speed: THREE.Vector3;
}

function readAll(attribute: THREE.BufferAttribute | THREE.InterleavedBufferAttribute): number[] {
  const out: number[] = [];
  for (let i = 0; i < attribute.count; i++) out.push(attribute.getX(i), attribute.getY(i), attribute.getZ(i));
  return out;
}

const ZERO = new THREE.Vector3();

/** Ten ayrıntısı doku indirmeden hesaplanır; yer hareketsiz duruşa göredir, uzuvla birlikte gider. */
const SKIN_GLSL = `
  float lipWet = 0.0;
  float fleshHash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float fleshNoise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(fleshHash(i), fleshHash(i + vec3(1, 0, 0)), f.x), mix(fleshHash(i + vec3(0, 1, 0)), fleshHash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(fleshHash(i + vec3(0, 0, 1)), fleshHash(i + vec3(1, 0, 1)), f.x), mix(fleshHash(i + vec3(0, 1, 1)), fleshHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
  }
  float poreFade(float scale) { return 1.0 - smoothstep(0.35, 1.1, length(fwidth(vFlesh)) * scale); }`;
const DEG = Math.PI / 180;
const BLEND = ['jawOpen', 'smile', 'frown', 'pucker', 'browDown', 'browUp', 'browSad'] as const;

/** Kollar iki yana açık duruştan rahat duruşa iner. */
const BASE: PoseTarget = { LeftArm: [6, 0, -36], RightArm: [6, 0, 36], LeftForeArm: [-14, 0, -6], RightForeArm: [-14, 0, 6], LeftUpLeg: [0, 0, -6], RightUpLeg: [0, 0, 6] };

export class Character {
  readonly root = new THREE.Group();
  readonly window: FaceWindow;
  private readonly joints = new Map<string, Joint>();
  private readonly morphs: { influences: number[]; index: Record<string, number> }[] = [];
  private readonly uniforms: FaceUniforms;
  private readonly skin: THREE.MeshStandardMaterial;
  private readonly hair: Hair;
  private readonly beard: Beard;
  private head: readonly Point[] = [];
  private worn: Look | null = null;
  private readonly knee: number;
  private readonly trims: THREE.MeshStandardMaterial[];
  private readonly skirt: THREE.MeshStandardMaterial;
  private readonly shirt: THREE.MeshStandardMaterial;
  private readonly pants: THREE.MeshStandardMaterial;
  private readonly shirtFabric: FabricUniforms;
  private readonly pantsFabric: FabricUniforms;
  private readonly skirtFabric: FabricUniforms;
  /** Yırtılabilen giysiler. */
  private readonly clothes: THREE.SkinnedMesh[];
  private readonly parts = new Map<string, THREE.Object3D>();
  private readonly headRest = new THREE.Matrix4();
  private readonly faceDepth: number;
  private size = 1;
  private headSize = 1;
  private fat = 0;
  private squash = 0;
  private squashSpeed = 0;
  readonly damage = new Damage();
  readonly bruises = new Bruises();
  readonly lumps: Lumps;
  private readonly skinMesh: THREE.SkinnedMesh;
  private readonly hands: Hands;
  /** Kafaya ait ağların değiştirilmemiş hâli. */
  private readonly originals: { geometry: THREE.BufferGeometry; position: Float32Array; morphs: Float32Array[] }[] = [];
  private readonly teeth: THREE.MeshStandardMaterial;
  private readonly offset = new THREE.Vector3();
  private readonly offsetSpeed = new THREE.Vector3();
  private readonly face: Record<string, number> = {};
  private readonly headPoint = new THREE.Vector3();
  private floor = 0;
  private blinkAt = 2;
  private time = 0;
  target: PoseTarget = {};
  expression: Expression = {};
  stiffness = 170;
  blush = 0;
  /** 0 ayakta, 1 sırtüstü yerde. */
  fallen = 0;
  tears = 0;
  readonly height: number;

  private constructor(scene: THREE.Group) {
    this.root.add(scene);
    scene.updateMatrixWorld(true);
    const materials = new Map<string, THREE.MeshStandardMaterial>();
    const eyes = new THREE.Box3();
    const all = new THREE.Box3();
    const meshes: THREE.SkinnedMesh[] = [];
    scene.traverse((node) => {
      if (node instanceof THREE.SkinnedMesh) {
        const material = node.material as THREE.MeshStandardMaterial;
        materials.set(material.name, material);
        node.frustumCulled = false;
        node.castShadow = true;
        node.receiveShadow = true;
        material.side = material.name === 'Goz' ? THREE.FrontSide : THREE.DoubleSide;
        const box = new THREE.Box3().setFromBufferAttribute(node.geometry.getAttribute('position') as THREE.BufferAttribute);
        if (material.name === 'Goz') eyes.copy(box);
        all.union(box);
        meshes.push(node);
        if (/^(Gozluk|Cam|Yaka|Kapuson|Etek|Pantolon)/.test(node.name)) this.parts.set(node.name, node);
        if (node.morphTargetInfluences && node.morphTargetDictionary) {
          this.morphs.push({ influences: node.morphTargetInfluences, index: node.morphTargetDictionary });
        }
      }
    });
    const eyeY = (eyes.min.y + eyes.max.y) / 2;
    const skinTop = new THREE.Box3().setFromBufferAttribute(
      meshes.find((m) => (m.material as THREE.Material).name === 'Ten')!.geometry.getAttribute('position') as THREE.BufferAttribute,
    ).max.y;
    const unit = skinTop - eyeY;
    this.height = skinTop;
    this.faceDepth = eyes.max.z;
    this.window = { x: 0, y: eyeY - unit * 0.2, half: unit * 1.2 };

    const eyeU = (eyes.max.x * 0.62) / (this.window.half * 2);
    const eyeV = (eyeY - this.window.y) / (this.window.half * 2) + 0.5;
    this.lumps = new Lumps(this.window.half);
    this.uniforms = {
      ...this.bruises.uniforms, uLumps: this.lumps.uniform, uFaceSize: { value: this.window.half * 2 }, uHair: { value: new THREE.Color() },
      uFace: { value: null }, uFaceOn: { value: 0 }, uBlush: { value: 0 }, uDamage: { value: this.damage.texture },
      uLips: { value: new THREE.Vector4(0.5, 0.3, 0.1, 0.05) }, uTears: { value: 0 }, uTime: { value: 0 }, uCover: { value: new THREE.Vector3(0.5, 0, 9) },
      uEyes: { value: new THREE.Vector4(0.5 - eyeU, eyeV, 0.5 + eyeU, eyeV) },
      uCheeks: { value: new THREE.Vector4(0.5 - eyeU * 1.25, eyeV - 0.17, 0.5 + eyeU * 1.25, eyeV - 0.17) },
    };
    this.skin = materials.get('Ten')!;
    this.teeth = materials.get('Dis')!;
    materials.get('Goz')!.roughness = 0.16; // ıslak parlasın
    this.addFaceLayer(this.skin, false);
    this.addFaceLayer(materials.get('Goz')!, true);
    for (const mesh of meshes) {
      const name = (mesh.material as THREE.Material).name;
      if (name === 'Ten' || name === 'Goz') this.addFaceCoordinates(mesh.geometry, name === 'Goz');
    }

    const spot = (bone: string) => scene.getObjectByName(`mixamorig${bone}`) ?? scene.getObjectByName(`mixamorig:${bone}`)!;
    const rest = (bone: string) => spot(bone).getWorldPosition(new THREE.Vector3());
    this.headRest.copy(spot('Head').matrixWorld);
    const of = (name: string) => meshes.filter((m) => (m.material as THREE.Material).name === name);
    const knee = rest('LeftLeg'), foot = rest('LeftFoot');
    this.shirt = materials.get('Tisort')!;
    this.pants = materials.get('Pantolon')!;
    const shoes = materials.get('Ayakkabi')!;
    const lens = materials.get('Cam')!;
    this.knee = knee.y;
    for (const mesh of [...of('Tisort'), ...of('Ten')]) addArmPosition(mesh, rest);
    this.uniforms.uCover.value.z = rest('Hips').y - this.height * 0.05;
    this.trims = ['Yaka', 'Kapuson'].map((name) => materials.get(name)!);
    this.skirt = materials.get('Etek')!;
    addFabric(this.trims[0], of('Yaka'), 'duz', new THREE.Vector2());
    addFabric(this.trims[1], of('Kapuson'), 'duz', new THREE.Vector2());
    this.skirtFabric = addFabric(this.skirt, of('Etek'), 'etek', new THREE.Vector2(Math.abs(knee.x), knee.y), this.bruises.uniforms);
    this.clothes = [...of('Tisort'), ...of('Pantolon'), ...of('Etek')];
    this.shirtFabric = addFabric(this.shirt, of('Tisort'), 'tisort', new THREE.Vector2(), this.bruises.uniforms);
    this.pantsFabric = addFabric(this.pants, of('Pantolon'), 'pantolon', new THREE.Vector2(Math.abs(knee.x), knee.y), this.bruises.uniforms);
    addFabric(shoes, of('Ayakkabi'), 'ayakkabi', new THREE.Vector2(Math.abs(foot.x), foot.z + 0.03)).uSecond.value.set('#e4572e');
    this.shirt.roughness = 0.95;
    this.pants.roughness = 0.95;
    lens.transparent = true;
    lens.opacity = 0.9;

    for (const mesh of meshes) {
      if (!/^(Ten|Goz|AgizIci|Dis|Sac|Gozluk|Cam)$/.test((mesh.material as THREE.Material).name)) continue;
      const { geometry } = mesh;
      if (this.originals.some((o) => o.geometry === geometry)) continue;
      this.originals.push({
        geometry, position: Float32Array.from(readAll(geometry.getAttribute('position'))),
        morphs: ['kilolu', 'zayif'].map((name) => {
          const k = mesh.morphTargetDictionary?.[name];
          return k === undefined ? new Float32Array() : Float32Array.from(readAll(geometry.morphAttributes.position![k]));
        }),
      });
      geometry.userData.weights = ['kilolu', 'zayif'].map((name) => mesh.morphTargetDictionary?.[name]);
    }

    this.skinMesh = of('Ten')[0];
    this.beard = new Beard(this.skinMesh, rest('Head').z - this.window.half * 0.25, this.uniforms.uDamage);
    this.hair = new Hair(new Map(of('Sac').map((m) => [m.name, m])), this.lumps.uniform);
    this.tintScalp('yok');

    // Gövdenin ön yüzü ve genişliği, ellerin giysiye girmeden değmesi için
    const cloth = of('Tisort')[0].geometry;
    const outline = (y: number, measure: (x: number, z: number) => number) => {
      const p = cloth.getAttribute('position'), arms = cloth.getAttribute('aArm');
      let best = 0;
      for (let i = 0; i < p.count; i++) if (arms.getX(i) < 0 && Math.abs(p.getY(i) - y) < 0.025) best = Math.max(best, measure(p.getX(i), p.getZ(i)));
      return best;
    };
    this.hands = new Hands(this.root, (name) => spot(name) as THREE.Bone, {
      height: this.height, headY: this.window.y, headHalf: this.window.half, faceZ: this.faceDepth,
      front: (y) => outline(y, (x, z) => (Math.abs(x) < 0.09 ? z : 0)), wide: (y) => outline(y, (x) => Math.abs(x)),
    });

    const world = new THREE.Quaternion();
    scene.traverse((node) => {
      if (!(node instanceof THREE.Bone)) return;
      const name = node.name.replace(/^mixamorig:?/, '');
      node.parent!.getWorldQuaternion(world);
      this.joints.set(name, {
        bone: node, rest: node.quaternion.clone(), toWorld: world.clone(), toLocal: world.clone().invert(),
        angle: new THREE.Vector3(...(BASE[name as PoseBone] ?? [0, 0, 0])), speed: new THREE.Vector3(),
      });
    });
  }

  static async load(gender: Gender): Promise<Character> {
    const url = new URL(`karakterler/${gender}.glb`, document.baseURI).href;
    return new Character((await new GLTFLoader().loadAsync(url)).scene);
  }

  /** Yüz dokusu kafaya önden yansıtılır; yana dönen ve arkada kalan yüzeylerde solar. */
  private addFaceCoordinates(geometry: THREE.BufferGeometry, isEye: boolean): void {
    const position = geometry.getAttribute('position');
    const normal = geometry.getAttribute('normal');
    const values = new Float32Array(position.count * 3);
    const { x, y, half } = this.window;
    for (let i = 0; i < position.count; i++) {
      values[i * 3] = (position.getX(i) - x) / (half * 2) + 0.5;
      values[i * 3 + 1] = (position.getY(i) - y) / (half * 2) + 0.5;
      const front = THREE.MathUtils.smoothstep(normal.getZ(i), -0.15, 0.2);
      const depth = position.getZ(i) > 0 ? 1 : 0;
      values[i * 3 + 2] = isEye ? 1 : front * depth;
    }
    geometry.setAttribute('aFace', new THREE.BufferAttribute(values, 3));
  }

  private addFaceLayer(material: THREE.MeshStandardMaterial, isEye: boolean): void {
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, this.uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 aFace;\nvarying vec3 vFace;\nuniform sampler2D uDamage;' + (isEye ? '' : '\nattribute vec2 aArm; attribute float aScalp; varying float vScalp; varying vec2 vCover; varying vec3 vFlesh; varying float vLump; uniform float uFaceSize;' + LUMPS_GLSL))
        .replace('#include <beginnormal_vertex>', isEye ? '#include <beginnormal_vertex>' : `#include <beginnormal_vertex>
          vec3 lumpSlope;
          vLump = lumpAt(position, lumpSlope);
          // Şişen yer ışığı da ona göre alsın diye yüzeyin eğimi hesaplanır.
          vec2 puffStep = vec2(0.02, 0.0);
          vec2 puff = vec2(
            texture2D(uDamage, aFace.xy + puffStep.xy).b - texture2D(uDamage, aFace.xy - puffStep.xy).b,
            texture2D(uDamage, aFace.xy + puffStep.yx).b - texture2D(uDamage, aFace.xy - puffStep.yx).b) / (0.04 * uFaceSize);
          vec3 bump = lumpSlope * 0.0135 + vec3(puff, 0.0) * aFace.z * 0.012;
          objectNormal = normalize(objectNormal - (bump - objectNormal * dot(bump, objectNormal)));`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvFace = aFace;
          ${isEye ? '' : 'vCover = vec2(aArm.x, position.y); vFlesh = position; vScalp = aScalp;'}
          ${isEye ? '' : 'transformed += normal * (texture2D(uDamage, aFace.xy).b * aFace.z * 0.012 + vLump * 0.0135);'}`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vFace;
          uniform sampler2D uFace;
          uniform float uFaceOn, uBlush, uTears, uTime;
          uniform sampler2D uDamage;
          ${isEye ? '' : `varying vec2 vCover; varying vec3 vFlesh; varying float vLump, vScalp; uniform vec3 uCover, uHair; uniform vec4 uLips;${SKIN_GLSL}${BRUISES_GLSL}`}
          uniform vec4 uEyes, uCheeks;
          float spot(vec2 p, vec2 c, float r) { return 1.0 - smoothstep(r * 0.25, r, distance(p, c)); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          ${isEye ? '' : 'if ((vCover.x > -0.2 && vCover.x < uCover.x) || (vCover.y > uCover.y && vCover.y < uCover.z)) discard;'}
          if (vFace.z > 0.001) {
            vec2 p = vFace.xy;
            vec4 photo = texture2D(uFace, p);
            diffuseColor.rgb = mix(diffuseColor.rgb, photo.rgb, photo.a * vFace.z * uFaceOn);
            ${isEye ? '' : `
            float red = max(spot(p, uCheeks.xy, 0.15), spot(p, uCheeks.zw, 0.15)) * uBlush * vFace.z;
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.13, 0.12), red * 0.55);
            vec3 hurt = texture2D(uDamage, p).rgb * vFace.z;
            // Taze darbe kızarır, ağır darbe ortası mor, kenarı sarımsı iz bırakır. Kan yoktur.
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 0.4, 0.38), hurt.r * 0.95);
            float rim = smoothstep(0.03, 0.2, hurt.g) * (1.0 - smoothstep(0.2, 0.5, hurt.g));
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.86, 0.5), rim * 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.22, 0.52), smoothstep(0.06, 1.0, hurt.g) * 0.9);
            for (int i = 0; i < 2; i++) {
              vec2 eye = i == 0 ? uEyes.xy : uEyes.zw;
              float fall = eye.y - 0.035 - p.y;
              float lane = 1.0 - smoothstep(0.006, 0.014, abs(p.x - eye.x + sin(fall * 30.0) * 0.004));
              float drop = 0.6 + 0.4 * sin(fall * 60.0 - uTime * 9.0);
              float tear = lane * step(0.0, fall) * (1.0 - smoothstep(0.16, 0.26, fall)) * drop * uTears * vFace.z;
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.85, 1.0), tear * 0.8);
            }`}
          }
          ${isEye ? '' : `
          // Ten tek düze boya gibi durmaz: hafif kızıl ve sarı lekeler, ince benekler
          float blotch = fleshNoise(vFlesh * 38.0) * 0.6 + fleshNoise(vFlesh * 95.0) * 0.4 - 0.5;
          float grainy = (fleshNoise(vFlesh * 900.0) - 0.5) * poreFade(900.0);
          float own = 1.0 - 0.6 * vFace.z * uFaceOn; // yüz dokusunun kendi ayrıntısı zaten var
          diffuseColor.rgb *= 1.0 + own * (blotch * vec3(0.10, -0.10, -0.13) + grainy * 0.10);
          diffuseColor.rgb = bruised(diffuseColor.rgb, vFlesh);
          diffuseColor.rgb = mix(diffuseColor.rgb, uHair * 0.55, vScalp * 0.85);
          // Şişliğin tepesi kızarık, eteği hafif mor; dışarı doğru ten rengine karışır.
          float core = smoothstep(0.35, 1.0, vLump);
          float skirt = smoothstep(0.04, 0.4, vLump) * (1.0 - core);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.80, 0.60, 0.74), skirt * 0.55);
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.06, 0.66, 0.62), core * 0.75);`}`)
        .replace('#include <roughnessmap_fragment>', isEye ? '#include <roughnessmap_fragment>' : `#include <roughnessmap_fragment>\nroughnessFactor *= 1.0 - 0.4 * smoothstep(0.35, 1.0, vLump);
          {
            // Alın, burun ve çene hafif yağlı; dudak nemli
            float middle = exp(-pow((vFace.x - 0.5) / 0.10, 2.0)) * vFace.z;
            vec2 lip = (vFace.xy - uLips.xy) / (uLips.zw * vec2(0.92, 0.95));
            lipWet = (1.0 - smoothstep(0.55, 1.0, dot(lip, lip))) * vFace.z;
            roughnessFactor = mix(roughnessFactor, 0.50, middle * 0.45);
            roughnessFactor += (fleshNoise(vFlesh * 420.0) - 0.5) * 0.22 * poreFade(420.0);
            roughnessFactor = clamp(mix(roughnessFactor, 0.33, lipWet * 0.8), 0.2, 1.0);
          }`)
        .replace('#include <normal_fragment_maps>', isEye ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
          {
            // Gözenekler ve cildin ince engebesi; uzaktan bakınca titremesin diye söner
            float pores = (1.0 - lipWet) * 0.00011 * poreFade(700.0), folds = 0.00022 * poreFade(230.0);
            float bump = -fleshNoise(vFlesh * 700.0) * pores + fleshNoise(vFlesh * 230.0) * folds;
            vec3 px = dFdx(vViewPosition), py = dFdy(vViewPosition);
            vec3 r1 = cross(py, normal), r2 = cross(normal, px);
            float det = dot(px, r1);
            vec3 slope = sign(det) * (dFdx(bump) * r1 + dFdy(bump) * r2);
            normal = normalize(abs(det) * normal - slope);
          }`)
        .replace('#include <opaque_fragment>', isEye ? '#include <opaque_fragment>' : `
          #if NUM_DIR_LIGHTS > 0
          {
            // Işık deriye işler: gölgeye geçiş gri değil sıcak kızıl olur
            float lit = dot(normal, directionalLights[0].direction);
            float pass = smoothstep(-0.45, 0.05, lit) * (1.0 - smoothstep(0.05, 0.55, lit));
            outgoingLight += diffuseColor.rgb * vec3(0.30, 0.075, 0.035) * pass * directionalLights[0].color * 0.16;
          }
          #endif
          #include <opaque_fragment>`);
    };
  }

  setFace(texture: THREE.Texture, skin: Rgb): void {
    this.uniforms.uFace.value?.dispose();
    this.uniforms.uFace.value = texture;
    this.uniforms.uFaceOn.value = 1;
    this.skin.color.setRGB(skin[0] / 255, skin[1] / 255, skin[2] / 255, THREE.SRGBColorSpace);
    for (const fabric of [this.pantsFabric, this.skirtFabric]) fabric.uUnder.value.copy(this.skin.color);
    this.shirtFabric.uBare.value.copy(this.skin.color);
  }

  /**
   * Kafanın şeklini fotoğraftaki oranlara uydurur; null hazır kafaya döner.
   * Yüz dokusu ağa bağlı olduğu için gözler, burun ve ağız da ağla birlikte yerine gider.
   */
  setShape(shape: FaceShape | null, head: readonly Point[]): void {
    this.head = head;
    this.uniforms.uLips.value.set((head[61].x + head[291].x) / 2, 1 - (head[0].y + head[17].y) / 2, Math.abs(head[291].x - head[61].x) / 2, Math.abs(head[17].y - head[0].y) / 2);
    const field = shape && shapeField(shape, head);
    const { x: wx, y: wy, half } = this.window;
    const chin = wy + (0.5 - head[152].y) * half * 2;
    const { smoothstep } = THREE.MathUtils;
    for (const { geometry, position, morphs } of this.originals) {
      const target = geometry.getAttribute('position');
      const weights = (geometry.userData.weights as (number | undefined)[]).map((k) => (k === undefined ? null : geometry.morphAttributes.position![k]));
      for (let i = 0; i < target.count; i++) {
        const x = position[i * 3], y = position[i * 3 + 1], z = position[i * 3 + 2];
        // Boyna doğru söner; arka kafa öne göre daha az değişir.
        const share = field && Math.abs(x) < half * 1.5 ? smoothstep(y, chin - half * 0.6, chin - half * 0.08) : 0;
        const depth = 0.35 + 0.65 * smoothstep(z, this.faceDepth - half * 1.25, this.faceDepth - half * 0.55);
        const [dx, dy] = share ? field!((x - wx) / (half * 2) + 0.5, 0.5 - (y - wy) / (half * 2)) : [0, 0];
        target.setXYZ(i, x + dx * half * 2 * share * depth, y - dy * half * 2 * share * depth, z);
        // Fotoğraf kişinin yüz dolgunluğunu zaten gösterir; kilo ayarı yüze ikinci kez eklenmesin.
        const keep = 1 - 0.65 * share;
        weights.forEach((w, k) => w?.setXYZ(i, morphs[k][i * 3] * keep, morphs[k][i * 3 + 1] * keep, morphs[k][i * 3 + 2] * keep));
      }
      target.needsUpdate = true;
      geometry.dispose(); // biçim değişimleri ekran kartına yeniden yüklensin
    }
    this.beard.refresh();
    this.drawBeard();
  }

  setLook(look: Look): void {
    if (this.worn?.hair !== look.hair) this.tintScalp(look.hair);
    this.hair.set(look.hair, look.hairColor);
    this.uniforms.uHair.value.set(look.hairColor);
    this.worn = look;
    this.drawBeard();
    this.shirt.color.set(look.shirtColor);
    for (const trim of this.trims) trim.color.set(look.top === 'takim' ? '#efefec' : look.shirtColor);
    this.shirtFabric.uKind.value = topNumber(look.top);
    this.shirtFabric.uSleeve.value = SLEEVES[look.top];
    this.shirtFabric.uPuff.value = look.top === 'mont' ? 0.030 : look.top === 'deri' ? 0.006 : 0;
    this.shirt.roughness = look.top === 'deri' ? 0.38 : look.top === 'mont' ? 0.6 : 0.95;
    this.shirtFabric.uSecond.value.copy(look.top === 'takim' ? new THREE.Color('#a8323f') : partnerColor(look.shirtColor));
    this.shirtFabric.uPattern.value = patternNumber(look.pattern);
    this.shirtFabric.uUnder.value.copy(undershirt(look.pattern === 'duz' || /takim|mont|deri/.test(look.top) ? [this.shirt.color] : [this.shirt.color, this.shirtFabric.uSecond.value]));
    const { kumas, kesim } = PANTS.find((p) => p.id === look.pants)!;
    this.pants.color.set(look.pantsColor);
    this.skirt.color.set(look.pantsColor);
    this.pantsFabric.uPattern.value = kumas;
    const cut = kesim === 'uzun' ? 0 : this.knee + this.height * (kesim === 'sort' ? 0.045 : 0.05);
    this.pantsFabric.uCut.value = kesim === 'sort' ? cut : -1;
    this.uniforms.uCover.value.x = look.top === 'atlet' ? -1 : SLEEVES[look.top] - (SLEEVES[look.top] > 1 ? 0.05 : 0.09);
    this.uniforms.uCover.value.y = cut && cut + 0.03;
    for (const [name, node] of this.parts) {
      node.visible = (name === 'Pantolon' && kesim !== 'etek') || (name === 'Etek' && kesim === 'etek') || (name === 'Yaka' && /gomlek|polo|takim|deri/.test(look.top))
        || (name === 'Kapuson' && /kapusonlu|mont/.test(look.top)) || (name === 'Gozluk' && look.glasses !== 'yok') || (name === 'Cam' && look.glasses === 'gunes');
    }
  }

  /** Boy ve kilo: kilo, boya göre vücut kitlesinden hesaplanır. */
  setBuild({ height, weight }: Build): void {
    this.size = height / 100 / this.height;
    this.headSize = Math.pow(this.size, -0.55); // kafa boy kadar büyümez
    const index = weight / (height / 100) ** 2;
    const heavy = THREE.MathUtils.clamp((index - 23) / 15, 0, 1.15);
    const thin = THREE.MathUtils.clamp((23 - index) / 6, 0, 1.1);
    this.fat = heavy;
    for (const m of this.morphs) {
      if ('kilolu' in m.index) m.influences[m.index.kilolu] = heavy;
      if ('zayif' in m.index) m.influences[m.index.zayif] = thin;
    }
  }

  get shownHeight(): number {
    return this.height * this.size;
  }

  /** Yavaş telefon için sadeleştirir. */
  lighten(): void {
    this.hair.lighten();
  }

  squeeze(amount: number): void {
    this.squashSpeed -= amount * 22;
  }

  /** Işının değdiği bölge; karaktere değmiyorsa null. */
  probe(ray: THREE.Ray): Touch | null {
    const a = new THREE.Vector3(), b = new THREE.Vector3(), near = new THREE.Vector3();
    const head = this.headPosition();
    const radius = this.window.half * 0.95 * this.size * this.headSize;
    let best = Math.sqrt(ray.distanceSqToPoint(head)) / radius;
    let zone: Zone = 'kafa';
    ray.closestPointToPoint(head, near);
    let side = near.x - head.x;
    let straight = Math.abs(side) < radius * 0.3;
    if (best > 1) {
      for (const [name, from, to, r] of PARTS) {
        this.joints.get(from)!.bone.getWorldPosition(a);
        this.joints.get(to)!.bone.getWorldPosition(b);
        const wide = r * this.size * (1 + this.fat * (name === 'govde' ? 0.6 : 0.35));
        const d = Math.sqrt(ray.distanceSqToSegment(a, b, near)) / wide;
        if (d < best) {
          best = d;
          zone = name;
          side = name === 'govde' ? near.x - (a.x + b.x) / 2 : from.startsWith('Left') ? 1 : -1;
          straight = name === 'govde' && Math.abs(side) < wide * 0.4;
        }
      }
    }
    if (best > 1.25) return null;
    const bone = this.joints.get('Head')!.bone;
    const local = ray.clone().applyMatrix4(this.headRest.clone().multiply(bone.matrixWorld.clone().invert()));
    const t = (this.faceDepth - local.origin.z) / local.direction.z;
    local.at(t, near);
    const u = THREE.MathUtils.clamp((near.x - this.window.x) / (this.window.half * 2) + 0.5, 0, 1);
    const v = THREE.MathUtils.clamp((near.y - this.window.y) / (this.window.half * 2) + 0.5, 0, 1);
    if (zone === 'kafa' && Math.hypot((u - 0.5) / 0.32, (v - 0.44) / 0.37) < 1) zone = 'yuz';
    let touched: THREE.Vector3 | undefined;
    if (zone === 'kafa' || zone === 'yuz') {
      // Gözün ve ağzın üstünü kapatmasın diye yüzdeki şişlik alna çıkar.
      if (zone === 'yuz') local.origin.y += Math.max(0, this.window.y + this.window.half * 0.6 - near.y);
      touched = this.skinUnder(local);
    }
    const flesh = touched ? undefined : this.fleshUnder(ray);
    return { zone, side: side >= 0 ? 1 : -1, straight, u, v, spot: touched, flesh };
  }

  /** Saç çizgisinin altındaki deri saç rengine döner; tel aralarından ten parlamaz. */
  private tintScalp(style: Look['hair']): void {
    const { geometry } = this.skinMesh;
    const position = geometry.getAttribute('position');
    geometry.setAttribute('aScalp', new THREE.BufferAttribute(this.hair.scalp(style, position, this.window.y - this.window.half), 1));
  }

  setRips(rips: readonly Rip[]): void {
    for (const [on, fabrics] of [['ust', [this.shirtFabric]], ['alt', [this.pantsFabric, this.skirtFabric]]] as const) {
      const own = rips.filter((r) => r.on === on);
      for (const fabric of fabrics) {
        fabric.uRips.value.forEach((v, i) => {
          const r = own[i];
          if (r) v.set(r.x, r.y, r.z, r.size);
          else v.set(0, 0, 0, 0);
          fabric.uTilts.value[i] = r?.tilt ?? 0;
        });
      }
    }
  }

  /**
   * Işının değdiği giysi noktası, hareketsiz duruşa göre; karakter hareket hâlindeyken de doğru yeri bulur.
   * Kenara dokununca bize dönük en yakın kumaşı verir, yırtık yandan bakıldığı için görünmez kalmasın.
   * Giysiden 8 santimden uzaksa null.
   */
  clothUnder(ray: THREE.Ray): ClothPoint | null {
    const [a, b, c, n, hit, rest, part] = Array.from({ length: 7 }, () => new THREE.Vector3());
    let score = Infinity;
    let best: ClothPoint | null = null;
    for (const mesh of this.clothes) {
      if (!mesh.visible) continue;
      const { geometry } = mesh;
      const on = (mesh.material as THREE.Material).name === 'Tisort' ? 'ust' : 'alt';
      const position = geometry.getAttribute('position'), arm = geometry.getAttribute('aArm'), index = geometry.getIndex()!;
      const sleeve = this.shirtFabric.uSleeve.value, cut = this.pantsFabric.uCut.value;
      const shown = (v: number) => (on === 'alt' ? position.getY(v) >= cut : sleeve > 0 ? arm.getX(v) <= sleeve : arm.getY(v) <= 0.42);
      const world = Array.from({ length: position.count }, (_, v) => mesh.getVertexPosition(v, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
      for (let i = 0; i < index.count; i += 3) {
        const ids = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
        if (!ids.every(shown)) continue;
        a.copy(world[ids[0]]);
        b.copy(world[ids[1]]);
        c.copy(world[ids[2]]);
        n.copy(b).sub(a).cross(hit.copy(c).sub(a)).normalize();
        // Kabarık mont ağdan daha dışarıda çizilir; dokunma da orada aranır.
        const puff = on === 'ust' ? this.shirtFabric.uPuff.value * 0.8 : 0;
        for (const v of [a, b, c]) v.addScaledVector(n, puff);
        if (Math.abs(n.dot(ray.direction)) < 0.35) continue; // yandan görünen kumaş
        let away = 0;
        if (!ray.intersectTriangle(a, b, c, false, hit)) {
          hit.copy(a).add(b).add(c).divideScalar(3);
          away = ray.distanceToPoint(hit);
          if (away > 0.08) continue;
        }
        const s = away * 14 + hit.distanceTo(ray.origin);
        if (s >= score) continue;
        score = s;
        THREE.Triangle.getBarycoord(hit, a, b, c, part);
        rest.set(0, 0, 0);
        ids.forEach((v, k) => rest.addScaledVector(n.fromBufferAttribute(position, v), part.getComponent(k)));
        best = { on, part: on === 'alt' || arm.getX(ids[0]) <= 0 ? on : rest.x > 0 ? 'sol' : 'sag', x: rest.x, y: rest.y, z: rest.z };
      }
    }
    return best;
  }

  /** Işının altındaki boyundan aşağı ten noktası, hareketsiz duruşa göre; giysinin altında kalsa da bulur. */
  private fleshUnder(ray: THREE.Ray): THREE.Vector3 | undefined {
    const mesh = this.skinMesh, position = mesh.geometry.getAttribute('position');
    const low = this.window.y - this.window.half;
    const p = new THREE.Vector3();
    let score = Infinity, found = -1;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) >= low) continue;
      mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
      const away = ray.distanceToPoint(p);
      if (away > 0.09) continue;
      const s = Math.max(0.008, away) * 12 + p.distanceTo(ray.origin);
      if (s >= score) continue;
      score = s;
      found = i;
    }
    return found < 0 ? undefined : new THREE.Vector3().fromBufferAttribute(position, found);
  }

  /** Işının altındaki kafa derisi noktası; saçın üstünden geçse de deriyi bulur. */
  private skinUnder(ray: THREE.Ray): THREE.Vector3 {
    const position = this.skinMesh.geometry.getAttribute('position');
    const p = new THREE.Vector3(), best = new THREE.Vector3();
    const low = this.window.y - this.window.half;
    let score = Infinity;
    for (let i = 0; i < position.count; i++) {
      if (position.getY(i) < low) continue;
      p.fromBufferAttribute(position, i);
      // Işına en yakın, aynı uzaklıktaysa öndeki nokta
      const s = Math.max(0.006, ray.distanceToPoint(p)) * 12 + p.distanceTo(ray.origin);
      if (s < score) {
        score = s;
        best.copy(p);
      }
    }
    return best;
  }

  /** Kafanın orta noktası (ekran efektleri için). */
  headPosition(): THREE.Vector3 {
    this.joints.get('Head')!.bone.getWorldPosition(this.headPoint);
    this.headPoint.y += this.window.half * 0.7 * this.size * this.headSize;
    return this.headPoint;
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    const breath = Math.sin(t * 1.9);
    const sway = Math.sin(t * 0.7);
    const idle: PoseTarget = {
      Spine1: [breath * 0.9, sway * 1.2, sway * 0.7], Head: [breath * -0.7, sway * 3.5, 0],
      LeftArm: [0, 0, breath * 0.9], RightArm: [0, 0, breath * -0.9],
    };

    // Yaylı hareket: hedefi biraz aşıp geri döner, çizgi film etkisi verir.
    const steps = Math.max(1, Math.ceil(dt / 0.008));
    const h = dt / steps;
    const damping = 2 * Math.sqrt(this.stiffness) * 0.42;
    const goal = new THREE.Vector3();
    const spin = new THREE.Quaternion();
    const euler = new THREE.Euler();
    for (const [name, joint] of this.joints) {
      const key = name as PoseBone;
      goal.set(0, 0, 0);
      const finger = /^(Left|Right)Hand(Index|Middle|Ring|Pinky)\d/.exec(name);
      if (finger) goal.z = (14 + 62 * (this.target.fist ?? 0));
      for (const pose of [BASE, idle, this.target]) {
        const add = pose[key] as readonly number[] | undefined;
        if (add) goal.set(goal.x + add[0], goal.y + add[1], goal.z + add[2]);
      }
      // El kemiği her karede sıfırdan başlar, yoksa kol çözümü üst üste birikir.
      if (!/(Hand|Arm|Leg|Foot)$/.test(name) && goal.lengthSq() === 0 && joint.angle.lengthSq() < 1e-6 && joint.speed.lengthSq() < 1e-6) continue;
      for (let i = 0; i < steps; i++) {
        joint.speed.addScaledVector(goal, this.stiffness * h).addScaledVector(joint.angle, -this.stiffness * h);
        joint.speed.multiplyScalar(Math.max(0, 1 - damping * h));
        joint.angle.addScaledVector(joint.speed, h);
      }
      if (finger) spin.setFromAxisAngle(this.hands.curl[finger[1] as 'Left' | 'Right'], joint.angle.z * DEG);
      else spin.setFromEuler(euler.set(joint.angle.x * DEG, joint.angle.y * DEG, joint.angle.z * DEG));
      joint.bone.quaternion.copy(joint.toLocal).multiply(spin).multiply(joint.toWorld).multiply(joint.rest);
    }
    const move = this.target.root ? goal.set(...this.target.root) : ZERO;
    for (let i = 0; i < steps; i++) {
      this.offsetSpeed.addScaledVector(move, this.stiffness * h).addScaledVector(this.offset, -this.stiffness * h);
      this.offsetSpeed.multiplyScalar(Math.max(0, 1 - damping * h));
      this.offset.addScaledVector(this.offsetSpeed, h);
    }
    // Darbede ezilip uzama
    for (let i = 0; i < steps; i++) {
      this.squashSpeed += (-420 * this.squash - 13 * this.squashSpeed) * h;
      this.squash += this.squashSpeed * h;
    }
    const s = THREE.MathUtils.clamp(this.squash, -0.16, 0.16);
    this.root.scale.set(this.size * (1 - s * 0.5), this.size * (1 + s), this.size * (1 - s * 0.5));
    this.joints.get('Head')!.bone.scale.setScalar(this.headSize);
    // Çömelirken bacaklar büküldüğü kadar aşağı iner; başka zaman ayaklar yere gömülmez.
    this.floor = THREE.MathUtils.damp(this.floor, Math.min(0, this.target.root?.[1] ?? 0) * 1.1, 13, dt);
    this.root.rotation.x = (-Math.PI / 2) * this.fallen;
    this.root.position.set(this.offset.x, Math.max(this.floor, this.offset.y) + 0.1 * this.fallen, this.offset.z);
    // Ayaklar yere basılıyken gövde biraz alçalır ki dizler esnesin.
    this.root.position.y -= 0.03 * this.size * this.hands.grounded;
    const plant = !!this.target.plant && this.fallen === 0;
    this.hands.stand([plant && !this.target.LeftUpLeg, plant && !this.target.RightUpLeg], dt);
    this.hands.solve([this.reachOf('Left'), this.reachOf('Right')], this.fat, this.stiffness, dt);

    this.updateFace(dt);
  }

  /** Sakalın yeri yüz ölçülerine bağlıdır; ikisinden biri değişince yeniden çizilir. */
  private drawBeard(): void {
    if (this.worn && this.head.length) this.beard.set(this.worn.beard, this.worn.beardColor, this.head);
  }

  /** Kolu için ayrıca bir şey istenmeyen el yanda rahatça sarkar. */
  private reachOf(side: 'Left' | 'Right'): Reach | null {
    const t = this.target;
    const wanted = side === 'Left' ? t.leftReach : t.rightReach;
    if (wanted) return wanted;
    return t[`${side}Arm`] || t[`${side}ForeArm`] || this.fallen > 0 ? null : { to: 'yan' };
  }

  private updateFace(dt: number): void {
    this.blinkAt -= dt;
    if (this.blinkAt < -0.14) this.blinkAt = 1.8 + Math.random() * 3.2;
    const blink = this.blinkAt < 0 ? 1 : 0;
    const goals: Record<string, number> = {
      blinkL: Math.max(blink, this.expression.blinkL ?? 0), blinkR: Math.max(blink, this.expression.blinkR ?? 0),
    };
    for (const name of BLEND) goals[name] = this.expression[name] ?? 0;
    for (const name in goals) {
      const speed = name.startsWith('blink') ? 30 : 13;
      this.face[name] = THREE.MathUtils.damp(this.face[name] ?? 0, goals[name], speed, dt);
      for (const m of this.morphs) if (name in m.index) m.influences[m.index[name]] = this.face[name];
    }
    // Ağız kapalıyken dişler gölgede kalır, dudak arasından parlamaz.
    this.teeth.color.setScalar(0.12 + 0.8 * Math.min(1, this.face.jawOpen * 3));
    this.blush = Math.max(0, this.blush - dt * 0.22);
    this.tears = Math.max(0, this.tears - dt * 0.3);
    this.damage.update(dt);
    this.lumps.update(dt);
    this.bruises.update(dt);
    this.uniforms.uBlush.value = Math.min(1, this.blush);
    this.uniforms.uTears.value = Math.min(1, this.tears);
    this.uniforms.uTime.value = this.time;
  }

  dispose(): void {
    this.root.removeFromParent();
    this.uniforms.uFace.value?.dispose();
    this.damage.dispose();
    this.hair.dispose();
    this.beard.dispose();
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.geometry.dispose();
        (node.material as THREE.Material).dispose();
      }
    });
  }
}
