import { Vector3 } from 'three';
import { expect, test } from 'vitest';
import { Bruises } from '../src/stage/bruises';

const MARK = { red: 1, purple: 0.5, size: 0.15 };

test('aynı yere vurunca iz koyulaşır, başka yere vurunca yeni iz çıkar', () => {
  const b = new Bruises();
  b.hit(new Vector3(0, 1, 0), MARK);
  b.update(0);
  const first = b.uniforms.uBruiseInk.value[0].x;
  b.hit(new Vector3(0.005, 1, 0), MARK);
  b.hit(new Vector3(0.4, 1, 0), MARK);
  b.update(0);
  expect(b.count).toBe(2);
  expect(b.uniforms.uBruiseInk.value[0].x).toBeGreaterThan(first);
});

test('iyileştirince bütün izler silinir', () => {
  const b = new Bruises();
  b.hit(new Vector3(0, 1, 0), MARK);
  b.soothe(1);
  b.update(0);
  expect(b.count).toBe(0);
  expect(b.uniforms.uBruises.value[0].w).toBe(0);
});
