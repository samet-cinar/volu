import { parseScene } from './parse';

/**
 * Der Umweg über eine eigene Beschreibung ist Absicht: die vollständigen
 * Worker-Typen von TypeScript vertragen sich nicht mit der DOM-Bibliothek,
 * und diese Datei braucht ohnehin nur zwei Dinge davon.
 */
interface WorkerScope {
  onmessage: ((event: MessageEvent<Auftrag>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

export interface Auftrag {
  buffer: ArrayBuffer;
  /** Nur für die Fehlermeldung — über das Format entscheidet der Inhalt. */
  name: string;
}

const ctx = self as unknown as WorkerScope;

ctx.onmessage = (event: MessageEvent<Auftrag>): void => {
  try {
    const scene = parseScene(event.data.buffer, event.data.name);
    ctx.postMessage({ ok: true, scene }, [
      scene.positions.buffer,
      scene.scales.buffer,
      scene.rotations.buffer,
      scene.opacities.buffer,
      scene.colors.buffer,
    ]);
  } catch (err: unknown) {
    ctx.postMessage({
      ok: false,
      message: err instanceof Error ? err.message : String(err),
    });
  }
};
