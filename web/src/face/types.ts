export interface Point {
  x: number;
  y: number;
}

export interface Pixels {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

export type Rgb = [number, number, number];
export type Triangle = readonly [number, number, number];
