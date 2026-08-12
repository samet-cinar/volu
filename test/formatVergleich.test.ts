import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseScene } from '../src/scene/parse';
import type { SplatScene } from '../src/scene/types';

/**
 * Beide Formate werden aus **derselben** Quelle geschrieben
 * (`tools/make-demo-scene.mjs --klein`). Weicht das Ergebnis der beiden
 * Parser voneinander ab, liegt es an einem der beiden — und nicht an
 * unterschiedlichen Ausgangsdaten.
 *
 * Dieser Test fängt genau die Fehler, die einzeln unauffällig bleiben:
 * eine vergessene Exponentialfunktion, eine vertauschte Reihenfolge im
 * Quaternion, ein Farbkanal, der mit dem falschen Faktor umgerechnet wird.
 */
let ausPly: SplatScene;
let ausSplat: SplatScene;

const lies = (name: string): ArrayBuffer => {
  const datei = readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));
  return datei.buffer.slice(datei.byteOffset, datei.byteOffset + datei.byteLength);
};

beforeAll(() => {
  const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
  execFileSync(process.execPath, [skript, '--klein']);
  ausPly = parseScene(lies('demo.ply'), 'demo.ply');
  ausSplat = parseScene(lies('demo.splat'), 'demo.splat');
});

/** Größter Unterschied zwischen zwei Feldern. */
function groessteAbweichung(a: Float32Array, b: Float32Array): number {
  let max = 0;
  for (let i = 0; i < a.length; i++) max = Math.max(max, Math.abs(a[i] - b[i]));
  return max;
}

describe('.ply und .splat aus derselben Quelle', () => {
  it('enthalten gleich viele Splats', () => {
    expect(ausSplat.count).toBe(ausPly.count);
    expect(ausPly.count).toBeGreaterThan(10);
  });

  it('liefern dieselben Positionen', () => {
    expect(groessteAbweichung(ausPly.positions, ausSplat.positions)).toBeLessThan(1e-5);
  });

  it('liefern dieselbe Ausdehnung — trotz log in .ply und linear in .splat', () => {
    expect(groessteAbweichung(ausPly.scales, ausSplat.scales)).toBeLessThan(1e-5);
  });

  it('liefern dieselbe Farbe, bis auf die Stauchung auf ein Byte in .splat', () => {
    // Ein Byte je Kanal heißt: höchstens 1/255 Unterschied, plus Rundung.
    expect(groessteAbweichung(ausPly.colors, ausSplat.colors)).toBeLessThan(1 / 255 + 1e-6);
  });

  it('liefern dieselbe Deckkraft, bis auf die Stauchung auf ein Byte', () => {
    expect(groessteAbweichung(ausPly.opacities, ausSplat.opacities)).toBeLessThan(1 / 255 + 1e-6);
  });

  it('liefern dieselbe Drehung, bis auf die Stauchung auf ein Byte', () => {
    // Die Quaternionen sind normalisiert; ein Byte je Anteil ergibt eine
    // Genauigkeit von rund 1/128.
    let max = 0;
    for (let i = 0; i < ausPly.count; i++) {
      // q und −q beschreiben dieselbe Drehung — deshalb beide Vorzeichen prüfen.
      let gleich = 0;
      let gespiegelt = 0;
      for (let k = 0; k < 4; k++) {
        const p = ausPly.rotations[i * 4 + k];
        const s = ausSplat.rotations[i * 4 + k];
        gleich = Math.max(gleich, Math.abs(p - s));
        gespiegelt = Math.max(gespiegelt, Math.abs(p + s));
      }
      max = Math.max(max, Math.min(gleich, gespiegelt));
    }
    expect(max).toBeLessThan(0.02);
  });
});
