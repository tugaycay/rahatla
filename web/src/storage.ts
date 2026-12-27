import type { Rgb } from './face/types';
import type { Look } from './core/look';
import { knownPlace, type PlaceId } from './core/places';
import type { Rip } from './core/rips';
import type { FaceShape } from './face/shape';
import type { Build, Gender } from './stage/character';

export interface SavedCharacter {
  gender: Gender;
  /** Yalnızca üretilen yüz dokusu saklanır, özgün fotoğraf saklanmaz. */
  face: Blob;
  skin: Rgb;
  /** Yüz oranları; hazır yüzlerde yoktur. */
  shape?: FaceShape | null;
  look?: Partial<Look>;
  build?: Build;
  rips?: Rip[];
  /** İlk sürümün kaydı: yalnızca saç rengi. */
  hair?: string;
}

const STORE = 'karakter';
const KEY = 'son';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('rahatla', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const request = work(db.transaction(STORE, mode).objectStore(STORE));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  } finally {
    db.close();
  }
}

export const saveCharacter = (c: SavedCharacter) => run('readwrite', (s) => s.put(c, KEY));
export const loadCharacter = () => run<SavedCharacter | undefined>('readonly', (s) => s.get(KEY));
export const deleteCharacter = () => run('readwrite', (s) => s.delete(KEY));

/** Oyuncunun arka plan için çektiği yer; yalnızca bu cihazda durur. */
export const savePlacePhoto = (photo: Blob) => run('readwrite', (s) => s.put(photo, 'mekan'));
export const loadPlacePhoto = () => run<Blob | undefined>('readonly', (s) => s.get('mekan'));
export const deletePlacePhoto = () => run('readwrite', (s) => s.delete('mekan'));

export interface Settings {
  consent: boolean;
  effects: boolean;
  vibration: boolean;
  place: PlaceId;
}

const DEFAULTS: Settings = { consent: false, effects: true, vibration: true, place: 'oda' };

export function loadSettings(): Settings {
  try {
    const saved = { ...DEFAULTS, ...JSON.parse(localStorage.getItem('rahatla-ayarlar') ?? '{}') };
    return { ...saved, place: knownPlace(saved.place) };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem('rahatla-ayarlar', JSON.stringify(settings));
  } catch {
    // Gizli sekmede kayıt kapalı olabilir; oyun kayıtsız da çalışır.
  }
}
