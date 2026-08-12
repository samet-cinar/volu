import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
// Der Paketeintrag `main` zeigt auf eine CommonJS-Datei, das Paket ist aber
// als ES-Modul deklariert — ein Fehler im Paket. Der ES-Aufbau wird deshalb
// direkt eingebunden.
import { WgslReflect } from 'wgsl_reflect/wgsl_reflect.module.js';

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
});
