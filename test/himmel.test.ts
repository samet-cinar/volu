import { describe, it, expect } from 'vitest';
import { himmelFarbe, himmelMaske, anteilHimmel } from '../tools/himmel.mjs';

/** Baut ein Bild aus einer Funktion, die je Bildpunkt eine Farbe liefert. */
function bild(
  breite: number,
  hoehe: number,
  farbe: (x: number, y: number) => [number, number, number],
): Uint8Array {
  const rgb = new Uint8Array(breite * hoehe * 3);
  for (let y = 0; y < hoehe; y++) {
    for (let x = 0; x < breite; x++) {
      const [r, g, b] = farbe(x, y);
      const i = (y * breite + x) * 3;
      rgb[i] = r;
      rgb[i + 1] = g;
      rgb[i + 2] = b;
    }
  }
  return rgb;
}

const HIMMEL: [number, number, number] = [110, 160, 235];
const WOLKE: [number, number, number] = [235, 238, 242];
const LAUB: [number, number, number] = [60, 110, 45];
const BETON: [number, number, number] = [130, 128, 126];

describe('himmelFarbe', () => {
  it('erkennt blauen Himmel und helle Wolken', () => {
    expect(himmelFarbe(...HIMMEL)).toBe(true);
    expect(himmelFarbe(...WOLKE)).toBe(true);
  });

  it('lässt Laub, Beton und dunkle Flächen in Ruhe', () => {
    expect(himmelFarbe(...LAUB)).toBe(false);
    expect(himmelFarbe(...BETON)).toBe(false);
    expect(himmelFarbe(20, 20, 30)).toBe(false);
  });

  it('hält dunkles Blau für Wasser, nicht für Himmel', () => {
    // Meer ist blau, aber dunkel — und es gehört zur Szene.
    expect(himmelFarbe(10, 40, 70)).toBe(false);
  });
});

describe('himmelMaske', () => {
  it('maskiert den Himmel oben und lässt den Boden stehen', () => {
    const B = 60;
    const H = 40;
    const maske = himmelMaske(
      bild(B, H, (_x, y) => (y < 15 ? HIMMEL : LAUB)),
      B,
      H,
    );
    expect(maske[0]).toBe(0); // oben links: Himmel
    expect(maske[(H - 1) * B]).toBe(255); // unten links: Boden
    expect(anteilHimmel(maske)).toBeCloseTo(15 / 40, 2);
  });

  it('lässt eine blaue Fläche mitten im Bild in Ruhe', () => {
    // **Der Kern der zweiten Regel.** Ohne Zusammenhangsprüfung würde jedes
    // blaue Auto und jedes Fenster als Himmel verschwinden.
    const B = 60;
    const H = 40;
    const maske = himmelMaske(
      bild(B, H, (x, y) => {
        if (y < 10) return HIMMEL;
        if (y > 22 && y < 30 && x > 20 && x < 40) return HIMMEL; // blaues Objekt
        return LAUB;
      }),
      B,
      H,
    );
    const mittig = maske[26 * B + 30];
    expect(mittig).toBe(255);
    expect(anteilHimmel(maske)).toBeCloseTo(10 / 40, 2);
  });

  it('maskiert nichts, wenn oben kein Himmel ist', () => {
    const B = 30;
    const H = 30;
    const maske = himmelMaske(
      bild(B, H, () => BETON),
      B,
      H,
    );
    expect(anteilHimmel(maske)).toBe(0);
  });

  it('folgt dem Himmel auch hinter einem Hindernis herum', () => {
    // Ein Turm ragt in den Himmel: links und rechts davon muss er
    // zusammenhängend bleiben.
    const B = 60;
    const H = 40;
    const maske = himmelMaske(
      bild(B, H, (x, y) => {
        if (x > 28 && x < 34 && y > 4) return BETON; // Turm
        return y < 25 ? HIMMEL : LAUB;
      }),
      B,
      H,
    );
    expect(maske[10 * B + 5]).toBe(0); // links vom Turm
    expect(maske[10 * B + 55]).toBe(0); // rechts vom Turm
    expect(maske[10 * B + 31]).toBe(255); // der Turm selbst bleibt
  });

  it('meldet den Anteil, damit ein Fehlgriff auffällt', () => {
    const B = 20;
    const H = 20;
    const alles = himmelMaske(
      bild(B, H, () => HIMMEL),
      B,
      H,
    );
    expect(anteilHimmel(alles)).toBe(1);
  });
});
