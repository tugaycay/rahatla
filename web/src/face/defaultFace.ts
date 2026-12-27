import type { Point, Rgb } from './types';

export interface DefaultFace {
  id: string;
  name: string;
  skin: Rgb;
  brow: string;
  iris: string;
  lips: string;
}

/** Fotoğraf yüklemek istemeyenler için çizilmiş hazır yüzler. Gerçek kişilere ait değildir. */
export const DEFAULT_FACES: readonly DefaultFace[] = [
  { id: 'deniz', name: 'Deniz', skin: [214, 164, 132], brow: '#3a2416', iris: '#5b3a1e', lips: '#b0605a' },
  { id: 'gunes', name: 'Güneş', skin: [236, 192, 164], brow: '#7a4f2a', iris: '#4c7a62', lips: '#c96f68' },
  { id: 'toprak', name: 'Toprak', skin: [146, 98, 70], brow: '#1c120c', iris: '#2e1a0f', lips: '#8a4640' },
];

const RIGHT_EYE = [33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7];
const LEFT_EYE = [263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249];
const BROWS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
const LIPS = [61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146];
const LIP_LINE = [61, 191, 80, 81, 82, 13, 312, 311, 310, 415, 291];

/** Yüz hatlarını kafanın kendi noktalarına çizer. */
export function drawDefaultFace(canvas: HTMLCanvasElement, face: readonly Point[], style: DefaultFace): void {
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const unit = Math.hypot(face[454].x - face[234].x, face[454].y - face[234].y) / 100;
  const trace = (indices: readonly number[], close = true) => {
    g.beginPath();
    indices.forEach((i, n) => (n ? g.lineTo(face[i].x, face[i].y) : g.moveTo(face[i].x, face[i].y)));
    if (close) g.closePath();
  };
  const middle = (indices: readonly number[]): Point => ({
    x: indices.reduce((s, i) => s + face[i].x, 0) / indices.length,
    y: indices.reduce((s, i) => s + face[i].y, 0) / indices.length,
  });

  g.fillStyle = `rgb(${style.skin.join(',')})`;
  g.fillRect(0, 0, canvas.width, canvas.height);

  for (const cheek of [50, 280]) {
    const { x, y } = face[cheek];
    const glow = g.createRadialGradient(x, y, 0, x, y, unit * 15);
    glow.addColorStop(0, 'rgba(214,84,70,.22)');
    glow.addColorStop(1, 'rgba(214,84,70,0)');
    g.fillStyle = glow;
    g.fillRect(x - unit * 15, y - unit * 15, unit * 30, unit * 30);
  }

  g.lineJoin = g.lineCap = 'round';
  // Aynı yüz her açılışta aynı çizilsin diye sabit tohumlu rastgelelik
  let seed = style.id.length * 977 + style.skin[0];
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const near = (spread: number) => (random() + random() - 1) * spread;
  const soft = (index: number, radius: number, color: string, alpha: number, dx = 0, dy = 0) => {
    const x = face[index].x + dx * unit, y = face[index].y + dy * unit, r = radius * unit;
    const glow = g.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(${color},${alpha})`);
    glow.addColorStop(1, `rgba(${color},0)`);
    g.fillStyle = glow;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };
  /** Noktalardan geçen çizgi üzerinde t (0-1) konumu. */
  const along = (indices: readonly number[], t: number): Point => {
    const at = Math.min(0.9999, Math.max(0, t)) * (indices.length - 1), i = Math.floor(at), f = at - i;
    const a = face[indices[i]], b = face[indices[i + 1]];
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
  };
  const hair = (from: Point, to: Point, bend: Point, width: number) => {
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(from.x, from.y);
    g.quadraticCurveTo(bend.x, bend.y, to.x, to.y);
    g.stroke();
  };

  // Burun ucu ve kanatları kızarık, göz altı hafif gölgeli, dudak altı koyu
  soft(4, 8, '205,80,64', 0.16);
  soft(98, 6, '150,62,48', 0.2);
  soft(327, 6, '150,62,48', 0.2);
  soft(230, 9, '120,64,70', 0.13);
  soft(450, 9, '120,64,70', 0.13);
  soft(18, 9, '110,58,44', 0.16, 0, 1);

  // Benek ve gözenek
  for (let i = 0; i < 5200; i++) {
    const x = face[234].x + random() * unit * 100, y = face[10].y + random() * (face[152].y - face[10].y);
    g.fillStyle = random() < 0.55 ? 'rgba(96,44,30,.07)' : 'rgba(255,226,200,.07)';
    g.beginPath();
    g.arc(x, y, unit * (0.12 + random() * 0.3), 0, Math.PI * 2);
    g.fill();
  }

  // Kaş: altta yumuşak gölge, üstünde tek tek kıllar
  for (const brow of BROWS) {
    const top = brow.slice(0, 5), low = [brow[9], brow[8], brow[7], brow[6], brow[5]];
    const out = Math.sign(face[brow[0]].x - face[brow[4]].x);
    g.filter = `blur(${unit * 1.1}px)`;
    trace(brow.slice(0, 5).concat(brow.slice(5)));
    g.fillStyle = style.brow;
    g.globalAlpha = 0.38;
    g.fill();
    g.filter = 'none';
    g.strokeStyle = style.brow;
    for (let i = 0; i < 520; i++) {
      const t = random(), s = random(); // t: 0 dış uç, 1 burun yanı
      const a = along(top, t), b = along(low, t);
      const slim = Math.min(1, 0.35 + t * 1.6) * Math.min(1, 0.55 + (1 - t) * 3);
      const k = 0.5 + (s - 0.5) * slim;
      const x = a.x + (b.x - a.x) * k + near(unit * 0.7), y = a.y + (b.y - a.y) * k + near(unit * 0.5);
      const rise = 0.15 + 0.95 * t * t; // burun yanında kıllar yukarı, dışa doğru yana yatar
      const length = unit * (2.2 + random() * 1.8);
      const tip = { x: x + out * length * (1.1 - rise * 0.75), y: y - length * rise * (0.6 + 0.5 * k) + length * 0.12 };
      g.globalAlpha = 0.35 + random() * 0.45;
      hair({ x, y }, tip, { x: (x + tip.x) / 2, y: Math.min(y, tip.y) - length * 0.05 }, unit * (0.15 + random() * 0.15));
    }
  }
  g.globalAlpha = 1;

  // Dudak: üst dudak koyu, alt dudak açık; ince dikey çizgiler ve yumuşak kenar
  const mouth = middle(LIPS), high = Math.min(...LIPS.map((i) => face[i].y)), deep = Math.max(...LIPS.map((i) => face[i].y));
  g.filter = `blur(${unit * 0.9}px)`;
  trace(LIPS);
  g.fillStyle = style.lips;
  g.globalAlpha = 0.82;
  g.fill();
  g.filter = 'none';
  g.globalAlpha = 1;
  g.save();
  trace(LIPS);
  g.clip();
  const shade = g.createLinearGradient(0, high, 0, deep);
  shade.addColorStop(0, 'rgba(70,16,20,.10)');
  shade.addColorStop(0.42, 'rgba(70,16,20,.34)');
  shade.addColorStop(0.55, 'rgba(255,190,176,.10)');
  shade.addColorStop(0.75, 'rgba(255,200,188,.20)');
  shade.addColorStop(1, 'rgba(80,20,20,.16)');
  g.fillStyle = shade;
  g.fillRect(mouth.x - unit * 40, high, unit * 80, deep - high);
  const half = Math.abs(face[291].x - face[61].x) / 2;
  for (let i = 0; i < 120; i++) {
    const x = mouth.x + (random() * 2 - 1) * half, y = high + random() * (deep - high), lean = ((x - mouth.x) / half) * unit;
    g.strokeStyle = random() < 0.6 ? 'rgba(90,24,26,.16)' : 'rgba(255,214,204,.12)';
    hair({ x, y }, { x: x + lean, y: y + unit * (1.4 + random() * 2) }, { x: x + lean * 0.3, y: y + unit }, unit * 0.3);
  }
  g.restore();
  g.filter = `blur(${unit * 0.35}px)`;
  trace(LIP_LINE, false);
  g.strokeStyle = 'rgba(62,14,16,.72)';
  g.lineWidth = unit * 0.7;
  g.stroke();
  g.filter = 'none';

  for (const eye of [RIGHT_EYE, LEFT_EYE]) {
    const c = middle(eye);
    const upper = eye.slice(0, 9), lower = [...eye.slice(8), eye[0]];
    const open = Math.abs(face[eye[4]].y - face[eye[12]].y);
    const wide = Math.abs(face[eye[8]].x - face[eye[0]].x), out = Math.sign(face[eye[0]].x - face[eye[8]].x);
    const iris = Math.max(open * 0.62, unit * 3.4);

    // Göz kapağının kıvrımı ve gölgesi
    g.save();
    g.translate(0, -unit * 2.6);
    g.filter = `blur(${unit * 0.9}px)`;
    trace(upper, false);
    g.strokeStyle = 'rgba(92,46,34,.42)';
    g.lineWidth = unit * 1.3;
    g.stroke();
    g.restore();

    g.save();
    trace(eye);
    g.clip();
    const white = g.createRadialGradient(c.x, c.y, iris * 0.8, c.x, c.y, wide * 0.55);
    white.addColorStop(0, '#f1ebe5');
    white.addColorStop(0.65, '#e2d6ce');
    white.addColorStop(1, '#c39a8c');
    g.fillStyle = white;
    g.fillRect(c.x - wide, c.y - wide, wide * 2, wide * 2);
    g.fillStyle = style.iris;
    g.beginPath();
    g.arc(c.x, c.y, iris, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 90; i++) {
      const a = random() * Math.PI * 2, r0 = iris * (0.42 + random() * 0.12), r1 = iris * (0.7 + random() * 0.25);
      g.strokeStyle = random() < 0.55 ? 'rgba(255,224,170,.26)' : 'rgba(10,6,4,.28)';
      hair({ x: c.x + Math.cos(a) * r0, y: c.y + Math.sin(a) * r0 }, { x: c.x + Math.cos(a) * r1, y: c.y + Math.sin(a) * r1 },
        { x: c.x + Math.cos(a + 0.05) * (r0 + r1) / 2, y: c.y + Math.sin(a + 0.05) * (r0 + r1) / 2 }, unit * 0.22);
    }
    const ring = g.createRadialGradient(c.x, c.y, iris * 0.25, c.x, c.y, iris * 1.08);
    ring.addColorStop(0, 'rgba(8,5,4,1)');
    ring.addColorStop(0.26, 'rgba(8,5,4,.96)');
    ring.addColorStop(0.36, 'rgba(8,5,4,.12)');
    ring.addColorStop(0.72, 'rgba(8,5,4,.08)');
    ring.addColorStop(0.93, 'rgba(8,5,4,.72)');
    ring.addColorStop(1, 'rgba(8,5,4,0)');
    g.fillStyle = ring;
    g.fillRect(c.x - iris * 1.1, c.y - iris * 1.1, iris * 2.2, iris * 2.2);
    // Üst kapağın göze düşen gölgesi
    g.filter = `blur(${unit * 0.8}px)`;
    trace(upper, false);
    g.strokeStyle = 'rgba(30,14,12,.55)';
    g.lineWidth = unit * 2.4;
    g.stroke();
    g.filter = 'none';
    g.fillStyle = 'rgba(255,255,255,.9)';
    g.beginPath();
    g.arc(c.x - iris * 0.3, c.y - iris * 0.32, iris * 0.14, 0, Math.PI * 2);
    g.fill();
    g.restore();

    // Alt kapağın pembe kenarı; göz akının deriye taşan beyaz çizgisini de örter
    trace(lower, false);
    g.strokeStyle = `rgba(${style.skin.map((v, i) => Math.round(v * [0.82, 0.62, 0.6][i])).join(',')},.95)`;
    g.lineWidth = unit * 1.1;
    g.stroke();
    // Kirpikler
    trace(upper, false);
    g.strokeStyle = 'rgba(24,13,9,.92)';
    g.lineWidth = unit * 0.6;
    g.stroke();
    for (let i = 0; i < 46; i++) {
      const t = random(), p = along(upper, t), length = unit * (0.9 + (1 - t) * 1.3 + random() * 0.6);
      const tip = { x: p.x + out * length * (1.05 - t * 1.1), y: p.y - length * 0.72 };
      g.strokeStyle = 'rgba(20,11,8,.7)';
      hair(p, tip, { x: p.x + (tip.x - p.x) * 0.75, y: p.y - length * 0.15 }, unit * 0.16);
    }
    for (let i = 0; i < 20; i++) {
      const p = along(lower, 0.25 + random() * 0.75), length = unit * (0.8 + random() * 0.6);
      g.strokeStyle = 'rgba(30,17,12,.38)';
      hair(p, { x: p.x + out * length * 0.5, y: p.y + length }, { x: p.x, y: p.y + length * 0.6 }, unit * 0.2);
    }
  }
}
