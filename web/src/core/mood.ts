export type MoodName = 'kizgin' | 'pisman' | 'neseli' | 'alayci';

export interface MoodValues {
  ofke: number;
  pismanlik: number;
  nese: number;
}

const REST: MoodValues = { ofke: 20, pismanlik: 15, nese: 30 };
const HALF_LIFE_SECONDS = 9;
const STRONG = 48;

const clamp = (v: number) => Math.min(100, Math.max(0, v));

/** Karakterin duygusu. Etkileşimlerle değişir, zamanla sakin hâle döner. */
export class Mood {
  values: MoodValues = { ...REST };

  apply(change: Partial<MoodValues>): void {
    for (const key of Object.keys(change) as (keyof MoodValues)[]) {
      this.values[key] = clamp(this.values[key] + (change[key] ?? 0));
    }
  }

  update(seconds: number): void {
    const keep = Math.pow(0.5, seconds / HALF_LIFE_SECONDS);
    for (const key of Object.keys(REST) as (keyof MoodValues)[]) {
      this.values[key] = REST[key] + (this.values[key] - REST[key]) * keep;
    }
  }

  /** Baskın duygu. Hiçbiri güçlü değilse karakter alaycıdır. */
  get current(): MoodName {
    const { ofke, pismanlik, nese } = this.values;
    const top = Math.max(ofke, pismanlik, nese);
    if (top < STRONG) return 'alayci';
    if (top === nese) return 'neseli';
    return top === pismanlik ? 'pisman' : 'kizgin';
  }
}

/** Kafaya alınan darbelerin sersemliği. Dolunca karakter bayılır, vurulmazsa kendiliğinden geçer. */
export class Stun {
  value = 0;

  /** Bu darbeyle bayıldıysa true döner ve sıfırlanır. */
  hit(amount: number): boolean {
    this.value = clamp(this.value + amount);
    if (this.value < 100) return false;
    this.value = 0;
    return true;
  }

  update(seconds: number): void {
    this.value = clamp(this.value - seconds * 2.5);
  }
}

/**
 * Karakterin direnci. İlk birkaç vuruşta çirkefleşir, sonra susar, vurmaya devam edilirse yalvarır.
 * Yarım dakika vurulmazsa ya da sevilirse kendine gelir.
 */
export class Nerve {
  private hits = 0;
  private last = -Infinity;

  /** seconds: şu anki zaman. */
  hit(seconds: number): 'cirkef' | 'sessiz' | 'yalvar' {
    if (seconds - this.last > 30) this.hits = 0;
    this.last = seconds;
    this.hits++;
    return this.hits <= 3 ? 'cirkef' : this.hits <= 6 ? 'sessiz' : 'yalvar';
  }

  get count(): number {
    return this.hits;
  }

  soothe(): void {
    this.hits = Math.max(0, this.hits - 2);
  }
}

/** Oyuncunun sakinlik göstergesi. Dolunca kutlanır ve baştan başlar. */
export class Calm {
  value = 0;

  /** Gösterge bu eklemeyle dolduysa true döner. */
  add(amount: number): boolean {
    this.value = clamp(this.value + amount);
    return this.value >= 100;
  }

  reset(): void {
    this.value = 0;
  }
}
