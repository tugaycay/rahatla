import * as THREE from 'three';

const MAX = 32;
const FLY = 0.3;
const LIFE = 6.2;

/** Camdaki ıslaklık parçası: (sx, sy) ilk değdiği, (x, y) şimdiki yeri; r damla, tail iz kalınlığı. Birim: ekran yüksekliği. */
interface Drop {
  sx: number; sy: number; x: number; y: number;
  r: number; tail: number;
  /** Balgam oranı: 0 duru tükürük, 1 koyu balgam. */
  thick: number;
  /** Aşağı akma hızı ve ne kadar akacağı. */
  speed: number; reach: number; wait: number;
}

/**
 * Ekrana gelen tükürük. Çizilen kareyi alıp damlaların içinden kırarak yeniden çizer; damlalar gerçek su gibi
 * arkasını büker, kenarı kararır, ışıkta parlar ve camdan akar. Yalnızca görünürken çalışır.
 */
export class Spit {
  private readonly scene = new THREE.Scene();
  private readonly flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly material: THREE.ShaderMaterial;
  private frame: THREE.FramebufferTexture | null = null;
  private readonly size = new THREE.Vector2();
  private readonly path = Array.from({ length: MAX }, () => new THREE.Vector4());
  private readonly width = Array.from({ length: MAX }, () => new THREE.Vector3());
  private drops: Drop[] = [];
  private time = Infinity;
  private from = new THREE.Vector2();
  private goal = new THREE.Vector2();
  private onLand: (() => void) | null = null;

  constructor() {
    this.material = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { uFrame: { value: null }, uPath: { value: this.path }, uWidth: { value: this.width }, uCount: { value: 0 }, uAspect: { value: 1 }, uFade: { value: 1 } },
      vertexShader: 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `varying vec2 at; uniform sampler2D uFrame; uniform vec4 uPath[${MAX}]; uniform vec3 uWidth[${MAX}]; uniform int uCount; uniform float uAspect, uFade;
        float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(rnd(i), rnd(i + vec2(1, 0)), f.x), mix(rnd(i + vec2(0, 1)), rnd(i + vec2(1, 1)), f.x), f.y); }
        // Islaklığın kalınlığı: damlalar ve izleri birbirine kaynaşır
        float phlegm; // son ölçülen noktadaki balgam yoğunluğu
        float wet(vec2 p) {
          p += (vec2(noise(p * 26.0), noise(p * 26.0 + 9.0)) - 0.5) * 0.022 + (vec2(noise(p * 90.0), noise(p * 90.0 + 5.0)) - 0.5) * 0.004;
          float sum = 0.0; phlegm = 0.0;
          for (int i = 0; i < ${MAX}; i++) {
            if (i >= uCount) break;
            vec2 a = uPath[i].xy, b = uPath[i].zw - a, q = p - a;
            float t = clamp(dot(q, b) / max(dot(b, b), 1e-7), 0.0, 1.0);
            float r = mix(uWidth[i].y, uWidth[i].x, uWidth[i].x > uWidth[i].y ? pow(t, 8.0) : sqrt(t));
            float d = length(q - b * t) / max(r, 1e-5);
            if (d < 1.6) { float k = 1.0 - d * d / 2.56; k = k * k * k; sum += k; phlegm += k * uWidth[i].z; }
          }
          return sum;
        }
        void main() {
          vec3 scene = texture2D(uFrame, at).rgb;
          vec2 p = vec2(at.x * uAspect, at.y);
          float h = wet(p);
          float slime = smoothstep(0.12, 0.75, phlegm) * clamp(phlegm / max(h, 1e-4) * 1.4, 0.0, 1.0);
          float edge = smoothstep(0.23, 0.28, h);
          float shadow = smoothstep(0.08, 0.3, wet(p + vec2(0.0, 0.0035))) * (1.0 - edge);
          vec3 color = scene * (1.0 - 0.22 * shadow * uFade);
          if (edge > 0.0) {
            const float E = 0.0016;
            float dome = sqrt(clamp((h - 0.23) * 1.25, 0.0, 1.0));
            vec2 slope = vec2(wet(p + vec2(E, 0)) - wet(p - vec2(E, 0)), wet(p + vec2(0, E)) - wet(p - vec2(0, E))) / (2.0 * E);
            float flatness = exp(-h * 1.3); // kalın yer yassı durur, yalnız kenarı kubbelidir
            vec3 n = normalize(vec3(-slope * 0.0075 * (0.25 + flatness) / (0.35 + dome), 1.0));
            // Arkadaki görüntü damlanın içinde bükülür
            vec2 bend = n.xy * (0.012 + 0.012 * dome);
            vec3 through = texture2D(uFrame, clamp(at - vec2(bend.x / uAspect, bend.y), 0.002, 0.998)).rgb;
            float rim = pow(1.0 - n.z, 1.6);
            // Tükürük suya göre bulanıktır; içinde küçük köpük kabarcıkları durur
            float foam = smoothstep(0.5, 0.85, noise(p * 60.0) * 0.6 + noise(p * 130.0) * 0.4) * smoothstep(0.3, 0.9, h);
            vec2 cell = floor(p * 150.0), in01 = fract(p * 150.0) - 0.5;
            float big = 0.16 + 0.3 * rnd(cell + 3.0), ring = abs(length(in01 - (vec2(rnd(cell), rnd(cell + 7.0)) - 0.5) * 0.3) - big);
            float bubble = (1.0 - smoothstep(0.03, 0.10, ring)) * step(0.62, rnd(cell + 5.0)) * smoothstep(0.4, 0.8, h);
            vec3 body = mix(through * 1.04, vec3(0.90, 0.93, 0.92), 0.20 + 0.16 * smoothstep(0.4, 1.4, h) + 0.34 * foam + 0.30 * bubble);
            // Balgam: sarı-yeşil, koyu kıvamlı, içinde lif lif topaklar
            float lump = noise(p * vec2(38.0, 22.0) + noise(p * 17.0) * 3.0);
            float fibre = noise(vec2(p.x * 150.0 + noise(p * 30.0) * 7.0, p.y * 26.0));
            vec3 goo = mix(vec3(0.60, 0.64, 0.24), vec3(0.86, 0.83, 0.47), lump * 0.75 + fibre * 0.35);
            goo = mix(goo, vec3(0.42, 0.47, 0.14), smoothstep(0.62, 0.85, noise(p * 46.0 + 20.0)) * 0.55);
            goo *= 0.82 + 0.30 * clamp(n.y * 1.6 + 0.5, 0.0, 1.0);
            body = mix(body, goo, slime * (0.68 + 0.24 * lump));
            body *= 1.0 - 0.55 * rim * smoothstep(0.35, -0.6, n.y);
            body += 0.22 * rim * smoothstep(-0.1, 0.8, -n.y);
            vec3 halfway = normalize(vec3(-0.38, 0.62, 0.9));
            float glint = pow(max(dot(n, halfway), 0.0), 130.0) + 0.45 * pow(max(dot(n, normalize(vec3(0.5, 0.35, 0.9))), 0.0), 220.0);
            body += vec3(1.0, 0.98, 0.93) * glint;
            color = mix(color, body, edge * uFade);
          }
          gl_FragColor = vec4(color, 1.0);
        }`,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.scene.add(quad);
  }

  /** x, y: ağzın ekrandaki yeri (0-1, y aşağı doğru). */
  start(x: number, y: number, aspect: number, onLand: () => void): void {
    this.time = 0;
    this.onLand = onLand;
    this.from.set(x * aspect, 1 - y);
    this.goal.set((0.38 + Math.random() * 0.24) * aspect, 0.6 + Math.random() * 0.08);
    this.drops = [];
  }

  private land(): void {
    const { x, y } = this.goal;
    const add = (dx: number, dy: number, r: number, more: Partial<Drop> = {}) => this.drops.push({ sx: x + dx, sy: y + dy, x: x + dx, y: y + dy, r, tail: r * 0.55, thick: 0, speed: 0, reach: 0, wait: 0, ...more });
    const r = Math.random;
    // Ortada düzensiz birikinti
    add(0, 0, 0.034, { thick: 1 });
    for (let i = 0; i < 3; i++) add((r() - 0.5) * 0.05, (r() - 0.5) * 0.036, 0.013 + r() * 0.01, { thick: 1 });
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283 + r(), far = 0.016 + r() * 0.034;
      add(Math.cos(a) * far * 1.25, Math.sin(a) * far, 0.012 + r() * 0.015, { thick: r() < 0.45 ? 0.9 : 0.15 });
    }
    // Çarpmanın etkisiyle dışa uzayan ince kollar
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * 6.283 + r() * 1.3, near = 0.025, far = 0.05 + r() ** 2 * 0.075;
      this.drops.push({ sx: x + Math.cos(a) * near, sy: y + Math.sin(a) * near, x: x + Math.cos(a) * far, y: y + Math.sin(a) * far, r: 0.0022 + r() * 0.0025, tail: 0.012, thick: i % 3 ? 0.1 : 0.6, speed: 0, reach: 0, wait: 0 });
    }
    // Etrafa sıçrayan serpintiler; irileri akar
    for (let i = 0; i < 11; i++) {
      const a = r() * 6.283, far = 0.09 + r() ** 1.4 * 0.2, big = 0.0035 + r() ** 3 * 0.011;
      add(Math.cos(a) * far, Math.sin(a) * far, big, big > 0.009 ? { speed: 0.03 + r() * 0.03, reach: 0.04 + r() * 0.08, wait: 0.7 + r(), tail: big * 0.35 } : {});
    }
    // Birikintiden aşağı süzülenler
    // Ağır balgam topağı uzaya uzaya iner
    add((r() - 0.5) * 0.02, -0.014, 0.019, { speed: 0.042, reach: 0.16 + r() * 0.06, wait: 0.35, tail: 0.0072, thick: 1 });
    for (const dx of [-0.03, 0.032]) add(dx + (r() - 0.5) * 0.012, -0.012, 0.0085 + r() * 0.004, { speed: 0.06 + r() * 0.06, reach: 0.13 + r() * 0.2, wait: 0.2 + r() * 0.7, tail: 0.0034 });
  }

  /** Kare çizildikten sonra çağrılır; tükürük yoksa hiçbir şey yapmaz. */
  draw(renderer: THREE.WebGLRenderer, dt: number): void {
    if (this.time > LIFE) return;
    this.time += dt;
    if (this.time >= FLY && !this.drops.length) {
      this.land();
      this.onLand?.();
      this.onLand = null;
    }
    const set = (i: number, sx: number, sy: number, x: number, y: number, r: number, tail: number, thick: number) => {
      this.path[i].set(sx, sy, x, y);
      this.width[i].set(r, tail, thick);
    };
    let count = 0;
    if (!this.drops.length) {
      // Ağızdan çıkan topak yaklaştıkça hızla büyür
      const t = this.time / FLY, near = 0.06 / (1.06 - t);
      for (let i = 0; i < 6; i++) {
        const k = Math.max(0, t - i * 0.035), a = i * 2.4;
        const x = this.from.x + (this.goal.x - this.from.x) * k + Math.cos(a) * i * 0.006 * near, y = this.from.y + (this.goal.y - this.from.y) * k + 0.03 * Math.sin(k * 3.14) + Math.sin(a) * i * 0.006 * near;
        const r = (i ? 0.016 / (1 + i * 0.35) : 0.04) * Math.min(1, near) + 0.0012;
        set(count++, x, y, x, y, r, r, i % 3 ? 0.4 : 1);
      }
    } else {
      const age = this.time - FLY;
      // Çarpma anında yayılıp hafif geri toplanır
      const spread = 1 + 0.22 * Math.exp(-age * 9) - 0.75 * Math.exp(-age * 42);
      for (const d of this.drops) {
        if (d.speed && age > d.wait && d.sy - d.y < d.reach) {
          // Cama tutuna tutuna akar
          const grip = 0.35 + 0.65 * Math.abs(Math.sin(age * 3.1 + d.sx * 90));
          d.y -= d.speed * grip * dt;
          d.x += Math.sin(d.y * 70 + d.sx * 40) * 0.0045 * dt;
        }
        const { x, y } = this.goal;
        set(count++, x + (d.sx - x) * spread, y + (d.sy - y) * spread, x + (d.x - x) * spread, d.speed ? d.y : y + (d.y - y) * spread, d.r * Math.min(1, spread), d.tail, d.thick);
        if (count === MAX) break;
      }
    }
    renderer.getDrawingBufferSize(this.size);
    if (!this.frame || this.frame.image.width !== this.size.x || this.frame.image.height !== this.size.y) {
      this.frame?.dispose();
      this.frame = new THREE.FramebufferTexture(this.size.x, this.size.y);
      this.frame.minFilter = this.frame.magFilter = THREE.LinearFilter;
    }
    renderer.copyFramebufferToTexture(this.frame);
    const u = this.material.uniforms;
    u.uFrame.value = this.frame;
    u.uCount.value = count;
    u.uAspect.value = this.size.x / this.size.y;
    u.uFade.value = 1 - THREE.MathUtils.smoothstep(this.time, LIFE - 1.1, LIFE);
    const clear = renderer.autoClear;
    renderer.autoClear = false;
    renderer.render(this.scene, this.flat);
    renderer.autoClear = clear;
  }
}
