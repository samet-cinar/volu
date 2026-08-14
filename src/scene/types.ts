/**
 * Das interne Szenenformat.
 *
 * Bewusst vom Dateiformat entkoppelt: in Phase 1 liefert die Rekonstruktion
 * genau diese Struktur, ohne dass der Renderer etwas davon merkt.
 *
 * Ein Feld je Eigenschaft (structure of arrays), damit die Daten ohne
 * Umkopieren auf die Grafikkarte gehen.
 *
 * Die Felder sind ausdruecklich auf `ArrayBuffer` festgelegt (nicht
 * `ArrayBufferLike`): WebGPU nimmt keine geteilten Puffer entgegen, und
 * zum Uebergeben an den Hintergrund-Thread muessen sie uebertragbar sein.
 */
export interface SplatScene {
  count: number;
  /** 3 Werte je Splat: x, y, z */
  positions: Float32Array<ArrayBuffer>;
  /** 3 Werte je Splat, bereits exponiert */
  scales: Float32Array<ArrayBuffer>;
  /** 4 Werte je Splat: x, y, z, w — normalisiert */
  rotations: Float32Array<ArrayBuffer>;
  /** 1 Wert je Splat, bereits durch die Sigmoidfunktion */
  opacities: Float32Array<ArrayBuffer>;
  /** 3 Werte je Splat: r, g, b in 0…1 — der Gleichanteil der Farbe */
  colors: Float32Array<ArrayBuffer>;

  /**
   * Grad der Kugelflächenfunktionen, 0 … 3. Bei 0 ist `sh` leer und die Farbe
   * hängt nicht vom Blickwinkel ab.
   */
  shDegree: number;

  /**
   * Koeffizienten ab Band 1, Reihenfolge je Splat: `[koeffizient][rgb]`.
   * Länge: `count × restCoefficients(shDegree) × 3`.
   *
   * Bewusst **nicht** in der Reihenfolge der Datei (dort liegen erst alle
   * Koeffizienten für Rot, dann für Grün, dann für Blau): so liegen die drei
   * Kanäle eines Koeffizienten im Speicher nebeneinander, und der Shader
   * liest sie in einem Zug.
   */
  sh: Float32Array<ArrayBuffer>;

  /**
   * Wo die Kamera beim Aufnehmen stand — falls die Datei es mitliefert.
   *
   * Ein geratener Startblick liegt immer außerhalb der Szene und taugt für
   * Innenräume nicht. Steht hier eine Stelle, ist dort tatsächlich gefilmt
   * worden, und der Blick von dort ist nachweislich einer, der etwas zeigt.
   */
  blick?: { auge: [number, number, number]; ziel: [number, number, number] };
}
