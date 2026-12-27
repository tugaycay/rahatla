import * as THREE from 'three';
import type { MoodName } from '../core/mood';
import type { PlaceId } from '../core/places';
import type { ClothPoint } from '../core/rips';
import { Character, type Gender, type Touch } from './character';
import { FAINT, GRIEF_IDLE, IDLE_ACTS, type Reaction, REST_FACE } from './reactions';
import { PLACES } from './places';
import { Room } from './room';
import { Spit } from './spit';

export type Shot = 'boy' | 'secim' | 'yuz' | 'giysi' | 'oyun';

const SHOTS: Record<Shot, { center: number; span: number }> = {
  boy: { center: 0.52, span: 1.3 },
  secim: { center: 0.37, span: 1.62 },
  yuz: { center: 0.83, span: 0.4 },
  giysi: { center: 0.42, span: 1.75 },
  oyun: { center: 0.632, span: 1.18 },
};

/** Tek karakterli 3D sahne. Yavaş cihazda çözünürlüğü kendiliğinden düşürür. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  private readonly look = new THREE.Vector3(0, 0.9, 0);
  private readonly sun = new THREE.DirectionalLight(0xfff1dd, 2.5);
  private readonly room = new Room();
  private readonly fill = new THREE.HemisphereLight(0xffffff, 0xffffff, 0.95);
  private readonly rim = new THREE.DirectionalLight(0xffffff, 2.4);
  private place: PlaceId | null = null;
  private readonly wet = new Spit();
  /** Kameranın sağa sola hafif gezinmesi; odanın derinliği belli olur. */
  private sway = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.2;
  private last = 0;
  private reaction: { data: Reaction; time: number; index: number; hit: boolean; onHit: () => void } | null = null;
  /** Tepki bitince oynanacak hareket. */
  private next: { data: Reaction; onStart: () => void } | null = null;
  private shakeLeft = 0;
  private slow = 0;
  private ratio = Math.min(window.devicePixelRatio || 1, 2);
  private shot: Shot = 'boy';
  private snap = true;
  character: Character | null = null;
  gender: Gender | null = null;
  spin = false;
  /** Oyundayken karakter boş durunca kendi kendine hareket eder. */
  alive = false;
  mood: MoodName = 'alayci';
  /** Üstü yırtıkken boş durunca arada yırtığa bakıp üzülür. */
  grieving = false;
  private restless = 4;
  private faint: { time: number; wakeAt: number; landed: boolean; onLand: () => void; onWake: () => void } | null = null;
  private readonly from = new THREE.Vector3();

  constructor(private readonly canvas: HTMLCanvasElement, place: PlaceId) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.scene.environmentIntensity = 0.8;
    // Arkadan gelen ışık saçın ve omuzların kenarını aydınlatır
    this.rim.position.set(-1.8, 2.6, -2.4);
    this.scene.add(this.fill, this.rim);
    this.setPlace(place);
    this.scene.background = this.room.picture;
    this.sun.position.set(1.1, 3.2, 3.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    const area = this.sun.shadow.camera;
    area.left = -1.2; area.right = 1.2; area.top = 1.8; area.bottom = -1.4;
    this.scene.add(this.sun);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 40), new THREE.ShadowMaterial({ opacity: 0.34 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.renderer.setAnimationLoop((now) => this.frame(now));
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement!);
    this.resize();
  }

  async show(gender: Gender): Promise<Character> {
    if (this.character && this.gender === gender) return this.character;
    const next = await Character.load(gender);
    this.character?.dispose();
    this.reaction = null;
    this.faint = null;
    this.character = next;
    this.gender = gender;
    this.scene.add(next.root);
    this.snap = true;
    return next;
  }

  /** Mekânı değiştirir; karakterin ışığı da ona uyar. */
  setPlace(id: PlaceId, photo: HTMLCanvasElement | null = null): void {
    if (id === this.place && !photo) return;
    this.place = id;
    const { sun, rim, rimPower, above, below } = PLACES[id];
    this.scene.environment = this.room.enter(id, this.renderer, photo);
    this.sun.color.set(sun);
    this.rim.color.set(rim);
    this.rim.intensity = rimPower;
    this.fill.color.set(above);
    this.fill.groundColor.set(below);
  }

  setShot(shot: Shot): void {
    this.shot = shot;
  }

  /** Şu an oynayan hareket mi? */
  playing(data: Reaction): boolean {
    return this.reaction?.data === data;
  }

  get busy(): boolean {
    return this.reaction !== null;
  }

  react(data: Reaction, onHit: () => void): void {
    // Çok hızlı dokunuşta önceki vuruş kaybolmasın.
    if (this.reaction && !this.reaction.hit) this.reaction.onHit();
    this.next = null;
    this.reaction = { data, time: 0, index: -1, hit: false, onHit };
    this.restless = 3.5 + Math.random() * 3;
  }

  /** Şu anki tepkinin ardından oynar; araya yeni vuruş girerse iptal olur. */
  follow(data: Reaction, onStart: () => void): void {
    this.next = { data, onStart };
  }

  /** Karakterin ağzından ekrana tükürük gelir. */
  spit(onLand: () => void): void {
    const head = this.headOnScreen();
    const { width, height } = this.canvas.getBoundingClientRect();
    this.wet.start(head.x / width, (head.y + head.size * 0.5) / height, width / height, onLand);
  }

  get fainted(): boolean {
    return this.faint !== null;
  }

  /** Karakter sallanır, sırtüstü düşer, bir süre yatar ve ayılır. */
  knockOut(onLand: () => void, onWake: () => void): void {
    this.reaction = null;
    this.next = null;
    this.faint = { time: 0, wakeAt: 6.5, landed: false, onLand, onWake };
  }

  /** Yerdeyken dokunulursa daha çabuk ayılır. */
  wakeSoon(): void {
    if (this.faint?.landed) this.faint.wakeAt = Math.min(this.faint.wakeAt, this.faint.time + 0.25);
  }

  private playFaint(dt: number): void {
    const f = this.faint!;
    const c = this.character!;
    f.time += dt;
    const t = f.time;
    if (t < 1.25) {
      const step = FAINT.wobble[Math.floor(t / 0.42) % 2];
      c.target = step.pose;
      c.expression = step.face;
      c.stiffness = 45;
      c.fallen = 0;
    } else if (t < f.wakeAt) {
      const drop = Math.min(1, (t - 1.25) / 0.55);
      c.target = FAINT.down.pose;
      c.expression = FAINT.down.face;
      c.stiffness = 60;
      // Yere değince hafifçe seker.
      const after = t - 1.8;
      c.fallen = drop < 1 ? drop * drop : 1 - 0.05 * Math.abs(Math.sin(Math.min(after, 0.4) * 15.7)) * Math.exp(-after * 6);
      if (drop === 1 && !f.landed) {
        f.landed = true;
        this.shakeLeft = 0.9;
        f.onLand();
      }
    } else if (t < f.wakeAt + 0.9) {
      c.target = FAINT.rise.pose;
      c.expression = FAINT.rise.face;
      c.stiffness = 110;
      c.fallen = 1 - THREE.MathUtils.smootherstep(t, f.wakeAt, f.wakeAt + 0.9);
    } else {
      this.recover();
      f.onWake();
    }
  }

  /** Bayılmayı bitirir; ekrandan çıkınca da çağrılır. */
  recover(): void {
    this.faint = null;
    this.next = null;
    this.restless = 5;
    const c = this.character;
    if (!c) return;
    c.fallen = 0;
    c.target = {};
    c.stiffness = 90;
  }

  /** Ekrandaki noktanın altındaki giysi. */
  cloth(x: number, y: number): ClothPoint | null {
    return this.character?.clothUnder(this.rayAt(x, y)) ?? null;
  }

  /** Ekrandaki noktanın karakterde nereye geldiği. */
  touch(x: number, y: number): Touch | null {
    return this.character?.probe(this.rayAt(x, y)) ?? null;
  }

  /** Karakterin durduğu uzaklıkta bir ekran pikselinin metre karşılığı. */
  get pixel(): number {
    return (2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z) / this.canvas.clientHeight;
  }

  private rayAt(x: number, y: number): THREE.Ray {
    const rect = this.canvas.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2), this.camera);
    return ray.ray;
  }

  /** Kafanın ekrandaki yeri ve yaklaşık boyu (CSS pikseli). */
  headOnScreen(): { x: number; y: number; size: number } {
    const rect = this.canvas.getBoundingClientRect();
    if (!this.character) return { x: rect.width / 2, y: rect.height / 3, size: 100 };
    const head = this.character.headPosition().clone();
    const top = head.clone().setY(head.y + this.character.window.half * (this.character.shownHeight / this.character.height)).project(this.camera);
    head.project(this.camera);
    return {
      x: (head.x * 0.5 + 0.5) * rect.width, y: (0.5 - head.y * 0.5) * rect.height,
      size: Math.abs(top.y - head.y) * rect.height,
    };
  }

  private resize(): void {
    const { clientWidth: w, clientHeight: h } = this.canvas.parentElement!;
    if (!w || !h) return;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.room.resize(w * this.ratio, h * this.ratio);
  }

  private frame(now: number): void {
    const dt = Math.min(0.05, (now - this.last) / 1000 || 0.016);
    this.watchSpeed(now - this.last);
    this.last = now;
    const c = this.character;
    if (c) {
      if (this.faint) this.playFaint(dt);
      else this.play(dt);
      c.update(dt);
      c.root.rotation.y = this.spin ? Math.sin(now / 1100) * 0.6 : THREE.MathUtils.damp(c.root.rotation.y, 0, 6, dt);
      // Uzun karakter uzun görünsün diye kamera boyu yarı yarıya izler; yüz çekiminde tam izler.
      this.moveCamera(dt, this.shot === 'yuz' ? c.shownHeight : (c.height + c.shownHeight) / 2);
    }
    this.room.draw(this.renderer, this.camera);
    this.renderer.render(this.scene, this.camera);
    this.wet.draw(this.renderer, dt);
  }

  private play(dt: number): void {
    const r = this.reaction;
    const c = this.character!;
    if (!r) {
      c.expression = this.alive ? { ...REST_FACE[this.mood], ...(c.damage.level > 0.4 ? { blinkL: 0.35, browSad: 0.8 } : {}) } : {};
      if (this.next) return this.startNext();
      this.restless -= dt;
      if (this.alive && this.restless < 0) {
        const acts = this.grieving && Math.random() < 0.4 ? [GRIEF_IDLE] : IDLE_ACTS[this.mood];
        this.reaction = { data: acts[Math.floor(Math.random() * acts.length)], time: 0, index: -1, hit: true, onHit: () => undefined };
        this.restless = 4 + Math.random() * 5;
      }
      return;
    }
    r.time += dt;
    while (r.index + 1 < r.data.keys.length && r.data.keys[r.index + 1].at <= r.time) {
      const key = r.data.keys[++r.index];
      c.target = key.pose;
      c.expression = key.face ?? {};
      c.stiffness = key.stiffness ?? 170;
    }
    if (!r.hit && r.time >= r.data.hitAt) {
      r.hit = true;
      this.shakeLeft = r.data.shake ?? 0;
      c.squeeze(r.data.squash ?? 0);
      r.onHit();
    }
    if (r.time >= r.data.duration) {
      c.target = {};
      c.expression = {};
      c.stiffness = 90;
      this.reaction = null;
      this.startNext();
    }
  }

  private startNext(): void {
    if (!this.next) return;
    const { data, onStart } = this.next;
    this.next = null;
    this.reaction = { data, time: 0, index: -1, hit: true, onHit: () => undefined };
    this.restless = data.duration + 3;
    onStart();
  }

  private moveCamera(dt: number, height: number): void {
    const { center, span } = SHOTS[this.shot];
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    // Dar ekranda omuzlar ve kollar sığsın diye genişliğe göre de uzaklaş.
    const wide = this.shot === 'yuz' ? 0.36 : 0.62;
    const distance = Math.max((span * height) / 2 / half, (wide * height) / 2 / (half * this.camera.aspect));
    const rate = this.snap ? 1000 : 5;
    this.snap = false;
    const { damp } = THREE.MathUtils;
    const goal = this.from.set(0, center * height + 0.08, distance);
    let lookY = center * height, lookZ = 0;
    if (this.faint && this.faint.time > 1.35 && this.faint.time < this.faint.wakeAt) {
      // Yerde yatan karaktere yukarıdan bakılır; dik ekrana boydan boya sığar.
      const away = (1.62 * height) / 2 / half;
      lookY = 0.1;
      lookZ = -0.36 * height;
      goal.set(0, lookY + away * 0.88, lookZ + away * 0.475);
    }
    this.look.set(0, damp(this.look.y, lookY, rate, dt), damp(this.look.z, lookZ, rate, dt));
    const aside = this.faint || this.shot === 'yuz' ? 0 : Math.sin(this.last / 2600) * this.sway;
    this.camera.position.set(damp(this.camera.position.x, aside, rate, dt), damp(this.camera.position.y, goal.y, rate, dt), damp(this.camera.position.z, goal.z, rate, dt));
    this.camera.lookAt(this.look);
    if (this.shakeLeft > 0) {
      this.shakeLeft = Math.max(0, this.shakeLeft - dt * 2.4);
      this.camera.position.x += (Math.random() - 0.5) * 0.09 * this.shakeLeft;
      this.camera.position.y += (Math.random() - 0.5) * 0.09 * this.shakeLeft;
    }
  }

  private watchSpeed(ms: number): void {
    if (ms > 400) return; // sekme arkadaydı
    this.slow = this.slow * 0.97 + (ms > 30 ? 0.03 : 0);
    if (this.slow < 0.7) return;
    this.slow = 0;
    if (this.ratio > 1) {
      this.ratio = Math.max(1, this.ratio - 0.5);
      this.resize();
      this.character?.lighten();
      this.sway = 0; // oda her karede yeniden çizilmesin
    } else if (this.sun.castShadow) {
      this.sun.castShadow = false;
    }
  }
}
