import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  parsePly,
  plyBauplan,
  leereSzene,
  parsePlyBereich,
  PlyFormatError,
} from '../src/scene/ply';
import type { SplatScene } from '../src/scene/types';

let datei: ArrayBuffer;

beforeAll(() => {
  const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
  execFileSync(process.execPath, [skript, '--klein']);
  const roh = readFileSync(fileURLToPath(new URL('./fixtures/demo.ply', import.meta.url)));
  datei = roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength);
});

const felder = ['positions', 'scales', 'rotations', 'opacities', 'colors', 'sh'] as const;

function gleich(a: SplatScene, b: SplatScene): void {
  expect(b.count).toBe(a.count);
  expect(b.shDegree).toBe(a.shDegree);
  for (const feld of felder) {
    expect(Array.from(b[feld]), `Feld ${feld}`).toEqual(Array.from(a[feld]));
  }
}

describe('parsePlyBereich', () => {
  it('ergibt in Stücken exakt dasselbe wie am Stück', () => {
    const ganz = parsePly(datei);
    const bauplan = plyBauplan(datei);
    const stueckweise = leereSzene(bauplan);

    // Bewusst ungerade Schrittweite: eine, die nicht glatt aufgeht, findet
    // Fehler an den Rändern der Bereiche.
    const schritt = 997;
    for (let von = 0; von < bauplan.count; von += schritt) {
      const bis = Math.min(bauplan.count, von + schritt);
      parsePlyBereich(datei, bauplan, stueckweise, von, bis);
    }

    gleich(ganz, stueckweise);
  });

  it('schreibt mit Versatz an die verlangte Stelle', () => {
    const ganz = parsePly(datei);
    const bauplan = plyBauplan(datei);

    // Ein Bereich mitten aus der Datei, geschrieben an den Anfang einer
    // kleinen Zielszene — so arbeitet der Lader beim Nachschieben.
    const von = 1500;
    const anzahl = 300;
    const teil = leereSzene({ ...bauplan, count: anzahl });
    parsePlyBereich(datei, bauplan, teil, von, von + anzahl, 0);

    for (let k = 0; k < anzahl; k++) {
      expect(teil.positions[k * 3]).toBe(ganz.positions[(von + k) * 3]);
      expect(teil.opacities[k]).toBe(ganz.opacities[von + k]);
      expect(teil.rotations[k * 4 + 3]).toBe(ganz.rotations[(von + k) * 4 + 3]);
      if (ganz.shDegree > 0) {
        expect(teil.sh[k * bauplan.shStride]).toBe(ganz.sh[(von + k) * bauplan.shStride]);
      }
    }
  });

  it('lehnt einen Bereich ab, für den die Bytes noch fehlen', () => {
    const bauplan = plyBauplan(datei);
    // Nur der Kopf und ein einziger Splat sind da.
    const kurz = datei.slice(0, bauplan.dataOffset + bauplan.satzBytes);
    const ziel = leereSzene(bauplan);

    expect(() => {
      parsePlyBereich(kurz, bauplan, ziel, 0, 1);
    }).not.toThrow();
    expect(() => {
      parsePlyBereich(kurz, bauplan, ziel, 0, 2);
    }).toThrow(PlyFormatError);
  });

  it('kennt die Satzbreite, damit der Lader zählen kann, was schon da ist', () => {
    const bauplan = plyBauplan(datei);
    const erwartet = bauplan.dataOffset + bauplan.count * bauplan.satzBytes;
    expect(datei.byteLength).toBe(erwartet);
  });
});
