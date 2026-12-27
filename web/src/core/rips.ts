/** Giysideki bir yırtık; yer hareketsiz duruştaki ağa göredir (metre). */
export interface Rip {
  /** Üst giyside mi, pantolon veya etekte mi? */
  on: 'ust' | 'alt';
  x: number;
  y: number;
  z: number;
  /** Yarı uzunluk (metre). */
  size: number;
  /** Dikeyden sapma (radyan). */
  tilt: number;
}
export interface ClothPoint {
  on: Rip['on'];
  x: number;
  y: number;
  z: number;
  /** Giysinin parçası: gövde, sol kol, sağ kol, alt. Kollar duruşta uzakta olduğu için parçalar arası çizgi çekilmez. */
  part?: string;
}

/** Her giyside en çok bu kadar yırtık olur. */
export const MAX_RIPS = 24;
const LONGEST = 0.17;

/** Parmağın başladığı ve bittiği yerden yırtık. Yalnızca dokunulduysa kısa ve hafif eğik olur. */
export function ripBetween(from: ClothPoint, to: ClothPoint, tapTilt: number): Rip {
  const end = to.on === from.on && to.part === from.part ? to : from;
  const dx = end.x - from.x, dy = end.y - from.y;
  const half = Math.hypot(dx, dy, end.z - from.z) / 2;
  if (half < 0.02) return { on: from.on, x: from.x, y: from.y, z: from.z, size: 0.085, tilt: tapTilt };
  return { on: from.on, x: from.x + dx / 2, y: from.y + dy / 2, z: (from.z + end.z) / 2, size: Math.min(LONGEST, Math.max(0.07, half * 1.1)), tilt: Math.atan2(dx, dy) };
}

/** Yırtık ekler; tam üstüne gelinen yırtık büyür. Yer dolunca en eskisi kapanır, tıklanan yer hep yırtılır. */
export function addRip(rips: readonly Rip[], rip: Rip): Rip[] {
  const far = (r: Rip) => (r.on === rip.on ? Math.hypot(r.x - rip.x, r.y - rip.y, r.z - rip.z) : Infinity);
  const near = [...rips].sort((a, b) => far(a) - far(b))[0];
  if (near && far(near) < 0.02) return rips.map((r) => (r === near ? { ...r, size: Math.min(LONGEST, Math.max(rip.size, r.size + 0.025)) } : r));
  const oldest = rips.filter((r) => r.on === rip.on).length >= MAX_RIPS ? rips.find((r) => r.on === rip.on) : undefined;
  return [...rips.filter((r) => r !== oldest), rip];
}

export function validRips(value: unknown): Rip[] {
  if (!Array.isArray(value)) return [];
  return value.filter((r) => r && [r.x, r.y, r.z, r.size, r.tilt].every((n) => Number.isFinite(n))).map((r) => ({ ...r, on: r.on === 'alt' ? 'alt' : 'ust' })).slice(0, MAX_RIPS * 2);
}
