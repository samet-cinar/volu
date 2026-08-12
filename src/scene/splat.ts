import type { SplatScene } from './types';
import { MAX_FILE_BYTES, MAX_SPLATS } from './limits';

export class SplatFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SplatFormatError';
  }
}

/**
 * Das `.splat`-Format hat keinen Kopf. Jeder Splat belegt genau 32 Byte:
 *
 * | Bytes | Inhalt                                              |
 * |-------|-----------------------------------------------------|
 * |  0–11 | Position, 3 × float32                               |
 * | 12–23 | Ausdehnung, 3 × float32 — bereits linear, nicht log |
 * | 24–27 | Farbe und Deckkraft, 4 × uint8                       |
 * | 28–31 | Drehung als (w, x, y, z), 4 × uint8                  |
 *
 * Die Drehung ist auf ein Byte gestaucht: `wert = q * 128 + 128`.
 */
export const SPLAT_STRIDE = 32;

/** Umkehrung der Stauchung eines Quaternion-Anteils auf ein Byte. */
const unpackQuat = (byte: number): number => (byte - 128) / 128;

export function parseSplat(buffer: ArrayBuffer): SplatScene {
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new SplatFormatError(
      `Die Datei ist ${Math.round(buffer.byteLength / 1024 / 1024)} MB groß und überschreitet die Obergrenze.`,
    );
  }
  if (buffer.byteLength === 0) {
    throw new SplatFormatError('Die Datei ist leer.');
  }
  if (buffer.byteLength % SPLAT_STRIDE !== 0) {
    throw new SplatFormatError(
      `Eine .splat-Datei besteht aus Blöcken zu ${SPLAT_STRIDE} Byte. Diese hat ${buffer.byteLength} Byte, das geht nicht auf — vermutlich ist der Download abgebrochen oder es ist ein anderes Format.`,
    );
  }

  const count = buffer.byteLength / SPLAT_STRIDE;
  if (count > MAX_SPLATS) {
    throw new SplatFormatError(
      `Die Datei enthält ${count.toLocaleString('de-DE')} Splats. Die Obergrenze liegt bei ${MAX_SPLATS.toLocaleString('de-DE')}.`,
    );
  }

  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 4);
  const opacities = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  const finite = (x: number, fallback = 0): number => (Number.isFinite(x) ? x : fallback);

  for (let i = 0; i < count; i++) {
    const at = i * SPLAT_STRIDE;

    for (let k = 0; k < 3; k++) {
      positions[i * 3 + k] = finite(view.getFloat32(at + k * 4, true));
      // Die Ausdehnung liegt hier bereits linear vor — anders als in .ply,
      // wo sie erst durch die Exponentialfunktion muss.
      scales[i * 3 + k] = Math.max(0, finite(view.getFloat32(at + 12 + k * 4, true)));
      colors[i * 3 + k] = bytes[at + 24 + k] / 255;
    }

    opacities[i] = bytes[at + 27] / 255;

    const w = unpackQuat(bytes[at + 28]);
    const x = unpackQuat(bytes[at + 29]);
    const y = unpackQuat(bytes[at + 30]);
    const z = unpackQuat(bytes[at + 31]);
    const len = Math.hypot(x, y, z, w);
    if (len > 0) {
      rotations[i * 4] = x / len;
      rotations[i * 4 + 1] = y / len;
      rotations[i * 4 + 2] = z / len;
      rotations[i * 4 + 3] = w / len;
    } else {
      rotations[i * 4 + 3] = 1;
    }
  }

  // Das .splat-Format kennt keine Kugelflächenfunktionen: die Farbe steht dort
  // fertig als Byte je Kanal. Eine Aufnahme in diesem Format hat also keine
  // blickwinkelabhängigen Glanzlichter — das ist eine Eigenschaft des Formats,
  // kein Verlust beim Lesen.
  return {
    count,
    positions,
    scales,
    rotations,
    opacities,
    colors,
    shDegree: 0,
    sh: new Float32Array(0),
  };
}
