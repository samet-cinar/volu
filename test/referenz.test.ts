import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderReference, groessterUnterschied, type Bild } from '../src/render/reference';
import { encodePng, decodePng } from '../src/render/png';
import { parseScene } from '../src/scene/parse';
import { frameScene, defaultCamera, type CameraState } from '../src/camera/camera';
import type { SplatScene } from '../src/scene/types';

const BREITE = 320;
const HOEHE = 240;

/**
 * Erlaubter Unterschied je Farbkanal. Null wäre zu streng: Gleitkomma rundet
 * je nach Rechner minimal anders. Zwei Stufen von 255 sind unsichtbar und
 * fangen trotzdem jede echte Änderung am Rechenweg ab.
 */
const TOLERANZ = 2;

const pfad = (name: string): string =>
  fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url));

let scene: SplatScene;
let kamera: CameraState;

beforeAll(() => {
  const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
  execFileSync(process.execPath, [skript, '--klein']);

  const datei = readFileSync(pfad('demo.ply'));
  scene = parseScene(
    datei.buffer.slice(datei.byteOffset, datei.byteOffset + datei.byteLength),
    'demo.ply',
  );
  // Fester Blickwinkel, damit das Bild von Lauf zu Lauf gleich bleibt.
  kamera = { ...frameScene(scene, BREITE / HOEHE), yaw: 0.6, pitch: 0.45 };
});

describe('Referenz-Renderer', () => {
  it('zeichnet ein Bild in der gewünschten Größe', () => {
    const bild = renderReference(scene, kamera, BREITE, HOEHE);
    expect(bild.width).toBe(BREITE);
    expect(bild.height).toBe(HOEHE);
    expect(bild.rgb).toHaveLength(BREITE * HOEHE * 3);
  });

  it('zeichnet überhaupt etwas — nicht nur den Hintergrund', () => {
    const bild = renderReference(scene, kamera, BREITE, HOEHE);
    const einzigartig = new Set(Array.from(bild.rgb));
    expect(einzigartig.size).toBeGreaterThan(20);
  });

  it('liefert bei gleicher Eingabe immer dasselbe Bild', () => {
    const a = renderReference(scene, kamera, BREITE, HOEHE);
    const b = renderReference(scene, kamera, BREITE, HOEHE);
    expect(groessterUnterschied(a, b)).toBe(0);
  });

  it('ändert das Bild, wenn sich die Kamera dreht', () => {
    const a = renderReference(scene, kamera, BREITE, HOEHE);
    const b = renderReference(scene, { ...kamera, yaw: kamera.yaw + 1 }, BREITE, HOEHE);
    expect(groessterUnterschied(a, b)).toBeGreaterThan(TOLERANZ);
  });

  it('ändert das Bild, wenn die Kugelflächenfunktionen abgeschaltet werden', () => {
    // Der Beweis, dass die blickwinkelabhängige Farbe tatsächlich wirkt.
    const mit = renderReference(scene, kamera, BREITE, HOEHE);
    const ohne = renderReference({ ...scene, shDegree: 0 }, kamera, BREITE, HOEHE);
    expect(scene.shDegree).toBeGreaterThan(0);
    expect(groessterUnterschied(mit, ohne)).toBeGreaterThan(TOLERANZ);
  });

  it('zeigt einen leeren Ausschnitt als reinen Hintergrund', () => {
    const weitWeg = { ...defaultCamera(), target: [9999, 9999, 9999] as [number, number, number] };
    const bild = renderReference(scene, weitWeg, 32, 32);
    const einzigartig = new Set(Array.from(bild.rgb));
    expect(einzigartig.size).toBeLessThanOrEqual(3);
  });
});

describe('PNG', () => {
  it('überlebt Schreiben und Lesen unverändert', () => {
    const bild = renderReference(scene, kamera, 40, 30);
    expect(groessterUnterschied(decodePng(encodePng(bild)), bild)).toBe(0);
  });

  it('lehnt eine Datei ohne PNG-Kennung ab', () => {
    expect(() => decodePng(Buffer.from('kein png'))).toThrow(/keine PNG/);
  });
});

describe('Vergleichsbild', () => {
  it('stimmt mit dem hinterlegten Bild überein', () => {
    const bild = renderReference(scene, kamera, BREITE, HOEHE);
    const referenzPfad = pfad('referenz.png');

    if (!existsSync(referenzPfad)) {
      writeFileSync(referenzPfad, encodePng(bild));
      throw new Error(
        'Es gab noch kein Vergleichsbild — es wurde gerade angelegt. ' +
          'Bitte ansehen, und wenn es stimmt, mit einchecken.',
      );
    }

    const referenz: Bild = decodePng(readFileSync(referenzPfad));
    const unterschied = groessterUnterschied(bild, referenz);

    if (unterschied > TOLERANZ) {
      // Das tatsächliche Bild danebenlegen, damit man beide vergleichen kann.
      writeFileSync(pfad('referenz.tatsaechlich.png'), encodePng(bild));
    }

    expect(
      unterschied,
      'Das Bild weicht vom hinterlegten ab. Beide liegen in test/fixtures/ — ' +
        'ansehen. Ist die Änderung gewollt, referenz.png ersetzen.',
    ).toBeLessThanOrEqual(TOLERANZ);
  });
});
