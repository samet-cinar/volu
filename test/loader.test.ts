import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadScene } from '../src/scene/loader';

/**
 * Prüft den Lader **ohne** Netz und ohne Browser.
 *
 * Anlass war ein Fehler, der genau zwischen zwei Wegen lag: `getReader()`
 * sperrt den Körper einer Antwort, und `arrayBuffer()` scheitert danach mit
 * „body stream is locked". Der Lader holte sich den Leser immer, benutzte ihn
 * aber nur beim stufenweisen Laden — also lief jede Stelle **ohne**
 * Fortschritts-Rückruf in den Fehler. Die Tests im Projekt merkten davon
 * nichts, weil sie den Lader gar nicht anfassten.
 *
 * Der Hintergrund-Thread lässt sich in Node nicht starten; geprüft wird
 * deshalb, was **vor** ihm passiert. Das genügt für diese Fehlerklasse: sie
 * schlägt beim Lesen der Antwort zu, nicht beim Auswerten.
 */

let datei: Uint8Array;

beforeAll(() => {
  const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
  execFileSync(process.execPath, [skript, '--klein']);
  datei = new Uint8Array(
    readFileSync(fileURLToPath(new URL('./fixtures/demo.ply', import.meta.url))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Eine Antwort, die genau einmal gelesen werden darf — wie im Browser. */
function antwort(bytes: Uint8Array, kopfzeilen: Record<string, string> = {}) {
  let gesperrt = false;
  const koerper = {
    getReader() {
      gesperrt = true;
      let geliefert = false;
      return {
        read: () =>
          Promise.resolve(
            geliefert
              ? { done: true, value: undefined }
              : ((geliefert = true), { done: false, value: bytes }),
          ),
        cancel: () => Promise.resolve(),
      };
    },
  };
  return {
    ok: true,
    headers: {
      get: (name: string) =>
        ({ 'content-length': String(bytes.byteLength), ...kopfzeilen })[name.toLowerCase()] ?? null,
    },
    body: koerper,
    arrayBuffer: () => {
      if (gesperrt) {
        return Promise.reject(
          new TypeError("Failed to execute 'arrayBuffer' on 'Response': body stream is locked"),
        );
      }
      return Promise.resolve(bytes.buffer.slice(0, bytes.byteLength));
    },
  };
}

describe('loadScene', () => {
  it('sperrt den Antwortkörper nicht, wenn gar nicht stufenweise gelesen wird', async () => {
    // Der eigentliche Regressionsfall. Ohne `onTeil` darf `getReader()` nie
    // aufgerufen werden — sonst scheitert der Rückfallweg.
    vi.stubGlobal('fetch', () => Promise.resolve(antwort(datei)));

    // Der Hintergrund-Thread fehlt in Node; entscheidend ist, dass der Fehler
    // **nicht** „body stream is locked" lautet.
    await expect(loadScene('/scene.ply', () => undefined)).rejects.not.toThrow(/stream is locked/);
  });

  it('meldet eine Webseite statt einer Szene mit klarem Satz', async () => {
    vi.stubGlobal('fetch', () =>
      Promise.resolve(antwort(datei, { 'content-type': 'text/html; charset=utf-8' })),
    );
    await expect(loadScene('/falsch', () => undefined)).rejects.toThrow(/keine Szene, sondern/);
  });

  it('meldet eine nicht erreichbare Adresse als solche', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('offline')));
    await expect(loadScene('/weg.ply', () => undefined)).rejects.toThrow(/nicht erreichbar/);
  });

  it('meldet einen Fehlschlag des Servers mit seinem Rückgabewert', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve({ ...antwort(datei), ok: false, status: 404 }));
    await expect(loadScene('/fehlt.ply', () => undefined)).rejects.toThrow(/HTTP 404/);
  });
});
