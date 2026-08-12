/**
 * Gleichheitsprüfung: zeichnet dieselbe Szene aus demselben Blickwinkel
 * einmal auf der Grafikkarte und vergleicht das Ergebnis mit dem Bild des
 * Referenz-Renderers (`test/fixtures/referenz.png`).
 *
 * **Warum das nötig ist:** Shader und Referenz enthalten denselben Rechenweg
 * zweimal (ADR 0003). Bisher hielt sie nur Disziplin zusammen. Diese Seite
 * misst nach.
 *
 * **Warum sie nicht im Auslieferungsstand landet:** Vite nimmt beim Bauen nur
 * `index.html` als Einstieg. Diese Datei wird ausschließlich vom
 * Entwicklungsserver ausgeliefert — `npm run check:security` bestätigt, dass
 * `dist/` sie nicht enthält.
 *
 * Aufruf: `npm run dev`, dann `/pruefung/gpu.html` öffnen.
 */
import { initGpu } from '../src/gpu/device';
import { createRenderer } from '../src/gpu/renderer';
import { parseScene } from '../src/scene/parse';
import { frameScene } from '../src/camera/camera';
import { groessterUnterschied, type Bild } from '../src/render/reference';

import szeneUrl from '../test/fixtures/demo.ply?url';
import referenzUrl from '../test/fixtures/referenz.png?url';

const BREITE = 320;
const HOEHE = 240;
/** Dieselbe Kamera wie in `test/referenz.test.ts`. */
const YAW = 0.6;
const PITCH = 0.45;

const ausgabe = document.getElementById('ergebnis') as HTMLParagraphElement;
const canvas = document.getElementById('gpu') as HTMLCanvasElement;

interface Ergebnis {
  unterschied: number;
  bestanden: boolean;
  hinweis: string;
}

/** Das Vergleichsbild über den Browser einlesen — dafür braucht es keinen eigenen Leser. */
async function ladeReferenz(): Promise<Bild> {
  const blob = await (await fetch(referenzUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  const flaeche = new OffscreenCanvas(bitmap.width, bitmap.height);
  const zeichner = flaeche.getContext('2d');
  if (!zeichner) throw new Error('Kein 2D-Kontext für das Vergleichsbild.');

  zeichner.drawImage(bitmap, 0, 0);
  const daten = zeichner.getImageData(0, 0, bitmap.width, bitmap.height).data;

  const rgb = new Uint8ClampedArray(bitmap.width * bitmap.height * 3);
  for (let i = 0; i < bitmap.width * bitmap.height; i++) {
    rgb[i * 3] = daten[i * 4];
    rgb[i * 3 + 1] = daten[i * 4 + 1];
    rgb[i * 3 + 2] = daten[i * 4 + 2];
  }
  return { width: bitmap.width, height: bitmap.height, rgb };
}

async function pruefe(): Promise<Ergebnis> {
  const gpu = await initGpu(canvas);

  const rohdaten = await (await fetch(szeneUrl)).arrayBuffer();
  const scene = parseScene(rohdaten, 'demo.ply');
  const kamera = { ...frameScene(scene, BREITE / HOEHE), yaw: YAW, pitch: PITCH };

  const renderer = createRenderer(gpu, scene);
  renderer.resize(BREITE, HOEHE, 1);

  // Mehrere Bilder: der Sortierer arbeitet nebenläufig, das erste Bild nutzt
  // noch die Reihenfolge aus der Datei.
  //
  // Bewusst **ohne** requestAnimationFrame: in einem Tab, der nicht im
  // Vordergrund liegt, drosselt der Browser das auf nahezu null, und die
  // Prüfung bliebe stehen. `onSubmittedWorkDone` wartet auf die Grafikkarte
  // selbst, `setTimeout` lässt die Nachrichten des Sortierers durch.
  for (let i = 0; i < 12; i++) {
    renderer.render(kamera, 16.7);
    await gpu.device.queue.onSubmittedWorkDone();
    await new Promise((r) => setTimeout(r, 16));
  }

  const vonGpu = await renderer.capture(kamera);
  const referenz = await ladeReferenz();
  const unterschied = groessterUnterschied(vonGpu, referenz);

  // Die Grafikkarte rechnet in 32 Bit und rundet anders als JavaScript; dazu
  // kommt die Rasterung auf ganze Bildpunkte. Ein einstelliger Unterschied ist
  // erwartbar, ein zweistelliger wäre ein echter Unterschied im Rechenweg.
  const grenze = 12;
  return {
    unterschied,
    bestanden: unterschied <= grenze,
    hinweis: `größter Unterschied ${unterschied} von 255 (erlaubt: ${grenze})`,
  };
}

pruefe()
  .then((ergebnis) => {
    ausgabe.textContent = `${ergebnis.bestanden ? 'BESTANDEN' : 'ABWEICHUNG'} — ${ergebnis.hinweis}`;
    Object.assign(window as unknown as Record<string, unknown>, { __pruefung: ergebnis });
  })
  .catch((err: unknown) => {
    const text = err instanceof Error ? err.message : String(err);
    ausgabe.textContent = `FEHLER — ${text}`;
    Object.assign(window as unknown as Record<string, unknown>, {
      __pruefung: { unterschied: -1, bestanden: false, hinweis: text },
    });
  });
