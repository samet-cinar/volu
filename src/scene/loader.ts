import type { SplatScene } from './types';
import { MAX_FILE_BYTES } from './limits';
import { type Blick, leereSzene } from './ply';

type Antwort =
  | { ok: true; kind: 'ganz'; scene: SplatScene }
  | {
      ok: true;
      kind: 'kopf';
      count: number;
      shDegree: number;
      shStride: number;
      blick: Blick | null;
    }
  | { ok: true; kind: 'teil'; von: number; bis: number; teil: SplatScene }
  | { ok: true; kind: 'fertig'; gelesen: number }
  | { ok: true; kind: 'keinStrom' }
  | { ok: false; message: string };

function neuerWorker(): Worker {
  return new Worker(new URL('./loader.worker.ts', import.meta.url), { type: 'module' });
}

/**
 * Wertet einen Datei-Inhalt in einem Hintergrund-Thread aus.
 *
 * Der Thread wird je Vorgang neu erzeugt und danach beendet. Das kostet
 * wenige Millisekunden und hat zwei Vorteile: eine kaputte Datei kann keinen
 * dauerhaften Zustand hinterlassen, und der Speicher ist danach sicher frei.
 */
function parseInWorker(buffer: ArrayBuffer, name: string): Promise<SplatScene> {
  const worker = neuerWorker();
  return new Promise<SplatScene>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<Antwort>): void => {
      worker.terminate();
      if (event.data.ok && event.data.kind === 'ganz') resolve(event.data.scene);
      else if (!event.data.ok) reject(new Error(event.data.message));
      else reject(new Error('Unerwartete Antwort aus dem Hintergrund.'));
    };
    worker.onerror = (): void => {
      worker.terminate();
      reject(new Error('Das Auswerten im Hintergrund ist unerwartet abgebrochen.'));
    };
    worker.postMessage({ kind: 'ganz', buffer, name }, [buffer]);
  });
}

/** Was der Lader meldet, während die Szene noch wächst. */
export interface Fortschritt {
  /** Anteil der geladenen Bytes, 0 … 1. */
  anteil: number;
  /** Die Szene in voller Größe — nur die ersten `bereit` Splats sind gültig. */
  scene: SplatScene;
  /** Wie viele Splats bereits gültig sind. */
  bereit: number;
  /** Der neu hinzugekommene Bereich `[von, bis)`. */
  von: number;
  bis: number;
}

function pruefeAntwort(url: string, response: Response): number {
  if (!response.ok) {
    throw new Error(`Die Szene "${url}" konnte nicht geladen werden (HTTP ${response.status}).`);
  }

  // Ein Webserver liefert bei einer unbekannten Adresse gern die Startseite
  // statt eines 404. Ohne diese Prüfung landet HTML im Parser, und der meldet
  // „keine .ply-Datei" — richtig, aber am eigentlichen Problem vorbei.
  const art = response.headers.get('content-type') ?? '';
  if (art.includes('text/html')) {
    throw new Error(`Unter "${url}" liegt keine Szene, sondern eine Webseite. Stimmt der Pfad?`);
  }

  const total = Number(response.headers.get('content-length') ?? 0);
  if (total > MAX_FILE_BYTES) {
    throw new Error(
      `Die Szene ist ${Math.round(total / 1024 / 1024)} MB groß und überschreitet die Obergrenze.`,
    );
  }
  return total;
}

/**
 * Lädt eine Szene von einer Adresse — und zeigt sie, **während** sie lädt.
 *
 * Der Hintergrund-Thread bekommt die Netzstücke einzeln und meldet zurück,
 * sobald daraus wieder ganze Splats geworden sind. `onTeil` wird für jeden
 * dieser Abschnitte aufgerufen; die Szene darin hat von Anfang an ihre volle
 * Größe, gültig sind aber nur die ersten `bereit` Splats.
 *
 * Für `.splat`-Dateien gibt es das nicht: sie haben keinen Kopf, aus dem sich
 * die Splat-Anzahl vorab ergäbe. Sie werden wie bisher am Stück ausgewertet.
 */
export async function loadScene(
  url: string,
  onProgress: (fraction: number) => void,
  onTeil?: (fortschritt: Fortschritt) => void,
): Promise<SplatScene> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`Die Szene "${url}" ist nicht erreichbar.`);
  }

  const total = pruefeAntwort(url, response);

  // Den Leser erst holen, wenn wirklich stufenweise gelesen wird: `getReader()`
  // **sperrt** den Körper der Antwort, und `arrayBuffer()` scheitert danach mit
  // „body stream is locked". Genau so war es kurz kaputt — jede Stelle ohne
  // Fortschritts-Rückruf lief in den Rückfallweg und damit in den Fehler.
  const koerper = response.body;
  if (!onTeil || total <= 0 || !koerper) {
    const buffer = await response.arrayBuffer();
    onProgress(1);
    return parseInWorker(buffer, url);
  }
  const melde = onTeil;
  const reader = koerper.getReader();

  const worker = neuerWorker();
  let scene: SplatScene | null = null as SplatScene | null;
  let bereit = 0;
  let empfangen = 0;

  const fertig = new Promise<void>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<Antwort>): void => {
      const antwort = event.data;
      if (!antwort.ok) {
        reject(new Error(antwort.message));
        return;
      }
      if (antwort.kind === 'kopf') {
        scene = leereSzene({
          count: antwort.count,
          shDegree: antwort.shDegree,
          shStride: antwort.shStride,
          blick: antwort.blick ?? null,
        } as Parameters<typeof leereSzene>[0]);
        return;
      }
      if (antwort.kind === 'teil' && scene) {
        const { von, bis, teil } = antwort;
        scene.positions.set(teil.positions, von * 3);
        scene.scales.set(teil.scales, von * 3);
        scene.rotations.set(teil.rotations, von * 4);
        scene.opacities.set(teil.opacities, von);
        scene.colors.set(teil.colors, von * 3);
        if (teil.sh.length > 0) scene.sh.set(teil.sh, von * (teil.sh.length / teil.count));
        bereit = bis;
        melde({ anteil: Math.min(1, empfangen / total), scene, bereit, von, bis });
        return;
      }
      if (antwort.kind === 'fertig' || antwort.kind === 'keinStrom') resolve();
    };
    worker.onerror = (): void => {
      reject(new Error('Das Auswerten im Hintergrund ist unerwartet abgebrochen.'));
    };
  });

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      empfangen += value.byteLength;
      if (empfangen > MAX_FILE_BYTES) {
        void reader.cancel();
        throw new Error('Die Szene ist größer als erlaubt und wurde abgebrochen.');
      }
      onProgress(Math.min(1, empfangen / total));
      const kopie = value.slice();
      worker.postMessage({ kind: 'stueck', bytes: kopie.buffer }, [kopie.buffer]);
    }
    worker.postMessage({ kind: 'ende' });
    await fertig;
  } finally {
    worker.terminate();
  }

  if (!scene || bereit === 0) {
    // Kein `.ply` — etwa eine `.splat`, die keinen Kopf hat und deshalb keine
    // vorab bekannte Splat-Anzahl. Dann noch einmal am Stück, dafür ohne
    // Zwischenstände.
    const erneut = await fetch(url);
    return parseInWorker(await erneut.arrayBuffer(), url);
  }
  return scene;
}

/**
 * Liest eine Datei, die jemand auf die Seite gezogen hat.
 *
 * Sie wird ausschließlich im Speicher dieses Tabs gelesen. Es gibt keinen
 * Weg nach draußen — die Inhaltsrichtlinie der Seite verbietet jede Verbindung
 * zu fremden Adressen (siehe `public/_headers`).
 */
export async function readSceneFile(file: File): Promise<SplatScene> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(
      `"${file.name}" ist ${Math.round(file.size / 1024 / 1024)} MB groß und überschreitet die Obergrenze.`,
    );
  }
  if (file.size === 0) {
    throw new Error(`"${file.name}" ist leer.`);
  }
  return parseInWorker(await file.arrayBuffer(), file.name);
}
