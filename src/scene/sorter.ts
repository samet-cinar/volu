import type { Mat4 } from '../math/mat4';

export interface Sorter {
  /**
   * Fordert eine Reihenfolge für diesen Blickwinkel an. Läuft noch eine
   * Sortierung, wird nur der neueste Wunsch gemerkt — es staut sich nichts an.
   */
  request(view: Mat4): void;
  /** Die zuletzt fertig gewordene Reihenfolge, oder `null`. Danach wieder `null`. */
  take(): Uint32Array<ArrayBuffer> | null;
  /** Gibt ein abgeholtes Feld zur Wiederverwendung zurück. */
  recycle(order: Uint32Array<ArrayBuffer>): void;
  dispose(): void;
}

/**
 * Sortiert die Splats in einem Hintergrund-Thread.
 *
 * Bewusst **nicht** im Takt der Bilder: die Anzeige benutzt immer die zuletzt
 * fertige Reihenfolge. Dadurch fällt die Bildrate nie unter die Sortierdauer.
 * Beim schnellen Drehen hängt die Reihenfolge um ein bis zwei Bilder nach,
 * was man nicht sieht — ein Ruckeln dagegen schon.
 */
export function createSorter(positions: Float32Array<ArrayBuffer>, count: number): Sorter {
  const worker = new Worker(new URL('./sorter.worker.ts', import.meta.url), { type: 'module' });

  // Eine eigene Kopie: das Original bleibt für die Grafikkarte auf der Hauptseite.
  const copy = positions.slice();
  worker.postMessage({ kind: 'szene', positions: copy.buffer, count }, [copy.buffer]);

  let busy = false;
  let pending: Mat4 | null = null;
  let ready: Uint32Array<ArrayBuffer> | null = null;
  let spare: ArrayBuffer | null = null;
  let disposed = false;

  function send(view: Mat4): void {
    busy = true;
    const recycled = spare;
    spare = null;
    worker.postMessage(
      { kind: 'sortiere', view, recycled },
      recycled ? [recycled] : [],
    );
  }

  worker.onmessage = (event: MessageEvent<Uint32Array<ArrayBuffer>>): void => {
    busy = false;
    ready = event.data;
    if (pending && !disposed) {
      const next = pending;
      pending = null;
      send(next);
    }
  };

  return {
    request(view: Mat4): void {
      if (disposed) return;
      if (busy) {
        pending = view;
        return;
      }
      send(view);
    },

    take(): Uint32Array<ArrayBuffer> | null {
      const order = ready;
      ready = null;
      return order;
    },

    recycle(order: Uint32Array<ArrayBuffer>): void {
      if (!disposed && !spare) spare = order.buffer;
    },

    dispose(): void {
      disposed = true;
      worker.terminate();
    },
  };
}
