import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Der Paketeintrag `main` zeigt auf eine CommonJS-Datei, das Paket ist aber
// als ES-Modul deklariert — ein Fehler im Paket. Der ES-Aufbau wird deshalb
// direkt eingebunden.
import { WgslReflect } from 'wgsl_reflect/wgsl_reflect.module.js';
import { UNIFORM_BYTES } from '../src/gpu/uniformLayout';

/**
 * Prüft die Shader, ohne eine Grafikkarte zu brauchen.
 *
 * Der Hintergrund: ein Shader wird erst beim Start im Browser übersetzt. Ein
 * Tippfehler oder eine Regel, die WGSL anders sieht als erwartet, fällt daher
 * erst auf, wenn jemand die Seite öffnet — in der Prüfkette gibt es keine
 * Grafikkarte. Dieser Test liest die Dateien mit einem echten WGSL-Parser und
 * macht daraus einen Fehlschlag im Bau.
 *
 * Er ersetzt keine Prüfung auf dem Gerät (Typregeln und Grenzen der
 * Grafikkarte bleiben außen vor), fängt aber die häufigste Fehlerart ab.
 */
const shaderDir = fileURLToPath(new URL('../src/gpu/shaders', import.meta.url));
const dateien = readdirSync(shaderDir).filter((f) => f.endsWith('.wgsl'));

describe('WGSL-Shader', () => {
  it('es gibt überhaupt welche zu prüfen', () => {
    expect(dateien.length).toBeGreaterThan(0);
  });

  it.each(dateien)('%s lässt sich fehlerfrei einlesen', (name) => {
    const quelle = readFileSync(join(shaderDir, name), 'utf8');
    expect(() => new WgslReflect(quelle)).not.toThrow();
  });

  it('splats.wgsl hat die erwarteten Ein- und Ausgänge', () => {
    const reflect = new WgslReflect(readFileSync(join(shaderDir, 'splats.wgsl'), 'utf8'));

    const namen = reflect.entry.vertex.map((e) => e.name);
    expect(namen).toContain('vs');
    expect(reflect.entry.fragment.map((e) => e.name)).toContain('fs');

    // Die Bindungen müssen zu denen in renderer.ts passen. Weichen sie ab,
    // scheitert erst das Erzeugen der Bindegruppe im Browser.
    const bindungen = [...reflect.uniforms, ...reflect.storage].map((r) => r.binding).sort();
    expect(bindungen).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  });

  it('der Uniform-Block ist genau so groß wie der Puffer in renderer.ts', () => {
    // Der teuerste Fehler dieses Projekts. Stimmt die Größe nicht, lehnt
    // WebGPU die Bindung ab — **stumm**, ohne Ausnahme und ohne Eintrag in
    // der Konsole. Das Ergebnis ist ein schwarzes Bild ohne jeden Hinweis.
    //
    // Auslöser war ein abschließendes `vec3u`: es verlangt eine
    // 16-Byte-Ausrichtung und blähte die Struktur von 176 auf 192 Byte auf.
    const reflect = new WgslReflect(readFileSync(join(shaderDir, 'splats.wgsl'), 'utf8'));
    const kamera = reflect.uniforms.find((u) => u.name === 'cam');

    expect(kamera, 'Der Uniform-Block "cam" fehlt im Shader').toBeDefined();
    expect(
      kamera?.type.size,
      'Der Shader erwartet eine andere Blockgröße als renderer.ts schreibt. ' +
        'WebGPU meldet das nicht — das Bild bliebe einfach schwarz.',
    ).toBe(UNIFORM_BYTES);
  });

  it('sortierung.wgsl hat die drei Durchgänge und passende Bindungen', () => {
    const reflect = new WgslReflect(readFileSync(join(shaderDir, 'sortierung.wgsl'), 'utf8'));

    const namen = reflect.entry.compute.map((e) => e.name);
    expect(namen).toContain('zaehlen');
    expect(namen).toContain('praefix');
    expect(namen).toContain('streuen');

    const bindungen = [...reflect.uniforms, ...reflect.storage].map((r) => r.binding).sort();
    expect(bindungen).toEqual([0, 1, 2, 3]);
  });

  it('der Par-Block der Sortierung ist genau 32 Byte groß', () => {
    // Dieselbe Falle wie oben, an einer zweiten Stelle: `sortierung.ts` legt
    // einen ArrayBuffer mit 32 Byte an. Wächst die Struktur im Shader, ohne
    // dass die Zahl mitwandert, bleibt das Bild wieder stumm falsch.
    const reflect = new WgslReflect(readFileSync(join(shaderDir, 'sortierung.wgsl'), 'utf8'));
    const par = reflect.uniforms.find((u) => u.name === 'par');
    expect(par, 'Der Uniform-Block "par" fehlt im Shader').toBeDefined();
    expect(par?.type.size).toBe(32);
  });

  it('die Arbeitsgruppengröße im Shader stimmt mit der in sortierung.ts überein', () => {
    // Der Shader teilt die 65.536 Fächer in 256 Blöcke à 256. Beides steht
    // fest verdrahtet im Shader; `sortierung.ts` rechnet mit derselben 256
    // die Anzahl der Arbeitsgruppen aus. Ein Auseinanderlaufen wäre nicht
    // sichtbar, sondern würde stillschweigend Splats auslassen.
    const quelle = readFileSync(join(shaderDir, 'sortierung.wgsl'), 'utf8');
    const groessen = [...quelle.matchAll(/@workgroup_size\((\d+)\)/g)].map((m) => Number(m[1]));
    expect(groessen.length).toBe(3);
    expect(new Set(groessen)).toEqual(new Set([256]));
  });
});
