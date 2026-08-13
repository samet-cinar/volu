import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parsePly } from '../src/scene/ply';
import {
  verkleinere,
  liesKopf,
  gradAusAnzahl,
  koeffizienten,
} from '../tools/szene-verkleinern.mjs';

/**
 * `Buffer.buffer` ist `ArrayBufferLike` und damit auch `SharedArrayBuffer`. Der
 * Parser will einen echten `ArrayBuffer` — hier einmal sauber umgewandelt statt
 * an drei Stellen behauptet.
 */
const alsArrayBuffer = (b: { buffer: ArrayBufferLike; byteOffset: number; byteLength: number }) =>
  b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/**
 * Baut eine .ply mit Kugelflächenfunktionen Grad 3 (45 f_rest), in der jeder
 * Koeffizient seinen eigenen Index als Wert trägt. Damit lässt sich hinterher
 * genau nachrechnen, **welche** Koeffizienten das Werkzeug behalten hat — das
 * ist der Kern der Kanal-Falle.
 */
function machePly(anzahl: number): ArrayBuffer {
  const basis = [
    'x',
    'y',
    'z',
    'f_dc_0',
    'f_dc_1',
    'f_dc_2',
    'opacity',
    'scale_0',
    'scale_1',
    'scale_2',
    'rot_0',
    'rot_1',
    'rot_2',
    'rot_3',
  ];
  const rest = Array.from({ length: 45 }, (_, i) => `f_rest_${i}`);
  const props = [...basis, ...rest];
  const kopf =
    `ply\nformat binary_little_endian 1.0\nelement vertex ${anzahl}\n` +
    props.map((p) => `property float ${p}\n`).join('') +
    'end_header\n';

  const zeilen: number[] = [];
  for (let i = 0; i < anzahl; i++) {
    // Deckkraft und Ausdehnung wachsen mit dem Index: Splat 0 ist der
    // unwichtigste, der letzte der wichtigste.
    zeilen.push(i, i * 2, i * 3, 0, 0, 0, i - anzahl / 2, i / 100, i / 100, i / 100, 1, 0, 0, 0);
    for (let k = 0; k < 45; k++) zeilen.push(k);
  }
  const daten = new Float32Array(zeilen);
  const out = Buffer.concat([Buffer.from(kopf, 'ascii'), Buffer.from(daten.buffer)]);
  return alsArrayBuffer(out);
}

describe('koeffizienten und Grad', () => {
  it('rechnet Grad und Koeffizientenzahl ineinander um', () => {
    expect([0, 1, 2, 3].map(koeffizienten)).toEqual([0, 3, 8, 15]);
    expect(gradAusAnzahl(45)).toBe(3);
    expect(gradAusAnzahl(9)).toBe(1);
    expect(gradAusAnzahl(0)).toBe(0);
  });
});

describe('verkleinere — Grad senken', () => {
  it('behält je Kanal die ersten Koeffizienten, nicht die ersten neun insgesamt', () => {
    const { datei } = verkleinere(machePly(5), { shGrad: 1 });
    const kopf = liesKopf(alsArrayBuffer(datei));
    expect(kopf.props.filter((p: string) => p.startsWith('f_rest_'))).toHaveLength(9);

    // Werte = ursprünglicher Index. Grad 3 hat 15 je Kanal, also beginnt
    // Grün bei 15 und Blau bei 30. Erwartet: 0,1,2 | 15,16,17 | 30,31,32.
    const sicht = new DataView(datei.buffer, datei.byteOffset, datei.byteLength);
    const ersteRest = kopf.props.indexOf('f_rest_0');
    const gelesen = Array.from({ length: 9 }, (_, k) =>
      sicht.getFloat32(kopf.datenAb + (ersteRest + k) * 4, true),
    );
    expect(gelesen).toEqual([0, 1, 2, 15, 16, 17, 30, 31, 32]);
  });

  it('lässt Lage, Grundfarbe und Drehung unangetastet', () => {
    const roh = machePly(4);
    const vorher = parsePly(roh);
    const { datei } = verkleinere(roh, { shGrad: 0 });
    const nachher = parsePly(alsArrayBuffer(datei));

    expect(nachher.count).toBe(vorher.count);
    expect(Array.from(nachher.positions)).toEqual(Array.from(vorher.positions));
    expect(Array.from(nachher.colors)).toEqual(Array.from(vorher.colors));
    expect(Array.from(nachher.rotations)).toEqual(Array.from(vorher.rotations));
    expect(nachher.shDegree).toBe(0);
  });

  it('erhöht den Grad nicht über den der Datei hinaus', () => {
    const { bericht } = verkleinere(machePly(3), { shGrad: 3 });
    expect(bericht.gradNachher).toBe(3);
    expect(bericht.nachher.splats).toBe(3);
  });
});

describe('verkleinere — ausdünnen', () => {
  it('hält die vorgegebene Obergrenze ein', () => {
    const grenze = 4 * 1024;
    const { datei, bericht } = verkleinere(machePly(200), { shGrad: 1, maxBytes: grenze });
    expect(datei.length).toBeLessThanOrEqual(grenze);
    expect(bericht.ausgeduennt).toBeGreaterThan(0);
  });

  it('wirft die Splats mit der geringsten Wirkung weg, nicht die letzten', () => {
    // Deckkraft und Ausdehnung steigen mit dem Index, also müssen die
    // hohen Indizes überleben.
    const { datei } = verkleinere(machePly(100), { shGrad: 0, maxBytes: 2 * 1024 });
    const scene = parsePly(alsArrayBuffer(datei));
    // x trägt den ursprünglichen Index.
    const behaltene = Array.from(scene.positions.filter((_, i) => i % 3 === 0));
    expect(Math.min(...behaltene)).toBeGreaterThan(50);
    expect(behaltene).toEqual([...behaltene].sort((a, b) => a - b));
  });

  it('dünnt nicht aus, wenn der gesenkte Grad schon reicht', () => {
    const { bericht } = verkleinere(machePly(10), { shGrad: 1, maxBytes: 10 * 1024 * 1024 });
    expect(bericht.ausgeduennt).toBe(0);
  });
});

describe('verkleinere — Fehlerfälle', () => {
  it('lehnt eine Datei ab, die keine .ply ist', () => {
    const junk = new TextEncoder().encode('kein ply\n').buffer;
    expect(() => verkleinere(junk)).toThrow(/keine \.ply/);
  });

  it('sagt bei komprimierten Dateien, was zu tun ist', () => {
    const kopf =
      'ply\nformat binary_little_endian 1.0\nelement vertex 1\n' +
      'property float x\nproperty uchar packed_0\nend_header\n';
    const buf = new TextEncoder().encode(kopf).buffer;
    expect(() => verkleinere(buf)).toThrow(/unkomprimiert/);
  });
});

describe('Werkzeug an der Kommandozeile', () => {
  let ausgabe: string;

  beforeAll(() => {
    const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
    execFileSync(process.execPath, [skript, '--klein']);
    const quelle = fileURLToPath(new URL('../test/fixtures/demo.ply', import.meta.url));
    const werkzeug = fileURLToPath(new URL('../tools/szene-verkleinern.mjs', import.meta.url));
    const ziel = fileURLToPath(new URL('../test/fixtures/demo.klein.ply', import.meta.url));
    ausgabe = execFileSync(process.execPath, [
      werkzeug,
      quelle,
      '--aus',
      ziel,
      '--sh',
      '0',
    ]).toString();
    const datei = readFileSync(ziel);
    const scene = parsePly(alsArrayBuffer(datei));
    expect(scene.shDegree).toBe(0);
    expect(scene.count).toBeGreaterThan(0);
  });

  it('meldet vorher und nachher mit Splatzahl, Grad und Größe', () => {
    expect(ausgabe).toMatch(/vorher\s+15\.000 Splats, SH Grad 1, [\d.]+ MiB/);
    expect(ausgabe).toMatch(/nachher\s+15\.000 Splats, SH Grad 0, [\d.]+ MiB/);
    expect(ausgabe).toMatch(/nichts ausgedünnt/);
  });
});
