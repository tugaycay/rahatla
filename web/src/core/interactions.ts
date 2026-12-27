import type { MoodValues } from './mood';

export const INTERACTION_IDS = [
  'tokat', 'yumruk', 'sopa', 'terlik', 'tekme', 'kirbac', 'yirt', 'gidiklama', 'boyun', 'opme', 'sarilma',
] as const;
export type InteractionId = (typeof INTERACTION_IDS)[number];

/** Karakterin dokunulabilen bölgeleri. */
export type Zone = 'yuz' | 'kafa' | 'govde' | 'kol' | 'bacak';

export interface Interaction {
  id: InteractionId;
  label: string;
  icon: string;
  mood: Partial<MoodValues>;
  calm: number;
  /** Dokunmadan seçili alete yeniden basılırsa vurulan yer. */
  aim: Zone;
  bursts: readonly string[];
  vibration: number[];
  /** Yüzde biriken iz: kızarma, morarma ve şişme (0-1). */
  mark?: { red: number; purple: number; swell: number; size: number };
  /** Sersemletme gücü; biriktikçe karakter bayılır. */
  stun?: number;
  /** Basılı tutup sürükleyince sürer. */
  rub?: boolean;
}

export const INTERACTIONS: Record<InteractionId, Interaction> = {
  tokat: { id: 'tokat', label: 'Tokat', icon: '🖐️', aim: 'yuz', mood: { ofke: 14, pismanlik: 12, nese: -10 }, calm: 4, bursts: ['ŞAK!', 'ŞLAP!', 'PAT!'], vibration: [35], stun: 9, mark: { red: 1.3, purple: 0.14, swell: 0.18, size: 0.17 } },
  yumruk: { id: 'yumruk', label: 'Yumruk', icon: '👊', aim: 'yuz', mood: { ofke: 16, pismanlik: 16, nese: -12 }, calm: 5, bursts: ['GÜM!', 'BAM!', 'DANK!'], vibration: [60], stun: 17, mark: { red: 0.6, purple: 1, swell: 0.7, size: 0.13 } },
  sopa: { id: 'sopa', label: 'Sopa', icon: '', aim: 'kafa', mood: { ofke: 14, pismanlik: 22, nese: -12 }, calm: 7, bursts: ['BONK!', 'TOK!', 'DONK!'], vibration: [80, 30, 40], stun: 26, mark: { red: 0.6, purple: 1.25, swell: 1.1, size: 0.14 } },
  terlik: { id: 'terlik', label: 'Terlik', icon: '', aim: 'yuz', mood: { ofke: 8, pismanlik: 24, nese: -6 }, calm: 5, bursts: ['ŞAPPP!', 'ANNE TERLİĞİ!', 'ŞAP!'], vibration: [40], stun: 9, mark: { red: 1.4, purple: 0.08, swell: 0.15, size: 0.15 } },
  tekme: { id: 'tekme', label: 'Tekme', icon: '🦶', aim: 'bacak', mood: { ofke: 18, pismanlik: 10, nese: -10 }, calm: 5, bursts: ['HOPPA!', 'PAAT!', 'ZIPLA!'], vibration: [50, 40, 30], stun: 19, mark: { red: 0.7, purple: 0.85, swell: 0.6, size: 0.17 } },
  kirbac: { id: 'kirbac', label: 'Kırbaç', icon: '', aim: 'govde', mood: { ofke: 8, pismanlik: 22, nese: -8 }, calm: 5, bursts: ['ŞRAK!', 'VIJJT!', 'ÇAT!'], vibration: [20, 30, 20], stun: 9, mark: { red: 1.3, purple: 0.3, swell: 0.15, size: 0.09 } },
  yirt: { id: 'yirt', label: 'Yırt', icon: '🧥', aim: 'govde', mood: { ofke: 34, pismanlik: 42, nese: -40 }, calm: 6, bursts: ['CAAART!', 'HAAART!', 'CIIIRT!'], vibration: [20, 15, 30, 15, 60] },
  gidiklama: { id: 'gidiklama', label: 'Gıdıkla', icon: '', aim: 'govde', mood: { ofke: -6, nese: 12 }, calm: 2, bursts: ['HAHAHA!', 'HİHİHİ!'], vibration: [12, 20, 12], rub: true },
  boyun: { id: 'boyun', label: 'Boyun', icon: '🤏', aim: 'kafa', mood: { ofke: -5, nese: 11 }, calm: 2, bursts: ['KIH KIH!', 'HİHİ!'], vibration: [12, 20, 12], rub: true },
  opme: { id: 'opme', label: 'Öp', icon: '💋', aim: 'yuz', mood: { ofke: -20, pismanlik: 6, nese: 20 }, calm: 5, bursts: ['MUCK!', 'CUK!'], vibration: [15] },
  sarilma: { id: 'sarilma', label: 'Sarıl', icon: '🤗', aim: 'govde', mood: { ofke: -30, pismanlik: 8, nese: 24 }, calm: 8, bursts: ['OHHH!', 'MİS GİBİ!'], vibration: [80] },
};
