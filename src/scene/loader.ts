import type { SplatScene } from './types';
import { MAX_FILE_BYTES } from './limits';

type WorkerReply = { ok: true; scene: SplatScene } | { ok: false; message: string };

/**
 * Wertet einen Datei-Inhalt in einem Hintergrund-Thread aus.
 *
 * Der Thread wird je Vorgang neu erzeugt und danach beendet. Das kostet
 * wenige Millisekunden und hat zwei Vorteile: eine kaputte Datei kann keinen
 * dauerhaften Zustand hinterlassen, und der Speicher ist danach sicher frei.
 */
function parseInWorker(buffer: ArrayBuffer, name: string): Promise<SplatScene> {
  const worker = new Worker(new URL('./loader.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<SplatScene>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<WorkerReply>): void => {
      worker.terminate();
      if (event.data.ok) resolve(event.data.scene);
      else reject(new Error(event.data.message));
    };
    worker.onerror = (): void => {
      worker.terminate();
      reject(new Error('Das Auswerten im Hintergrund ist unerwartet abgebrochen.'));
    };
    worker.postMessage({ buffer, name }, [buffer]);
  });
}

/** Lädt eine Szene von einer Adresse. */
export async function loadScene(
  url: string,
  onProgress: (fraction: number) => void,
): Promise<SplatScene> {
  let response: Response;
  try {
    response = await fetch(url);
  } catch {
    throw new Error(`Die Szene "${url}" ist nicht erreichbar.`);
  }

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

  const reader = response.body?.getReader();
  let buffer: ArrayBuffer;

  if (reader && total > 0) {
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.byteLength;
      if (received > MAX_FILE_BYTES) {
        void reader.cancel();
        throw new Error('Die Szene ist größer als erlaubt und wurde abgebrochen.');
      }
      chunks.push(value);
      onProgress(Math.min(1, received / total));
    }
    const merged = new Uint8Array(received);
    let at = 0;
    for (const chunk of chunks) {
      merged.set(chunk, at);
      at += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    buffer = await response.arrayBuffer();
    onProgress(1);
  }

  return parseInWorker(buffer, url);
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
