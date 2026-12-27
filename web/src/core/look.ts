/** Karakterin görünüşü. Kimlikler kayıtta tutulduğu için değiştirilmemelidir. */
export const HAIR_STYLES = [
  { id: 'kisa', name: 'Kısa' }, { id: 'tepesi', name: 'Tepesi açık' }, { id: 'seyrek', name: 'Seyrek' }, { id: 'asker', name: 'Asker tıraşı' },
  { id: 'kivircik', name: 'Kıvırcık' }, { id: 'afro', name: 'Afro' }, { id: 'kabarik', name: 'Kabarık' }, { id: 'yanlar', name: 'Yanlar kısa' },
  { id: 'horoz', name: 'Horoz ibiği' }, { id: 'kut', name: 'Küt' }, { id: 'uzun', name: 'Uzun' }, { id: 'dalgali', name: 'Dalgalı uzun' },
  { id: 'atkuyrugu', name: 'At kuyruğu' }, { id: 'topuz', name: 'Topuz' }, { id: 'yok', name: 'Saçsız' },
] as const;
export type HairStyle = (typeof HAIR_STYLES)[number]['id'];

export const BEARDS = [
  { id: 'yok', name: 'Yok' }, { id: 'kirli', name: 'Kirli sakal' }, { id: 'biyik', name: 'Bıyık' }, { id: 'pos', name: 'Pos bıyık' },
  { id: 'keci', name: 'Keçi sakalı' }, { id: 'cember', name: 'Çember sakal' }, { id: 'cene', name: 'Çene sakalı' },
  { id: 'tam', name: 'Tam sakal' }, { id: 'uzunsakal', name: 'Uzun sakal' },
] as const;
export type Beard = (typeof BEARDS)[number]['id'];

export const TOPS = [
  { id: 'tisort', name: 'Tişört' }, { id: 'atlet', name: 'Atlet' }, { id: 'polo', name: 'Polo' }, { id: 'gomlek', name: 'Gömlek' },
  { id: 'kazak', name: 'Kazak' }, { id: 'kapusonlu', name: 'Kapüşonlu' }, { id: 'takim', name: 'Takım elbise' }, { id: 'mont', name: 'Şişme mont' }, { id: 'deri', name: 'Deri ceket' },
] as const;
export type Top = (typeof TOPS)[number]['id'];

export const PATTERNS = [
  { id: 'duz', name: 'Düz' }, { id: 'cizgili', name: 'Çizgili' }, { id: 'bant', name: 'Bantlı' },
  { id: 'reglan', name: 'Reglan' }, { id: 'ekose', name: 'Ekose' }, { id: 'puantiye', name: 'Puantiye' },
] as const;
export type Pattern = (typeof PATTERNS)[number]['id'];

/** kumas: 0 kot, 1 düz kumaş, 2 eşofman. */
export const PANTS = [
  { id: 'kot', name: 'Kot', color: '#3d5a80', kumas: 0, kesim: 'uzun' }, { id: 'siyah-kot', name: 'Siyah kot', color: '#2b2d33', kumas: 0, kesim: 'uzun' },
  { id: 'bej', name: 'Kumaş', color: '#b99a6b', kumas: 1, kesim: 'uzun' }, { id: 'esofman', name: 'Eşofman', color: '#4a4e57', kumas: 2, kesim: 'uzun' },
  { id: 'kot-sort', name: 'Kot şort', color: '#5f83ad', kumas: 0, kesim: 'sort' }, { id: 'sort', name: 'Spor şort', color: '#c9485b', kumas: 2, kesim: 'sort' },
  { id: 'etek', name: 'Etek', color: '#2f3a40', kumas: 1, kesim: 'etek' },
] as const;
export type Pants = (typeof PANTS)[number]['id'];

export const GLASSES = [
  { id: 'yok', name: 'Yok' }, { id: 'gozluk', name: 'Gözlük' }, { id: 'gunes', name: 'Güneş gözlüğü' },
] as const;
export type Glasses = (typeof GLASSES)[number]['id'];

export const HAIR_COLORS = ['#2a1a12', '#6b4326', '#c79a55', '#9b9b9b', '#a33b22', '#3f7f8c'] as const;
export const SHIRT_COLORS = ['#3f78b5', '#c9485b', '#f0ebe0', '#2f3a40', '#3d8f6d', '#e0a030'] as const;
export const PANTS_COLORS = ['#3d5a80', '#2b2d33', '#b99a6b', '#4a4e57', '#6b3f3a', '#4f6b4a'] as const;

export interface Look {
  hair: HairStyle;
  hairColor: string;
  beard: Beard;
  beardColor: string;
  top: Top;
  pattern: Pattern;
  shirtColor: string;
  pants: Pants;
  pantsColor: string;
  glasses: Glasses;
}
export type LookColor = 'hairColor' | 'beardColor' | 'shirtColor' | 'pantsColor';

export function defaultLook(gender: 'erkek' | 'kadin'): Look {
  return gender === 'erkek'
    ? { hair: 'kisa', hairColor: HAIR_COLORS[0], beard: 'yok', beardColor: HAIR_COLORS[0], top: 'tisort', pattern: 'bant', shirtColor: SHIRT_COLORS[0], pants: 'kot', pantsColor: PANTS[0].color, glasses: 'yok' }
    : { hair: 'kut', hairColor: HAIR_COLORS[1], beard: 'yok', beardColor: HAIR_COLORS[1], top: 'tisort', pattern: 'cizgili', shirtColor: SHIRT_COLORS[1], pants: 'siyah-kot', pantsColor: PANTS[1].color, glasses: 'yok' };
}

/** Eski veya bozuk kayıttaki tanınmayan değerleri varsayılanla değiştirir. */
export function repairLook(saved: Partial<Look> | undefined, gender: 'erkek' | 'kadin'): Look {
  const base = defaultLook(gender);
  if (!saved) return base;
  const known = <T extends { id: string }>(list: readonly T[], id: string | undefined, other: string) =>
    (list.some((x) => x.id === id) ? id : other) as T['id'];
  const color = (value: string | undefined, other: string) => (/^#[0-9a-f]{6}$/i.test(value ?? '') ? value! : other);
  const pants = known(PANTS, saved.pants, base.pants);
  const hairColor = color(saved.hairColor, base.hairColor);
  return {
    hair: known(HAIR_STYLES, saved.hair, base.hair), hairColor,
    beard: known(BEARDS, saved.beard, base.beard), beardColor: color(saved.beardColor, hairColor),
    top: known(TOPS, saved.top, base.top), pattern: known(PATTERNS, saved.pattern, base.pattern), shirtColor: color(saved.shirtColor, base.shirtColor),
    pants, pantsColor: color(saved.pantsColor, PANTS.find((p) => p.id === pants)!.color),
    glasses: known(GLASSES, saved.glasses, base.glasses),
  };
}
