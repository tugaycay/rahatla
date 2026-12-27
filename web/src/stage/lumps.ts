import * as THREE from 'three';

interface Lump {
  at: THREE.Vector3;
  size: number;
  goal: number;
  speed: number;
}

export const MAX_LUMPS = 5;

/**
 * Köşe gölgelendiricisinde derinin kabarması. Tepesi yuvarlak, kenarı deriye karışan bir tümsek verir;
 * slope yüzeyin eğimidir, ışığın tümseğe doğru vurması için normali çevirmekte kullanılır.
 */
export const LUMPS_GLSL = `
  uniform vec4 uLumps[${MAX_LUMPS}];
  float lumpAt(vec3 p, out vec3 slope) {
    float sum = 0.0; slope = vec3(0.0);
    for (int i = 0; i < ${MAX_LUMPS}; i++) {
      vec3 away = p - uLumps[i].xyz;
      const float R = 0.030;
      float h = uLumps[i].w * exp(-dot(away, away) / (R * R));
      sum += h;
      slope += h * -2.0 * away / (R * R);
    }
    return sum;
  }`;

/** Kafaya sert vurunca çıkan, iyileştirilene kadar kalan şişlikler. Ayrı parça değildir, derinin kendisi kabarır. */
export class Lumps {
  private readonly list: Lump[] = [];
  readonly uniform = { value: Array.from({ length: MAX_LUMPS }, () => new THREE.Vector4(0, -9, 0, 0)) };

  /** unit: kafanın yarı boyu (metre). */
  constructor(private readonly unit: number) {}

  /** at: hareketsiz duruştaki deri üzerindeki yer. Aynı yere yeniden vurulursa şişlik büyür. */
  add(at: THREE.Vector3, power: number): void {
    const near = this.list.find((l) => l.goal > 0 && l.at.distanceTo(at) < this.unit * 0.3);
    if (near) {
      near.goal = Math.min(1.6, near.goal + power * 0.35);
      return;
    }
    if (this.list.length >= MAX_LUMPS) this.list.shift();
    this.list.push({ at: at.clone(), size: 0, goal: Math.min(1.1, power), speed: 0 });
  }

  /** amount 1 hepsini indirir. */
  soothe(amount: number): void {
    for (const l of this.list) l.goal = l.goal * (1 - amount) < 0.3 ? 0 : l.goal * (1 - amount);
  }

  get count(): number {
    return this.list.filter((l) => l.goal > 0).length;
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const l = this.list[i];
      l.speed += ((l.goal - l.size) * 60 - l.speed * 9) * dt;
      l.size += l.speed * dt;
      if (l.goal === 0 && l.size < 0.03) this.list.splice(i, 1);
    }
    this.uniform.value.forEach((v, i) => {
      const l = this.list[i];
      if (l) v.set(l.at.x, l.at.y, l.at.z, Math.max(0, l.size));
      else v.set(0, -9, 0, 0);
    });
  }
}
