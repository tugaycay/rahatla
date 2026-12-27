import type { InteractionId, Zone } from '../core/interactions';
import type { MoodName } from '../core/mood';
import type { Reach, Spot } from './hands';

export type PoseBone =
  | 'Hips' | 'Spine' | 'Spine1' | 'Spine2' | 'Neck' | 'Head'
  | 'LeftShoulder' | 'RightShoulder' | 'LeftArm' | 'RightArm' | 'LeftForeArm' | 'RightForeArm' | 'LeftHand' | 'RightHand'
  | 'LeftUpLeg' | 'RightUpLeg' | 'LeftLeg' | 'RightLeg' | 'LeftFoot' | 'RightFoot';
export type Vec = readonly [number, number, number];

/** Kemik açıları derece cinsinden, karakterin duruş eksenlerinde: x öne eğilme, y dönme, z yana yatma. */
export type PoseTarget = Partial<Record<PoseBone | 'root', Vec>> & { fist?: number; leftReach?: Reach; rightReach?: Reach;
  /** Bacağı ayrıca oynatılmayan ayak yere basılı kalır, gövde onun üstünde sallanır. */
  plant?: boolean };
export type Expression = Partial<Record<
  'blinkL' | 'blinkR' | 'jawOpen' | 'smile' | 'frown' | 'pucker' | 'browDown' | 'browUp' | 'browSad', number>>;

export interface Key {
  at: number;
  pose: PoseTarget;
  face?: Expression;
  stiffness?: number;
}

export interface Reaction {
  keys: readonly Key[];
  duration: number;
  /** Darbenin değdiği an; ses, yazı ve izler burada başlar. */
  hitAt: number;
  blush?: number;
  tears?: number;
  shake?: number;
  /** Darbede ezilip geri uzama miktarı. */
  squash?: number;
}

const HIT = 0.11;

const OUCH: Expression = { blinkL: 1, blinkR: 1, jawOpen: 0.75, browDown: 0.7, frown: 0.6 };
const SQUINT: Expression = { blinkL: 1, blinkR: 0.7, jawOpen: 0.3, browSad: 1, frown: 0.9 };
const DAZED: Expression = { blinkL: 0.55, blinkR: 0.1, jawOpen: 0.4, browSad: 1, browUp: 0.4 };
const LAUGH: Expression = { smile: 1.1, jawOpen: 0.85, blinkL: 0.85, blinkR: 0.85, browUp: 0.7 };
const GIGGLE: Expression = { smile: 1, jawOpen: 0.35, blinkL: 0.65, blinkR: 0.65, browUp: 0.5 };
const SCARED: Expression = { jawOpen: 0.85, browUp: 1.2, browSad: 0.6 };
const SHY: Expression = { smile: 0.9, browSad: 0.5, blinkL: 0.35, blinkR: 0.35 };
const HAPPY: Expression = { smile: 1, blinkL: 0.9, blinkR: 0.9 };
const ANGRY: Expression = { browDown: 1.2, frown: 1, blinkL: 0.15, blinkR: 0.15 };
const SULK: Expression = { browSad: 1, frown: 1, pucker: 0.3 };

/** s=1 iken karakterin sol tarafı (ekranın sağı). */
const arm = (s: number) => (s > 0 ? 'LeftArm' : 'RightArm') as 'LeftArm' | 'RightArm';
const fore = (s: number) => (s > 0 ? 'LeftForeArm' : 'RightForeArm') as 'LeftForeArm' | 'RightForeArm';
const thigh = (s: number) => (s > 0 ? 'LeftUpLeg' : 'RightUpLeg') as 'LeftUpLeg' | 'RightUpLeg';
const shin = (s: number) => (s > 0 ? 'LeftLeg' : 'RightLeg') as 'LeftLeg' | 'RightLeg';

/** Bir eli ya da iki eli bir yere götürür. */
const reach = (s: number, to: Spot, more: Partial<Reach> = {}): PoseTarget => ({ [s > 0 ? 'leftReach' : 'rightReach']: { to, ...more } });
const both = (to: Spot, more: Partial<Reach> = {}): PoseTarget => ({ ...reach(1, to, more), ...reach(-1, to, more) });

/** Eli yanağına götürme. */
const holdFace = (s: number): PoseTarget => ({ ...reach(s, 'yanak'), Head: [8, s * -10, s * 12] });

/** Gıdıklanma: sağa sola kıvranma. */
function wriggle(end: number, face: Expression, amount: number, extra: PoseTarget = {}): Key[] {
  const keys: Key[] = [];
  for (let t = 0, side = 1; t < end; t += 0.15, side = -side) {
    keys.push({
      at: t, stiffness: 280, face,
      pose: {
        root: [side * 0.035 * amount, 0, 0], Spine: [10, side * 7 * amount, side * 10 * amount], Spine2: [6, 0, side * -9 * amount],
        Head: [-10, side * 10, side * 13 * amount],
        ...both('karin', { by: [2, side * 1.5, 0] }),
        LeftUpLeg: [side > 0 ? -18 : 0, 0, 0], LeftLeg: [side > 0 ? 30 : 0, 0, 0],
        RightUpLeg: [side < 0 ? -18 : 0, 0, 0], RightLeg: [side < 0 ? 30 : 0, 0, 0], fist: 0.4, ...extra,
      },
    });
  }
  return keys;
}

/** Yüze ve kafaya gelen darbe: güç arttıkça kafa daha çok savrulur. */
function headHit(s: number, power: number, variant: number, front: boolean, above = false): Reaction {
  const swing: PoseTarget = above
    ? { Head: [34, 0, s * 4], Neck: [16, 0, 0], Spine: [12, 0, 0], LeftShoulder: [0, 0, 16], RightShoulder: [0, 0, -16], LeftUpLeg: [-24, 0, 0], RightUpLeg: [-24, 0, 0], LeftLeg: [42, 0, 0], RightLeg: [42, 0, 0], LeftFoot: [-18, 0, 0], RightFoot: [-18, 0, 0], root: [0, -0.06, 0], ...both('nokta', { by: [20, -12, 10], point: [0.7, -0.5, 0.3], palm: [0, -1, 0] }) }
    : front
    ? { Head: [-26 * power, s * -3, s * 3], Neck: [-12 * power, 0, 0], Spine: [-12 * power, 0, 0], Spine2: [-9, 0, 0], root: [0, 0, -0.17 * power], ...both('nokta', { by: [19, -2, 17], point: [0.4, 0.6, 0.7], palm: [0, -0.5, 1] }) }
    : { Head: [5, s * -52 * power, s * 17 * power], Neck: [0, s * -14, s * 5], Spine2: [0, s * -20 * power, s * 7], Spine: [0, s * -8, s * 5], root: [s * -0.07 * power, 0, 0], ...reach(-s, 'nokta', { by: [23, -9, 9], point: [0.8, 0.2, 0.4], palm: [0, -1, 0.2] }) };
  const after: Key[] = variant === 0
    ? [{ at: 0.42, stiffness: 120, pose: holdFace(s), face: SQUINT }, { at: 1.0, stiffness: 110, pose: { ...holdFace(s), Head: [6, s * 14, s * 4] }, face: ANGRY }]
    : variant === 1
      ? [{ at: 0.4, stiffness: 55, pose: { Head: [10, 14, 20], Spine: [6, 0, 9], root: [0.06, 0, 0], [thigh(s)]: [-10, 0, 0], [shin(s)]: [18, 0, 0] }, face: DAZED },
         { at: 0.8, stiffness: 55, pose: { Head: [10, -14, -20], Spine: [6, 0, -9], root: [-0.06, 0, 0] }, face: DAZED },
         { at: 1.15, stiffness: 70, pose: { Head: [4, 0, 8] }, face: SQUINT }]
      : [{ at: 0.4, stiffness: 190, pose: { Head: [-4, s * 24, 0] }, face: SCARED },
         { at: 0.75, stiffness: 240, pose: { Head: [4, 26, 0], fist: 0.8, ...both('bel') }, face: ANGRY },
         { at: 0.93, stiffness: 240, pose: { Head: [4, -26, 0], fist: 0.8, ...both('bel') }, face: ANGRY },
         { at: 1.11, stiffness: 240, pose: { Head: [4, 14, 0], fist: 0.8, ...both('bel') }, face: ANGRY }];
  return {
    hitAt: HIT, duration: 1.55, shake: 0.45 * power, squash: 0.05 * power,
    keys: [{ at: 0, stiffness: 320, pose: { Head: [-3, s * 8, 0] }, face: SCARED }, { at: HIT, stiffness: 480, pose: swing, face: OUCH }, ...after],
  };
}

function bodyHit(side: number, power: number, variant: number, straight: boolean): Reaction {
  const s = straight ? 0 : side;
  const hold: PoseTarget = { Spine: [20, 0, 0], Spine1: [10, 0, 0], Head: [6, 0, 0], ...both('karin'), LeftUpLeg: [-14, 0, 0], RightUpLeg: [-14, 0, 0], LeftLeg: [24, 0, 0], RightLeg: [24, 0, 0] };
  return {
    hitAt: HIT, duration: 1.45, shake: 0.4 * power, squash: 0.07 * power,
    keys: [
      { at: 0, pose: {}, face: SCARED },
      { at: HIT, stiffness: 380, pose: { Spine: [30 * power, s * -12, s * 6], Spine1: [14, 0, 0], Head: [-26, 0, 0], root: [s * -0.05, 0, -0.16 * power], ...both('nokta', { by: [13, -6, 24], point: [0, -0.3, 1], palm: [0, -1, 0] }), LeftUpLeg: [-22, 0, 0], RightUpLeg: [-22, 0, 0], LeftLeg: [26, 0, 0], RightLeg: [26, 0, 0] }, face: { ...SCARED, pucker: 0.8 } },
      { at: 0.4, stiffness: 120, pose: hold, face: OUCH },
      variant === 0 ? { at: 0.95, stiffness: 100, pose: { ...hold, Head: [-10, 0, 8] }, face: SQUINT }
        : { at: 0.95, stiffness: 150, pose: { Spine: [-6, 0, 0], Head: [-4, 0, 0], fist: 0.6, ...both('bel') }, face: ANGRY },
    ],
  };
}

function armHit(s: number): Reaction {
  const rub: PoseTarget = { Spine: [6, s * 12, s * 7], Head: [12, s * 26, 0], ...reach(-s, 'kol') };
  return {
    hitAt: HIT, duration: 1.4, shake: 0.25,
    keys: [
      { at: 0, pose: {}, face: SCARED },
      { at: HIT, stiffness: 360, pose: { [arm(s)]: [34, 0, s * 44], [fore(s)]: [-34, 0, 0], Spine2: [0, s * -22, s * -9], Head: [0, s * 24, s * -10], root: [s * -0.05, 0, 0] }, face: OUCH },
      { at: 0.42, stiffness: 130, pose: rub, face: SQUINT },
      { at: 0.9, stiffness: 150, pose: { ...rub, Head: [4, 0, 0] }, face: ANGRY },
    ],
  };
}

/** Bacağa gelen darbe: tek ayak üstünde zıplama. */
function legHit(s: number): Reaction {
  const hop = (y: number): PoseTarget => ({
    root: [s * -0.05, y, 0], [thigh(s)]: [-72, 0, s * 6], [shin(s)]: [104, 0, 0], Spine: [16, 0, s * 4], Head: [6, 0, 0],
    ...reach(s, 'diz'), ...reach(-s, 'nokta', { by: [24, 0, 4], point: [0.9, 0.3, 0], palm: [0, -1, 0] }),
  });
  return {
    hitAt: HIT, duration: 1.6, shake: 0.3,
    keys: [
      { at: 0, pose: {}, face: SCARED }, { at: HIT, stiffness: 340, pose: hop(0.1), face: OUCH },
      { at: 0.4, stiffness: 300, pose: hop(0), face: SQUINT }, { at: 0.62, stiffness: 300, pose: hop(0.09), face: OUCH },
      { at: 0.86, stiffness: 300, pose: hop(0), face: SQUINT }, { at: 1.08, stiffness: 300, pose: hop(0.07), face: OUCH },
      { at: 1.3, stiffness: 160, pose: {}, face: ANGRY },
    ],
  };
}

/** side 1: darbe ekranın sağından gelir. variant: aynı darbenin farklı devamları (0-2). */
export function reactionFor(id: InteractionId, zone: Zone, side: 1 | -1, variant: number, straight = false): Reaction {
  const s = side;
  const power = { tokat: 1, terlik: 0.95, yumruk: 1.15, sopa: 1.3, tekme: 1.2, kirbac: 0.8 }[id as string] ?? 1;
  switch (id) {
    case 'tokat': case 'yumruk': case 'terlik': case 'sopa': case 'kirbac': case 'tekme': {
      if (zone === 'kol') return armHit(s);
      if (zone === 'yuz' || zone === 'kafa') {
        const base = headHit(s, power, variant, straight || id === 'tekme', straight && id === 'sopa');
        return id === 'terlik' ? { ...base, tears: 0.5 } : id === 'sopa' ? { ...base, tears: 0.6 } : base;
      }
      if (id === 'kirbac') {
        return {
          hitAt: 0.16, duration: 1.5, tears: 0.7, shake: 0.4,
          keys: [
            { at: 0, pose: { Head: [0, s * 30, 0] }, face: SCARED },
            { at: 0.16, stiffness: 300, pose: { root: [s * -0.05, 0.12, 0], Hips: [0, s * -24, 0], Spine: [-14, 0, s * 12], Head: [-16, 0, 0], ...both('nokta', { by: [22, 14, 4], point: [0.5, 1, 0] }), LeftUpLeg: [-50, 0, 0], LeftLeg: [80, 0, 0] }, face: SCARED },
            { at: 0.46, stiffness: 240, pose: { root: [s * 0.08, 0.08, 0], Hips: [0, s * 24, 0], Spine: [0, 0, s * -12], ...both('nokta', { by: [24, 4, 6], point: [0.8, 0.6, 0] }), RightUpLeg: [-50, 0, 0], RightLeg: [80, 0, 0] }, face: OUCH },
            { at: 0.78, stiffness: 200, pose: { root: [s * -0.05, 0.06, 0], LeftUpLeg: [-40, 0, 0], LeftLeg: [66, 0, 0] }, face: SULK },
          ],
        };
      }
      if (id === 'tekme' && variant === 0) {
        return {
          hitAt: HIT, duration: 1.4, shake: 0.8, squash: 0.08,
          keys: [
            { at: 0, pose: { Spine: [6, 0, 0] }, face: SCARED },
            { at: HIT, stiffness: 240, pose: { root: [s * -0.08, 0.17, 0], Spine: [18, s * -20, 0], Head: [-20, 0, 0], ...both('nokta', { by: [25, 6, 10], point: [0.8, 0.5, 0.3] }), LeftUpLeg: [-55, 0, 6], RightUpLeg: [-35, 0, -6], LeftLeg: [75, 0, 0], RightLeg: [60, 0, 0] }, face: SCARED },
            { at: 0.42, stiffness: 200, pose: { Spine: [16, 0, 0], LeftUpLeg: [-28, 0, 0], RightUpLeg: [-28, 0, 0], LeftLeg: [48, 0, 0], RightLeg: [48, 0, 0] }, face: OUCH },
            { at: 0.75, stiffness: 130, pose: { Spine: [8, 0, 0], ...both('bel') }, face: ANGRY },
          ],
        };
      }
      return zone === 'bacak' ? legHit(s) : bodyHit(s, power, variant % 2, straight);
    }
    case 'gidiklama':
      return zone === 'bacak'
        ? { hitAt: 0.05, duration: 1.1, blush: 0.25, keys: wriggle(0.95, LAUGH, 0.7, { [thigh(s)]: [-46, 0, 0], [shin(s)]: [72, 0, 0] }) }
        : { hitAt: 0.05, duration: 1.1, blush: 0.25, keys: wriggle(0.95, LAUGH, 1) };
    case 'boyun':
      return {
        hitAt: 0.05, duration: 1.1, blush: 0.25,
        keys: wriggle(0.95, GIGGLE, 0.45, { LeftShoulder: [0, 0, 20], RightShoulder: [0, 0, -20], Neck: [12, 0, 0] })
          .map((k) => ({ ...k, pose: { ...k.pose, Head: [10, k.pose.Head![1], s * 24] as Vec } })),
      };
    case 'opme':
      return {
        hitAt: 0.3, duration: 1.7, blush: 1.2,
        keys: [
          { at: 0, stiffness: 90, pose: { Head: [0, s * 8, s * 8] }, face: { browUp: 1 } },
          { at: 0.3, stiffness: 110, pose: { Head: [0, s * -10, s * 14], Spine2: [0, 0, s * 5] }, face: { browUp: 1, jawOpen: 0.2 } },
          variant === 1
            ? { at: 0.65, stiffness: 120, pose: { root: [0, 0.03, 0], Head: [-8, 0, s * 10], ...both('yanak'), [shin(s)]: [70, 0, 0] }, face: HAPPY }
            : { at: 0.65, stiffness: 80, pose: { Head: [16, s * -20, s * 10], Spine: [4, 0, 0], LeftShoulder: [0, 0, 12], RightShoulder: [0, 0, -12], ...reach(s, 'agiz'), LeftUpLeg: [0, 0, -4], RightUpLeg: [0, 0, 4] }, face: SHY },
        ],
      };
    case 'yirt': {
      // Çekilir, üstüne bakıp donakalır, sonra küplere biner.
      const stomp = (up: 1 | -1, at: number): Key => ({
        at, stiffness: 260, face: { ...ANGRY, jawOpen: 0.75 },
        pose: { ...both('nokta', { by: [19, up > 0 ? 6 : -1, 14], point: [0, 1, 0.2], palm: [-1, 0, 0] }), fist: 1, Spine: [10, 0, 0], Head: [-4, up * 9, 0], [thigh(up)]: [-42, 0, 0], [shin(up)]: [58, 0, 0], root: [0, 0, 0.05] },
      });
      return {
        hitAt: 0.16, duration: 2.6, shake: 0.35,
        keys: [
          { at: 0, stiffness: 200, pose: { Head: [12, s * 10, 0] }, face: SCARED },
          { at: 0.16, stiffness: 320, pose: { root: [s * 0.09, 0, 0.07], Spine: [10, s * 16, s * -9], Head: [-8, 0, s * 10], ...both('nokta', { by: [22, 2, 10], point: [0.7, 0.6, 0.3] }) }, face: SCARED },
          { at: 0.5, stiffness: 120, pose: { Spine: [10, 0, 0], Head: [34, s * 8, 0], ...both('nokta', { by: [16, -8, 14], point: [0.3, 0.2, 1], palm: [0, 1, 0] }) }, face: { jawOpen: 1, browUp: 1.2 } },
          stomp(1, 1.05), stomp(-1, 1.32), stomp(1, 1.59), stomp(-1, 1.86), { ...stomp(1, 2.13), pose: { ...both('bel'), Spine: [8, 0, 0], Head: [4, 0, 0], fist: 0.8 } },
        ],
      };
    }
    case 'sarilma': {
      const hug = (tilt: number): PoseTarget => ({ root: [0, 0, 0.1], Spine: [7, 0, tilt / 3], Head: [6, 0, tilt], ...both('omuz') });
      return {
        hitAt: 0.3, duration: 2.3, blush: 0.6,
        keys: [
          { at: 0, stiffness: 70, pose: both('nokta', { by: [22, -1, 17], point: [0.5, 0.4, 0.8], palm: [-0.6, 0, 0.6] }), face: { browUp: 0.8, smile: 0.4 } },
          { at: 0.3, stiffness: 80, pose: hug(12), face: HAPPY }, { at: 1, stiffness: 50, pose: hug(-12), face: HAPPY }, { at: 1.6, stiffness: 50, pose: hug(10), face: HAPPY },
        ],
      };
    }
  }
}

/** Karakter boş dururken duygusuna göre kendi kendine yaptıkları. */
export const IDLE_ACTS: Record<MoodName, readonly Reaction[]> = {
  alayci: [
    act(2.6, [{ at: 0, pose: { Head: [0, 32, 0], Spine2: [0, 8, 0] } }, { at: 1.1, pose: { Head: [-4, -32, 0], Spine2: [0, -8, 0] }, face: { browUp: 0.7 } }]),
    act(2.8, [{ at: 0, pose: { LeftShoulder: [0, 0, 16], RightShoulder: [0, 0, -16], ...both('nokta', { by: [21, -9, 12], point: [0.8, 0.2, 0.6], palm: [0, 1, 0.2] }), Head: [0, 0, 12] }, face: { browUp: 1, frown: 0.6 } }, { at: 1.3, pose: { Head: [0, 0, -6] }, face: { smile: 0.5 } }]),
    act(2.6, [{ at: 0, pose: { ...reach(-1, 'cene'), fist: 0.6, Head: [8, -8, -10] }, face: { browDown: 0.4, pucker: 0.6 } }, { at: 1.2, pose: { ...reach(-1, 'cene'), fist: 0.8, Head: [4, 10, -8] }, face: { browUp: 0.8 } }]),
  ],
  kizgin: [
    act(3, [{ at: 0, pose: { ...both('kavusuk'), Head: [6, 0, 0], fist: 0.7 }, face: ANGRY }, { at: 1.4, pose: { ...both('kavusuk'), Head: [4, 30, 0], fist: 0.7 }, face: ANGRY }]),
    act(2.2, [{ at: 0, pose: { ...reach(-1, 'nokta', { by: [17, 12, 17], point: [-0.1, 1, 0.1], palm: [-0.8, 0, -0.3] }), fist: 0.8, Spine: [8, 0, 0] }, face: { ...ANGRY, jawOpen: 0.4 } }, { at: 0.35, pose: { ...reach(-1, 'nokta', { by: [17, 5, 21], point: [-0.1, 0.8, 0.6], palm: [-0.8, 0, -0.3] }), fist: 0.8, Spine: [8, 0, 0] }, face: ANGRY }, { at: 0.7, pose: { ...reach(-1, 'nokta', { by: [17, 12, 17], point: [-0.1, 1, 0.1], palm: [-0.8, 0, -0.3] }), fist: 0.8, Spine: [8, 0, 0] }, face: { ...ANGRY, jawOpen: 0.4 } }, { at: 1.05, pose: { ...reach(-1, 'nokta', { by: [17, 5, 21], point: [-0.1, 0.8, 0.6], palm: [-0.8, 0, -0.3] }), fist: 0.8 }, face: ANGRY }]),
  ],
  pisman: [
    act(3, [{ at: 0, pose: { Head: [26, 0, 0], Spine: [9, 0, 0], LeftShoulder: [0, 0, -7], RightShoulder: [0, 0, 7] }, face: SULK }, { at: 1.5, pose: { Head: [22, 16, 6], Spine: [9, 0, 0] }, face: SULK }]),
    act(2.8, [{ at: 0, pose: { ...both('dua'), Head: [10, 0, 10], Spine: [7, 0, 0] }, face: { browSad: 1.2, jawOpen: 0.2 } }]),
  ],
  neseli: [
    act(2.4, [0, 0.3, 0.6, 0.9, 1.2, 1.5].map((at, i) => ({ at, stiffness: 200, pose: { plant: true, root: [i % 2 ? 0.05 : -0.05, i % 2 ? 0 : 0.03, 0] as Vec, Hips: [0, 0, i % 2 ? 6 : -6] as Vec, Spine1: [0, 0, i % 2 ? -8 : 8] as Vec, Head: [0, 0, i % 2 ? 8 : -8] as Vec, ...both('nokta', { by: [14, i % 2 ? 1 : -5, 14], point: [-0.2, 0.8, 0.5], palm: [-1, 0, 0] }), fist: 0.6 }, face: { smile: 1 } }))),
    act(2.2, [0, 0.3, 0.6, 0.9, 1.2].map((at, i) => ({ at, stiffness: 160, pose: { ...reach(-1, 'nokta', { by: [i % 2 ? 24 : 17, 23, 7], point: [i % 2 ? 0.45 : -0.25, 1, 0] }), Head: [0, 0, 8] as Vec }, face: { smile: 1, browUp: 0.6 } }))),
  ],
};

function act(duration: number, keys: Key[]): Reaction {
  return { hitAt: Infinity, duration, keys: keys.map((k) => ({ stiffness: 45, ...k })) };
}

const CRY: Expression = { browSad: 1.3, frown: 1.1, blinkL: 0.6, blinkR: 0.6, jawOpen: 0.25 };
/** Yırtılan giysisine sarılıp ağlar. */
export const GRIEF: Reaction = {
  hitAt: Infinity, duration: 4.2,
  keys: [
    { at: 0, stiffness: 50, pose: { ...both('karin'), Spine: [12, 0, 0], Head: [30, 6, 0], LeftShoulder: [0, 0, -7], RightShoulder: [0, 0, 7] }, face: SULK },
    // Hıçkırık
    ...[0.9, 1.2, 1.5, 1.8, 2.1, 2.4].map((at, i): Key => ({ at, stiffness: 150, pose: { ...reach(1, 'karin'), ...reach(-1, 'agiz', { by: [0, 5, 0] }), Spine: [i % 2 ? 17 : 12, 0, 0], Head: [i % 2 ? 20 : 27, -5, 0], LeftShoulder: [0, 0, i % 2 ? 9 : -3], RightShoulder: [0, 0, i % 2 ? -9 : 3] }, face: CRY })),
    { at: 2.9, stiffness: 50, pose: { Spine: [9, 0, 0], Head: [24, 14, 6], ...reach(1, 'karin') }, face: SULK },
  ],
};
const PLEAD: Expression = { browSad: 1.4, browUp: 0.4, frown: 0.7, jawOpen: 0.35 };
/** Çok vurulunca diz çöküp ya da ayakta ellerini birleştirip yalvarır. */
export const BEGS: readonly Reaction[] = [
  { hitAt: Infinity, duration: 3.9, keys: [0, 0.5, 0.8, 1.1, 1.4, 1.7, 2.0, 2.3, 2.6, 2.9, 3.2].map((at, i): Key => ({
    at, stiffness: i ? 130 : 70, face: { ...PLEAD, jawOpen: i % 2 ? 0.5 : 0.15 },
    pose: { root: [0, -0.42, 0.04], LeftUpLeg: [-6, 0, 5], RightUpLeg: [-6, 0, -5], LeftLeg: [92, 0, 0], RightLeg: [92, 0, 0], LeftFoot: [30, 0, 0], RightFoot: [30, 0, 0], ...both('dua', { by: [0, i % 2 ? 5 : 1, 2] }), Spine: [i % 2 ? 10 : 5, 0, 0], Head: [i % 2 ? -14 : -8, 0, i % 4 < 2 ? 6 : -6] },
  })) },
  { hitAt: Infinity, duration: 3.2, keys: [0, 0.35, 0.65, 0.95, 1.25, 1.55, 1.85, 2.15].map((at, i): Key => ({
    at, stiffness: i ? 140 : 80, face: { ...PLEAD, jawOpen: i % 2 ? 0.45 : 0.15 },
    pose: { ...both('dua', { by: [0, i % 2 ? 4 : 0, 3] }), Spine: [i % 2 ? 17 : 11, 0, 0], Head: [i % 2 ? -4 : 3, 0, i % 4 < 2 ? 7 : -7], LeftUpLeg: [-16, 0, 0], RightUpLeg: [-16, 0, 0], LeftLeg: [30, 0, 0], RightLeg: [30, 0, 0], LeftShoulder: [0, 0, 8], RightShoulder: [0, 0, -8] },
  })) },
];
/** Üstü yırtıkken arada dönüp yırtığa bakar. */
export const GRIEF_IDLE: Reaction = act(3, [{ at: 0, pose: { Head: [30, 4, 0], Spine: [8, 0, 0], ...both('karin') }, face: SULK }, { at: 1.6, pose: { Head: [12, -12, 8], Spine: [5, 0, 0], ...both('karin') }, face: { browSad: 1.2, frown: 0.9, jawOpen: 0.15 } }]);

const SMUG: Expression = { smile: 0.9, browUp: 0.6, blinkL: 0.3, blinkR: 0.3 };
const beat = (count: number, step: number, make: (i: number, side: 1 | -1) => PoseTarget, face: Expression = { smile: 1, browUp: 0.5 }): Reaction =>
  ({ hitAt: Infinity, duration: count * step + 0.2, keys: Array.from({ length: count }, (_, i) => ({ at: i * step, stiffness: 230, face: i % 4 === 3 ? { ...face, jawOpen: 0.4 } : face, pose: { ...make(i, i % 2 ? 1 : -1), plant: true } })) });

/** Vuruştan kaçma: eğilme, yana çekilme, geriye kaykılma. side: vuruşun geldiği yan. */
export function dodgeFor(kind: number, side: number): Reaction {
  const calm: Key = { at: 0.75, stiffness: 120, face: SMUG, pose: { ...reach(side, 'bel'), ...reach(-side, 'nokta', { by: [15, 14, 16], point: [side * 0.3, 1, 0.1] }), Head: [-4, 0, side * 10] } };
  const wave: Key = { ...calm, at: 1.05, pose: { ...calm.pose, ...reach(-side, 'nokta', { by: [19, 14, 16], point: [side * -0.4, 1, 0.1] }), Head: [-4, 0, side * -6] } };
  const move: PoseTarget = [
    { root: [0, -0.32, 0], LeftUpLeg: [-64, 0, 0], RightUpLeg: [-64, 0, 0], LeftLeg: [106, 0, 0], RightLeg: [106, 0, 0], LeftFoot: [-42, 0, 0], RightFoot: [-42, 0, 0], Spine: [26, 0, 0], Head: [-22, 0, 0], ...both('nokta', { by: [16, 8, 14], point: [0, 1, 0], palm: [0, 0, 1] }) },
    { root: [side * -0.21, 0, 0], Spine: [0, 0, side * 16], Spine2: [0, side * 14, side * 10], Head: [0, side * 14, side * -14], ...both('nokta', { by: [20, 2, 10], point: [0.6, 0.7, 0.2], palm: [0, 0, 1] }) },
    { root: [0, 0, -0.18], Spine: [-24, 0, 0], Spine1: [-16, 0, 0], Neck: [-8, 0, 0], Head: [8, 0, 0], LeftUpLeg: [-10, 0, 0], RightUpLeg: [-10, 0, 0], LeftLeg: [24, 0, 0], RightLeg: [24, 0, 0], ...both('nokta', { by: [27, -6, -6], point: [1, 0.1, -0.2], palm: [0, -1, 0] }) },
  ][kind % 3] as PoseTarget;
  return { hitAt: Infinity, duration: 1.6, keys: [{ at: 0, stiffness: 330, pose: move, face: { browUp: 1.1, jawOpen: 0.3 } }, { at: 0.42, stiffness: 150, pose: move, face: SMUG }, calm, wave] };
}

/** Vurulunca bazen "acımadı ki" diye dalga geçer ya da çirkefleşir. music: dans müziği. event: hareketin içindeki an. */
export const TAUNTS: readonly { name: string; music: boolean; data: Reaction; event?: { at: number; what: 'tukuruk' | 'gaz' } }[] = [
  // Geriye çekilip ekrana tükürür
  { name: 'tukur', music: false, event: { at: 0.82, what: 'tukuruk' }, data: { hitAt: Infinity, duration: 2.3, keys: [
    { at: 0, stiffness: 110, face: { ...ANGRY, pucker: 0.6 }, pose: { ...both('bel'), Head: [-20, 0, 0], Spine: [-10, 0, 0], root: [0, 0, -0.06] } },
    { at: 0.45, stiffness: 90, face: { ...ANGRY, pucker: 1 }, pose: { ...both('bel'), Head: [-28, 0, 0], Spine: [-13, 0, 0], root: [0, 0, -0.08] } },
    { at: 0.75, stiffness: 420, face: { browDown: 1, pucker: 1.2, jawOpen: 0.25, blinkL: 0.6, blinkR: 0.6 }, pose: { ...both('bel'), Head: [16, 0, 0], Spine: [18, 0, 0], root: [0, 0, 0.16] } },
    { at: 1.25, stiffness: 120, face: SMUG, pose: { ...both('kavusuk'), Head: [-6, 0, 10] } },
  ] } },
  // Arkasını dönüp gaz çıkarır
  { name: 'gaz', music: false, event: { at: 1.0, what: 'gaz' }, data: { hitAt: Infinity, duration: 2.9, keys: [
    { at: 0, stiffness: 70, face: SMUG, pose: { Hips: [0, 160, 0] } },
    { at: 0.65, stiffness: 120, face: SMUG, pose: { Hips: [0, 160, 0], Spine: [24, 0, 0], Head: [-10, 44, 0], ...both('bel'), LeftLeg: [16, 0, 0], RightLeg: [16, 0, 0], LeftUpLeg: [-12, 0, 0], RightUpLeg: [-12, 0, 0] } },
    ...[1.0, 1.12, 1.24, 1.36, 1.48].map((at, i): Key => ({ at, stiffness: 300, face: { ...SMUG, blinkL: 1, blinkR: 1 }, pose: { Hips: [0, 160 + (i % 2 ? 6 : -6), 0], Spine: [28, 0, 0], Head: [-10, 44, 0], ...both('bel'), LeftLeg: [22, 0, 0], RightLeg: [22, 0, 0], LeftUpLeg: [-16, 0, 0], RightUpLeg: [-16, 0, 0] } })),
    { at: 1.8, stiffness: 60, face: { smile: 1, jawOpen: 0.5 }, pose: {} },
  ] } },
  // Eller havada sağa sola
  { name: 'oynak', music: true, data: beat(12, 0.27, (i, k) => ({
    root: [k * 0.05, i % 2 ? 0.03 : 0, 0], Hips: [0, 0, k * 8], Spine1: [0, 0, k * -10], Head: [0, k * 8, k * 9],
    ...both('nokta', { by: [17 + k * 2, 27, 5], point: [0.2, 1, 0], palm: [0, 0, 1] }), [thigh(k)]: [-14, 0, 0], [shin(k)]: [26, 0, 0],
  })) },
  // Kollar kalçanın bir önünde bir yanında, ters yöne sallanır
  { name: 'salla', music: true, data: beat(14, 0.23, (_, k) => ({
    Hips: [0, 0, k * 9], Spine1: [0, 0, k * -9], Head: [0, 0, k * -5], root: [k * -0.04, 0, 0], fist: 0.9,
    ...reach(1, 'nokta', { by: [k > 0 ? 21 : -8, -19, 10], point: [k * 0.5, -1, 0.3], palm: [-1, 0, 0] }), ...reach(-1, 'nokta', { by: [k > 0 ? -8 : 21, -19, 10], point: [k * -0.5, -1, 0.3], palm: [-1, 0, 0] }),
  })) },
  // Tavuk dansı
  { name: 'tavuk', music: true, data: beat(12, 0.25, (i, k) => ({
    ...both('koltukalti', { elbow: i % 2 ? [1, 0.5, 0] : [0.8, -0.9, 0] }), fist: 0.5, Spine: [i % 2 ? 4 : 14, 0, 0], Head: [i % 2 ? -10 : 12, k * 12, 0],
    LeftUpLeg: [i % 2 ? -8 : -24, 0, 0], RightUpLeg: [i % 2 ? -8 : -24, 0, 0], LeftLeg: [i % 2 ? 14 : 44, 0, 0], RightLeg: [i % 2 ? 14 : 44, 0, 0],
  })) },
  // Nanik
  { name: 'nanik', music: false, data: beat(8, 0.24, (i, k) => ({
    ...reach(1, 'burun', { point: [0.15 + k * 0.25, 1, 0.35] }), rightReach: { to: 'bel' }, fist: i % 2 ? 0.45 : 0, Head: [-4, k * 6, k * 7], Hips: [0, 0, k * 4],
  }), { smile: 1, browUp: 0.9, blinkR: 0.9 }) },
  // Omzunun tozunu silkeleme, sonra ellerini iki yana açma
  { name: 'toz', music: false, data: { hitAt: Infinity, duration: 2.5, keys: [
    ...[0, 0.24, 0.48, 0.72].map((at, i) => ({ at, stiffness: 220, face: SMUG, pose: { ...reach(-1, 'omuz', { by: [i % 2 ? -2.5 : 1.5, i % 2 ? -1 : 1.5, 1.5] }), Head: [6, 20, 6] as Vec } })),
    { at: 1.1, stiffness: 120, face: SMUG, pose: { ...both('nokta', { by: [21, -9, 12], point: [0.8, 0.2, 0.6], palm: [0, 1, 0.2] }), LeftShoulder: [0, 0, 14], RightShoulder: [0, 0, -14], Head: [-6, 0, 12] } },
  ] } },
];

/** Hareket yokken yüzde kalan ifade. */
export const REST_FACE: Record<MoodName, Expression> = {
  alayci: {}, kizgin: { browDown: 0.7, frown: 0.45 }, pisman: { browSad: 0.8, frown: 0.5 }, neseli: { smile: 0.55, browUp: 0.2 },
};

/** Bayılmadan önce sallanma, yerde yatma ve ayılma duruşları. */
export const FAINT = {
  wobble: [
    { pose: { Head: [12, 16, 24], Spine: [6, 0, 12], root: [0.07, 0, 0], ...both('nokta', { by: [22, -12, 9], point: [0.8, -0.3, 0.4], palm: [0, -1, 0] }) } as PoseTarget, face: DAZED },
    { pose: { Head: [-8, -16, -24], Spine: [2, 0, -13], root: [-0.07, 0, 0], ...both('nokta', { by: [23, -8, 6], point: [0.8, 0, 0.4], palm: [0, -1, 0] }) } as PoseTarget, face: DAZED },
  ],
  down: {
    pose: { Head: [-4, 14, 10], LeftArm: [0, 0, 50], RightArm: [0, 0, -34], LeftForeArm: [0, 0, 34], RightForeArm: [0, 0, -52], LeftUpLeg: [0, 0, 13], RightUpLeg: [-6, 0, -9], RightLeg: [14, 0, 0] } as PoseTarget,
    face: { blinkL: 1, blinkR: 1, jawOpen: 0.45, browSad: 0.6 } as Expression,
  },
  rise: { pose: { Spine: [24, 0, 0], Head: [10, 0, 0], LeftArm: [-44, 0, 0], RightArm: [-44, 0, 0], LeftUpLeg: [-50, 0, 0], RightUpLeg: [-50, 0, 0], LeftLeg: [70, 0, 0], RightLeg: [70, 0, 0] } as PoseTarget, face: DAZED },
} as const;
