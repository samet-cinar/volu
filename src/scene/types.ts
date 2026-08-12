/**
 * Das interne Szenenformat.
 *
 * Bewusst vom Dateiformat entkoppelt: in Phase 1 liefert die Rekonstruktion
 * genau diese Struktur, ohne dass der Renderer etwas davon merkt.
 *
 * Ein Feld je Eigenschaft (structure of arrays), damit die Daten ohne
 * Umkopieren auf die Grafikkarte gehen.
 */
export interface SplatScene {
  count: number;
  /** 3 Werte je Splat: x, y, z */
  positions: Float32Array;
  /** 3 Werte je Splat, bereits exponiert */
  scales: Float32Array;
  /** 4 Werte je Splat: x, y, z, w — normalisiert */
  rotations: Float32Array;
  /** 1 Wert je Splat, bereits durch die Sigmoidfunktion */
  opacities: Float32Array;
  /** 3 Werte je Splat: r, g, b in 0…1 */
  colors: Float32Array;
}
