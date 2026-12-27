import type { InteractionId } from './interactions';
import type { MoodName } from './mood';
import type { Random } from './random';

export interface Line {
  /** Hangi etkileşimin repliği; "genel" her yerde kullanılabilir. */
  on: InteractionId | 'genel';
  mood: MoodName;
  text: string;
}

const MEMORY = 8;

/** Duruma uyan replikleri seçer ve son söylenenleri tekrarlamaz. */
export class Dialogue {
  private recent: string[] = [];

  constructor(private readonly lines: readonly Line[], private readonly random: Random = Math.random) {}

  next(on: InteractionId, mood: MoodName): Line {
    const fresh = this.lines.filter((l) => !this.recent.includes(l.text));
    const weights = fresh.map((l) => {
      const place = l.on === on ? 4 : l.on === 'genel' ? 1 : 0;
      return place * (l.mood === mood ? 4 : 1);
    });
    const total = weights.reduce((a, b) => a + b, 0);
    let ticket = this.random() * total;
    let index = weights.findIndex((w) => (ticket -= w) < 0);
    if (index < 0) index = weights.findLastIndex((w) => w > 0);
    const line = fresh[index];
    this.recent.push(line.text);
    if (this.recent.length > MEMORY) this.recent.shift();
    return line;
  }
}
