import './style.css';
import { Sound } from './audio';
import { cameraProblem, LiveCamera } from './camera';
import { addRip, type ClothPoint, type Rip, ripBetween, validRips } from './core/rips';
import { Dialogue } from './core/dialogue';
import { INTERACTION_IDS, INTERACTIONS, type InteractionId } from './core/interactions';
import { BEG_LINES, CALM_LINES, DODGE_LINES, GAS_LINES, LINES, MISS_LINES, RIP_LINES, SPIT_LINES, TAUNT_LINES, WAKE_LINES, ZONE_LINES } from './core/lines';
import { BEARDS, defaultLook, GLASSES, HAIR_COLORS, HAIR_STYLES, type Look, type LookColor, PANTS, PANTS_COLORS, PATTERNS, repairLook, SHIRT_COLORS, TOPS } from './core/look';
import { knownPlace, PLACE_LIST, type PlaceId } from './core/places';
import { Calm, Mood, Nerve, Stun } from './core/mood';
import { pick } from './core/random';
import { Effects, iconOf } from './effects';
import type { BakedFace } from './face/bake';
import { DEFAULT_FACES } from './face/defaultFace';
import { detectFaces, loadDetector } from './face/detector';
import { guessHair } from './face/hair';
import { bakeDefault, bakePhoto, headPoints, openPhoto, photoPixels, photoShape, toBlob, toCanvas, toTexture } from './face/pipeline';
import { findProblem, PROBLEM_TEXT } from './face/quality';
import { type FaceShape, validShape } from './face/shape';
import type { Point, Rgb } from './face/types';
import { type Build, defaultBuild, type Gender, type Touch } from './stage/character';
import { BEGS, dodgeFor, GRIEF, reactionFor, TAUNTS } from './stage/reactions';
import { Stage } from './stage/stage';
import { deleteCharacter, deletePlacePhoto, loadCharacter, loadPlacePhoto, loadSettings, saveCharacter, savePlacePhoto, saveSettings } from './storage';

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const ui = $('#arayuz');
const settings = loadSettings();
const stage = new Stage($<HTMLCanvasElement>('#sahne'), settings.place === 'foto' ? 'oda' : settings.place);
if (import.meta.env.DEV) Object.assign(window, { stage });
const effects = new Effects($('#efekt'));
const sound = new Sound();
sound.effects = settings.effects;

const current = {
  gender: 'erkek' as Gender, face: null as HTMLCanvasElement | null, skin: [214, 164, 132] as Rgb,
  shape: null as FaceShape | null,
  look: defaultLook('erkek'), build: defaultBuild('erkek'), rips: [] as Rip[],
};
/** Cinsiyet değişince aynı yüz yeni kafaya yeniden oturtulur. Fotoğraf yalnızca bellekte tutulur. */
let source: { photo: HTMLCanvasElement; points: Point[] } | { style: number } | null = null;
let hasSaved = false;

document.addEventListener('pointerdown', () => sound.unlock());
document.addEventListener('visibilitychange', () => document.hidden && ui.querySelector<HTMLElement>('.kamera #geri')?.click());

const camera = new LiveCamera();
function screen(html: string): void {
  camera.close();
  ui.innerHTML = html;
}

function on(selector: string, action: (element: HTMLElement) => void): void {
  ui.querySelectorAll<HTMLElement>(selector).forEach((e) => e.addEventListener('click', () => {
    sound.tap();
    action(e);
  }));
}

function wear(baked: BakedFace): void {
  current.face = toCanvas(baked);
  current.skin = baked.skin;
  current.shape = source && 'photo' in source ? photoShape(source.points, current.gender) : null;
  dress();
}

function dress(): void {
  if (!stage.character || !current.face) return;
  stage.character.setFace(toTexture(current.face), current.skin);
  stage.character.setShape(current.shape, headPoints(current.gender, 1));
  stage.character.setLook(current.look);
  stage.character.setBuild(current.build);
  showRips();
}

function showRips(): void {
  stage.character?.setRips(current.rips);
  stage.grieving = current.rips.length > 0;
}

async function changeGender(gender: Gender): Promise<void> {
  await stage.show(gender);
  if (gender !== current.gender) {
    current.gender = gender;
    current.rips = [];
    current.look = defaultLook(gender);
    current.build = defaultBuild(gender);
    if (source && 'photo' in source) copyHair(source.photo, source.points);
  }
  if (source && 'photo' in source) wear(bakePhoto(source.photo, source.points, gender));
  else if (source) wear(bakeDefault(DEFAULT_FACES[source.style], gender));
  else dress();
}

/** Fotoğraftaki saça en yakın modeli ve rengi seçer. */
function copyHair(photo: HTMLCanvasElement, points: Point[]): boolean {
  const guess = guessHair(photoPixels(photo), points, current.gender);
  if (guess) Object.assign(current.look, { hair: guess.style, hairColor: guess.color, beardColor: guess.color });
  return guess !== null;
}

// --- Ekranlar ---------------------------------------------------------------

function home(): void {
  stage.setShot('boy');
  stage.spin = false;
  stage.alive = false;
  endFaint();
  screen(`
    <div class="logo"><h1>RAHATLA</h1><p>Derin nefes al, içini dök.</p></div>
    <div class="ust" style="justify-content:flex-end"><button class="yuvarlak" id="ayar" aria-label="Ayarlar">⚙️</button></div>
    <div class="alt">
      ${hasSaved ? '<button class="dugme ana" id="devam">Oyna</button><div class="ikili"><button class="dugme" id="giydir">Giydir</button><button class="dugme" id="yeni">Yeni karakter</button></div>' : '<button class="dugme ana" id="yeni">Karakterini seç</button>'}
    </div>`);
  on('#devam', play);
  on('#giydir', () => dressRoom(home));
  on('#yeni', () => (settings.consent ? chooseBody() : consent()));
  on('#ayar', settingsScreen);
}

function consent(): void {
  stage.setShot('secim');
  screen(`
    <div class="alt"><section class="kart">
      <h2>Başlamadan önce</h2>
      <p>Fotoğraflar yalnızca bu cihazda işlenir, hiçbir yere gönderilmez. Bu oyun şaka ve stres atmak içindir; kimseyi incitmek veya küçük düşürmek için kullanma.</p>
      <label class="onay"><input type="checkbox" id="yas"><span>18 yaşından büyüğüm.</span></label>
      <label class="onay"><input type="checkbox" id="izin"><span>Yalnızca kendimin veya izin veren yetişkinlerin fotoğrafını kullanacağım.</span></label>
      <button class="dugme ana" id="kabul" disabled>Devam et</button>
    </section></div>`);
  const boxes = [$<HTMLInputElement>('#yas'), $<HTMLInputElement>('#izin')];
  const accept = $<HTMLButtonElement>('#kabul');
  boxes.forEach((b) => b.addEventListener('change', () => (accept.disabled = !boxes.every((x) => x.checked))));
  on('#kabul', () => {
    settings.consent = true;
    saveSettings(settings);
    void chooseBody();
  });
}

const back = '<div class="ust"><button class="yuvarlak" id="geri" aria-label="Geri">←</button></div>';

function chooseBody(): void {
  stage.setShot('secim');
  stage.spin = true;
  if (!source) source = { style: 0 };
  screen(`${back}
    <div class="alt"><section class="kart">
      <h2>Karakterini seç</h2>
      <div class="ikili">
        <button class="dugme secim" data-tur="erkek">Erkek</button>
        <button class="dugme secim" data-tur="kadin">Kadın</button>
      </div>
      <button class="dugme ana" id="ileri">Devam et</button>
    </section></div>`);
  const mark = () => ui.querySelectorAll<HTMLElement>('.secim').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.tur === current.gender)));
  mark();
  void changeGender(current.gender);
  on('.secim', async (b) => {
    await changeGender(b.dataset.tur as Gender);
    mark();
  });
  on('#ileri', () => chooseFace());
  on('#geri', home);
  loadDetector().catch(() => undefined); // yüz algılayıcı arkada yüklensin
}

function chooseFace(message = ''): void {
  stage.setShot('yuz');
  stage.spin = false;
  screen(`${back}
    <div class="alt"><section class="kart">
      <h2>Yüzü ekle</h2>
      ${message ? `<p class="uyari" role="alert">${message}</p>` : '<p>Kameraya düz bakan, iyi ışıklı ve gözlüksüz bir fotoğraf en iyi sonucu verir.</p>'}
      <div class="ikili">
        <button class="dugme ana" id="cek">Fotoğraf çek</button>
        <label class="dugme" tabindex="0">Galeri<input type="file" accept="image/*" id="galeri"></label>
      </div>
      <p>Ya da hazır bir yüz seç:</p>
      <div class="yuzler">${DEFAULT_FACES.map((f, i) => `<button data-yuz="${i}">${f.name}</button>`).join('')}</div>
    </section></div>`);
  on('#geri', chooseBody);
  on('[data-yuz]', (b) => {
    source = { style: Number(b.dataset.yuz) };
    wear(bakeDefault(DEFAULT_FACES[source.style], current.gender));
    preview();
  });
  on('#cek', () => void cameraScreen());
  const input = $<HTMLInputElement>('#galeri');
  input.addEventListener('change', () => input.files?.[0] && void usePhoto(input.files[0]));
  input.parentElement!.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && input.click());
}

async function cameraScreen(): Promise<void> {
  if (!LiveCamera.supported) return chooseFace(cameraProblem(null));
  screen(`
    <div class="kamera"><video playsinline muted></video><div class="cerceve"></div>
      <p role="status">Kamera açılıyor…</p>
      <div class="ust"><button class="yuvarlak" id="geri" aria-label="Geri">←</button></div>
      <div class="deklansor"><span></span><button id="cek" aria-label="Fotoğraf çek" disabled></button><button class="yuvarlak" id="cevir" aria-label="Kamerayı çevir">🔄</button></div>
    </div>`);
  const video = ui.querySelector('video')!;
  const shutter = $<HTMLButtonElement>('#cek');
  const start = async (open: Promise<void>) => {
    shutter.disabled = true;
    try {
      await open;
      if (!video.isConnected) return;
      video.classList.toggle('ayna', camera.mirrored);
      ui.querySelector('.kamera p')!.textContent = 'Yüzünü çerçeveye yerleştir, düz bak';
      shutter.disabled = false;
    } catch (error) {
      if (video.isConnected) chooseFace(cameraProblem(error));
    }
  };
  on('#geri', () => chooseFace());
  on('#cevir', () => void start(camera.flip(video)));
  on('#cek', () => void usePhoto(camera.shoot(video)));
  await start(camera.open(video, 'user'));
}

async function usePhoto(file: Blob | HTMLCanvasElement): Promise<void> {
  screen('<div class="alt"><section class="kart"><h2 role="status">Yüz aranıyor…</h2><p>Fotoğraf cihazından çıkmıyor.</p></section></div>');
  let photo: HTMLCanvasElement;
  try {
    photo = file instanceof HTMLCanvasElement ? file : await openPhoto(file);
  } catch {
    return chooseFace('Bu dosya açılamadı. JPG veya PNG bir fotoğraf dene.');
  }
  let faces: Point[][];
  try {
    faces = await detectFaces(photo);
  } catch (error) {
    console.error(error);
    return chooseFace('Yüz algılama yüklenemedi. İnternete bağlanıp sayfayı yenile, sonra tekrar dene.');
  }
  if (!faces.length) return chooseFace('Fotoğrafta yüz bulunamadı. Yüzün net göründüğü bir fotoğraf dene.');
  if (faces.length === 1) return fit(photo, faces[0]);
  pickFace(photo, faces);
}

function pickFace(photo: HTMLCanvasElement, faces: Point[][]): void {
  screen(`${back}<div class="alt"><section class="kart"><h2>Hangi yüz?</h2><div class="adaylar"></div></section></div>`);
  faces.forEach((face, i) => {
    const xs = face.map((p) => p.x), ys = face.map((p) => p.y);
    const size = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) * 1.3;
    const thumb = document.createElement('canvas');
    thumb.width = thumb.height = 176;
    thumb.getContext('2d')!.drawImage(photo, (Math.max(...xs) + Math.min(...xs) - size) / 2, (Math.max(...ys) + Math.min(...ys) - size) / 2, size, size, 0, 0, 176, 176);
    const button = document.createElement('button');
    button.setAttribute('aria-label', `${i + 1}. yüz`);
    button.append(thumb);
    button.addEventListener('click', () => fit(photo, face));
    ui.querySelector('.adaylar')!.append(button);
  });
  on('#geri', () => chooseFace());
}

function fit(photo: HTMLCanvasElement, points: Point[]): void {
  const problem = findProblem(points);
  if (problem) return chooseFace(PROBLEM_TEXT[problem]);
  source = { photo, points };
  const found = copyHair(photo, points);
  wear(bakePhoto(photo, points, current.gender));
  preview(found ? 'Saçı fotoğrafa göre seçtim. Benzemediyse "Giydir" ile değiştir.' : 'Fotoğrafta saç görünmüyor. "Giydir" ile saçını seç.');
}

function preview(note = ''): void {
  stage.setShot('yuz');
  stage.spin = true;
  screen(`${back}
    <div class="alt"><section class="kart">
      <h2>Oldu mu?</h2>
      ${note ? `<p>${note}</p>` : ''}
      <button class="dugme ana" id="giydir">Giydir, boy ve kilo ayarla</button>
      <div class="ikili"><button class="dugme" id="baska">Başka yüz</button><button class="dugme" id="tamam">Oyuna başla</button></div>
    </section></div>`);
  on('#geri', () => chooseFace());
  on('#baska', () => chooseFace());
  on('#giydir', () => dressRoom(() => preview(note)));
  on('#tamam', startPlay);
}

async function save(): Promise<void> {
  if (!current.face) return;
  try {
    await saveCharacter({ gender: current.gender, face: await toBlob(current.face), skin: current.skin, shape: current.shape, look: current.look, build: current.build, rips: current.rips });
    hasSaved = true;
  } catch (error) {
    console.warn('Karakter kaydedilemedi', error);
  }
}

function startPlay(): void {
  play();
  void save();
}

/** Oyuncunun arka plan için çektiği yer. */
let placePhoto: HTMLCanvasElement | null = null;

function enterPlace(id: PlaceId): void {
  settings.place = id;
  saveSettings(settings);
  stage.setPlace(id, id === 'foto' ? placePhoto : null);
}

/** Ofis, oda, dükkân... oyuncu kendi yerini çeker. Kamera ekranı kaplar; görünen kadraj neyse o kullanılır. */
async function placeCamera(goBack: (problem?: string) => void): Promise<void> {
  const fail = (error: unknown) => {
    screen(`${back}<div class="alt"><section class="kart"><h2>Kamera açılamadı</h2><p class="uyari" role="alert">${cameraProblem(error).replace(' Galeriden bir fotoğraf seçebilirsin.', '')}</p><button class="dugme ana" id="tamam">Tamam</button></section></div>`);
    on('#geri', () => goBack());
    on('#tamam', () => goBack());
  };
  if (!LiveCamera.supported) return fail(null);
  screen(`
    <div class="kamera"><video playsinline muted></video>
      <p role="status">Kamera açılıyor…</p>
      <div class="ust"><button class="yuvarlak" id="geri" aria-label="Geri">←</button></div>
      <div class="deklansor"><span></span><button id="cek" aria-label="Fotoğraf çek" disabled></button><button class="yuvarlak" id="cevir" aria-label="Kamerayı çevir">🔄</button></div>
    </div>`);
  const video = ui.querySelector('video')!;
  const shutter = $<HTMLButtonElement>('#cek');
  const start = async (open: Promise<void>) => {
    shutter.disabled = true;
    try {
      await open;
      if (!video.isConnected) return;
      video.classList.toggle('ayna', camera.mirrored);
      ui.querySelector('.kamera p')!.textContent = 'Arka plan olacak yeri çek. Fotoğraf telefonundan çıkmaz.';
      shutter.disabled = false;
    } catch (error) {
      if (video.isConnected) fail(error);
    }
  };
  on('#geri', () => goBack());
  on('#cevir', () => void start(camera.flip(video)));
  on('#cek', async () => {
    const shot = camera.shoot(video);
    placePhoto = shot;
    enterPlace('foto');
    goBack();
    try {
      await savePlacePhoto(await toBlob(shot));
    } catch (error) {
      console.warn('Mekân fotoğrafı kaydedilemedi', error);
    }
  });
  await start(camera.open(video, 'environment'));
}

type Tab = 'vucut' | 'sac' | 'sakal' | 'ust' | 'alt' | 'gozluk' | 'mekan';
const TABS: Record<Tab, string> = { vucut: 'Vücut', mekan: 'Mekân', sac: 'Saç', sakal: 'Sakal', ust: 'Üst', alt: 'Alt', gozluk: 'Gözlük' };

function dressRoom(goBack: () => void, tab: Tab = 'vucut', scrolled = 0): void {
  stage.setShot(tab === 'sac' || tab === 'sakal' || tab === 'gozluk' ? 'yuz' : 'giysi');
  stage.spin = tab !== 'vucut' && tab !== 'mekan';
  const { look, build } = current;
  const chips = (key: keyof Look, list: readonly { id: string; name: string }[]) =>
    `<div class="secenek">${list.map((x) => `<button data-anahtar="${key}" data-deger="${x.id}">${x.name}</button>`).join('')}</div>`;
  const colors = (key: LookColor, list: readonly string[], label: string) => `<div class="renkler">
    ${list.map((c, i) => `<button data-anahtar="${key}" data-deger="${c}" style="background:${c}" aria-label="${label} ${i + 1}"></button>`).join('')}
    <label class="ozel" aria-label="Başka ${label.toLocaleLowerCase('tr')}"><input type="color" data-renk="${key}" value="${look[key]}"></label></div>`;
  const slider = (key: keyof Build, name: string, min: number, max: number, unit: string) => `<label class="kaydir">
    <span>${name} <output>${build[key]} ${unit}</output></span>
    <input type="range" data-boyut="${key}" data-birim="${unit}" min="${min}" max="${max}" value="${build[key]}"></label>`;
  const body: Record<Tab, string> = {
    vucut: slider('height', 'Boy', 145, 205, 'cm') + slider('weight', 'Kilo', 40, 150, 'kg'),
    sac: chips('hair', HAIR_STYLES) + colors('hairColor', HAIR_COLORS, 'Saç rengi'),
    sakal: chips('beard', BEARDS) + colors('beardColor', HAIR_COLORS, 'Sakal rengi'),
    ust: chips('top', TOPS) + (/takim|mont|deri/.test(look.top) ? '' : chips('pattern', PATTERNS)) + colors('shirtColor', SHIRT_COLORS, 'Tişört rengi'),
    alt: chips('pants', PANTS) + colors('pantsColor', PANTS_COLORS, 'Alt giysi rengi'), gozluk: chips('glasses', GLASSES),
    mekan: `<div class="secenek">${PLACE_LIST.map((p) => `<button data-mekan="${p.id}" aria-pressed="${p.id === settings.place}">${p.id === 'foto' && !placePhoto ? '📷 ' : ''}${p.name}</button>`).join('')}</div>`
      + (settings.place === 'foto' ? '<div class="ikili"><button class="dugme" id="yeniden">Yeniden çek</button><button class="dugme" id="mekansil">Fotoğrafı sil</button></div>' : ''),
  };
  screen(`${back}
    <div class="alt"><section class="kart sik">
      <div class="sekmeler">${Object.entries(TABS).map(([id, name]) => `<button data-sekme="${id}" aria-pressed="${id === tab}">${name}</button>`).join('')}</div>
      <div class="govde">${body[tab]}</div>
      <button class="dugme ana" id="tamam">Oyuna başla</button>
    </section></div>`);
  const mark = () => ui.querySelectorAll<HTMLElement>('[data-anahtar]').forEach((b) =>
    b.setAttribute('aria-pressed', String(look[b.dataset.anahtar as keyof Look] === b.dataset.deger)));
  mark();
  ui.querySelector('.sekmeler [aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  const row = ui.querySelector('.secenek');
  if (row) {
    row.scrollLeft = scrolled;
    row.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
  }
  on('[data-sekme]', (b) => dressRoom(goBack, b.dataset.sekme as Tab));
  on('[data-mekan]', (b) => {
    const id = knownPlace(b.dataset.mekan);
    if (id === 'foto' && !placePhoto) return void placeCamera(() => dressRoom(goBack, 'mekan'));
    enterPlace(id);
    dressRoom(goBack, 'mekan', ui.querySelector('.secenek')!.scrollLeft);
  });
  on('#yeniden', () => void placeCamera(() => dressRoom(goBack, 'mekan')));
  on('#mekansil', () => {
    placePhoto = null;
    enterPlace('oda');
    void deletePlacePhoto();
    dressRoom(goBack, 'mekan');
  });
  on('[data-anahtar]', (b) => {
    const key = b.dataset.anahtar as keyof Look;
    Object.assign(look, { [key]: b.dataset.deger });
    if (key === 'pants' || key === 'top') {
      // Yeni giysi sağlamdır.
      current.rips = current.rips.filter((r) => r.on !== (key === 'top' ? 'ust' : 'alt'));
      showRips();
    }
    if (key === 'pants') look.pantsColor = PANTS.find((p) => p.id === look.pants)!.color;
    if (key === 'top') {
      // Bu giysiler koyu renkte doğal durur; oyuncu sonra değiştirebilir.
      if (look.top === 'takim' || look.top === 'deri') look.shirtColor = look.top === 'deri' ? '#2a211e' : '#2f3a40';
      stage.character?.setLook(look);
      return dressRoom(goBack, tab, ui.querySelector('.secenek')!.scrollLeft);
    }
    stage.character?.setLook(look);
    mark();
  });
  ui.querySelectorAll<HTMLInputElement>('[data-renk]').forEach((input) => input.addEventListener('input', () => {
    Object.assign(look, { [input.dataset.renk!]: input.value });
    stage.character?.setLook(look);
    mark();
  }));
  ui.querySelectorAll<HTMLInputElement>('[data-boyut]').forEach((input) => input.addEventListener('input', () => {
    build[input.dataset.boyut as keyof Build] = Number(input.value);
    input.parentElement!.querySelector('output')!.textContent = `${input.value} ${input.dataset.birim}`;
    stage.character?.setBuild(build);
  }));
  on('#geri', () => {
    if (hasSaved) void save();
    goBack();
  });
  on('#tamam', startPlay);
}

// --- Oyun -------------------------------------------------------------------

const mood = new Mood();
const calm = new Calm();
const stun = new Stun();
let stopHalo = () => {};
const dialogue = new Dialogue(LINES);
let lastTick = performance.now();
let lastSpoke = -10000;
let lastTaunt = -7000;
let lastBeg = -5000;
const nerve = new Nerve();
let lastDodge = -5000;
let shown: (typeof TAUNTS)[number] | null = null;
let balloonTimer = 0;
let tool: InteractionId = 'tokat';
let variant = 0;
let missed = 0;
let lastRub = 0;

function play(): void {
  stage.setShot('oyun');
  stage.spin = false;
  screen(`
    <div class="ust">
      <button class="yuvarlak" id="geri" aria-label="Ana ekran">←</button>
      <div class="sakin"><span>Sakinlik</span><div role="progressbar" aria-label="Sakinlik" aria-valuemin="0" aria-valuemax="100"><i></i></div></div>
      <button class="yuvarlak" id="iyi" aria-label="Yüzünü iyileştir">🩹</button>
    </div>
    <p class="ipucu">Alet seç, vurmak istediğin yere dokun</p>
    <div class="balon" role="status"></div>
    <nav class="tepsi" aria-label="Aletler">${INTERACTION_IDS.map((id) => {
      const a = INTERACTIONS[id];
      return `<button class="aksiyon${a.mark || id === 'yirt' ? '' : ' tatli'}" data-id="${id}"><b>${iconOf(a)}</b>${a.label}</button>`;
    }).join('')}</nav>`);
  ui.querySelector('#geri')!.addEventListener('click', home);
  const mark = () => ui.querySelectorAll<HTMLElement>('.aksiyon[data-id]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === tool)));
  mark();
  ui.querySelectorAll<HTMLElement>('.aksiyon[data-id]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.id as InteractionId;
    // Seçili alete yeniden basmak, dokunmadan da oynanabilsin diye kendi hedefine vurur.
    if (id === tool) aimed(id);
    else sound.tap();
    tool = id;
    mark();
    const tip = ui.querySelector('.ipucu');
    if (tip) {
      tip.classList.toggle('bitti', id !== 'yirt');
      if (id === 'yirt') tip.textContent = 'Yırtmak istediğin yerde parmağını sürükle';
    }
  }));
  on('#iyi', () => {
    stage.character?.damage.clear();
    stage.character?.lumps.soothe(1);
    stage.character?.bruises.soothe(1);
  });
  stage.alive = true;
  lastTouch = performance.now();
  showCalm();
}

/** Oyuncu bu kadar süre (ms) dokunmazsa karakter kendiliğinden çirkefleşir. */
const BORED = 10000;
let lastTouch = 0;
document.addEventListener('pointerdown', () => (lastTouch = performance.now()));
window.setInterval(() => {
  if (document.hidden) lastTouch = performance.now(); // uygulama arkadayken süre işlemesin
  if (!stage.alive || stage.fainted || !ui.querySelector('.tepsi') || performance.now() - lastTouch < BORED) return;
  lastTouch = performance.now();
  taunt();
}, 500);

const canvas = $<HTMLCanvasElement>('#sahne');
const layer = $('#efekt');
canvas.addEventListener('pointerdown', (e) => {
  if (!stage.alive) return;
  // Parmak kayarsa hareket bu öğeye gelmeye devam etsin.
  const from = tool === 'yirt' && !stage.fainted ? stage.cloth(e.clientX, e.clientY) : null;
  if (from) {
    canvas.setPointerCapture?.(e.pointerId);
    tear = { from, to: from, x: e.clientX, y: e.clientY };
    return;
  }
  if (INTERACTIONS[tool].rub) canvas.setPointerCapture?.(e.pointerId);
  tapAt(e.clientX, e.clientY);
});
/** Parmakla çizilen, henüz bitmemiş yırtık. */
let tear: { from: ClothPoint; to: ClothPoint; x: number; y: number } | null = null;
canvas.addEventListener('pointermove', (e) => {
  if (tear && performance.now() - lastRub > 45) {
    lastRub = performance.now();
    if (Math.hypot(e.clientX - tear.x, e.clientY - tear.y) < 12) return;
    const next = stage.cloth(e.clientX, e.clientY);
    if (next && next.part === tear.from.part) tear.to = next;
    else if (tear.from.part === tear.from.on) {
      // Parmak gövdeden taştı: yırtık parmağın yönünde, gövdenin kenarı boyunca sürer.
      const size = stage.pixel;
      tear.to = { ...tear.from, x: tear.from.x + (e.clientX - tear.x) * size, y: tear.from.y - (e.clientY - tear.y) * size };
    }
    // Kumaş parmağın ardından açılır.
    stage.character?.setRips(addRip(current.rips, ripBetween(tear.from, tear.to, 0)));
    return;
  }
  if (!stage.alive || !e.buttons || !INTERACTIONS[tool].rub || performance.now() - lastRub < 520) return;
  tapAt(e.clientX, e.clientY);
});

canvas.addEventListener('pointerup', (e) => {
  const done = tear;
  tear = null;
  if (!done || !stage.alive) return;
  const x = (done.x + e.clientX) / 2, y = (done.y + e.clientY) / 2;
  if (stage.fainted) return showRips();
  const { from } = done;
  const touch: Touch = { zone: from.on === 'alt' ? 'bacak' : 'govde', side: from.x >= 0 ? 1 : -1, u: 0.5, v: 0.4 };
  ui.querySelector('.ipucu')?.classList.add('bitti');
  const rect = layer.getBoundingClientRect();
  interact('yirt', touch, { x: x - rect.left, y: y - rect.top }, newRip(done.from, done.to));
});
canvas.addEventListener('pointercancel', () => {
  tear = null;
  showRips();
});

function tapAt(x: number, y: number): void {
  if (stage.fainted) return stage.wakeSoon();
  lastRub = performance.now();
  ui.querySelector('.ipucu')?.classList.add('bitti');
  const rect = layer.getBoundingClientRect();
  const at = { x: x - rect.left, y: y - rect.top };
  const touch = tool === 'yirt' ? null : stage.touch(x, y); // giysiye değmeyen yırtma boşa gider
  if (touch) return interact(tool, touch, at);
  sound.swing(tool);
  effects.scatter(['💨'], at.x, at.y, 2, 24);
  if (++missed % 3 === 1) speak(pick(MISS_LINES, Math.random), 100);
}

function aimed(id: InteractionId): void {
  const head = stage.headOnScreen();
  const s = Math.random() < 0.5 ? 1 : -1;
  const down = { yuz: 0.1, kafa: id === 'boyun' ? 1.1 : -0.7, govde: 2.6, kol: 3, bacak: 5 }[INTERACTIONS[id].aim];
  const at = { x: head.x + s * head.size * 0.42, y: head.y + down * head.size };
  const box = layer.getBoundingClientRect();
  interact(id, { zone: INTERACTIONS[id].aim, side: s, u: 0.5 + s * 0.17, v: 0.4, flesh: stage.touch(at.x + box.left, at.y + box.top)?.flesh }, at);
}

function newRip(from: ClothPoint | null, to = from): Rip | null {
  return from && to && ripBetween(from, to, (Math.random() < 0.5 ? 1 : -1) * (0.2 + Math.random() * 0.5));
}

function interact(id: InteractionId, touch: Touch, at: { x: number; y: number }, made: Rip | null = null): void {
  const c = stage.character;
  if (!c) return;
  if (stage.fainted) return stage.wakeSoon();
  const now = performance.now();
  mood.update((now - lastTick) / 1000);
  stun.update((now - lastTick) / 1000);
  lastTick = now;
  const action = INTERACTIONS[id];
  mood.apply(action.mood);
  stage.mood = mood.current;
  variant = (variant + 1 + Math.floor(Math.random() * 2)) % 3; // aynı tepki üst üste gelmez
  const { zone, side } = touch;
  const reaction = reactionFor(id, zone, side, variant, touch.straight);
  const head = stage.headOnScreen();
  if (!made) effects.approach(action, at, side, reaction.hitAt, touch.straight);
  if (action.mark) sound.swing(id);
  if (action.mark && now - lastDodge > 5000 && nerve.count < 4 && Math.random() < 0.18) return dodge(side, now);

  // Parmakla çizilmediyse yırtık dokunulan yerde açılır; yer, karakter irkilmeden önce bulunur.
  const box = layer.getBoundingClientRect();
  const cloth = id === 'yirt' ? made ?? newRip(stage.cloth(at.x + box.left, at.y + box.top)) : null;

  const nerves = action.mark ? nerve.hit(now / 1000) : null;
  if (!action.mark && id !== 'yirt') nerve.soothe();
  const count = nerve.count;
  stage.react(reaction, () => {
    sound.play(id, zone, current.gender);
    if (settings.vibration) navigator.vibrate?.(action.vibration);
    const onHead = zone === 'yuz' || zone === 'kafa';
    effects.burst(pick(action.bursts, Math.random), onHead ? head.y + head.size * 2.4 : Math.max(head.y + head.size * 1.9, at.y - 80), at.x - side * head.size * 1.4, -side);
    if (action.mark) {
      effects.impact(at, id === 'sopa' || id === 'yumruk' || id === 'tekme');
      if (onHead) c.damage.hit(touch.u, touch.v, action.mark);
      else if (touch.flesh) c.bruises.hit(touch.flesh, action.mark);
      // Saçlı yere sert vurunca yumru çıkar; yüzde yalnızca sopa çıkarır.
      if (touch.spot && (id === 'sopa' || (zone === 'kafa' && (id === 'yumruk' || id === 'tekme')))) c.lumps.add(touch.spot, id === 'sopa' ? 1 : 0.75);
      if (onHead && (id === 'sopa' || id === 'yumruk')) effects.scatter(['⭐', '✨', '💫'], head.x, head.y - head.size * 0.7, 8, head.size * 1.4);
      if (!onHead) effects.scatter(['💨', '✨'], at.x, at.y, 5, head.size);
    } else if (cloth) {
      rip(cloth, at, now);
    } else if (!action.rub) {
      effects.scatter(['❤️', '💗', '💛'], at.x, at.y, 9, head.size * 1.8);
      c.damage.soothe(id === 'sarilma' ? 0.35 : 0.2);
      c.lumps.soothe(0.25);
      c.bruises.soothe(id === 'sarilma' ? 0.35 : 0.2);
    }
    c.blush = Math.min(1.6, c.blush + (reaction.blush ?? 0));
    c.tears = Math.max(c.tears, reaction.tears ?? 0);
    const full = calm.add(action.calm);
    showCalm();
    const out = stun.hit((action.stun ?? -12) * (onHead ? 1 : 0.5));
    if (out) faint();
    if (full && !out) celebrate();
    else if (out) return;
    else if (cloth) return;
    // İkinci vuruşta kesin, birinci ve üçüncüde arada bir çirkefleşir; sonra bir daha yapmaz.
    else if (nerves === 'cirkef' && (count === 2 || (now - lastTaunt > 4000 && Math.random() < 0.35))) taunt();
    else if (nerves === 'yalvar' && now - lastBeg > 5000) beg(now);
    else if (now - lastSpoke > 2600) {
      lastSpoke = now;
      const local = action.mark && !onHead && Math.random() < 0.6;
      speak(local ? pick(ZONE_LINES[zone as keyof typeof ZONE_LINES], Math.random) : dialogue.next(id, mood.current).text, action.rub ? 900 : 520);
    }
  });
}

/** Üstü yırtılır: önce küplere biner, sonra ağlar. Yırtık giysi değişene kadar kalır. */
function rip(made: Rip, at: { x: number; y: number }, now: number): void {
  current.rips = addRip(current.rips, made);
  showRips();
  void save();
  effects.scatter(made.on === 'ust' && current.look.top === 'mont' ? ['🪶', '☁️', '🤍'] : ['🧵', '✨', '🧵'], at.x, at.y, 12, 190);
  lastSpoke = now;
  speak(pick(made.on === 'alt' ? RIP_LINES.alt : RIP_LINES.ofke, Math.random), 620);
  stage.follow(GRIEF, () => {
    if (!ui.querySelector('.tepsi')) return;
    if (stage.character) stage.character.tears = 1.6;
    sound.sob(current.gender);
    lastSpoke = performance.now();
    speak(pick(RIP_LINES.uzuntu, Math.random), 200);
  });
}

/** Vuruş boşa gider: eğilir, yana kaçar ya da geriye kaykılır. */
function dodge(side: number, now: number): void {
  lastDodge = lastSpoke = now;
  stage.react(dodgeFor(Math.floor(Math.random() * 3), side), () => undefined);
  speak(pick(DODGE_LINES, Math.random), 480);
}

/** Canı yanmamış gibi yapıp dans eder ya da dalga geçer. */
function taunt(): void {
  lastTaunt = performance.now();
  // Aynı hareket üst üste gelmez.
  const rest = TAUNTS.filter((t) => t !== shown);
  shown = (Math.random() < 0.4 && rest.find((t) => t.name === 'tukur')) || pick(rest, Math.random);
  const { data, music, event } = shown;
  stage.follow(data, () => {
    if (!ui.querySelector('.tepsi')) return; // oyundan çıkılmış
    if (music) sound.dance(data.duration);
    if (event?.what === 'tukuruk') sound.hawk();
    lastSpoke = performance.now();
    if (!event) return speak(pick(TAUNT_LINES, Math.random), 80);
    window.setTimeout(() => {
      if (!stage.playing(data) || !ui.querySelector('.tepsi')) return; // araya vuruş girdi
      const head = stage.headOnScreen();
      if (event.what === 'tukuruk') {
        sound.spit();
        stage.spit(() => {
          sound.splat();
          if (settings.vibration) navigator.vibrate?.(35);
        });
      } else {
        sound.gas();
        effects.scatter(['💨', '💨'], head.x, head.y + head.size * 4.2, 9, head.size * 2.2);
      }
      speak(pick(event.what === 'tukuruk' ? SPIT_LINES : GAS_LINES, Math.random), 650);
    }, event.at * 1000);
  });
}

/** Dayanacak hâli kalmaz: diz çöker ya da ellerini birleştirip yalvarır. */
function beg(now: number): void {
  lastBeg = now;
  mood.apply({ pismanlik: 60, ofke: -50 });
  stage.mood = mood.current;
  stage.follow(pick(BEGS, Math.random), () => {
    if (!ui.querySelector('.tepsi')) return;
    if (stage.character) stage.character.tears = 1.4;
    lastSpoke = performance.now();
    speak(pick(BEG_LINES, Math.random), 250);
  });
}

function faint(): void {
  window.clearTimeout(balloonTimer);
  ui.querySelector('.balon')?.classList.remove('acik');
  sound.slump();
  stage.knockOut(() => {
    sound.thud();
    if (settings.vibration) navigator.vibrate?.([120]);
    const head = stage.headOnScreen();
    effects.scatter(['💨'], head.x, head.y + head.size, 7, head.size * 2);
    stopHalo = effects.halo(() => stage.headOnScreen());
  }, () => {
    endFaint();
    stage.character?.damage.soothe(0.3);
    stage.character?.bruises.soothe(0.3);
    mood.apply({ pismanlik: 20 });
    stage.mood = mood.current;
    lastSpoke = performance.now();
    speak(pick(WAKE_LINES, Math.random), 100);
  });
}

function endFaint(): void {
  stopHalo();
  stopHalo = () => {};
  if (stage.fainted) stage.recover();
}

function speak(text: string, delay: number): void {
  window.clearTimeout(balloonTimer);
  balloonTimer = window.setTimeout(() => {
    const balloon = ui.querySelector('.balon');
    if (!balloon) return;
    balloon.textContent = text;
    balloon.classList.add('acik');
    const seconds = Math.min(4, 0.6 + text.length * 0.055); // okuma süresi
    balloonTimer = window.setTimeout(() => balloon.classList.remove('acik'), seconds * 1000 + 700);
  }, delay);
}

function showCalm(): void {
  const bar = ui.querySelector<HTMLElement>('.sakin i');
  if (!bar) return;
  bar.style.width = `${calm.value}%`;
  bar.parentElement!.setAttribute('aria-valuenow', String(Math.round(calm.value)));
}

function celebrate(): void {
  sound.celebrate();
  const head = stage.headOnScreen();
  effects.scatter(['🎉', '🌿', '✨', '💛'], head.x, head.y + head.size, 18, head.size * 3);
  lastSpoke = performance.now();
  mood.apply({ nese: 60, ofke: -60 });
  speak(pick(CALM_LINES, Math.random), 200);
  window.setTimeout(() => {
    calm.reset();
    showCalm();
  }, 2600);
}

// --- Ayarlar ----------------------------------------------------------------

function settingsScreen(): void {
  const row = (id: 'effects' | 'vibration', label: string) =>
    `<label class="onay"><input type="checkbox" data-ayar="${id}" ${settings[id] ? 'checked' : ''}><span>${label}</span></label>`;
  screen(`${back}
    <div class="alt"><section class="kart">
      <h2>Ayarlar</h2>
      ${row('effects', 'Ses efektleri')}${row('vibration', 'Titreşim')}
      <p>Özgün fotoğrafın saklanmaz. Karaktere oturtulan yüz ve çektiğin mekân yalnızca bu cihazda kalır.</p>
      <button class="dugme" id="sil" ${hasSaved ? '' : 'disabled'}>Kayıtlı yüzü sil</button>
    </section></div>`);
  ui.querySelectorAll<HTMLInputElement>('[data-ayar]').forEach((box) => box.addEventListener('change', () => {
    settings[box.dataset.ayar as 'effects' | 'vibration'] = box.checked;
    sound.effects = settings.effects;
    saveSettings(settings);
  }));
  on('#geri', home);
  on('#sil', async (b) => {
    await deleteCharacter();
    hasSaved = false;
    source = { style: 0 };
    wear(bakeDefault(DEFAULT_FACES[0], current.gender));
    b.textContent = 'Yüz silindi';
    (b as HTMLButtonElement).disabled = true;
  });
}

// --- Açılış -----------------------------------------------------------------

async function start(): Promise<void> {
  if (settings.place === 'foto') {
    try {
      const photo = await loadPlacePhoto();
      if (photo) placePhoto = await openPhoto(photo);
    } catch (error) {
      console.warn('Mekân fotoğrafı açılamadı', error);
    }
    enterPlace(placePhoto ? 'foto' : 'oda');
  }
  const saved = await loadCharacter().catch(() => undefined);
  if (saved) {
    current.gender = saved.gender;
    current.skin = saved.skin;
    current.shape = validShape(saved.shape, headPoints(saved.gender, 1)) ? saved.shape : null;
    current.look = repairLook(saved.look ?? { hairColor: saved.hair }, saved.gender);
    current.build = saved.build ?? defaultBuild(saved.gender);
    current.rips = validRips(saved.rips);
    current.face = await openPhoto(saved.face);
    hasSaved = true;
  }
  await stage.show(current.gender);
  if (saved) dress();
  else {
    source = { style: 0 };
    wear(bakeDefault(DEFAULT_FACES[0], current.gender));
  }
  home();
  $('#yukleniyor').classList.add('bitti');
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('İnternetsiz kullanım açılamadı', e));
  }
}

start().catch((error) => {
  console.error(error);
  $('#yukleniyor span').textContent = 'Oyun açılamadı. Sayfayı yenile.';
});
