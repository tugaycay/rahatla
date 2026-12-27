import * as THREE from 'three';
import type { PlaceId } from '../core/places';
import { PLACES } from './places';

/**
 * Mekânı karakterden ayrı çizer ve uzaktaki yerleri kamera merceği gibi bulanıklaştırır.
 * Kamera kıpırdamadıkça yeniden çizilmez.
 */
export class Room {
  private scene = new THREE.Scene();
  private glow: THREE.WebGLRenderTarget | null = null;
  private blur = 0.01;
  private readonly sharp = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4) });
  private readonly soft = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }));
  private readonly quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly lens: THREE.ShaderMaterial;
  private readonly seen = new THREE.Matrix4();
  private stale = true;

  constructor() {
    this.lens = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uFrom: { value: null }, uDepth: { value: this.sharp.depthTexture }, uStep: { value: new THREE.Vector2() }, uNear: { value: 0.1 }, uFar: { value: 30 }, uFocus: { value: 5 }, uLast: { value: 0 } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 at; uniform sampler2D uFrom, uDepth; uniform vec2 uStep; uniform float uNear, uFar, uFocus, uLast;
        float away(vec2 p) { float z = texture2D(uDepth, p).x * 2.0 - 1.0; return 2.0 * uNear * uFar / (uFar + uNear - z * (uFar - uNear)); }
        float blur(vec2 p) { return smoothstep(0.35, 2.6, away(p) - uFocus); }
        void main() {
          float mine = blur(at);
          vec3 sum = vec3(0.0); float all = 0.0;
          for (int i = 0; i < 20; i++) {
            float k = float(i) + 0.5, a = k * 2.39996 + uLast;
            vec2 p = at + vec2(cos(a), sin(a)) * sqrt(k / 20.0) * uStep * mine;
            float w = 0.05 + min(blur(p), mine); // yakındaki net şeyin rengi uzağa taşmasın
            sum += texture2D(uFrom, p).rgb * w; all += w;
          }
          gl_FragColor = vec4(sum / all, 1.0);
          if (uLast > 0.5) { vec2 c = at - vec2(0.5, 0.56); gl_FragColor.rgb *= 1.0 - 0.75 * dot(c, c); }
        }`,
    });
    this.quad.material = this.lens;
    this.quad.frustumCulled = false;
  }

  /** Mekânı kurar ve karakterin durduğu yerden görünen ışığını döner. */
  enter(id: PlaceId, renderer: THREE.WebGLRenderer, photo: HTMLCanvasElement | null): THREE.Texture {
    this.clear();
    const { build, behind, blur } = PLACES[id];
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(behind);
    this.blur = blur;
    build(this.scene, photo);
    const maker = new THREE.PMREMGenerator(renderer);
    this.glow = maker.fromScene(this.scene, 0.03, 0.1, 30, { position: new THREE.Vector3(0, 1.3, 0.1) });
    maker.dispose();
    this.stale = true;
    return this.glow.texture;
  }

  private clear(): void {
    this.glow?.dispose();
    this.scene.traverse((o) => {
      if (o instanceof THREE.DirectionalLight) o.dispose();
      if (!(o instanceof THREE.Mesh)) return;
      o.geometry.dispose();
      (o.material as THREE.MeshStandardMaterial).map?.dispose();
      (o.material as THREE.Material).dispose();
    });
  }

  get picture(): THREE.Texture {
    return this.soft[1].texture;
  }

  resize(width: number, height: number): void {
    const scale = Math.min(1, 1100 / height);
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    for (const t of [this.sharp, ...this.soft]) t.setSize(w, h);
    this.stale = true;
  }

  draw(renderer: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera): void {
    camera.updateMatrixWorld();
    const view = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (!this.stale && view.equals(this.seen)) return;
    this.seen.copy(view);
    renderer.setRenderTarget(this.sharp);
    renderer.render(this.scene, camera);
    if (this.stale) this.scene.traverse((o) => o instanceof THREE.DirectionalLight && (o.shadow.autoUpdate = false));
    this.stale = false;
    const u = this.lens.uniforms;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uFocus.value = Math.hypot(camera.position.y - 0.9, camera.position.z);
    const r = this.blur;
    for (let i = 0; i < 2; i++) {
      u.uFrom.value = (i ? this.soft[0] : this.sharp).texture;
      u.uStep.value.set(r / camera.aspect, r).multiplyScalar(i ? 0.45 : 1);
      u.uLast.value = i;
      renderer.setRenderTarget(this.soft[i]);
      renderer.render(this.quad, this.flat);
    }
    renderer.setRenderTarget(null);
  }
}
