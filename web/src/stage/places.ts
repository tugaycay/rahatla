import * as THREE from 'three';
import type { PlaceId } from '../core/places';

/** Karakterin arkasındaki duvarın uzaklığı (metre). */
const BACK = -2.3;

function painted(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** Tekrarlanabilir rastgele sayı; oda her açılışta aynıdır. */
function dice(seed: number): () => number {
  return () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
}

const planks = () => painted(1024, 1024, (g) => {
  const r = dice(7);
  const rows = 8, tall = 1024 / rows;
  for (let y = 0; y < rows; y++) {
    let x = -r() * 500;
    while (x < 1024) {
      const long = 380 + r() * 320;
      g.fillStyle = `hsl(${25 + r() * 6} ${42 + r() * 10}% ${40 + r() * 11}%)`;
      g.fillRect(x, y * tall, long, tall);
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(60,28,8,${0.04 + r() * 0.1})`;
        g.lineWidth = 0.6 + r() * 1.6;
        const at = y * tall + r() * tall;
        g.beginPath();
        g.moveTo(x, at);
        g.bezierCurveTo(x + long * 0.3, at + (r() - 0.5) * 16, x + long * 0.6, at + (r() - 0.5) * 16, x + long, at);
        g.stroke();
      }
      g.fillStyle = 'rgba(35,15,4,.55)';
      g.fillRect(x + long - 2, y * tall, 2.5, tall);
      x += long;
    }
    g.fillStyle = 'rgba(35,15,4,.55)';
    g.fillRect(0, y * tall, 1024, 2.5);
  }
});

const rug = () => painted(512, 512, (g) => {
  const rings: [number, string][] = [[256, '#e9dcc3'], [238, '#b8553c'], [214, '#e9dcc3'], [204, '#2f5561'], [150, '#e9dcc3'], [140, '#d59a45'], [92, '#e9dcc3'], [82, '#b8553c']];
  for (const [size, color] of rings) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(256, 256, size, 0, 7);
    g.fill();
  }
  g.fillStyle = '#e9dcc3';
  for (let i = 0; i < 28; i++) {
    g.save();
    g.translate(256, 256);
    g.rotate((i / 28) * Math.PI * 2);
    g.beginPath();
    g.moveTo(0, -192); g.lineTo(11, -177); g.lineTo(0, -162); g.lineTo(-11, -177);
    g.fill();
    g.restore();
  }
  const r = dice(3);
  for (let i = 0; i < 9000; i++) {
    g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)';
    g.fillRect(r() * 512, r() * 512, 3, 1.5);
  }
});

/** Pencereden görünen gün batımı ve şehir. */
const city = () => painted(512, 512, (g) => {
  const sky = g.createLinearGradient(0, 0, 0, 400);
  sky.addColorStop(0, '#7fb6dd'); sky.addColorStop(0.55, '#f7d9ae'); sky.addColorStop(1, '#ffb877');
  g.fillStyle = sky;
  g.fillRect(0, 0, 512, 512);
  const glow = g.createRadialGradient(330, 250, 6, 330, 250, 200);
  glow.addColorStop(0, '#fffbe6'); glow.addColorStop(0.16, '#fff0c4'); glow.addColorStop(1, '#ffe0a000');
  g.fillStyle = glow;
  g.fillRect(0, 0, 512, 512);
  const r = dice(11);
  for (const [base, color, tall] of [[330, '#c99a93', 110], [390, '#93728a', 130], [450, '#5b5476', 130]] as const) {
    for (let x = -10; x < 512;) {
      const w = 26 + r() * 48, h = 24 + r() * tall;
      g.fillStyle = color;
      g.fillRect(x, base - h, w, 512);
      g.fillStyle = '#ffe2a0b0';
      for (let wy = base - h + 8; wy < base; wy += 13) for (let wx = x + 5; wx < x + w - 6; wx += 10) if (r() < 0.3) g.fillRect(wx, wy, 4, 6);
      x += w + r() * 6;
    }
  }
});

const picture = (kind: number) => painted(256, 320, (g) => {
  const [paper, a, b, c] = [['#f3e6cf', '#d9643f', '#2f5561', '#e5ad4e'], ['#20414c', '#eec06b', '#e8e0cc', '#c9563b'], ['#efd9c4', '#5f8a72', '#d9643f', '#2b3b4a']][kind];
  g.fillStyle = paper;
  g.fillRect(0, 0, 256, 320);
  const disc = (x: number, y: number, size: number, color: string) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, size, 0, 7);
    g.fill();
  };
  disc(150, 110, 62, a);
  g.fillStyle = b;
  g.beginPath();
  g.moveTo(0, 230); g.bezierCurveTo(70, 150, 130, 250, 256, 180); g.lineTo(256, 320); g.lineTo(0, 320);
  g.fill();
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, 280); g.bezierCurveTo(90, 220, 170, 310, 256, 250); g.lineTo(256, 320); g.lineTo(0, 320);
  g.fill();
});

/** Sahneye eşya koymanın kısa yolları. */
function tools(scene: THREE.Scene) {
  const paint = (color: string, roughness = 0.8, more: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, ...more });
  const put = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    scene.add(mesh);
    return mesh;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
  /** Köşeleri yuvarlak yastık. */
  const soft = (w: number, h: number, d: number, r: number) => {
    const s = new THREE.Shape();
    const [x, y] = [w / 2 - r, h / 2 - r];
    s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI);
    s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, Math.PI * 2);
    const bevel = Math.min(r * 0.8, d * 0.3);
    return new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 5, curveSegments: 7 }).translate(0, 0, -d / 2 + bevel);
  };
  return { paint, put, box, soft };
}

/** Gölgesi bir kez hesaplanan ana ışık. */
function sunlight(scene: THREE.Scene, color: string, power: number, from: [number, number, number], to: [number, number, number], reach = 2.6): void {
  const sun = new THREE.DirectionalLight(color, power);
  sun.position.set(...from);
  sun.target.position.set(...to);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  const area = sun.shadow.camera;
  area.left = -reach; area.right = reach; area.top = reach; area.bottom = -reach; area.far = 24;
  scene.add(sun, sun.target);
}

const write = (g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string) => {
  g.font = `900 ${size}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = color;
  g.fillText(text, x, y);
};

/** Tuğla ya da parke taşı örgüsü. */
const bricks = (seed: number, cols: number, rows: number, hue: number, sat: number, light: number, joint: string) => painted(1024, 1024, (g) => {
  const r = dice(seed), w = 1024 / cols, h = 1024 / rows;
  g.fillStyle = joint;
  g.fillRect(0, 0, 1024, 1024);
  for (let y = 0; y < rows; y++) for (let x = -1; x < cols; x++) {
    g.fillStyle = `hsl(${hue + (r() - 0.5) * 10} ${sat + (r() - 0.5) * 12}% ${light + (r() - 0.5) * 13}%)`;
    g.beginPath();
    g.roundRect?.((x + (y % 2) / 2) * w + 2.5, y * h + 2.5, w - 5, h - 5, 5);
    if (!g.roundRect) g.rect((x + (y % 2) / 2) * w + 2.5, y * h + 2.5, w - 5, h - 5);
    g.fill();
  }
});

const tiled = (texture: THREE.CanvasTexture, x: number, y: number) => {
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(x, y);
  return texture;
};

/** Karakterin durduğu oturma odası. Kendi ışığı ve gölgesi vardır; gölge bir kez hesaplanır. */
function livingRoom(scene: THREE.Scene): void {
  const { paint, put, box, soft } = tools(scene);

  // Zemin, halı, duvar
  const wood = planks();
  wood.wrapS = wood.wrapT = THREE.RepeatWrapping;
  wood.repeat.set(5, 4);
  put(new THREE.PlaneGeometry(9, 8), paint('#ffffff', 0.5, { map: wood }), 0, 0, BACK + 4, false).rotation.x = -Math.PI / 2;
  put(new THREE.CircleGeometry(1.05, 64), paint('#ffffff', 1, { map: rug() }), 0, 0.006, -0.15, false).rotation.x = -Math.PI / 2;
  const wall = paint('#4f8580', 0.95);
  // Pencere boşluğu bırakılarak dört parça duvar
  const [L, R, LOW, HIGH] = [-1.65, -0.27, 0.98, 2.42];
  put(box(3, 3.6, 0.2), wall, L - 1.5, 1.8, BACK - 0.1);
  put(box(4.6, 3.6, 0.2), wall, R + 2.3, 1.8, BACK - 0.1);
  put(box(R - L, LOW, 0.2), wall, (L + R) / 2, LOW / 2, BACK - 0.1);
  put(box(R - L, 1.2, 0.2), wall, (L + R) / 2, HIGH + 0.6, BACK - 0.1);
  const white = paint('#f4ead9', 0.6);
  put(box(9, 0.14, 0.03), white, 0, 0.07, BACK + 0.015);
  // Duvarın alt kısmında çıtalı lambri
  const panel = paint('#3c6b68', 0.85);
  put(box(9, 0.78, 0.02), panel, 0, 0.5, BACK + 0.01);
  put(box(9, 0.035, 0.05), panel, 0, 0.9, BACK + 0.025);
  for (let x = -3.9; x < 4; x += 0.3) put(box(0.022, 0.72, 0.035), panel, x, 0.5, BACK + 0.018);

  // Pencere
  put(new THREE.PlaneGeometry(2.6, 2.4), new THREE.MeshBasicMaterial({ map: city(), color: new THREE.Color(1.25, 1.2, 1.12) }), (L + R) / 2, 1.7, BACK - 0.7, false);
  const [cx, cy, w, h] = [(L + R) / 2, (LOW + HIGH) / 2, R - L, HIGH - LOW];
  for (const x of [L + 0.03, cx, R - 0.03]) put(box(0.055, h, 0.09), white, x, cy, BACK - 0.02);
  for (const y of [LOW + 0.03, cy + 0.2, HIGH - 0.03]) put(box(w, 0.055, 0.09), white, cx, y, BACK - 0.02);
  put(box(w + 0.16, 0.05, 0.2), white, cx, LOW - 0.02, BACK + 0.06);

  // Perdeler: kıvrımlı kumaş
  const cloth = paint('#e8b98c', 0.95, { side: THREE.DoubleSide });
  for (const x of [L - 0.06, R + 0.07]) {
    const drape = new THREE.PlaneGeometry(0.34, 2.28, 60, 1);
    const p = drape.getAttribute('position');
    for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 82) * 0.045);
    drape.computeVertexNormals();
    put(drape, cloth, x, 1.42, BACK + 0.12);
  }
  put(new THREE.CylinderGeometry(0.014, 0.014, w + 0.75, 12), paint('#b98a45', 0.35, { metalness: 0.7 }), cx, 2.57, BACK + 0.12).rotation.z = Math.PI / 2;

  // Koltuk ve yastıklar
  const velvet = paint('#c8643f', 0.9), seat = paint('#d4724b', 0.9), leg = paint('#5b3520', 0.5);
  put(soft(2.1, 0.62, 0.24, 0.09), velvet, -0.62, 0.58, BACK + 0.3);
  put(soft(2.1, 0.26, 0.8, 0.06), velvet, -0.62, 0.27, BACK + 0.58);
  for (const x of [-1.13, -0.16]) put(soft(0.93, 0.17, 0.66, 0.07), seat, x, 0.45, BACK + 0.66);
  for (const x of [-1.72, 0.48]) put(soft(0.2, 0.52, 0.84, 0.08), velvet, x, 0.37, BACK + 0.58);
  for (const x of [-1.6, 0.4]) put(new THREE.CylinderGeometry(0.02, 0.013, 0.14, 10), leg, x, 0.07, BACK + 0.9);
  for (const [x, color, tilt] of [[-0.78, '#f0c35a', 0.2], [0.14, '#2f5561', -0.18]] as const) {
    const pillow = put(soft(0.4, 0.4, 0.14, 0.09), paint(color, 0.95), x, 0.71, BACK + 0.52);
    pillow.rotation.set(-0.22, 0, tilt);
  }

  // Resimler
  const frame = paint('#2b2420', 0.4), gold = paint('#b98a45', 0.35, { metalness: 0.6 });
  for (const [x, y, s, kind] of [[0.36, 1.98, 1, 0], [0.74, 1.74, 0.82, 1], [0.35, 1.5, 0.72, 2], [1.2, 1.9, 1.15, 2]] as const) {
    put(box(0.33 * s, 0.41 * s, 0.03), kind ? frame : gold, x, y, BACK + 0.02);
    put(new THREE.PlaneGeometry(0.285 * s, 0.365 * s), paint('#ffffff', 0.7, { map: picture(kind) }), x, y, BACK + 0.037, false);
  }

  // Ayaklı lamba
  put(new THREE.CylinderGeometry(0.15, 0.16, 0.025, 32), gold, 0.8, 0.013, BACK + 0.62);
  put(new THREE.CylinderGeometry(0.011, 0.011, 1.45, 12), gold, 0.8, 0.74, BACK + 0.62);
  put(new THREE.CylinderGeometry(0.12, 0.19, 0.25, 32, 1, true), paint('#ffe2ad', 0.9, { side: THREE.DoubleSide, emissive: '#ffb45e', emissiveIntensity: 0.85 }), 0.8, 1.5, BACK + 0.62, false);
  const bulb = new THREE.PointLight('#ffb668', 2.6, 3.2, 1.8);
  bulb.position.set(0.8, 1.5, BACK + 0.62);
  scene.add(bulb);

  // Saksıda bitki
  const pot = [0.62, 0, BACK + 1.05] as const;
  put(new THREE.CylinderGeometry(0.13, 0.095, 0.24, 28), paint('#efe3d0', 0.6), pot[0], 0.12, pot[2]);
  put(new THREE.CircleGeometry(0.12, 24), paint('#3a2618', 1), pot[0], 0.235, pot[2], false).rotation.x = -Math.PI / 2;
  const leaf = new THREE.PlaneGeometry(0.12, 0.5, 6, 10).translate(0, 0.25, 0);
  const lp = leaf.getAttribute('position');
  for (let i = 0; i < lp.count; i++) {
    const t = lp.getY(i) / 0.5, x = lp.getX(i) * Math.sin(Math.PI * Math.min(0.98, t * 0.85 + 0.1)) ** 0.8;
    lp.setXYZ(i, x, t * 0.5 - t * t * 0.12, t * t * 0.26 + Math.abs(x) * 0.35);
  }
  leaf.computeVertexNormals();
  const r = dice(5);
  for (let i = 0; i < 17; i++) {
    const l = put(leaf, paint(`#${new THREE.Color().setHSL((112 + r() * 24) / 360, 0.36 + r() * 0.16, 0.26 + r() * 0.14).getHexString()}`, 0.55, { side: THREE.DoubleSide }), pot[0], 0.22, pot[2]);
    l.rotation.set(0, i * 2.4, 0);
    l.rotateX(0.05 + r() * 0.5);
    l.scale.setScalar(0.75 + r() * 0.65);
  }

  // Pencereden giren ışık, odanın dolgu ışığı
  scene.add(new THREE.HemisphereLight('#fff1de', '#a5714a', 1.35));
  sunlight(scene, '#ffd9a6', 2.3, [1.7, 3.6, 3.2], [0, 0.6, BACK]);
}

/** Boks salonu: karakter ringin içinde durur. */
function boxingGym(scene: THREE.Scene): void {
  const { paint, put, box, soft } = tools(scene);
  const WALL = -4.6, ROPE = -1.75;

  // Ring minderi
  const mat = painted(1024, 1024, (g) => {
    g.fillStyle = '#d8d2c4';
    g.fillRect(0, 0, 1024, 1024);
    g.strokeStyle = '#2b5f8c';
    g.lineWidth = 34;
    g.beginPath();
    g.arc(512, 512, 250, 0, 7);
    g.stroke();
    write(g, 'RAHATLA', 512, 512, 92, '#b8402f');
    const r = dice(21);
    for (let i = 0; i < 60; i++) {
      g.strokeStyle = `rgba(70,60,50,${0.03 + r() * 0.06})`;
      g.lineWidth = 2 + r() * 9;
      const [x, y] = [r() * 1024, r() * 1024];
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + (r() - 0.5) * 160, y + (r() - 0.5) * 160, x + (r() - 0.5) * 260, y + (r() - 0.5) * 260);
      g.stroke();
    }
  });
  put(new THREE.PlaneGeometry(4.2, 4.2), paint('#ffffff', 0.9, { map: mat }), 0, 0, 0.2, false).rotation.x = -Math.PI / 2;
  put(box(4.4, 0.5, 0.06), paint('#23476a', 0.8), 0, -0.26, ROPE - 0.16);

  // Köşe direği, yastığı ve ipler
  const steel = paint('#8a8f96', 0.35, { metalness: 0.7 });
  const corner = 0.98;
  for (const x of [-corner - 0.75, corner - 0.32]) {
    put(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 20), steel, x, 0.75, ROPE - 0.06);
    put(soft(0.2, 1.02, 0.14, 0.06), paint(x > 0 ? '#c23a2c' : '#2b5f8c', 0.55), x, 0.86, ROPE + 0.06);
  }
  ['#c23a2c', '#ece6d8', '#2b5f8c', '#c23a2c'].forEach((color, i) => {
    const y = 0.42 + i * 0.3;
    const line = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-corner - 0.75, y, ROPE), new THREE.Vector3(-0.5, y - 0.035, ROPE), new THREE.Vector3(corner - 0.32, y, ROPE));
    put(new THREE.TubeGeometry(line, 24, 0.018, 10), paint(color, 0.5), 0, 0, 0);
    // Yandan öne gelen ip
    const side = new THREE.LineCurve3(new THREE.Vector3(corner - 0.32, y, ROPE), new THREE.Vector3(2.1, y, 2.3));
    put(new THREE.TubeGeometry(side, 8, 0.018, 10), paint(color, 0.5), 0, 0, 0);
  });
  for (const x of [-0.95, 0.1]) put(box(0.022, 0.94, 0.012), paint('#ece6d8', 0.8), x, 0.86, ROPE + 0.01);

  // Salonun zemini ve tuğla duvarı
  put(new THREE.PlaneGeometry(12, 9), paint('#4a4440', 0.7), 0, -0.5, -4, false).rotation.x = -Math.PI / 2;
  put(new THREE.PlaneGeometry(12, 6), paint('#ffffff', 0.95, { map: tiled(bricks(31, 8, 20, 14, 38, 33, '#3a2c26'), 5, 2.5) }), 0, 2.4, WALL, false);
  put(box(12, 1, 0.04), paint('#24404a', 0.8), 0, 0, WALL + 0.02);

  // Neon tabela
  const neon = painted(512, 300, (g) => {
    g.fillStyle = '#17120f';
    g.fillRect(0, 0, 512, 300);
    for (const [blur, color] of [[46, '#ff3a24'], [18, '#ff6a4a'], [0, '#fff0e4']] as const) {
      g.shadowBlur = blur;
      g.shadowColor = '#ff3a24';
      write(g, 'BOKS', 256, 108, 150, color);
    }
    for (const [blur, color] of [[34, '#2fa8ff'], [0, '#e4f6ff']] as const) {
      g.shadowBlur = blur;
      g.shadowColor = '#2fa8ff';
      write(g, 'SALONU', 256, 232, 74, color);
    }
  });
  put(box(1.0, 0.6, 0.06), paint('#17120f', 0.5), 0.52, 2.3, WALL + 0.05);
  put(new THREE.PlaneGeometry(0.96, 0.56), new THREE.MeshBasicMaterial({ map: neon, color: new THREE.Color(1.5, 1.5, 1.5) }), 0.52, 2.3, WALL + 0.085, false);
  const glow = new THREE.PointLight('#ff5a3a', 5, 3.4, 1.7);
  glow.position.set(0.52, 2.25, WALL + 0.6);
  scene.add(glow);

  // Maç afişleri
  const poster = (back: string, front: string, line: string) => painted(256, 360, (g) => {
    g.fillStyle = back;
    g.fillRect(0, 0, 256, 360);
    g.fillStyle = front;
    for (const [x, turn] of [[88, 0.35], [168, -0.35]] as const) {
      g.save();
      g.translate(x, 168);
      g.rotate(turn);
      g.beginPath();
      g.ellipse(0, -14, 42, 50, 0, 0, 7);
      g.ellipse(turn > 0 ? 38 : -38, 2, 16, 26, 0, 0, 7);
      g.fill();
      g.fillRect(-28, 36, 56, 34);
      g.restore();
    }
    write(g, 'BÜYÜK', 128, 46, 44, line);
    write(g, 'MAÇ', 128, 304, 74, line);
  });
  put(new THREE.PlaneGeometry(0.42, 0.59), paint('#ffffff', 0.8, { map: poster('#e9c46a', '#b8402f', '#2a211e') }), 0.32, 1.52, WALL + 0.02, false);
  put(new THREE.PlaneGeometry(0.42, 0.59), paint('#ffffff', 0.8, { map: poster('#2b5f8c', '#efe6d2', '#f0c35a') }), 0.8, 1.52, WALL + 0.02, false);

  // Kum torbaları
  const leather = paint('#a5362a', 0.45), dark = paint('#1f1c1b', 0.5), chain = paint('#777b80', 0.4, { metalness: 0.8 });
  for (const [x, z, material] of [[-0.62, -3.1, leather], [-1.35, -3.7, dark], [1.5, -3.5, leather]] as const) {
    put(new THREE.CapsuleGeometry(0.17, 0.82, 8, 28), material, x, 1.5, z);
    for (const y of [1.18, 1.84]) put(new THREE.CylinderGeometry(0.174, 0.174, 0.05, 28), material === dark ? leather : dark, x, y, z);
    for (const s of [-1, 1]) put(new THREE.CylinderGeometry(0.007, 0.007, 0.42, 6), chain, x + s * 0.055, 2.26, z).rotation.z = s * 0.3;
    put(new THREE.CylinderGeometry(0.01, 0.01, 2, 6), chain, x, 3.44, z);
  }

  // Tavan lambaları
  for (const [x, z] of [[-0.25, -3.4], [0.95, -2.7]] as const) {
    put(new THREE.CylinderGeometry(0.05, 0.24, 0.2, 28, 1, true), paint('#2c3a35', 0.4, { side: THREE.DoubleSide }), x, 2.86, z);
    put(new THREE.SphereGeometry(0.075, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.1, 1.6) }), x, 2.8, z, false);
    const lamp = new THREE.PointLight('#ffdca8', 5, 4.5, 1.6);
    lamp.position.set(x, 2.65, z);
    scene.add(lamp);
  }
  scene.add(new THREE.HemisphereLight('#dfe6ee', '#5a4636', 0.9));
  sunlight(scene, '#fff0d8', 2.2, [0.9, 5, 2.6], [0, 0, -1.2], 3.4);
}

/** Mahalle sokağı: karşıda bakkal, önünde sarı taksi. */
function street(scene: THREE.Scene): void {
  const { paint, put, box, soft } = tools(scene);
  const SHOP = -5.4;

  // Gökyüzü ve uzaktaki evler
  const sky = painted(512, 512, (g) => {
    const blue = g.createLinearGradient(0, 0, 0, 512);
    blue.addColorStop(0, '#4f9ad6'); blue.addColorStop(0.7, '#b9dff2'); blue.addColorStop(1, '#f6ecd6');
    g.fillStyle = blue;
    g.fillRect(0, 0, 512, 512);
    const r = dice(41);
    for (let i = 0; i < 5; i++) {
      const [x, y] = [r() * 512, 60 + r() * 240];
      g.fillStyle = 'rgba(255,255,255,.5)';
      for (let k = 0; k < 7; k++) {
        g.beginPath();
        g.ellipse(x + (k - 3) * 17, y - Math.sin((k / 6) * Math.PI) * 14, 24, 14, 0, 0, 7);
        g.fill();
      }
    }
  });
  put(new THREE.PlaneGeometry(22, 14), new THREE.MeshBasicMaterial({ map: sky, color: new THREE.Color(1.15, 1.15, 1.15) }), 0, 5, -18, false);

  // Karakterin durduğu kaldırım, bordür, yol
  put(new THREE.PlaneGeometry(12, 6), paint('#ffffff', 0.9, { map: tiled(bricks(51, 6, 12, 34, 12, 62, '#8d8375'), 6, 3) }), 0, 0, 1.6, false).rotation.x = -Math.PI / 2;
  put(box(12, 0.16, 0.16), paint('#b9b2a4', 0.9), 0, -0.075, -1.47);
  put(new THREE.PlaneGeometry(14, 3.4), paint('#55565a', 0.95), 0, -0.14, -3.2, false).rotation.x = -Math.PI / 2;
  for (let x = -5; x < 6; x += 1.5) put(new THREE.PlaneGeometry(0.8, 0.09), paint('#e6e1d2', 0.9), x, -0.135, -1.85, false).rotation.x = -Math.PI / 2;
  put(box(14, 0.16, 12), paint('#a89f90', 0.95), 0, -0.08, -10.4);

  // Evler: her katta pencereler
  const house = (x: number, z: number, w: number, h: number, color: string, floor = 0) => {
    put(box(w, h, 2), paint(color, 0.95), x, h / 2, z - 1);
    const trim = paint('#f3ebdc', 0.8), glass = paint('#46647a', 0.25), shutter = paint('#3d6b5c', 0.8);
    for (let y = floor; y < h - 0.9; y += 1.45) {
      const n = Math.max(1, Math.floor(w / 0.95));
      for (let i = 0; i < n; i++) {
        const at = x + ((i + 0.5) / n - 0.5) * w;
        put(box(0.52, 0.86, 0.05), trim, at, y + 0.75, z + 0.02);
        put(box(0.42, 0.76, 0.05), glass, at, y + 0.75, z + 0.035);
        put(box(0.025, 0.76, 0.06), trim, at, y + 0.75, z + 0.04);
        for (const s of [-1, 1]) put(box(0.17, 0.84, 0.04), shutter, at + s * 0.35, y + 0.75, z + 0.04);
      }
    }
    put(box(w + 0.14, 0.12, 0.24), trim, x, h, z + 0.05);
  };
  house(-1.72, SHOP, 3.7, 6.4, '#e0a35c', 3.05);
  house(1.95, SHOP - 2.2, 1.5, 4.2, '#c96f5a');
  house(0.7, SHOP - 6, 1.7, 2.5, '#7fa8b5');
  house(2.6, SHOP - 6.5, 2, 4.4, '#e8cf8f');
  // Uzakta sivri külahlı kule
  const stone = paint('#c9b99c', 0.95);
  put(new THREE.CylinderGeometry(0.62, 0.68, 4.6, 28), stone, 0.98, 2.3, -15);
  put(new THREE.CylinderGeometry(0.74, 0.74, 0.16, 28), stone, 0.98, 4.1, -15);
  put(new THREE.ConeGeometry(0.72, 1.25, 28), paint('#5b6d78', 0.7), 0.98, 5.2, -15);

  // Bakkal: vitrin, tente, tabela, meyve kasaları
  put(box(2.9, 2.1, 0.06), paint('#7a3b2c', 0.7), -1.45, 1.25, SHOP + 0.04);
  const shelf = painted(1024, 512, (g) => {
    const warm = g.createLinearGradient(0, 0, 0, 512);
    warm.addColorStop(0, '#ffe3a8'); warm.addColorStop(1, '#c98a4a');
    g.fillStyle = warm;
    g.fillRect(0, 0, 1024, 512);
    const r = dice(61), colors = ['#c9382c', '#2f7d5a', '#2b5f8c', '#f0c040', '#f4ecdc', '#8a4a9c', '#e5782e'];
    for (let y = 120; y <= 480; y += 120) {
      for (let x = 12; x < 1010;) {
        const w = 18 + r() * 34, h = 46 + r() * 50;
        g.fillStyle = colors[Math.floor(r() * colors.length)];
        g.fillRect(x, y - h, w, h);
        g.fillStyle = 'rgba(255,255,255,.55)';
        g.fillRect(x + 3, y - h * 0.6, w - 6, h * 0.22);
        x += w + 4;
      }
      g.fillStyle = '#6b3f24';
      g.fillRect(0, y, 1024, 12);
    }
  });
  put(new THREE.PlaneGeometry(2.6, 1.5), new THREE.MeshBasicMaterial({ map: shelf }), -1.45, 1.42, SHOP + 0.08, false);
  for (const x of [-2.3, -1.45, -0.6, -0.12]) put(box(0.06, 1.56, 0.08), paint('#7a3b2c', 0.6), x, 1.42, SHOP + 0.1);
  const stripes = painted(512, 64, (g) => {
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#f6efe0' : '#2f8a5f';
      g.fillRect(i * 32, 0, 32, 64);
    }
  });
  const awning = paint('#ffffff', 0.9, { map: stripes, side: THREE.DoubleSide });
  put(new THREE.PlaneGeometry(3.1, 0.75), awning, -1.45, 2.32, SHOP + 0.42).rotation.x = -1.02;
  put(new THREE.PlaneGeometry(3.1, 0.16), awning, -1.45, 2.05, SHOP + 0.74);
  const sign = painted(1024, 160, (g) => {
    g.fillStyle = '#1f5c42';
    g.fillRect(0, 0, 1024, 160);
    g.strokeStyle = '#f0d58a';
    g.lineWidth = 8;
    g.strokeRect(14, 14, 996, 132);
    write(g, 'BAKKAL', 512, 84, 128, '#f8e8b8');
  });
  put(box(3.1, 0.46, 0.06), paint('#1f5c42', 0.7), -1.45, 2.78, SHOP + 0.06);
  put(new THREE.PlaneGeometry(1.5, 0.4), paint('#ffffff', 0.7, { map: sign }), -0.68, 2.78, SHOP + 0.1, false);
  const r = dice(71);
  const fruit = new THREE.SphereGeometry(0.055, 12, 10);
  [['#e5782e', -0.42], ['#c9382c', 0.02]].forEach(([color, x]) => {
    put(box(0.42, 0.18, 0.4), paint('#a9763f', 0.9), x as number, 0.92, SHOP + 0.5);
    put(box(0.4, 0.84, 0.36), paint('#80552c', 0.9), x as number, 0.42, SHOP + 0.5);
    const skin = paint(color as string, 0.5);
    for (let i = 0; i < 26; i++) put(fruit, skin, (x as number) + (r() - 0.5) * 0.34, 1.02 + r() * 0.05, SHOP + 0.5 + (r() - 0.5) * 0.3);
  });

  // Sarı taksi
  const cab = new THREE.Group();
  const yellow = paint('#f2b51d', 0.28), rubber = paint('#1d1d1f', 0.8), glass = paint('#2f4654', 0.12), shiny = paint('#cfd3d6', 0.25, { metalness: 0.7 });
  const side = (points: [number, number][]) => {
    const s = new THREE.Shape();
    s.moveTo(...points[0]);
    s.splineThru(points.slice(1).map(([x, y]) => new THREE.Vector2(x, y)));
    s.lineTo(...points[0]);
    return s;
  };
  const slab = (shape: THREE.Shape, depth: number, bevel: number) => new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 20 }).translate(0, 0, -depth / 2 + bevel);
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = put(geometry, material, x, y, z);
    cab.add(m);
    return m;
  };
  part(slab(side([[-2.05, 0.3], [-2.12, 0.62], [-2, 0.86], [-1.2, 0.92], [0.7, 0.92], [1.6, 0.82], [2.05, 0.66], [2.1, 0.42], [2, 0.28]]), 1.6, 0.09), yellow);
  part(slab(side([[-1.65, 0.88], [-1.2, 1.24], [-0.7, 1.38], [0.1, 1.38], [0.45, 1.24], [0.98, 0.88]]), 1.36, 0.08), yellow);
  const pane = slab(side([[-1.42, 0.94], [-1.1, 1.2], [-0.68, 1.31], [0.06, 1.31], [0.36, 1.2], [0.76, 0.94]]), 1.44, 0.02);
  part(pane, glass);
  part(box(0.07, 0.42, 1.46), yellow, -0.36, 1.12, 0);
  for (const x of [-1.3, 1.3]) for (const z of [-0.72, 0.72]) {
    part(new THREE.CylinderGeometry(0.31, 0.31, 0.2, 32), rubber, x, 0.31, z).rotation.x = Math.PI / 2;
    part(new THREE.CylinderGeometry(0.18, 0.18, 0.215, 24), shiny, x, 0.31, z).rotation.x = Math.PI / 2;
  }
  // Damalı şerit
  const checks = painted(512, 32, (g) => {
    for (let i = 0; i < 64; i++) {
      g.fillStyle = (i + (i % 2)) % 4 ? '#1d1d1f' : '#f7f2e4';
      g.fillRect(i * 8, 0, 8, 16);
      g.fillStyle = (i + (i % 2)) % 4 ? '#f7f2e4' : '#1d1d1f';
      g.fillRect(i * 8, 16, 8, 16);
    }
  });
  part(new THREE.PlaneGeometry(3.1, 0.1), paint('#ffffff', 0.4, { map: checks }), -0.2, 0.7, 0.806);
  for (const x of [-0.75, 0.2]) part(box(0.16, 0.03, 0.03), shiny, x, 0.82, 0.81);
  part(soft(0.15, 0.2, 0.3, 0.05), new THREE.MeshBasicMaterial({ color: '#fff6d8' }), 2.02, 0.62, 0.58);
  const light = painted(256, 96, (g) => {
    g.fillStyle = '#ffd84a';
    g.fillRect(0, 0, 256, 96);
    write(g, 'TAKSİ', 128, 50, 66, '#1d1d1f');
  });
  part(box(0.46, 0.17, 0.16), new THREE.MeshBasicMaterial({ map: light }), -0.3, 1.5, 0);
  cab.position.set(-1.28, -0.14, -3.0);
  scene.add(cab);

  // Sokak lambası
  const iron = paint('#26302e', 0.45, { metalness: 0.5 });
  put(new THREE.CylinderGeometry(0.03, 0.045, 2.7, 16), iron, 0.72, 1.35, -1.62);
  put(new THREE.CylinderGeometry(0.075, 0.1, 0.26, 16), iron, 0.72, 0.13, -1.62);
  put(new THREE.CylinderGeometry(0.12, 0.075, 0.27, 6), paint('#fff3cf', 0.4, { emissive: '#ffdf9a', emissiveIntensity: 0.5 }), 0.72, 2.82, -1.62);
  put(new THREE.ConeGeometry(0.16, 0.15, 6), iron, 0.72, 3.03, -1.62);
  // Lambaya asılı sardunya
  const leaves = paint('#4d8a48', 0.8), petals = paint('#e2475a', 0.7);
  put(new THREE.TorusGeometry(0.12, 0.008, 8, 20, Math.PI), iron, 0.6, 2.1, -1.62);
  put(new THREE.SphereGeometry(0.1, 20, 12, 0, 7, Math.PI / 2), paint('#8a5a34', 0.9), 0.5, 2.06, -1.62);
  for (let i = 0; i < 34; i++) {
    const a = r() * 6.28, far = r() * 0.13;
    put(new THREE.SphereGeometry(0.028 + r() * 0.02, 8, 6), i % 3 ? leaves : petals, 0.5 + Math.cos(a) * far, 2.08 + r() * 0.12 - far * 0.4, -1.62 + Math.sin(a) * far);
  }

  scene.add(new THREE.HemisphereLight('#cfe6fb', '#a08a6c', 1.7));
  sunlight(scene, '#fff0d2', 3, [2.6, 5.4, 3.4], [0, 0.5, -3], 5.5);
}

/** Ofis: cam kenarında masa, yazı tahtası, su sebili. */
function office(scene: THREE.Scene): void {
  const { paint, put, box, soft } = tools(scene);
  const WALL = -3;
  const carpet = painted(512, 512, (g) => {
    const r = dice(81);
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
      g.fillStyle = (x + y) % 2 ? '#56657a' : '#4c5a6e';
      g.fillRect(x * 256, y * 256, 256, 256);
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)';
      g.fillRect(r() * 512, r() * 512, 2, 3);
    }
  });
  put(new THREE.PlaneGeometry(10, 9), paint('#ffffff', 1, { map: tiled(carpet, 8, 7) }), 0, 0, WALL + 4.4, false).rotation.x = -Math.PI / 2;

  // Duvar, cam ve panjur
  const wall = paint('#dcd8cf', 0.95), frame = paint('#39424c', 0.5);
  const [L, R, LOW, HIGH] = [-2.2, -0.08, 0.95, 2.75];
  put(box(5, 3.6, 0.2), wall, R + 2.5, 1.8, WALL - 0.1);
  put(box(3, 3.6, 0.2), wall, L - 1.5, 1.8, WALL - 0.1);
  put(box(R - L, LOW, 0.2), wall, (L + R) / 2, LOW / 2, WALL - 0.1);
  put(box(R - L, 0.85, 0.2), wall, (L + R) / 2, HIGH + 0.425, WALL - 0.1);
  put(box(10, 0.1, 0.03), frame, 0, 0.05, WALL + 0.015);
  const towers = painted(1024, 768, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 768);
    sky.addColorStop(0, '#6fb1e2'); sky.addColorStop(1, '#e6f2f6');
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 768);
    const r = dice(91);
    for (const [color, tall, pane] of [['#a9c3d4', 420, '#c3d8e4'], ['#7f9fb5', 340, '#a8c3d3'], ['#5c7c93', 240, '#8fb0c4']] as const) {
      for (let x = -20; x < 1024;) {
        const w = 60 + r() * 90, h = tall * (0.45 + r() * 0.75);
        g.fillStyle = color;
        g.fillRect(x, 768 - h, w, h);
        g.fillStyle = pane;
        for (let y = 768 - h + 12; y < 768; y += 20) for (let k = x + 8; k < x + w - 10; k += 16) if (r() < 0.75) g.fillRect(k, y, 10, 11);
        x += w + r() * 34;
      }
    }
  });
  put(new THREE.PlaneGeometry(4.6, 3.4), new THREE.MeshBasicMaterial({ map: towers, color: new THREE.Color(1.15, 1.15, 1.15) }), (L + R) / 2, 1.9, WALL - 1.1, false);
  for (const x of [L + 0.03, (L + R) / 2 - 0.02, R - 0.03]) put(box(0.05, HIGH - LOW, 0.1), frame, x, (LOW + HIGH) / 2, WALL - 0.02);
  for (const y of [LOW + 0.02, HIGH - 0.02]) put(box(R - L, 0.05, 0.1), frame, (L + R) / 2, y, WALL - 0.02);
  const slat = paint('#f3f0e8', 0.7);
  for (let i = 0; i < 9; i++) put(box(R - L - 0.08, 0.008, 0.07), slat, (L + R) / 2, HIGH - 0.06 - i * 0.075, WALL + 0.07).rotation.x = 0.45;

  // Yazı tahtası ve saat
  const board = painted(768, 512, (g) => {
    g.fillStyle = '#fbfbf8';
    g.fillRect(0, 0, 768, 512);
    write(g, 'HEDEF', 190, 62, 64, '#b8402f');
    [120, 190, 160, 270, 330].forEach((h, i) => {
      g.fillStyle = ['#2b5f8c', '#e0a030', '#3d8f6d', '#c9485b', '#2b5f8c'][i];
      g.fillRect(56 + i * 66, 460 - h * 0.95, 46, h * 0.95);
    });
    g.strokeStyle = '#2f3a40';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(40, 110); g.lineTo(40, 462); g.lineTo(400, 462);
    g.stroke();
    for (const [x, y, color, text] of [[450, 60, '#ffe07a', 'ZAM?'], [600, 90, '#ffb0a0', 'MESAİ'], [470, 230, '#a8dcc0', 'ÇAY'], [610, 270, '#a9d0f0', 'İZİN'], [530, 390, '#ffe07a', 'YETER']] as const) {
      g.fillStyle = color;
      g.fillRect(x, y, 124, 110);
      write(g, text, x + 62, y + 58, 34, '#2f3a40');
    }
  });
  put(box(1.02, 0.7, 0.03), frame, 0.6, 1.62, WALL + 0.02);
  put(new THREE.PlaneGeometry(0.96, 0.64), paint('#ffffff', 0.5, { map: board }), 0.6, 1.62, WALL + 0.04, false);
  const dial = painted(256, 256, (g) => {
    g.fillStyle = '#fbf8ef';
    g.fillRect(0, 0, 256, 256);
    g.translate(128, 128);
    g.strokeStyle = '#2f3a40';
    g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      g.lineWidth = i % 3 ? 5 : 11;
      g.beginPath();
      g.moveTo(0, -104); g.lineTo(0, -86);
      g.stroke();
      g.rotate(Math.PI / 6);
    }
    for (const [turn, long, wide] of [[Math.PI * 0.97, 52, 13], [0, 80, 8]]) {
      g.save();
      g.rotate(turn);
      g.lineWidth = wide;
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(0, -long);
      g.stroke();
      g.restore();
    }
  });
  put(new THREE.CylinderGeometry(0.17, 0.17, 0.04, 40), frame, 0.42, 2.34, WALL + 0.03).rotation.x = Math.PI / 2;
  put(new THREE.CircleGeometry(0.15, 40), paint('#ffffff', 0.5, { map: dial }), 0.42, 2.34, WALL + 0.055, false);

  // Masa ve üstündekiler
  const oak = paint('#b98a5a', 0.55), black = paint('#22262b', 0.45), DESK = WALL + 0.85;
  put(box(2.3, 0.045, 0.8), oak, -0.95, 0.76, DESK);
  for (const x of [-2.05, 0.15]) for (const z of [-0.34, 0.34]) put(box(0.05, 0.74, 0.05), black, x, 0.37, DESK + z);
  put(box(0.42, 0.56, 0.62), paint('#c9ced2', 0.6), -0.1, 0.42, DESK);
  for (const y of [0.24, 0.42, 0.6]) put(box(0.14, 0.018, 0.02), black, -0.1, y, DESK + 0.32);
  const screen = painted(512, 300, (g) => {
    g.fillStyle = '#17324a';
    g.fillRect(0, 0, 512, 300);
    g.fillStyle = '#f4f6f8';
    g.fillRect(24, 26, 464, 250);
    g.fillStyle = '#2f8a5f';
    g.fillRect(24, 26, 464, 34);
    const r = dice(17);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 6; x++) {
      g.fillStyle = r() < 0.22 ? '#f0c35a' : r() < 0.2 ? '#e58a7a' : '#d3dbe2';
      g.fillRect(34 + x * 76, 72 + y * 25, 66, 17);
    }
  });
  put(box(0.66, 0.4, 0.03), black, -0.62, 1.12, DESK - 0.16).rotation.y = 0.12;
  put(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshBasicMaterial({ map: screen }), -0.618, 1.12, DESK - 0.142, false).rotation.y = 0.12;
  put(box(0.05, 0.16, 0.04), black, -0.62, 0.86, DESK - 0.17);
  put(box(0.24, 0.015, 0.17), black, -0.62, 0.79, DESK - 0.16);
  put(box(0.42, 0.02, 0.14), paint('#e8e8e4', 0.6), -0.62, 0.795, DESK + 0.17);
  put(new THREE.CylinderGeometry(0.04, 0.036, 0.1, 24), paint('#c9485b', 0.4), -0.2, 0.835, DESK + 0.12);
  for (let i = 0; i < 6; i++) put(box(0.22, 0.012, 0.3), paint(i % 2 ? '#f6f2e8' : '#e9e3d4', 0.9), 0.02, 0.79 + i * 0.013, DESK - 0.08).rotation.y = (i % 3) * 0.08 - 0.08;
  ['#c23a2c', '#2b5f8c', '#e0a030', '#3d8f6d'].forEach((color, i) => put(box(0.065, 0.3, 0.24), paint(color, 0.7), -1.32 + i * 0.075, 0.93, DESK - 0.2));

  // Döner koltuk
  put(soft(0.5, 0.62, 0.12, 0.12), black, -1.15, 1.0, DESK + 0.78).rotation.y = 0.5;
  put(soft(0.5, 0.5, 0.1, 0.12), black, -1.05, 0.5, DESK + 0.6).rotation.x = Math.PI / 2;

  // Su sebili
  put(soft(0.32, 0.95, 0.32, 0.03), paint('#eef0f0', 0.4), 0.66, 0.475, WALL + 0.45);
  put(box(0.2, 0.2, 0.03), paint('#9aa4ab', 0.5), 0.66, 0.68, WALL + 0.61);
  put(new THREE.CylinderGeometry(0.135, 0.135, 0.32, 32), paint('#6db7e6', 0.08, { transparent: true, opacity: 0.72 }), 0.66, 1.15, WALL + 0.45);
  put(new THREE.SphereGeometry(0.135, 28, 12, 0, 7, 0, Math.PI / 2), paint('#6db7e6', 0.08, { transparent: true, opacity: 0.72 }), 0.66, 1.31, WALL + 0.45);

  // Tavan paneli ve ışıklar
  put(new THREE.PlaneGeometry(1.2, 0.5), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 2, 2), side: THREE.DoubleSide }), 0.2, 3.1, WALL + 1.3, false).rotation.x = Math.PI / 2;
  const panel = new THREE.PointLight('#f4f8ff', 4, 4.5, 1.5);
  panel.position.set(0.3, 2.8, WALL + 1.4);
  scene.add(panel, new THREE.HemisphereLight('#eaf3fb', '#8f8a80', 1.5));
  sunlight(scene, '#fff4e0', 1.9, [1.6, 4, 3.4], [0, 0.6, WALL], 3);
}

/** Oyuncunun kendi çektiği yer. Fotoğraf arkada durur, zemini fotoğrafın alt kenarının rengindedir. */
function ownPhoto(scene: THREE.Scene, photo: HTMLCanvasElement | null): void {
  const canvas = photo ?? document.createElement('canvas');
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const FLOOR = -1.5, tall = 5.4;
  const back = new THREE.Mesh(new THREE.PlaneGeometry((tall * canvas.width) / canvas.height, tall), new THREE.MeshBasicMaterial({ map }));
  back.position.set(0, FLOOR + tall / 2, -4);
  const dot = document.createElement('canvas');
  dot.width = dot.height = 1;
  const g = dot.getContext('2d')!;
  g.drawImage(canvas, 0, canvas.height * 0.88, canvas.width, canvas.height * 0.12, 0, 0, 1, 1);
  const [r, gr, b] = g.getImageData(0, 0, 1, 1).data;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r / 255, gr / 255, b / 255, THREE.SRGBColorSpace) }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, FLOOR, 2.9);
  scene.add(back, ground);
}

interface Place {
  build: (scene: THREE.Scene, photo: HTMLCanvasElement | null) => void;
  /** Kameranın arkasında kalan yönün rengi. */
  behind: string;
  /** Uzaktaki bulanıklık. */
  blur: number;
  /** Karaktere vuran ışıklar: önden gelen, kenardan gelen, yukarıdan ve yerden yansıyan. */
  sun: string;
  rim: string;
  rimPower: number;
  above: string;
  below: string;
}

export const PLACES: Record<PlaceId, Place> = {
  oda: { build: livingRoom, behind: '#d8c3a6', blur: 0.0105, sun: '#fff1dd', rim: '#ffd9ae', rimPower: 2.4, above: '#fff6ea', below: '#c99a72' },
  boks: { build: boxingGym, behind: '#8d8378', blur: 0.0075, sun: '#fff3e2', rim: '#ff9a78', rimPower: 3, above: '#eef2f6', below: '#b3a18c' },
  ofis: { build: office, behind: '#d5d6d2', blur: 0.0085, sun: '#fff8ec', rim: '#e4f0ff', rimPower: 2.4, above: '#f2f7fc', below: '#b5afa4' },
  foto: { build: ownPhoto, behind: '#cfc9c0', blur: 0.004, sun: '#fff6ea', rim: '#fff2e0', rimPower: 1.8, above: '#f7f7f5', below: '#b8aa99' },
  sokak: { build: street, behind: '#d9e4ea', blur: 0.0075, sun: '#fff3da', rim: '#fff0cf', rimPower: 2.6, above: '#e4f1fc', below: '#c4b096' },
};
