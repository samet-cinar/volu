/**
 * Lastmessung: wie viele Bilder je Sekunde schafft die Grafikkarte wirklich?
 *
 * **Warum eine eigene Seite:** die Anwendung zeichnet über
 * `requestAnimationFrame`. Der Browser drosselt das in einem Tab, der nicht im
 * Vordergrund liegt, auf etwa ein Bild je Sekunde — jede Messung von außen ist
 * damit wertlos. Diese Seite treibt das Zeichnen stattdessen selbst an und
 * wartet auf `queue.onSubmittedWorkDone()`, also auf die Grafikkarte.
 *
 * Gemessen wird der **Median**, nicht der Mittelwert: einzelne lange Bilder
 * (Speicherbereinigung, Treiber) sollen die Aussage nicht verschieben.
 *
 * Aufruf: `npm run dev`, dann `/pruefung/last.html?szene=/pruefung/szenen/gross.ply`
 * (die große Szene entsteht mit `npm run scene:gross` und liegt bewusst außerhalb
 * von `public/` — siehe `npm run check:grenzen`).
 */
import { initGpu } from '../src/gpu/device';
import { createRenderer } from '../src/gpu/renderer';
import { loadScene } from '../src/scene/loader';
import { frameScene, type CameraState } from '../src/camera/camera';

const ausgabe = document.getElementById('ergebnis') as HTMLPreElement;
const canvas = document.getElementById('gpu') as HTMLCanvasElement;

const parameter = new URL(window.location.href).searchParams;
const gewuenscht = parameter.get('szene') ?? 'scene.ply';
/** Immer gegen die Wurzel auflösen — sonst landet man in /pruefung/. */
const szene =
  gewuenscht.startsWith('/') || gewuenscht.includes('://') ? gewuenscht : `/${gewuenscht}`;
const BREITE = Number(parameter.get('breite') ?? 1920);
const HOEHE = Number(parameter.get('hoehe') ?? 1080);
/** So viele Bilder werden gemessen, nach einem Vorlauf gleicher Länge. */
const BILDER = Number(parameter.get('bilder') ?? 120);

const zeige = (text: string): void => {
  ausgabe.textContent = text;
};

function auswerten(zeiten: number[]): Record<string, number> {
  const sortiert = [...zeiten].sort((a, b) => a - b);
  const bei = (anteil: number): number => sortiert[Math.floor(sortiert.length * anteil)];
  return {
    bilder: zeiten.length,
    medianMs: +bei(0.5).toFixed(2),
    bestesMs: +sortiert[0].toFixed(2),
    schlechtestesMs: +sortiert[sortiert.length - 1].toFixed(2),
    perzentil95Ms: +bei(0.95).toFixed(2),
    bilderProSekunde: +(1000 / bei(0.5)).toFixed(1),
  };
}

async function messen(): Promise<void> {
  zeige(`lädt ${szene} …`);
  const gpu = await initGpu(canvas, (m) => {
    zeige(`Fehler der Grafikkarte: ${m}`);
  });

  const scene = await loadScene(szene, (anteil) => {
    zeige(`lädt ${szene} … ${Math.round(anteil * 100)} %`);
  });

  const renderer = createRenderer(gpu, scene);
  renderer.resize(BREITE, HOEHE, 1);
  const basis = frameScene(scene, BREITE / HOEHE);

  /** Die Kamera dreht sich — sonst misst man den günstigsten Fall. */
  const kameraFuer = (i: number): CameraState => ({
    ...basis,
    yaw: (i / BILDER) * Math.PI * 2,
    pitch: 0.3 + Math.sin(i / 9) * 0.2,
  });

  zeige(`${scene.count.toLocaleString('de-DE')} Splats geladen — Vorlauf …`);

  // Vorlauf: der Sortierer muss einmal durch, Puffer müssen warm werden.
  for (let i = 0; i < BILDER; i++) {
    renderer.render(kameraFuer(i), 16.7);
    await gpu.device.queue.onSubmittedWorkDone();
  }

  zeige(`${scene.count.toLocaleString('de-DE')} Splats — Messung läuft …`);

  const zeiten: number[] = [];
  for (let i = 0; i < BILDER; i++) {
    const start = performance.now();
    renderer.render(kameraFuer(i), 16.7);
    await gpu.device.queue.onSubmittedWorkDone();
    zeiten.push(performance.now() - start);
  }

  const ergebnis = {
    szene,
    splats: scene.count,
    shGrad: scene.shDegree,
    aufloesung: `${BREITE}×${HOEHE}`,
    ...auswerten(zeiten),
  };

  zeige(JSON.stringify(ergebnis, null, 2));
  Object.assign(window as unknown as Record<string, unknown>, { __last: ergebnis });
}

messen().catch((err: unknown) => {
  const text = err instanceof Error ? err.message : String(err);
  zeige(`FEHLER — ${text}`);
  Object.assign(window as unknown as Record<string, unknown>, { __last: { fehler: text } });
});
