import type { Point } from './types';

export type FaceProblem = 'kucuk' | 'yandan' | 'agiz-acik';

const NOSE = 1;
const LEFT_EDGE = 234;
const RIGHT_EDGE = 454;
const TOP = 10;
const CHIN = 152;
const UPPER_LIP = 13;
const LOWER_LIP = 14;

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Yüzün aktarım için uygun olup olmadığını söyler. Sorun yoksa null döner. */
export function findProblem(face: readonly Point[]): FaceProblem | null {
  if (distance(face[LEFT_EDGE], face[RIGHT_EDGE]) < 80) return 'kucuk';
  const left = distance(face[NOSE], face[LEFT_EDGE]);
  const right = distance(face[NOSE], face[RIGHT_EDGE]);
  if (Math.abs(left - right) / (left + right) > 0.3) return 'yandan';
  if (distance(face[UPPER_LIP], face[LOWER_LIP]) / distance(face[TOP], face[CHIN]) > 0.07) return 'agiz-acik';
  return null;
}

export const PROBLEM_TEXT: Record<FaceProblem, string> = {
  kucuk: 'Yüz çok küçük görünüyor. Daha yakından çekilmiş bir fotoğraf dene.',
  yandan: 'Yüz yana dönük. Kameraya düz bakan bir fotoğraf dene.',
  'agiz-acik': 'Ağız açık görünüyor. Ağzı kapalı bir fotoğraf daha iyi oturur.',
};
