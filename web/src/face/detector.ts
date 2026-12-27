import { FaceLandmarker } from '@mediapipe/tasks-vision';
import type { Point, Triangle } from './types';

let loading: Promise<FaceLandmarker> | null = null;

/** Yüz algılayıcıyı ilk ihtiyaçta yükler. Bütün dosyalar oyunun kendi adresinden gelir. */
export function loadDetector(): Promise<FaceLandmarker> {
  const at = (file: string) => new URL(`mediapipe/${file}`, document.baseURI).href;
  loading ??= FaceLandmarker.createFromOptions(
    { wasmLoaderPath: at('vision_wasm_internal.js'), wasmBinaryPath: at('vision_wasm_internal.wasm') },
    {
      baseOptions: { modelAssetPath: at('face_landmarker.task'), delegate: 'CPU' },
      runningMode: 'IMAGE',
      numFaces: 5,
    },
  ).catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

/** Görüntüdeki her yüz için piksel cinsinden 478 nokta döner. */
export async function detectFaces(image: HTMLCanvasElement): Promise<Point[][]> {
  const detector = await loadDetector();
  return detector.detect(image).faceLandmarks.map((face) =>
    face.map((p) => ({ x: p.x * image.width, y: p.y * image.height })),
  );
}

/** Hazır ağın boş bıraktığı bölgeler: iki gözün ve dudak arasının çevresi. */
const HOLES = [
  [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7],
  [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249],
  [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95],
];

/** MediaPipe yüz ağının üçgenleri (kenar listesi üçer üçer üçgen oluşturur), delikleri kapatılmış. */
export function faceTriangles(): Triangle[] {
  const edges = FaceLandmarker.FACE_LANDMARKS_TESSELATION;
  const triangles: Triangle[] = [];
  for (let i = 0; i + 2 < edges.length; i += 3) {
    triangles.push([edges[i].start, edges[i + 1].start, edges[i + 2].start]);
  }
  for (const ring of HOLES) {
    // Üst ve alt kenar arasında şerit: ring[i] ile karşısındaki ring[n - i] eşleşir.
    const n = ring.length;
    for (let i = 0; i < n / 2; i++) {
      const a = ring[i], b = ring[i + 1], c = ring[n - i - 1], d = ring[(n - i) % n];
      if (a !== d) triangles.push([a, b, d]);
      if (b !== c) triangles.push([b, c, d]);
    }
  }
  return triangles;
}
