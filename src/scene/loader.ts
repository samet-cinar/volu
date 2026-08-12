import type { SplatScene } from './types';

type WorkerReply = { ok: true; scene: SplatScene } | { ok: false; message: string };

/**
 * Laedt eine Szene und laesst sie im Hintergrund-Thread auswerten,
 * damit die Seite waehrend des Auswertens nicht einfriert.
 */
export async function loadScene(
  url: string,
  onProgress: (fraction: number) => void,
): Promise<SplatScene> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Die Szene konnte nicht geladen werden (HTTP ${response.status}).`);
  }

  const total = Number(response.headers.get('content-length') ?? 0);
  const reader = response.body?.getReader();
  let buffer: ArrayBuffer;

  if (reader && total > 0) {
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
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

  const worker = new Worker(new URL('./loader.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<SplatScene>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkerReply>): void => {
        if (event.data.ok) resolve(event.data.scene);
        else reject(new Error(event.data.message));
      };
      worker.onerror = (): void => {
        reject(new Error('Das Auswerten im Hintergrund ist abgebrochen.'));
      };
      worker.postMessage(buffer, [buffer]);
    });
  } finally {
    worker.terminate();
  }
}
