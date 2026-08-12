import { parsePly } from './ply';

/**
 * Der Umweg ueber eine eigene Beschreibung ist Absicht: die vollstaendigen
 * Worker-Typen von TypeScript vertragen sich nicht mit der DOM-Bibliothek,
 * und diese Datei braucht ohnehin nur zwei Dinge davon.
 */
interface WorkerScope {
  onmessage: ((event: MessageEvent<ArrayBuffer>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

const ctx = self as unknown as WorkerScope;

ctx.onmessage = (event: MessageEvent<ArrayBuffer>): void => {
  try {
    const scene = parsePly(event.data);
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
