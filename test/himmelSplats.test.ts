import { describe, it, expect } from 'vitest';
import {
  leseKamera,
  drehung,
  projiziere,
  himmelSplats,
  alsHimmelEins,
  nebelSplats,
} from '../tools/himmel-splats.mjs';
import { himmelMaske } from '../tools/himmel.mjs';

/** Eine PINHOLE-`cameras.bin` wie COLMAP sie schreibt. */
function baueCamerasBin(breite: number, hoehe: number, p: number[]): Buffer {
  const b = Buffer.alloc(8 + 4 + 4 + 8 + 8 + 32);
  b.writeBigUInt64LE(1n, 0);
  b.writeUInt32LE(1, 8);
  b.writeInt32LE(1, 12); // PINHOLE
  b.writeBigUInt64LE(BigInt(breite), 16);
  b.writeBigUInt64LE(BigInt(hoehe), 24);
  p.forEach((v, i) => b.writeDoubleLE(v, 32 + i * 8));
  return b;
}

const KAMERA = { breite: 100, hoehe: 100, fx: 100, fy: 100, cx: 50, cy: 50 };
const EINHEIT = drehung([1, 0, 0, 0]);

describe('leseKamera', () => {
  it('liest Maße und Brennweiten', () => {
    expect(leseKamera(baueCamerasBin(1600, 900, [1153.87, 1259.76, 800, 450]))).toEqual({
      breite: 1600,
      hoehe: 900,
      fx: 1153.87,
      fy: 1259.76,
      cx: 800,
      cy: 450,
    });
  });

  it('weigert sich bei einem anderen Kameramodell, statt Unsinn zu rechnen', () => {
    const b = baueCamerasBin(100, 100, [1, 1, 1, 1]);
    b.writeInt32LE(4, 12); // OPENCV
    expect(() => leseKamera(b)).toThrow(/PINHOLE/);
  });
});

describe('projiziere', () => {
  it('legt einen Punkt genau vor der Kamera in die Bildmitte', () => {
    expect(projiziere([0, 0, 0], EINHEIT, [0, 0, 5], KAMERA)).toEqual({ u: 50, v: 50, tiefe: 5 });
  });

  it('verschiebt sich mit der Brennweite, wie es soll', () => {
    // Ein Punkt einen halben Meter rechts, fünf entfernt: 100 · 0,5 / 5 = 10 px.
    expect(projiziere([0.5, 0, 0], EINHEIT, [0, 0, 5], KAMERA)?.u).toBe(60);
  });

  it('gibt nichts zurück, was hinter der Kamera liegt', () => {
    // **Wichtiger als es aussieht.** Ohne diese Prüfung landet ein Punkt hinter
    // der Kamera durch das Vorzeichen der Tiefe irgendwo im Bild.
    expect(projiziere([0, 0, 0], EINHEIT, [0, 0, -5], KAMERA)).toBeNull();
  });

  it('gibt nichts zurück, was neben dem Bild liegt', () => {
    expect(projiziere([5, 0, 0], EINHEIT, [0, 0, 5], KAMERA)).toBeNull();
  });

  it('dreht mit: eine halbe Drehung um die Hochachse spiegelt links und rechts', () => {
    const r = drehung([0, 0, 1, 0]);
    const links = projiziere([0.5, 0, 0], r, [0, 0, 5], KAMERA);
    expect(links?.u).toBe(40);
  });
});

describe('himmelSplats', () => {
  /** Maske, deren obere Hälfte Himmel ist. */
  const obenHimmel = new Uint8Array(100 * 100).fill(0);
  for (let i = 0; i < 50 * 100; i++) obenHimmel[i] = 1;

  const posen = [
    { id: 1, name: 'a', q: [1, 0, 0, 0], t: [0, 0, 5] },
    { id: 2, name: 'b', q: [1, 0, 0, 0], t: [0, 0, 6] },
  ];

  it('findet, was in allen Ansichten im Himmel liegt', () => {
    // y negativ heißt im Bild oben — dort ist die Maske Himmel.
    const oben = [0, -0.4, 0];
    const unten = [0, 0.4, 0];
    const { imHimmel } = himmelSplats({
      punkte: (i: number) => (i === 0 ? oben : unten),
      anzahl: 2,
      posen,
      kamera: KAMERA,
      hole: () => obenHimmel,
    });
    expect(imHimmel.has(0)).toBe(true);
    expect(imHimmel.has(1)).toBe(false);
  });

  it('trennt „im Himmel" von „durch kein Bild belegt"', () => {
    // **Zwei verschiedene Gruende, wegzufallen.** Ein Splat hinter allen
    // Kameras ist nicht Himmel — er ist unbelegt. Am Leuchtturm sind das
    // 0,11 % der Splats und 19,3 % ihrer Flaeche.
    // z = −100 + 5 liegt **hinter** beiden Kameras. (Der frühere Testpunkt
    // [0,0,100] lag davor und mitten im Bild — er prüfte gar nicht, was der
    // Kommentar behauptete.)
    const { imHimmel, ohneBeleg } = himmelSplats({
      punkte: () => [0, 0, -100],
      anzahl: 1,
      posen,
      kamera: KAMERA,
      hole: () => obenHimmel,
    });
    expect(imHimmel.size).toBe(0);
    expect(ohneBeleg.has(0)).toBe(true);
  });

  it('achtet auf die Schwelle', () => {
    // In einer von zwei Ansichten im Himmel: bei 0,5 faellt er, bei 0,9 nicht.
    const hole = (pose: { name: string }) =>
      pose.name === 'a' ? obenHimmel : new Uint8Array(10000);
    const args = { punkte: () => [0, -0.4, 0], anzahl: 1, posen, kamera: KAMERA, hole };
    expect(himmelSplats({ ...args, anteil: 0.5 }).imHimmel.size).toBe(1);
    expect(himmelSplats({ ...args, anteil: 0.9 }).imHimmel.size).toBe(0);
  });

  it('zaehlt ein Bild ohne Maske als Beleg, aber nicht als Urteil', () => {
    // Beides zusammen ist der Punkt: das zweite Bild belegt den Splat (er ist
    // nicht unbelegt), verwaessert aber das Himmelsverhaeltnis nicht — sonst
    // rettet ein fehlendes Bild Splats, die weg gehoeren.
    const ergebnis = himmelSplats({
      punkte: () => [0, -0.4, 0],
      anzahl: 1,
      posen,
      kamera: KAMERA,
      hole: (pose: { name: string }) => (pose.name === 'a' ? obenHimmel : null),
      anteil: 0.9,
    });
    expect(ergebnis.imHimmel.size).toBe(1);
    expect(ergebnis.ohneBeleg.size).toBe(0);
    expect(ergebnis.gesehen[0]).toBe(2);
  });
});

describe('alsHimmelEins', () => {
  it('dreht die Konvention um — 0 ist Himmel wird zu 1 ist Himmel', () => {
    // **Der teuerste Einzeiler des Tages.** Falsch herum gelesen bleibt der
    // Himmel stehen und die Szene faellt weg; beim ersten Durchlauf waren das
    // 1.549.491 von 1.574.712 Splats.
    expect(Array.from(alsHimmelEins(Uint8Array.from([0, 255, 0, 255])))).toEqual([1, 0, 1, 0]);
  });

  it('passt zu dem, was himmelMaske wirklich liefert', () => {
    // Kein nachgebautes Beispiel: die echte Maske eines Bildes, dessen obere
    // Haelfte Himmel ist.
    const B = 20;
    const H = 20;
    const rgb = new Uint8Array(B * H * 3);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < B; x++) {
        const i = (y * B + x) * 3;
        const [r, g, b] = y < 10 ? [110, 160, 235] : [60, 110, 45];
        rgb[i] = r;
        rgb[i + 1] = g;
        rgb[i + 2] = b;
      }
    }
    const gedreht = alsHimmelEins(himmelMaske(rgb, B, H));
    expect(gedreht[0]).toBe(1); // oben: Himmel
    expect(gedreht[(H - 1) * B]).toBe(0); // unten: Boden
  });
});

describe('nebelSplats', () => {
  it('entfernt, was im Verhaeltnis zu seinem Beobachtungsabstand zu gross ist', () => {
    // Ein Splat von 1 Einheit aus 5 Einheiten gesehen: Verhaeltnis 0,2.
    const weg = nebelSplats({
      groesste: (i: number) => [1, 0.1][i],
      naechste: Float64Array.from([5, 5]),
      anzahl: 2,
      faktor: 0.05,
    });
    expect(weg.has(0)).toBe(true);
    expect(weg.has(1)).toBe(false);
  });

  it('urteilt nach dem naechsten Standort, nicht nach irgendeinem', () => {
    // Derselbe Splat, einmal aus 100 und einmal aus 2 Einheiten gesehen: es
    // gilt die strengste Beobachtung, also 2.
    expect(
      nebelSplats({ groesste: () => 1, naechste: Float64Array.from([2]), anzahl: 1, faktor: 0.05 })
        .size,
    ).toBe(1);
    expect(
      nebelSplats({
        groesste: () => 1,
        naechste: Float64Array.from([100]),
        anzahl: 1,
        faktor: 0.05,
      }).size,
    ).toBe(0);
  });

  it('laesst unbeobachtete Splats in Ruhe — dafuer gibt es ohneBeleg', () => {
    // Ohne Beobachtung gibt es keinen Abstand, gegen den zu messen waere. Ein
    // Unendlich duerfte hier keine Division ergeben, die zufaellig durchgeht.
    expect(
      nebelSplats({ groesste: () => 1e9, naechste: Float64Array.from([Infinity]), anzahl: 1 }).size,
    ).toBe(0);
  });

  it('tut nichts, wenn die Regel abgeschaltet ist', () => {
    expect(
      nebelSplats({ groesste: () => 1, naechste: Float64Array.from([1]), anzahl: 1, faktor: 0 })
        .size,
    ).toBe(0);
  });
});
