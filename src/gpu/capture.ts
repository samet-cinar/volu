import type { Bild } from '../render/reference';

/**
 * Rückgabe des gezeichneten Bildes von der Grafikkarte.
 *
 * Drei Eigenheiten von WebGPU, die man hier kennen muss — jede einzelne ergibt
 * sonst ein Bild, das *fast* stimmt oder gar nicht:
 *
 * 1. **`getCurrentTexture()` liefert bei jedem Aufruf eine neue Textur.** Die
 *    Kopie muss deshalb im **selben Befehlsblock** stehen wie das Zeichnen.
 *    Kopiert man danach, erwischt man eine frische, leere Textur — das Ergebnis
 *    ist ein schwarzes Bild.
 * 2. **Die Zeilen müssen auf 256 Byte ausgerichtet sein.** Bei einer Breite,
 *    die nicht aufgeht, ist jede Zeile im Puffer breiter als das Bild.
 * 3. **Die Kanalreihenfolge hängt vom Format ab.** Auf den meisten Geräten
 *    liefert `getPreferredCanvasFormat()` `bgra8unorm` — dann sind Rot und
 *    Blau vertauscht.
 */

const AUSRICHTUNG = 256;

export function bytesProZeile(width: number): number {
  return Math.ceil((width * 4) / AUSRICHTUNG) * AUSRICHTUNG;
}

export interface Rueckgabe {
  buffer: GPUBuffer;
  zeile: number;
}

/** Legt den Zielpuffer an. Muss vor dem Zeichnen geschehen. */
export function erzeugeRueckgabe(device: GPUDevice, width: number, height: number): Rueckgabe {
  const zeile = bytesProZeile(width);
  return {
    zeile,
    buffer: device.createBuffer({
      label: 'bildrueckgabe',
      size: zeile * height,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
    }),
  };
}

/** Hängt die Kopie an einen Befehlsblock an, in dem gerade gezeichnet wurde. */
export function haengeKopieAn(
  encoder: GPUCommandEncoder,
  texture: GPUTexture,
  ziel: Rueckgabe,
  width: number,
  height: number,
): void {
  encoder.copyTextureToBuffer(
    { texture },
    { buffer: ziel.buffer, bytesPerRow: ziel.zeile, rowsPerImage: height },
    { width, height },
  );
}

/** Liest den Puffer aus und packt ihn in ein Bild um. Gibt den Puffer frei. */
export async function leseRueckgabe(
  ziel: Rueckgabe,
  format: GPUTextureFormat,
  width: number,
  height: number,
): Promise<Bild> {
  await ziel.buffer.mapAsync(GPUMapMode.READ);
  const roh = new Uint8Array(ziel.buffer.getMappedRange()).slice();
  ziel.buffer.unmap();
  ziel.buffer.destroy();

  const blauZuerst = format.startsWith('bgra');
  const rgb = new Uint8ClampedArray(width * height * 3);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const von = y * ziel.zeile + x * 4;
      const nach = (y * width + x) * 3;
      rgb[nach] = blauZuerst ? roh[von + 2] : roh[von];
      rgb[nach + 1] = roh[von + 1];
      rgb[nach + 2] = blauZuerst ? roh[von] : roh[von + 2];
    }
  }

  return { width, height, rgb };
}
