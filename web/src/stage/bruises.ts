import * as THREE from 'three';

interface Bruise { at: THREE.Vector3; size: number; red: number; purple: number }

export const MAX_BRUISES = 14;

/** Tenin verilen noktasını, oraya yakın vuruş izlerine göre kızartır ve morartır. */
export const BRUISES_GLSL = `
  uniform vec4 uBruises[${MAX_BRUISES}];
  uniform vec2 uBruiseInk[${MAX_BRUISES}];
  vec3 bruised(vec3 flesh, vec3 p) {
    vec2 ink = vec2(0.0);
    for (int i = 0; i < ${MAX_BRUISES}; i++) {
      if (uBruises[i].w <= 0.0) continue;
      vec3 d = (p - uBruises[i].xyz) / uBruises[i].w;
      // Kenarı düzensiz olsun, daire gibi durmasın.
      float far = length(d) * (1.0 + 0.10 * sin(d.x * 5.0 + d.y * 3.0 + float(i)) + 0.07 * sin(d.y * 9.0 - d.z * 6.0));
      ink += uBruiseInk[i] * max(0.0, exp(-1.7 * far * far) - 0.012);
    }
    ink = 1.0 - exp(-1.25 * ink);
    flesh = mix(flesh, flesh * vec3(1.12, 0.42, 0.40), ink.x * 0.95);
    float rim = smoothstep(0.03, 0.2, ink.y) * (1.0 - smoothstep(0.2, 0.5, ink.y));
    flesh = mix(flesh, flesh * vec3(0.95, 0.86, 0.5), rim * 0.45);
    return mix(flesh, flesh * vec3(0.45, 0.26, 0.55), smoothstep(0.08, 1.0, ink.y) * 0.85);
  }`;

/** El, kol, bacak ve gövdedeki vuruş izleri. Yerleri hareketsiz duruşa göredir, böylece uzuvla birlikte gider. */
export class Bruises {
  private list: Bruise[] = [];
  readonly uniforms = {
    uBruises: { value: Array.from({ length: MAX_BRUISES }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uBruiseInk: { value: Array.from({ length: MAX_BRUISES }, () => new THREE.Vector2()) },
  };

  get count(): number {
    return this.list.length;
  }

  hit(at: THREE.Vector3, mark: { red: number; purple: number; size: number }): void {
    // Aynı yere yeniden vurulursa iz koyulaşır.
    const near = this.list.find((b) => b.at.distanceTo(at) < b.size * 0.5);
    if (near) {
      near.red = Math.min(2.4, near.red + mark.red * 0.7);
      near.purple = Math.min(1.8, near.purple + mark.purple * 0.6);
      near.size = Math.min(0.07, near.size * 1.06);
      return;
    }
    if (this.list.length >= MAX_BRUISES) this.list.shift();
    this.list.push({ at: at.clone(), size: 0.018 + mark.size * 0.21, red: mark.red * 1.8, purple: mark.purple });
  }

  /** amount 1 hepsini siler. */
  soothe(amount: number): void {
    for (const b of this.list) {
      b.red *= 1 - amount;
      b.purple *= 1 - amount;
    }
  }

  update(dt: number): void {
    for (const b of this.list) {
      b.red *= Math.exp(-dt / 60);
      b.purple *= Math.exp(-dt / 600);
    }
    this.list = this.list.filter((b) => b.red + b.purple > 0.03);
    this.uniforms.uBruises.value.forEach((v, i) => {
      const b = this.list[i];
      if (b) v.set(b.at.x, b.at.y, b.at.z, b.size);
      else v.set(0, 0, 0, 0);
      this.uniforms.uBruiseInk.value[i].set(b?.red ?? 0, b?.purple ?? 0);
    });
  }
}
