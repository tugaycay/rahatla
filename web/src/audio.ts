import type { InteractionId, Zone } from './core/interactions';
import type { Gender } from './stage/character';

/** Ünlülerin ses yolundaki üç tınlaması (Hz). Karakterin insan gibi duyulmasını bunlar sağlar. */
const VOWELS: Record<string, readonly [number, number, number]> = {
  a: [800, 1250, 2600], e: [500, 1850, 2550], ı: [400, 1400, 2400], i: [300, 2250, 3000],
  o: [480, 850, 2500], ö: [430, 1550, 2300], u: [330, 750, 2300], ü: [300, 1750, 2200],
};

interface Cry {
  at: number;
  length: number;
  pitch: readonly [number, number, number];
  vowel: readonly [string, string];
  volume: number;
  breath?: number;
}

/** Bütün sesler telefonda üretilir; indirilecek ses dosyası yoktur. */
export class Sound {
  private context: BaseAudioContext | null = null;
  private out!: AudioNode;
  private noise!: AudioBuffer;
  effects = true;

  /** Tarayıcılar sesi ancak bir dokunuştan sonra açar. */
  unlock(): void {
    if (!this.context) this.attach(new AudioContext({ latencyHint: 'interactive' }));
    const live = this.context as AudioContext;
    if (live.state !== 'running') void live.resume();
  }

  /** Ses zincirini kurar: doygunluk, kısa oda yankısı, sınırlayıcı. */
  attach(c: BaseAudioContext): void {
    this.context = c;
    const input = c.createGain();
    const drive = c.createWaveShaper();
    drive.curve = Float32Array.from({ length: 1025 }, (_, i) => Math.tanh(((i - 512) / 512) * 1.6) / Math.tanh(1.6));
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -8;
    limiter.ratio.value = 8;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.12;
    const room = c.createConvolver();
    const rate = c.sampleRate;
    const echo = c.createBuffer(2, Math.floor(rate * 0.45), rate);
    for (let k = 0; k < 2; k++) {
      const data = echo.getChannelData(k);
      let low = 0;
      for (let i = 0; i < data.length; i++) {
        low += ((Math.random() * 2 - 1) - low) * 0.35;
        data[i] = low * Math.exp((-i / rate) * 15) * (i < rate * 0.008 ? 0 : 1);
      }
    }
    room.buffer = echo;
    const wet = c.createGain();
    wet.gain.value = 0.22;
    input.connect(drive).connect(limiter);
    drive.connect(room).connect(wet).connect(limiter);
    limiter.connect(c.destination);
    this.out = input;
    this.noise = c.createBuffer(1, rate * 2, rate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /** Süzülmüş gürültü: şaklama, hava, kumaş. */
  private hiss(at: number, length: number, from: number, to: number, volume: number, q = 0.8, attack = 0.001): void {
    const c = this.context!;
    const source = c.createBufferSource();
    source.buffer = this.noise;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(length, attack + 0.01));
    source.connect(filter).connect(gain).connect(this.out);
    source.start(at, Math.random(), length + 0.05);
  }

  /** Perdesi düşen gövde sesi: gümleme, tok tahta sesi. */
  private thump(at: number, length: number, from: number, to: number, volume: number, type: OscillatorType = 'sine'): void {
    const c = this.context!;
    const osc = c.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(this.out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  /** Yumuşak çan: kutlama ve düğmeler. */
  private bell(at: number, note: number, volume: number, length = 0.9): void {
    [1, 2.76, 5.4].forEach((n, i) => this.thump(at, length / (1 + i * 1.6), note * n, note * n * 0.999, volume / (1 + i * 3)));
  }

  /** İnsan sesine benzer çığlık, inleme veya hece. */
  private voice({ at, length, pitch, vowel, volume, breath = 0.12 }: Cry): void {
    const c = this.context!;
    const end = at + length;
    const throat = c.createGain();
    throat.gain.value = 1;
    const shift = (pitch[0] + pitch[1]) / 2 > 260 ? 1.16 : 1; // kadın sesinde ses yolu daha kısa
    const saw = c.createOscillator();
    saw.type = 'sawtooth';
    saw.frequency.setValueAtTime(pitch[0], at);
    saw.frequency.linearRampToValueAtTime(pitch[1], at + length * 0.3);
    saw.frequency.linearRampToValueAtTime(pitch[2], end);
    const shake = c.createOscillator();
    shake.frequency.value = 5.5 + Math.random() * 2;
    const depth = c.createGain();
    depth.gain.value = pitch[1] * 0.022;
    shake.connect(depth).connect(saw.frequency);
    const soft = c.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 2600;
    saw.connect(soft).connect(throat);
    const air = c.createBufferSource();
    air.buffer = this.noise;
    const airGain = c.createGain();
    airGain.gain.value = breath;
    air.connect(airGain).connect(throat);
    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.linearRampToValueAtTime(volume, at + Math.min(0.025, length * 0.25));
    gain.gain.setValueAtTime(volume, at + length * 0.5);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    const start = VOWELS[vowel[0]], stop = VOWELS[vowel[1]];
    [1, 0.6, 0.28].forEach((level, i) => {
      const band = c.createBiquadFilter();
      band.type = 'bandpass';
      band.Q.value = [6, 9, 10][i];
      band.frequency.setValueAtTime(start[i] * shift, at);
      band.frequency.linearRampToValueAtTime(stop[i] * shift, end);
      const mix = c.createGain();
      mix.gain.value = level * 2.4;
      throat.connect(band).connect(mix).connect(gain);
    });
    gain.connect(this.out);
    for (const s of [saw, shake]) {
      s.start(at);
      s.stop(end + 0.03);
    }
    air.start(at, Math.random(), length + 0.03);
  }

  /** Darbeye verilen sözsüz tepki. */
  private groan(at: number, gender: Gender, strength: number): void {
    const base = (gender === 'kadin' ? 290 : 155) * (0.92 + Math.random() * 0.16);
    const kinds: Omit<Cry, 'at' | 'volume'>[] = [
      { length: 0.34, pitch: [base * 1.25, base * 1.7, base * 0.95], vowel: ['a', 'a'] },
      { length: 0.3, pitch: [base * 1.3, base * 1.2, base * 0.75], vowel: ['ö', 'u'], breath: 0.35 },
      { length: 0.42, pitch: [base * 1.1, base * 1.9, base * 1.1], vowel: ['a', 'ı'] },
      { length: 0.26, pitch: [base * 1.5, base * 1.6, base * 1.1], vowel: ['e', 'i'] },
    ];
    this.voice({ at, volume: 0.3 * strength, ...kinds[Math.floor(Math.random() * kinds.length)] });
  }

  private laugh(at: number, gender: Gender, count: number, vowel: string): void {
    const base = (gender === 'kadin' ? 330 : 185) * (0.95 + Math.random() * 0.15);
    for (let i = 0; i < count; i++) {
      const pitch = base * (1.45 - i * 0.05 + Math.random() * 0.1);
      const start = at + i * 0.135;
      this.hiss(start - 0.03, 0.05, 1700, 1300, 0.07, 1, 0.02); // "h"
      this.voice({ at: start, length: 0.1, pitch: [pitch, pitch * 1.06, pitch * 0.86], vowel: [vowel, vowel], volume: 0.36, breath: 0.25 });
    }
  }

  play(id: InteractionId, zone: Zone, gender: Gender): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime + 0.005;
    const v = 0.9 + Math.random() * 0.22;
    const dull = zone === 'govde' || zone === 'bacak' ? 0.6 : 1; // kumaş sesi boğar
    switch (id) {
      case 'tokat':
        this.hiss(t, 0.012, 4200 * v, 3000, 5 * dull, 0.5);
        this.hiss(t + 0.004, 0.085, 1700 * v * dull, 750, 5.5, 0.9);
        this.hiss(t + 0.013, 0.05, 2600 * v, 1500, 2 * dull, 0.7);
        this.thump(t, 0.09, 260 * v, 130, 0.5);
        this.groan(t + 0.11, gender, 0.8);
        break;
      case 'terlik':
        this.hiss(t, 0.014, 3000 * v, 2100, 4.5, 0.5);
        this.hiss(t + 0.005, 0.13, 1050 * v, 480, 6, 1.2);
        this.thump(t, 0.12, 330 * v, 150, 0.8, 'triangle');
        this.hiss(t + 0.055, 0.05, 1500 * v, 900, 1.8, 1);
        this.groan(t + 0.13, gender, 0.85);
        break;
      case 'yumruk':
        this.thump(t, 0.2, 165 * v, 46, 1.7);
        this.thump(t, 0.07, 420 * v, 120, 0.7, 'triangle');
        this.hiss(t, 0.05, 900 * v, 350, 1.6, 0.6);
        this.hiss(t, 0.01, 3200, 2200, 0.9 * dull, 0.6);
        this.groan(t + 0.1, gender, 1);
        break;
      case 'sopa': {
        // Tahta sesi: kısa, uyumsuz üç tınlama
        const wood = (zone === 'kafa' || zone === 'yuz' ? 620 : 430) * v;
        this.hiss(t, 0.008, 3800, 2600, 1.6, 0.6);
        this.thump(t, 0.13, wood, wood * 0.97, 1.1);
        this.thump(t, 0.08, wood * 2.42, wood * 2.38, 0.6);
        this.thump(t, 0.045, wood * 4.1, wood * 4, 0.3);
        this.thump(t, 0.16, 150, 55, 1.1);
        if (zone === 'kafa' || zone === 'yuz') [0, 0.13, 0.26].forEach((d, i) => this.bell(t + 0.42 + d, 1900 + i * 240, 0.05, 0.25));
        this.groan(t + 0.12, gender, 1.05);
        break;
      }
      case 'tekme':
        this.thump(t, 0.24, 140 * v, 42, 1.8);
        this.hiss(t, 0.09, 620 * v, 240, 1.8, 0.7);
        this.hiss(t + 0.03, 0.12, 2200, 900, 0.35, 0.6);
        this.groan(t + 0.1, gender, 1);
        break;
      case 'kirbac':
        this.hiss(t, 0.006, 7000, 5000, 6, 0.4);
        this.hiss(t + 0.002, 0.045, 3600 * v, 1500, 6, 0.5);
        this.hiss(t + 0.03, 0.22, 2400, 600, 0.35, 0.8);
        this.thump(t, 0.05, 300, 120, 0.5);
        this.groan(t + 0.12, gender, 0.95);
        break;
      case 'yirt': {
        // Kumaş yırtılması: giderek sıklaşan çıtırtılar
        let at = t;
        for (let i = 0; i < 26; i++) {
          this.hiss(at, 0.016 + Math.random() * 0.014, 2600 + i * 90 + Math.random() * 900, 1500, 1.6 + Math.random() * 2.2, 0.7);
          at += 0.021 - i * 0.0004 + Math.random() * 0.006;
        }
        this.hiss(t, 0.5, 1500, 3400, 1.1, 0.8, 0.05);
        this.groan(t + 0.55, gender, 1.1);
        break;
      }
      case 'gidiklama':
        this.laugh(t + 0.05, gender, 5 + Math.floor(Math.random() * 3), Math.random() < 0.6 ? 'a' : 'e');
        break;
      case 'boyun':
        this.laugh(t + 0.05, gender, 4 + Math.floor(Math.random() * 2), 'i');
        break;
      case 'opme':
        this.hiss(t, 0.09, 1300, 2600, 0.45, 6, 0.06);
        this.hiss(t + 0.1, 0.018, 2300, 1500, 1.5, 1.5);
        this.thump(t + 0.1, 0.05, 520, 1250, 0.35);
        this.voice({ at: t + 0.42, length: 0.45, pitch: gender === 'kadin' ? [300, 400, 330] : [160, 220, 175], vowel: ['o', 'o'], volume: 0.26, breath: 0.2 });
        break;
      case 'sarilma': {
        this.hiss(t, 0.32, 500, 900, 0.3, 0.6, 0.12);
        const low = gender === 'kadin' ? 270 : 140;
        this.voice({ at: t + 0.15, length: 0.9, pitch: [low * 1.35, low * 1.25, low * 0.9], vowel: ['o', 'u'], volume: 0.3, breath: 0.35 });
        [392, 494, 587].forEach((f, i) => this.bell(t + 0.3 + i * 0.1, f, 0.09, 1.1));
        break;
      }
    }
  }

  /** Aletin havadaki sesi, darbeden hemen önce. */
  swing(id: InteractionId): void {
    if (!this.effects || !this.context) return;
    const heavy = id === 'sopa' || id === 'tekme';
    this.hiss(this.context.currentTime, 0.14, heavy ? 350 : 600, heavy ? 1100 : 2100, 0.4, 1.4, 0.07);
  }

  /** Düşerken inen ıslık. */
  slump(): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime + 1.2;
    this.thump(t, 0.75, 1250, 260, 0.28);
  }

  /** Yere çarpma ve ardından kuş sesleri. */
  thud(): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime;
    this.thump(t, 0.38, 110, 36, 2);
    this.hiss(t, 0.16, 420, 160, 2, 0.6);
    this.thump(t + 0.2, 0.2, 95, 40, 0.8);
    for (let i = 0; i < 9; i++) {
      const at = t + 0.7 + i * 0.34 + Math.random() * 0.1;
      this.thump(at, 0.09, 2500 + Math.random() * 500, 3500, 0.09);
      this.thump(at + 0.1, 0.08, 3100, 2500, 0.07);
    }
  }

  /** Dalga geçme dansının kısa, oynak ezgisi. */
  dance(seconds: number): void {
    if (!this.effects || !this.context) return;
    const now = this.context.currentTime + 0.03;
    const step = 0.125;
    const tune = [0, 0, 4, 5, 7, 5, 4, 1, 0, 1, 4, 1, 0, -2, 0, -99];
    for (let i = 0; i * step < seconds - 0.1; i++) {
      const at = now + i * step;
      const note = tune[i % tune.length];
      if (note > -50) this.thump(at, 0.16, 587 * 2 ** (note / 12), 585 * 2 ** (note / 12), 0.10, 'triangle');
      if (i % 4 === 0) this.thump(at, 0.16, 150, 58, 0.55);
      if (i % 4 === 2 || i % 8 === 3) this.hiss(at, 0.06, 2600, 1800, 0.22, 1.2);
    }
  }

  /** Tükürme: kısa üfleme ve ekrana şap diye yapışma. */
  spit(): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime;
    this.hiss(t, 0.07, 3400, 1500, 2.6, 0.8);
    this.thump(t, 0.05, 420, 160, 0.5, 'triangle');
  }

  /** Tükürmeden önce boğazdan balgam çekme: hırıltılı, titrek ses. */
  hawk(): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime + 0.08;
    for (let i = 0; i < 17; i++) {
      const at = t + i * 0.034 + Math.random() * 0.008, rise = i / 17;
      this.hiss(at, 0.036, 620 + rise * 700, 420 + rise * 500, 0.5 + rise * 0.7, 2.4);
      this.thump(at, 0.03, 120 + rise * 50, 80, 0.28, 'sawtooth');
    }
  }

  /** Tükürüğün cama çarpması: ıslak şap, ardından seken damlalar. */
  splat(): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime;
    this.thump(t, 0.09, 300, 80, 0.9, 'sine');
    this.hiss(t, 0.12, 1500, 420, 2.2, 1.3);
    for (let i = 0; i < 5; i++) this.thump(t + 0.09 + i * 0.05 + Math.random() * 0.03, 0.03, 700 + Math.random() * 500, 380, 0.16, 'sine');
  }

  /** Çizgi film gaz sesi: pırpır eden alçak ses. */
  gas(): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime;
    for (let i = 0, at = t; at < t + 0.62; i++, at += 0.017 + 0.012 * (i / 36) + Math.random() * 0.004) this.thump(at, 0.028, 175 - i * 1.6 + Math.random() * 26, 90, 0.75, 'sawtooth');
  }

  /** Hıçkırarak ağlama. */
  sob(gender: Gender): void {
    if (!this.effects || !this.context) return;
    const t = this.context.currentTime + 0.5;
    const p = gender === 'kadin' ? 330 : 185;
    for (let i = 0; i < 4; i++) this.voice({ at: t + i * 0.56, length: 0.34, pitch: [p * 1.2, p * 1.32, p * 0.85], vowel: ['u', 'u'], volume: 0.2, breath: 0.4 });
  }

  celebrate(): void {
    if (!this.effects || !this.context) return;
    const now = this.context.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => this.bell(now + i * 0.09, f, 0.16));
  }

  tap(): void {
    if (this.effects && this.context) this.bell(this.context.currentTime, 740, 0.07, 0.12);
  }
}
