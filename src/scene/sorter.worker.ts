import { sortByDepth } from './depthSort';

interface WorkerScope {
  onmessage: ((event: MessageEvent<InMessage>) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
}

type InMessage =
  | { kind: 'szene'; positions: ArrayBuffer; count: number }
  | { kind: 'sortiere'; view: Float32Array; recycled: ArrayBuffer | null };

const ctx = self as unknown as WorkerScope;

let positions: Float32Array | null = null;
let count = 0;

ctx.onmessage = (event: MessageEvent<InMessage>): void => {
  const message = event.data;

  if (message.kind === 'szene') {
    positions = new Float32Array(message.positions);
    count = message.count;
    return;
  }

  if (!positions) return;

  // Das Zielfeld wandert zwischen Thread und Hauptseite hin und her, statt
  // je Bild neu angelegt zu werden. Bei zwei Millionen Splats spart das
  // 8 MB Speicherverkehr pro Bild.
  const out =
    message.recycled && message.recycled.byteLength === count * 4
      ? new Uint32Array(message.recycled)
      : new Uint32Array(count);

  sortByDepth(positions, count, message.view, out);
  ctx.postMessage(out, [out.buffer]);
};
