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
  /** 3 Werte je Splat: r, g, b in 0…1 */
  colors: Float32Array<ArrayBuffer>;
}
