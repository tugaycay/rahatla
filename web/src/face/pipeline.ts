import * as THREE from 'three';
import type { Gender } from '../stage/character';
import { bakeFace, type BakedFace } from './bake';
import { type DefaultFace, drawDefaultFace } from './defaultFace';
import { faceTriangles } from './detector';
import heads from './heads.json';
import { type FaceShape, measureShape } from './shape';
import type { Point } from './types';

const TEXTURE = 1024;
const MAX_PHOTO = 1600;

/** Karakter kafasındaki yüz noktaları, yüz dokusunun pikselleri cinsinden. */
export function headPoints(gender: Gender, size = TEXTURE): Point[] {
  const flat = (heads as Record<Gender, number[]>)[gender];
  return Array.from({ length: flat.length / 2 }, (_, i) => ({ x: flat[i * 2] * size, y: flat[i * 2 + 1] * size }));
}

function blank(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

/** Dosyayı doğru yöne çevrilmiş ve küçültülmüş olarak açar. */
export async function openPhoto(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const scale = Math.min(1, MAX_PHOTO / Math.max(bitmap.width, bitmap.height));
  const canvas = blank(Math.round(bitmap.width * scale), Math.round(bitmap.height * scale));
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  g.imageSmoothingQuality = 'high';
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas;
}

export function bakePhoto(photo: HTMLCanvasElement, face: readonly Point[], gender: Gender): BakedFace {
  const pixels = photoPixels(photo);
  return bakeFace(pixels, face, headPoints(gender), faceTriangles(), TEXTURE);
}

export function bakeDefault(style: DefaultFace, gender: Gender): BakedFace {
  const canvas = blank(TEXTURE, TEXTURE);
  const points = headPoints(gender);
  drawDefaultFace(canvas, points, style);
  const baked = bakePhoto(canvas, points, gender);
  return { ...baked, skin: style.skin };
}

export function toCanvas(baked: BakedFace): HTMLCanvasElement {
  const { data, width, height } = baked.pixels;
  const canvas = blank(width, height);
  const image = new ImageData(width, height);
  image.data.set(data);
  canvas.getContext('2d')!.putImageData(image, 0, 0);
  return canvas;
}

export function toTexture(source: HTMLCanvasElement): THREE.Texture {
  const texture = new THREE.CanvasTexture(source);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export const toBlob = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Yüz kaydedilemedi'))), 'image/png'));

export const photoPixels = (photo: HTMLCanvasElement) =>
  photo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, photo.width, photo.height);

export const photoShape = (points: readonly Point[], gender: Gender): FaceShape => measureShape(points, headPoints(gender, 1));
