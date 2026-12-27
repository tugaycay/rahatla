import * as THREE from 'three';
import type { Vec } from './reactions';

/** Elin gidebileceği yerler. "nokta" serbest yerdir, geri kalanı bedene değer. */
export type Spot = 'yan' | 'yanak' | 'agiz' | 'burun' | 'cene' | 'tepe' | 'karin' | 'kol' | 'kavusuk' | 'dua' | 'omuz' | 'bel' | 'koltukalti' | 'diz' | 'nokta';

export interface Reach {
  to: Spot;
  /** Yerden kayma; "nokta" için göğse göre yer. Boyun yüzdesi olarak; x dışa doğru, y yukarı, z öne. */
  by?: Vec;
  /** Parmakların yönü; x dışa doğru. */
  point?: Vec;
  /** Avucun baktığı yön; x dışa doğru. */
  palm?: Vec;
  /** Dirseğin çıktığı yön; x dışa doğru. */
  elbow?: Vec;
}

interface Place { bone: string; at: THREE.Vector3; point: Vec; palm: Vec; elbow: Vec }
interface Side {
  s: 1 | -1;
  upper: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone;
  /** Dinlenme hâlinde el kemiğinin yönü. */
  restHand: THREE.Quaternion;
  basis: THREE.Quaternion;
  weight: number;
  wrist: THREE.Vector3; turn: THREE.Quaternion; pole: THREE.Vector3;
  /** Yumuşatmanın ilk basamağı; hareket birden başlayıp birden durmaz. */
  aim: THREE.Vector3; aimTurn: THREE.Quaternion;
}
interface Limb { upper: THREE.Bone; fore: THREE.Bone; hand: THREE.Bone; weight: number }
interface Foot extends Limb { at: THREE.Vector3; turn: THREE.Quaternion }
export interface BodySizes {
  height: number; headY: number; headHalf: number; faceZ: number;
  /** Verilen yükseklikte gövdenin ön yüzü ve yarı genişliği. */
  front: (y: number) => number; wide: (y: number) => number;
}

function basisOf(point: THREE.Vector3, palm: THREE.Vector3): THREE.Quaternion {
  const f = point.clone().normalize();
  const p = palm.clone().addScaledVector(f, -palm.dot(f)).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, p, f.clone().cross(p)));
}

/** Eli istenen yere götürüp kolu ona göre büker; böylece el gerçekten yanağa, karna, omza değer. */
export class Hands {
  private readonly rests = new Map<string, THREE.Matrix4>();
  private readonly sides: Side[];
  private readonly feet: Foot[];
  /** Gövdenin yükseklik dilimlerine göre yarı genişliği ve ön yüzü. */
  private readonly trunk: { low: number; step: number; rows: { wide: number; front: number }[] };
  /** Parmakların avuca doğru kapandığı eksen. */
  readonly curl: Record<'Left' | 'Right', THREE.Vector3> = { Left: new THREE.Vector3(), Right: new THREE.Vector3() };
  private readonly places: Record<Exclude<Spot, 'nokta'>, (s: number) => Place>;

  constructor(private readonly root: THREE.Object3D, private readonly bone: (name: string) => THREE.Bone, private readonly size: BodySizes) {
    const rest = (name: string) => bone(name).getWorldPosition(new THREE.Vector3());
    for (const name of ['Head', 'Spine1', 'Spine2', 'Hips', 'LeftArm', 'RightArm', 'LeftLeg', 'RightLeg']) this.rests.set(name, bone(name).matrixWorld.clone().invert());
    this.sides = ([1, -1] as const).map((s) => {
      const n = s > 0 ? 'Left' : 'Right';
      const fingers = rest(`${n}HandMiddle1`).sub(rest(`${n}Hand`)).normalize();
      // Avuç, işaret parmağından serçeye giden çizgiye ve parmaklara dik bakar.
      const palm = rest(`${n}HandPinky1`).sub(rest(`${n}HandIndex1`)).cross(fingers).multiplyScalar(s).normalize();
      this.curl[n] = fingers.clone().cross(palm).normalize();
      return {
        s, upper: bone(`${n}Arm`), fore: bone(`${n}ForeArm`), hand: bone(`${n}Hand`),
        restHand: bone(`${n}Hand`).getWorldQuaternion(new THREE.Quaternion()), basis: basisOf(fingers, palm),
        weight: 0, wrist: new THREE.Vector3(), turn: new THREE.Quaternion(), pole: new THREE.Vector3(),
        aim: new THREE.Vector3(), aimTurn: new THREE.Quaternion(),
      };
    });
    this.feet = ['Left', 'Right'].map((n) => ({
      upper: bone(`${n}UpLeg`), fore: bone(`${n}Leg`), hand: bone(`${n}Foot`), weight: 0,
      at: rest(`${n}Foot`), turn: bone(`${n}Foot`).getWorldQuaternion(new THREE.Quaternion()),
    }));
    const { height: h, headY, headHalf: k, faceZ, front, wide } = size;
    const shoulder = rest('LeftArm'), hips = rest('Hips'), knee = rest('LeftLeg'), elbow = rest('LeftForeArm');
    const reach = shoulder.distanceTo(elbow) + elbow.distanceTo(rest('LeftHand'));
    const chest = shoulder.y - h * 0.075, belly = (hips.y + chest) / 2;
    const low = hips.y - h * 0.09, step = (shoulder.y - h * 0.02 - low) / 14;
    this.trunk = { low, step, rows: Array.from({ length: 15 }, (_, i) => ({ wide: wide(low + i * step), front: front(low + i * step) })) };
    const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
    const down: Vec = [0.7, -1, -0.3], out: Vec = [1, -0.45, -0.1];
    this.places = {
      yan: (s) => ({ bone: 'Spine1', at: v(s * (wide(hips.y) + h * 0.028), shoulder.y - reach * 0.955 - h * 0.05, h * 0.012), point: [-0.06, -1, 0.12], palm: [-1, 0, -0.15], elbow: [0.35, 0, -1] }),
      yanak: (s) => ({ bone: 'Head', at: v(s * k * 0.55, headY - k * 0.28, faceZ - k * 0.42), point: [0.1, 1, -0.45], palm: [-1, 0, -0.45], elbow: down }),
      agiz: (s) => ({ bone: 'Head', at: v(s * k * 0.12, headY - k * 0.4, faceZ + k * 0.14), point: [-0.7, 0.75, 0], palm: [0, 0, -1], elbow: down }),
      burun: (s) => ({ bone: 'Head', at: v(s * k * 0.10, headY - k * 0.10, faceZ + k * 0.80), point: [0.15, 1, 0.35], palm: [-1, 0, 0], elbow: out }),
      cene: (s) => ({ bone: 'Head', at: v(s * k * 0.1, headY - k * 0.86, faceZ - k * 0.02), point: [-0.5, 0.8, 0], palm: [0, 0.3, -1], elbow: down }),
      tepe: (s) => ({ bone: 'Head', at: v(s * k * 0.42, headY + k * 1.02, faceZ - k * 0.75), point: [-0.9, 0.35, -0.2], palm: [-0.35, -1, 0], elbow: [1, 0.1, 0.1] }),
      karin: (s) => ({ bone: 'Spine1', at: v(s * h * 0.022, belly + s * h * 0.018, front(belly)), point: [-1, 0.12, -0.05], palm: [0, 0, -1], elbow: out }),
      kol: (s) => ({ bone: s > 0 ? 'RightArm' : 'LeftArm', at: v(-s * (shoulder.x * 0.5 + elbow.x * 0.5), (shoulder.y + elbow.y) / 2, (shoulder.z + elbow.z) / 2 + h * 0.040), point: [0.15, 1, -0.1], palm: [0, 0, -1], elbow: down }),
      kavusuk: (s) => ({ bone: 'Spine2', at: v(-s * h * 0.075, chest - h * 0.055 + s * h * 0.012, front(chest) + h * (s > 0 ? 0.045 : 0.012)), point: [-1, 0.12, -0.15], palm: [0, 0, -1], elbow: [1, -0.8, 0.1] }),
      dua: (s) => ({ bone: 'Spine2', at: v(s * h * 0.004, chest - h * 0.01, front(chest) + h * 0.075), point: [-0.05, 1, 0.25], palm: [-1, 0, 0], elbow: [1, -0.7, 0] }),
      omuz: (s) => ({ bone: 'Spine2', at: v(-s * h * 0.085, shoulder.y - h * (s > 0 ? 0.045 : 0.012), front(shoulder.y - h * 0.03) + h * (s > 0 ? 0.034 : 0.012)), point: [-1, 0.45, -0.3], palm: [0, 0, -1], elbow: [0.3, -1, 0.5] }),
      bel: (s) => ({ bone: 'Spine1', at: v(s * (wide(hips.y + h * 0.045) + h * 0.004), hips.y + h * 0.045, h * 0.02), point: [-0.3, -0.35, 1], palm: [-1, 0, -0.1], elbow: [1, 0, -0.55] }),
      koltukalti: (s) => ({ bone: 'Spine2', at: v(s * h * 0.075, chest + h * 0.012, front(chest) + h * 0.008), point: [-0.6, 0.5, -0.5], palm: [-0.3, 0, -1], elbow: [1, 0, 0] }),
      diz: (s) => ({ bone: s > 0 ? 'LeftLeg' : 'RightLeg', at: v(s * knee.x, knee.y - h * 0.02, knee.z + h * 0.04), point: [-0.8, -0.5, 0], palm: [0, 0, -1], elbow: out }),
    };
  }

  /** Kemik açıları yerleştirildikten sonra çağrılır. */
  solve(reaches: readonly (Reach | null)[], fat: number, stiffness: number, dt: number): void {
    this.root.updateMatrixWorld(true);
    const scale = this.root.getWorldScale(new THREE.Vector3()).y;
    const home = this.root.matrixWorld.clone(), away = home.clone().invert();
    const homeTurn = this.root.getWorldQuaternion(new THREE.Quaternion());
    const rate = Math.sqrt(stiffness) * 1.15;
    const h = this.size.height;
    this.sides.forEach((side, i) => {
      const reach = reaches[i];
      const { s } = side;
      const fresh = side.weight < 0.02;
      side.weight = THREE.MathUtils.damp(side.weight, reach ? 1 : 0, rate, dt);
      if (reach) {
        const place = reach.to === 'nokta'
          ? { bone: 'Spine2', at: new THREE.Vector3(0, this.places.dua(s).at.y, 0), point: [0, 1, 0] as Vec, palm: [0, 0, 1] as Vec, elbow: [1, -0.5, -0.2] as Vec }
          : this.places[reach.to](s);
        const out = (v: Vec) => new THREE.Vector3(v[0] * s, v[1], v[2]);
        const at = place.at.clone();
        if (reach.by) at.addScaledVector(out(reach.by), h / 100);
        const thick = Math.max(0, fat) * h;
        if (/karin|kavusuk|dua|koltukalti/.test(reach.to)) at.z += thick * (reach.to === 'karin' ? 0.06 : 0.03);
        if (/yan$|bel/.test(reach.to)) at.x += s * thick * 0.045;
        const point = out(reach.point ?? place.point).normalize(), palm = out(reach.palm ?? place.palm).normalize();
        // Değen yer avucun ortası; bilek ondan geride kalır.
        at.addScaledVector(point, -h * 0.047).addScaledVector(palm, -h * 0.014);
        const move = this.bone(place.bone).matrixWorld.clone().multiply(this.rests.get(place.bone)!);
        const turned = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().extractRotation(move));
        const wrist = at.applyMatrix4(move).applyMatrix4(away);
        const turn = homeTurn.clone().invert().multiply(turned).multiply(basisOf(point, palm)).multiply(side.basis.clone().invert()).multiply(side.restHand);
        const pole = out(reach.elbow ?? place.elbow).normalize();
        const k = fresh ? 1 : 1 - Math.exp(-rate * 2.4 * dt);
        side.aim.lerp(wrist, k);
        side.aimTurn.slerp(turn, k);
        side.wrist.lerp(side.aim, k);
        side.turn.slerp(side.aimTurn, k);
        side.pole.lerp(pole, k);
      }
      if (side.weight < 0.005) return;
      // El ve ön kol gövdenin içinden değil, önünden dolaşır.
      const goal = side.wrist.clone().applyMatrix4(home);
      goal.add(this.outside(goal, h * 0.010, fat));
      const turn = homeTurn.clone().multiply(side.turn), pole = side.pole.clone().applyQuaternion(homeTurn);
      const limbs = [side.upper, side.fore, side.hand], start = limbs.map((b) => b.quaternion.clone());
      for (let tries = 0; ; tries++) {
        this.bend(side, goal, turn, pole, scale);
        if (tries === 2) break;
        const elbow = side.fore.getWorldPosition(new THREE.Vector3()), wrist = side.hand.getWorldPosition(new THREE.Vector3());
        const push = [0.45, 0.8].map((t) => this.outside(elbow.clone().lerp(wrist, t), h * 0.019, fat)).sort((a, b) => b.lengthSq() - a.lengthSq())[0];
        if (push.length() < 0.004) break;
        goal.addScaledVector(push, 1.15);
        limbs.forEach((b, n) => b.quaternion.copy(start[n]));
        side.upper.updateMatrixWorld(true);
      }
    });
  }

  /** Nokta gövdenin içindeyse onu yüzeye çıkaran kayma. */
  private outside(point: THREE.Vector3, margin: number, fat: number): THREE.Vector3 {
    const move = this.bone('Spine1').matrixWorld.clone().multiply(this.rests.get('Spine1')!);
    const p = point.clone().applyMatrix4(move.clone().invert());
    const { low, step, rows } = this.trunk;
    const row = (p.y - low) / step;
    if (row < 0 || row > rows.length - 1 || p.z < -0.03) return new THREE.Vector3();
    const a = rows[Math.floor(row)], b = rows[Math.min(rows.length - 1, Math.floor(row) + 1)], t = row % 1;
    const thick = Math.max(0, fat) * this.size.height * 0.045;
    const wide = a.wide + (b.wide - a.wide) * t + margin + thick, front = a.front + (b.front - a.front) * t + margin + thick;
    const e = Math.hypot(p.x / wide, p.z / front);
    if (e >= 1) return new THREE.Vector3();
    // Öne doğru çıkmak yana çıkmaktan daha doğal durur.
    const z = front * Math.sqrt(Math.max(0, 1 - (p.x / wide) ** 2));
    return p.setZ(Math.max(p.z, z)).applyMatrix4(move).sub(point);
  }

  /** Ayağı durduğu yerde tutar; gövde kayınca bacak ona göre bükülür. */
  stand(planted: readonly boolean[], dt: number): void {
    const { root } = this;
    root.updateMatrixWorld(true);
    // Bacak yetişmiyorsa gövde alçalır; ayak havada kalmaz.
    let drop = 0;
    this.feet.forEach((foot, i) => {
      foot.weight = THREE.MathUtils.damp(foot.weight, planted[i] ? 1 : 0, 16, dt);
      if (foot.weight < 0.005) return;
      const [hip, knee, ankle] = [foot.upper, foot.fore, foot.hand].map((b) => b.getWorldPosition(new THREE.Vector3()));
      const goal = foot.at.clone().multiply(root.scale).applyQuaternion(root.quaternion);
      const leg = (hip.distanceTo(knee) + knee.distanceTo(ankle)) * 0.99;
      const reach = Math.sqrt(Math.max(0, leg * leg - (hip.x - goal.x) ** 2 - (hip.z - goal.z) ** 2));
      drop = Math.max(drop, (hip.y - goal.y - reach) * foot.weight);
    });
    root.position.y -= drop;
    root.updateMatrixWorld(true);
    this.feet.forEach((foot) => {
      if (foot.weight < 0.005) return;
      const goal = foot.at.clone().multiply(root.scale).applyQuaternion(root.quaternion);
      this.bend(foot, goal, root.quaternion.clone().multiply(foot.turn), new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion), root.scale.y);
    });
  }

  /** Ayaklardan en az biri yere basılıysa ne kadar basılı (0-1). */
  get grounded(): number {
    return Math.max(...this.feet.map((f) => f.weight));
  }

  private bend(side: Limb, goal: THREE.Vector3, turn: THREE.Quaternion, pole: THREE.Vector3, scale: number): void {
    const { upper, fore, hand, weight } = side;
    const before = [upper, fore, hand].map((b) => b.quaternion.clone());
    const at = (b: THREE.Object3D) => b.getWorldPosition(new THREE.Vector3());
    const start = at(upper), mid = at(fore), end = at(hand);
    const a = start.distanceTo(mid), b = mid.distanceTo(end);
    const way = goal.clone().sub(start);
    const d = THREE.MathUtils.clamp(way.length(), Math.abs(a - b) + 0.03 * scale, (a + b) * 0.995);
    way.normalize();
    const along = (a * a + d * d - b * b) / (2 * d);
    const side_ = pole.clone().addScaledVector(way, -pole.dot(way)).normalize();
    const elbow = start.clone().addScaledVector(way, along).addScaledVector(side_, Math.sqrt(Math.max(0, a * a - along * along)));
    const wrist = start.clone().addScaledVector(way, d);
    this.rotate(upper, new THREE.Quaternion().setFromUnitVectors(mid.sub(start).normalize(), elbow.clone().sub(start).normalize()));
    const bent = at(hand).sub(at(fore)).normalize(), axis = wrist.sub(elbow).normalize();
    this.rotate(fore, new THREE.Quaternion().setFromUnitVectors(bent, axis));
    // Bileğin dönüşünün bir kısmı ön kola yayılır, yoksa bilek burulur.
    const rest = turn.clone().multiply(hand.getWorldQuaternion(new THREE.Quaternion()).invert());
    if (rest.w < 0) rest.set(-rest.x, -rest.y, -rest.z, -rest.w);
    const twist = 2 * Math.atan2(rest.x * axis.x + rest.y * axis.y + rest.z * axis.z, rest.w);
    this.rotate(fore, new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.clamp(twist, -2.6, 2.6) * 0.55));
    this.rotate(hand, turn.clone().multiply(hand.getWorldQuaternion(new THREE.Quaternion()).invert()));
    [upper, fore, hand].forEach((bone, i) => {
      if (weight < 0.995) bone.quaternion.copy(before[i].slerp(bone.quaternion, weight));
      bone.updateMatrixWorld(true);
    });
  }

  /** Kemiği dünya ekseninde döndürür. */
  private rotate(bone: THREE.Bone, by: THREE.Quaternion): void {
    const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
    bone.quaternion.premultiply(parent.clone().invert().multiply(by).multiply(parent));
    bone.updateMatrixWorld(true);
  }
}
