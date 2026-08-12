import type { Mat4 } from '../math/mat4';

/**
 * Tiefe eines Punktes im Kameraraum. Die Kamera schaut entlang -z,
 * weiter entfernte Punkte haben also einen kleineren (negativeren) Wert.
 */
export function cameraDepth(view: Mat4, x: number, y: number, z: number): number {
  return view[2] * x + view[6] * y + view[10] * z + view[14];
}

/** Anzahl der Faecher der Zaehlsortierung. 16 Bit sind fein genug und passen in den Cache. */
const BUCKETS = 1 << 16;

const counts = new Uint32Array(BUCKETS);

/**
 * Ordnet die Splats von hinten nach vorne.
 *
 * Bewusst eine **Zaehlsortierung** statt `Array.prototype.sort`: die Laufzeit
 * ist linear in der Anzahl der Splats statt n·log(n), es entsteht kein Muell
 * fuer die Speicherbereinigung, und bei zwei Millionen Splats ist das der
 * Unterschied zwischen ruckeln und nicht ruckeln.
 *
 * Die Tiefe wird dafuer auf 16 Bit gerastert. Der dadurch mögliche Fehler
 * liegt weit unter der Ausdehnung eines Splats und ist nicht sichtbar.
 *
 * @param out Zielfeld, wird beschrieben und zurueckgegeben (kein neuer Speicher je Bild)
 */
export function sortByDepth(
  positions: Float32Array,
  count: number,
  view: Mat4,
  out: Uint32Array,
): Uint32Array {
  if (count === 0) return out;

  let min = Infinity;
  let max = -Infinity;
  const depths = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const d = cameraDepth(view, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
    depths[i] = d;
    if (d < min) min = d;
    if (d > max) max = d;
  }

  // Alles auf derselben Tiefe: die Reihenfolge aus der Datei ist so gut wie jede andere.
  const span = max - min;
  if (!(span > 0)) {
    for (let i = 0; i < count; i++) out[i] = i;
    return out;
  }

  counts.fill(0);
  const scale = (BUCKETS - 1) / span;

  const bucketOf = (depth: number): number => {
    const b = ((depth - min) * scale) | 0;
    return b < 0 ? 0 : b >= BUCKETS ? BUCKETS - 1 : b;
  };

  for (let i = 0; i < count; i++) counts[bucketOf(depths[i])]++;

  // Praefixsumme: aufsteigend, damit die fernsten Splats zuerst gezeichnet werden.
  let running = 0;
  for (let b = 0; b < BUCKETS; b++) {
    const c = counts[b];
    counts[b] = running;
    running += c;
  }

  for (let i = 0; i < count; i++) out[counts[bucketOf(depths[i])]++] = i;
  return out;
}
