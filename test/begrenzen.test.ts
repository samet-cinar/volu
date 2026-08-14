import { describe, it, expect } from 'vitest';
import { lesePunkte, mittelpunkt, imUmkreis, schreibePunkte } from '../tools/begrenzen.mjs';

/**
 * Baut eine `points3D.bin` nach COLMAPs Format nach.
 *
 * Je Punkt: Kennung (8), x/y/z als double (24), Farbe (3), Fehler (8),
 * Spurlänge (8) und je Spureintrag zwei uint32.
 */
function machePunkteDatei(punkte: [number, number, number][], spurLaenge = 2): Uint8Array {
  const proPunkt = 8 + 24 + 3 + 8 + 8 + spurLaenge * 8;
  const out = Buffer.alloc(8 + punkte.length * proPunkt);
  out.writeBigUInt64LE(BigInt(punkte.length), 0);
  let at = 8;
  punkte.forEach(([x, y, z], i) => {
    out.writeBigUInt64LE(BigInt(i + 1), at);
    at += 8;
    out.writeDoubleLE(x, at);
    out.writeDoubleLE(y, at + 8);
    out.writeDoubleLE(z, at + 16);
    at += 24;
    out[at] = 200;
    out[at + 1] = 100;
    out[at + 2] = 50;
    at += 3;
    out.writeDoubleLE(0.5, at);
    at += 8;
    out.writeBigUInt64LE(BigInt(spurLaenge), at);
    at += 8;
    for (let k = 0; k < spurLaenge; k++) {
      out.writeUInt32LE(k + 1, at);
      out.writeUInt32LE(k * 7, at + 4);
      at += 8;
    }
  });
  return new Uint8Array(out);
}

/** Ein dichter Kern und ein paar Punkte weit draußen — Himmel und Horizont. */
function kernUndHimmel(kern: number, fern: number): [number, number, number][] {
  const p: [number, number, number][] = [];
  for (let i = 0; i < kern; i++) p.push([(i % 7) * 0.1, (i % 5) * 0.1, (i % 3) * 0.1]);
  for (let i = 0; i < fern; i++) p.push([500 + i * 10, 0, 0]);
  return p;
}

describe('lesePunkte', () => {
  it('liest Anzahl und Koordinaten aus COLMAPs Format', () => {
    const bytes = machePunkteDatei([
      [1, 2, 3],
      [-4, 5, -6],
    ]);
    const punkte = lesePunkte(bytes);
    expect(punkte).toHaveLength(2);
    expect([punkte[0].x, punkte[0].y, punkte[0].z]).toEqual([1, 2, 3]);
    expect([punkte[1].x, punkte[1].y, punkte[1].z]).toEqual([-4, 5, -6]);
  });

  it('kommt mit unterschiedlich langen Spuren klar', () => {
    // Die Spurlänge steht je Punkt in der Datei; wer sie fest annimmt, liest
    // ab dem zweiten Punkt Unsinn.
    for (const laenge of [0, 1, 9]) {
      const punkte = lesePunkte(
        machePunkteDatei(
          [
            [1, 1, 1],
            [2, 2, 2],
            [3, 3, 3],
          ],
          laenge,
        ),
      );
      expect(
        punkte.map((p) => p.x),
        `Spurlänge ${laenge}`,
      ).toEqual([1, 2, 3]);
    }
  });
});

describe('mittelpunkt', () => {
  it('nimmt den Median, damit weit entfernte Punkte die Mitte nicht wegziehen', () => {
    const punkte = lesePunkte(machePunkteDatei(kernUndHimmel(90, 10)));
    const m = mittelpunkt(punkte);
    // Der Mittelwert läge bei über 90; der Median bleibt im Kern.
    expect(m.x).toBeLessThan(1);
  });
});

describe('imUmkreis', () => {
  it('behält den Kern und wirft Himmel und Horizont weg', () => {
    const punkte = lesePunkte(machePunkteDatei(kernUndHimmel(90, 10)));
    const { drin } = imUmkreis(punkte, 3);
    expect(drin).toHaveLength(90);
    expect(Math.max(...drin.map((i) => punkte[i].x))).toBeLessThan(10);
  });

  it('lässt bei einem großen Faktor alles stehen', () => {
    const punkte = lesePunkte(machePunkteDatei(kernUndHimmel(90, 10)));
    expect(imUmkreis(punkte, 100000).drin).toHaveLength(100);
  });

  it('misst in Vielfachen des halben Abstands, nicht in absoluten Einheiten', () => {
    // Dieselbe Szene, nur tausendfach größer: derselbe Faktor muss dasselbe tun.
    const klein = lesePunkte(machePunkteDatei(kernUndHimmel(90, 10)));
    const gross = lesePunkte(
      machePunkteDatei(kernUndHimmel(90, 10).map(([x, y, z]) => [x * 1000, y * 1000, z * 1000])),
    );
    expect(imUmkreis(gross, 3).drin).toEqual(imUmkreis(klein, 3).drin);
  });
});

describe('schreibePunkte', () => {
  it('ergibt eine Datei, die sich wieder lesen lässt', () => {
    const bytes = machePunkteDatei(kernUndHimmel(90, 10));
    const punkte = lesePunkte(bytes);
    const { drin } = imUmkreis(punkte, 3);
    const neu = schreibePunkte(bytes, punkte, drin);

    const wieder = lesePunkte(new Uint8Array(neu));
    expect(wieder).toHaveLength(90);
    expect(Math.max(...wieder.map((p) => p.x))).toBeLessThan(10);
  });

  it('lässt die Punkte selbst unangetastet — nur die Auswahl ändert sich', () => {
    const bytes = machePunkteDatei([
      [1, 2, 3],
      [4, 5, 6],
      [7, 8, 9],
    ]);
    const punkte = lesePunkte(bytes);
    const wieder = lesePunkte(new Uint8Array(schreibePunkte(bytes, punkte, [0, 2])));
    expect(wieder.map((p) => [p.x, p.y, p.z])).toEqual([
      [1, 2, 3],
      [7, 8, 9],
    ]);
  });
});
