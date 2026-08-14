import { describe, it, expect } from 'vitest';
import { lesePosen, kameraZentrum, medianPunkt, blickpunkt } from '../tools/posen.mjs';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Baut eine `images.bin` nach COLMAPs Format, um den Leser zu prüfen. */
function baueImagesBin(
  eintraege: { id: number; q: number[]; t: number[]; name: string; punkte2D: number }[],
): Buffer {
  const teile: Buffer[] = [];
  const anzahl = Buffer.alloc(8);
  anzahl.writeBigUInt64LE(BigInt(eintraege.length));
  teile.push(anzahl);

  for (const e of eintraege) {
    const kopf = Buffer.alloc(4 + 32 + 24 + 4);
    kopf.writeUInt32LE(e.id, 0);
    e.q.forEach((v, i) => kopf.writeDoubleLE(v, 4 + i * 8));
    e.t.forEach((v, i) => kopf.writeDoubleLE(v, 36 + i * 8));
    kopf.writeUInt32LE(1, 60);
    teile.push(kopf, Buffer.from(`${e.name}\0`, 'latin1'));

    const n = Buffer.alloc(8);
    n.writeBigUInt64LE(BigInt(e.punkte2D));
    teile.push(n, Buffer.alloc(e.punkte2D * 24));
  }
  return Buffer.concat(teile);
}

describe('kameraZentrum', () => {
  it('dreht die Verschiebung zurück: ohne Drehung ist es schlicht −t', () => {
    // Einheitsquaternion, also R = I und C = −t. (Punktweise verglichen, weil
    // aus −(0) eine negative Null wird und die sich von 0 unterscheiden ließe.)
    const c = kameraZentrum([1, 0, 0, 0], [0, 0, -5]);
    expect(c[0]).toBeCloseTo(0, 12);
    expect(c[1]).toBeCloseTo(0, 12);
    expect(c[2]).toBeCloseTo(5, 12);
  });

  it('rechnet eine halbe Drehung um die Hochachse richtig', () => {
    // q = (0,0,1,0) ist 180° um y, also R = diag(−1, 1, −1) und Rᵀ = R.
    const c = kameraZentrum([0, 0, 1, 0], [2, 3, 4]);
    expect(c[0]).toBeCloseTo(2, 10);
    expect(c[1]).toBeCloseTo(-3, 10);
    expect(c[2]).toBeCloseTo(4, 10);
  });

  it('liefert für eine Vierteldrehung eine Stelle seitlich des Ursprungs', () => {
    // 90° um y: die Kamera schaut entlang −x, steht also bei +x.
    const s = Math.SQRT1_2;
    const c = kameraZentrum([s, 0, s, 0], [0, 0, -3]);
    expect(c[0]).toBeCloseTo(-3, 8);
    expect(c[1]).toBeCloseTo(0, 8);
    expect(c[2]).toBeCloseTo(0, 8);
  });
});

describe('medianPunkt', () => {
  it('nimmt je Achse getrennt den Median', () => {
    expect(
      medianPunkt([
        [0, 10, 100],
        [1, 20, 300],
        [2, 30, 200],
      ]),
    ).toEqual([1, 20, 200]);
  });

  it('lässt sich von einem weit entfernten Ausreißer nicht ziehen', () => {
    const punkte = [
      [0, 0, 0],
      [1, 1, 1],
      [2, 2, 2],
      [3, 3, 3],
      [9999, 9999, 9999],
    ];
    expect(medianPunkt(punkte)).toEqual([2, 2, 2]);
  });

  it('beschwert sich über eine leere Liste, statt Unsinn zu liefern', () => {
    expect(() => medianPunkt([])).toThrow(/Median/);
  });
});

describe('blickpunkt', () => {
  /** Eine Umrundung: acht Kameras auf einem Kreis um den Ursprung. */
  const kreis = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2;
    // Zentrum soll (4·sin a, 0, 4·cos a) sein, also t = −R·C mit R = I.
    return { id: i, name: `b${i}`, q: [1, 0, 0, 0], t: [-4 * Math.sin(a), 0, -4 * Math.cos(a)] };
  });

  it('wählt eine wirklich gefilmte Stelle, nicht die Mitte der Umrundung', () => {
    // **Der Kern.** Der Mittelwert aller Stellen läge im Ursprung — mitten im
    // Motiv. Der Startblick muss von außerhalb kommen, wenn draußen gefilmt wurde.
    const { auge } = blickpunkt(kreis, [0, 0, 0], { kippen: false });
    expect(Math.hypot(auge[0], auge[1], auge[2])).toBeCloseTo(4, 6);
  });

  it('spiegelt y und z mit, weil die Splats ebenso gekippt werden', () => {
    const gerade = blickpunkt(kreis, [1, 2, 3], { kippen: false });
    const gekippt = blickpunkt(kreis, [1, 2, 3]);
    expect(gekippt.ziel).toEqual([1, -2, -3]);
    expect(gekippt.auge[0]).toBeCloseTo(gerade.auge[0], 10);
    expect(gekippt.auge[1]).toBeCloseTo(-gerade.auge[1], 10);
    expect(gekippt.auge[2]).toBeCloseTo(-gerade.auge[2], 10);
  });

  it('steht bei einer Aufnahme von innen auch innen', () => {
    // Vier Kameras dicht beieinander in der Mitte eines Raumes: der Startblick
    // muss dort bleiben und darf nicht nach draußen wandern.
    const drinnen = [
      { id: 1, name: 'a', q: [1, 0, 0, 0], t: [0, 0, 0] },
      { id: 2, name: 'b', q: [1, 0, 0, 0], t: [-0.2, 0, 0] },
      { id: 3, name: 'c', q: [1, 0, 0, 0], t: [0, -0.2, 0] },
      { id: 4, name: 'd', q: [1, 0, 0, 0], t: [0, 0, -0.2] },
    ];
    const { auge } = blickpunkt(drinnen, [0, 0, 0], { kippen: false });
    expect(Math.hypot(auge[0], auge[1], auge[2])).toBeLessThan(0.3);
  });

  it('nimmt genau eine der übergebenen Posen und erfindet keine', () => {
    const { auge } = blickpunkt(kreis, [0, 0, 0], { kippen: false });
    const zentren = kreis.map((p) => kameraZentrum(p.q, p.t));
    const treffer = zentren.some((z) => z.every((v, i) => Math.abs(v - auge[i]) < 1e-9));
    expect(treffer).toBe(true);
  });
});

describe('lesePosen', () => {
  const ordner = mkdtempSync(join(tmpdir(), 'volu-posen-'));

  it('liest Kennung, Drehung, Verschiebung und Namen', () => {
    const pfad = join(ordner, 'a.bin');
    writeFileSync(
      pfad,
      baueImagesBin([
        { id: 12, q: [1, 0, 0, 0], t: [1, 2, 3], name: 'bild_0012.jpg', punkte2D: 0 },
      ]),
    );
    expect(lesePosen(pfad)).toEqual([
      { id: 12, name: 'bild_0012.jpg', q: [1, 0, 0, 0], t: [1, 2, 3] },
    ]);
  });

  it('überspringt die Bildpunkte und findet den nächsten Eintrag wieder', () => {
    // Der einzige Teil, an dem sich der Leser verzählen kann: die Bildpunkte
    // stehen in wechselnder Menge zwischen den Einträgen.
    const pfad = join(ordner, 'b.bin');
    writeFileSync(
      pfad,
      baueImagesBin([
        { id: 1, q: [1, 0, 0, 0], t: [0, 0, 0], name: 'erst.jpg', punkte2D: 37 },
        { id: 2, q: [0, 1, 0, 0], t: [4, 5, 6], name: 'dann.jpg', punkte2D: 0 },
        { id: 3, q: [0, 0, 1, 0], t: [7, 8, 9], name: 'zuletzt.jpg', punkte2D: 5 },
      ]),
    );
    const posen = lesePosen(pfad);
    expect(posen.map((p) => p.name)).toEqual(['erst.jpg', 'dann.jpg', 'zuletzt.jpg']);
    expect(posen[2].t).toEqual([7, 8, 9]);
  });
});
