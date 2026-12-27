import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Lumps } from '../src/stage/lumps';
import { addRip, MAX_RIPS, ripBetween, validRips } from '../src/core/rips';
import { Dialogue } from '../src/core/dialogue';
import { INTERACTION_IDS } from '../src/core/interactions';
import { BEG_LINES, DODGE_LINES, GAS_LINES, LINES, MISS_LINES, SPIT_LINES, RIP_LINES, TAUNT_LINES, WAKE_LINES, ZONE_LINES } from '../src/core/lines';
import { defaultLook, repairLook } from '../src/core/look';
import { guessHair } from '../src/face/hair';
import { Damage } from '../src/stage/damage';
import { BEGS, dodgeFor, reactionFor, TAUNTS } from '../src/stage/reactions';
import { Calm, Mood, Nerve, Stun } from '../src/core/mood';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

describe('replikler', () => {
  it('son 8 replik tekrar etmez ve replik etkileşime uyar', () => {
    const dialogue = new Dialogue(LINES, seeded(7));
    const moods = ['kizgin', 'pisman', 'neseli', 'alayci'] as const;
    const said: string[] = [];
    for (let i = 0; i < 3000; i++) {
      const on = INTERACTION_IDS[i % INTERACTION_IDS.length];
      const line = dialogue.next(on, moods[i % 4]);
      expect([on, 'genel']).toContain(line.on);
      expect(said.slice(-8)).not.toContain(line.text);
      said.push(line.text);
    }
    expect(new Set(said).size).toBe(LINES.length);
  });

  it('aynı replik iki kez yazılmamış ve balona sığacak uzunlukta', () => {
    expect(new Set(LINES.map((l) => l.text)).size).toBe(LINES.length);
    for (const t of [...LINES.map((l) => l.text), ...MISS_LINES, ...WAKE_LINES, ...TAUNT_LINES, ...RIP_LINES.ofke, ...RIP_LINES.alt, ...RIP_LINES.uzuntu, ...DODGE_LINES, ...SPIT_LINES, ...GAS_LINES, ...BEG_LINES, ...Object.values(ZONE_LINES).flat()]) expect(t.length).toBeLessThanOrEqual(70);
  });

  it('duyguya uyan replikleri belirgin biçimde daha sık seçer', () => {
    const dialogue = new Dialogue(LINES, seeded(3));
    let match = 0;
    for (let i = 0; i < 1000; i++) if (dialogue.next('opme', 'neseli').mood === 'neseli') match++;
    expect(match).toBeGreaterThan(400);
  });
});

describe('duygu', () => {
  it('sınırlar içinde kalır, baskın duyguyu söyler, zamanla sakinleşir', () => {
    const mood = new Mood();
    expect(mood.current).toBe('alayci');
    for (let i = 0; i < 20; i++) mood.apply({ ofke: 15, nese: -10 });
    expect(mood.values.ofke).toBe(100);
    expect(mood.values.nese).toBe(0);
    expect(mood.current).toBe('kizgin');
    mood.update(60);
    expect(mood.current).toBe('alayci');
  });

  it('hızlı darbeler bayıltır, ara verilirse sersemlik geçer', () => {
    const stun = new Stun();
    let hits = 1;
    while (!stun.hit(17)) hits++;
    expect(hits).toBe(6);
    expect(stun.value).toBe(0);
    for (let i = 0; i < 30; i++) {
      expect(stun.hit(17)).toBe(false);
      stun.update(8);
    }
  });

  it('sakinlik göstergesi dolunca haber verir', () => {
    const calm = new Calm();
    expect(calm.add(99)).toBe(false);
    expect(calm.add(10)).toBe(true);
    expect(calm.value).toBe(100);
    calm.reset();
    expect(calm.value).toBe(0);
  });
});

describe('hareketler', () => {
  it('her alet her bölgede, iki yönde ve üç çeşitte geçerli bir tepki verir', () => {
    for (const id of INTERACTION_IDS) for (const zone of ['yuz', 'kafa', 'govde', 'kol', 'bacak'] as const) {
      for (const side of [1, -1] as const) for (const variant of [0, 1, 2]) {
        const r = reactionFor(id, zone, side, variant);
        expect(r.hitAt).toBeLessThan(r.duration);
        r.keys.forEach((k, i) => expect(k.at).toBeGreaterThanOrEqual(i ? r.keys[i - 1].at : 0));
        expect(r.keys.at(-1)!.at).toBeLessThan(r.duration);
      }
    }
  });
});

describe('dalga geçme', () => {
  it('hareketler sıralı ve süresinin içinde biter', () => {
    for (const { data, event } of [...TAUNTS, ...BEGS.map((data) => ({ data, event: undefined })), ...[0, 1, 2].map((k) => ({ data: dodgeFor(k, 1), event: undefined }))]) {
      if (event) expect(event.at).toBeLessThan(data.duration);
      data.keys.forEach((k, i) => expect(k.at).toBeGreaterThanOrEqual(i ? data.keys[i - 1].at : 0));
      expect(data.keys.at(-1)!.at).toBeLessThan(data.duration);
      expect(data.duration).toBeLessThan(4);
    }
  });
});

describe('yırtıklar', () => {
  const at = (x: number, y: number, on: 'ust' | 'alt' = 'ust') => ({ on, x, y, z: 0.1 });

  it('parmağın çizdiği yerde, yönde ve boyda açılır', () => {
    const r = ripBetween(at(0, 1), at(0.1, 1), 0.3);
    expect(r).toMatchObject({ on: 'ust', x: 0.05, y: 1 });
    expect(r.tilt).toBeCloseTo(Math.PI / 2);
    expect(r.size).toBeCloseTo(0.07);
    expect(ripBetween(at(0.2, 0.5, 'alt'), at(0.2, 0.5, 'alt'), 0.3)).toMatchObject({ on: 'alt', x: 0.2, y: 0.5, tilt: 0.3 });
    expect(ripBetween(at(0, 1), at(0, 0.6, 'alt'), 0.3).on).toBe('ust');
  });

  it('kalır, üstüne gelince büyür, her giyside sayısı sınırlıdır ve bozuk kaydı yok sayar', () => {
    let rips = addRip([], ripBetween(at(0, 1.2), at(0, 1.2), 0.3));
    rips = addRip(rips, ripBetween(at(0.01, 1.2), at(0.01, 1.2), 0.3));
    expect(rips.length).toBe(1);
    expect(rips[0].size).toBeGreaterThan(0.1);
    for (let i = 0; i < 40; i++) rips = addRip(rips, ripBetween(at(i * 0.1, 1), at(i * 0.1, 1), 0));
    expect(rips.length).toBe(MAX_RIPS);
    expect(rips.at(-1)!.x).toBeCloseTo(3.9); // dolunca da son dokunulan yer yırtılır
    rips = addRip(rips, ripBetween(at(0, 0.5, 'alt'), at(0, 0.5, 'alt'), 0));
    expect(rips.length).toBe(MAX_RIPS + 1);
    expect(validRips(JSON.parse(JSON.stringify(rips)))).toEqual(rips);
    expect(validRips([{ x: 'a' }, null])).toEqual([]);
    expect(validRips(undefined)).toEqual([]);
  });
});

describe('kafadaki yumru', () => {
  it('kendiliğinden geçmez, aynı yere vurunca büyür, sevince iner', () => {
    const lumps = new Lumps(0.14);
    const run = (n: number) => { for (let i = 0; i < n; i++) lumps.update(0.016); };
    const top = new THREE.Vector3(0, 1.7, 0);
    lumps.add(top, 0.75);
    run(9000);
    expect(lumps.uniform.value[0].w).toBeCloseTo(0.75, 2);
    lumps.add(top, 1);
    run(400);
    expect(lumps.count).toBe(1);
    expect(lumps.uniform.value[0].w).toBeGreaterThan(1);
    lumps.add(new THREE.Vector3(0.12, 1.6, 0), 1);
    expect(lumps.count).toBe(2);
    lumps.soothe(1);
    run(400);
    expect(lumps.uniform.value.every((v) => v.w === 0)).toBe(true);
  });
});

describe('yüzdeki izler', () => {
  const at = (d: Damage, u: number, v: number) => {
    const { data, width } = d.texture.image as { data: Uint8Array; width: number };
    const o = (Math.floor(v * width) * width + Math.floor(u * width)) * 4;
    return [data[o], data[o + 1], data[o + 2]];
  };
  const punch = { red: 0.3, purple: 0.42, swell: 0.4, size: 0.12 };

  it('vurulan yerde birikir, başka yere bulaşmaz, zamanla geçer', () => {
    const d = new Damage();
    d.hit(0.3, 0.6, punch);
    d.update(0.01);
    const once = at(d, 0.3, 0.6)[1];
    for (let i = 0; i < 4; i++) d.hit(0.3, 0.6, punch);
    d.update(0.01);
    expect(once).toBeGreaterThan(40);
    expect(at(d, 0.3, 0.6)[1]).toBeGreaterThan(once);
    expect(at(d, 0.8, 0.2)).toEqual([0, 0, 0]);
    for (let i = 0; i < 60; i++) d.update(1);
    expect(at(d, 0.3, 0.6)[1]).toBeGreaterThan(once); // hemen geçmez, kalır
    for (let i = 0; i < 4000; i++) d.update(1);
    expect(at(d, 0.3, 0.6)).toEqual([0, 0, 0]);
    expect(d.level).toBe(0);
  });

  it('kafanın tepesine vurunca da iz yüzde görünür', () => {
    const d = new Damage();
    d.hit(0.5, 1, punch);
    d.update(0.01);
    expect(at(d, 0.5, 0.69)[1]).toBeGreaterThan(60);
  });

  it('temizlenince hemen kaybolur', () => {
    const d = new Damage();
    d.hit(0.5, 0.5, punch);
    d.update(0.01);
    d.clear();
    d.update(0.01);
    expect(at(d, 0.5, 0.5)).toEqual([0, 0, 0]);
  });
});

describe('görünüş', () => {
  it('bozuk veya eski kaydı onarır', () => {
    expect(repairLook(undefined, 'kadin')).toEqual(defaultLook('kadin'));
    expect(repairLook({ hair: 'yokboyle' as never, hairColor: 'kirmizi', pants: 'bej' }, 'erkek')).toEqual({ ...defaultLook('erkek'), pants: 'bej', pantsColor: '#b99a6b' });
    expect(repairLook({ hairColor: '#9b9b9b' }, 'erkek').beardColor).toBe('#9b9b9b');
  });

  it('fotoğraftan kısa, uzun ve olmayan saçı ayırır, rengi bulur', () => {
    const face = Array.from({ length: 478 }, () => ({ x: 200, y: 260 }));
    Object.assign(face, { 10: { x: 200, y: 160 }, 152: { x: 200, y: 340 }, 234: { x: 130, y: 250 }, 454: { x: 270, y: 250 } });
    const draw = (hair: (x: number, y: number) => boolean) => {
      const data = new Uint8ClampedArray(400 * 400 * 4);
      for (let y = 0; y < 400; y++) for (let x = 0; x < 400; x++) {
        const inFace = Math.hypot((x - 200) / 72, (y - 245) / 98) < 1;
        data.set(inFace ? [215, 165, 135, 255] : hair(x, y) ? [90, 50, 30, 255] : [120, 170, 210, 255], (y * 400 + x) * 4);
      }
      return { data, width: 400, height: 400 };
    };
    const short = (x: number, y: number) => Math.hypot((x - 200) / 85, (y - 190) / 75) < 1 && y < 230;
    const long = (x: number, y: number) => short(x, y) || (Math.abs(x - 200) < 110 && y > 150 && y < 380);
    const color = `#${[90, 50, 30].map((v) => Math.round(v * 0.88).toString(16).padStart(2, '0')).join('')}`;
    expect(guessHair(draw(short), face, 'erkek')).toEqual({ style: 'kisa', color });
    expect(guessHair(draw(long), face, 'kadin')).toEqual({ style: 'kut', color });
    const bald = draw(() => false);
    for (let y = 100; y < 170; y++) for (let x = 130; x < 270; x++) bald.data.set([210, 160, 132, 255], (y * 400 + x) * 4);
    expect(guessHair(bald, face, 'erkek')?.style).toBe('yok');
  });
});

describe('direnç', () => {
  it('ilk vuruşlarda çirkefleşir, çok vurulunca yalvarır, dinlenince sıfırlanır', () => {
    const nerve = new Nerve();
    const seen = Array.from({ length: 9 }, (_, i) => nerve.hit(i));
    expect(seen).toEqual(['cirkef', 'cirkef', 'cirkef', 'sessiz', 'sessiz', 'sessiz', 'yalvar', 'yalvar', 'yalvar']);
    expect(nerve.hit(60)).toBe('cirkef');
  });
});
