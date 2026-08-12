import type { Vec3 } from './vec3';

/**
 * Kugelflächenfunktionen — der Teil der Splat-Farbe, der vom Blickwinkel abhängt.
 *
 * Ohne sie ist jeder Splat von allen Seiten gleich gefärbt. Mit ihnen bekommt
 * eine Aufnahme das, was sie echt wirken lässt: Glanzlichter, die mitwandern,
 * Fensterspiegelungen, der Unterschied zwischen matt und lackiert.
 *
 * Das nullte Band (der Gleichanteil) steckt bereits in `SplatScene.colors`.
 * Hier wird nur der **Zuschlag** der höheren Bänder gerechnet, der dann
 * addiert wird. Das hält beide Wege unabhängig voneinander prüfbar.
 */

/** Höchster Grad, den das Dateiformat kennt. */
export const MAX_SH_DEGREE = 3;

const C1 = 0.4886025119029199;
const C2 = [
  1.0925484305920792, -1.0925484305920792, 0.31539156525252005, -1.0925484305920792,
  0.5462742152960396,
];
const C3 = [
  -0.5900435899266435, 2.890611442640554, -0.4570457994644658, 0.3731763325901154,
  -0.4570457994644658, 1.445305721320277, -0.5900435899266435,
];

/**
 * Anzahl der Koeffizienten je Farbkanal **ohne** den Gleichanteil.
 * Grad 0 → 0, Grad 1 → 3, Grad 2 → 8, Grad 3 → 15.
 */
export function restCoefficients(degree: number): number {
  const d = Math.max(0, Math.min(MAX_SH_DEGREE, Math.floor(degree)));
  return (d + 1) * (d + 1) - 1;
}

/**
 * Ermittelt den Grad aus der Anzahl der `f_rest`-Eigenschaften einer `.ply`.
 * Passt die Anzahl zu keinem Grad, wird auf den nächstkleineren abgerundet —
 * eine unvollständige Datei soll nicht den ganzen Ladevorgang scheitern lassen.
 */
export function degreeFromRestCount(restCount: number): number {
  for (let d = MAX_SH_DEGREE; d >= 1; d--) {
    if (restCount >= restCoefficients(d) * 3) return d;
  }
  return 0;
}

/**
 * Zuschlag der Bänder ab Grad 1.
 *
 * @param degree Grad, 0 … 3
 * @param rest   Koeffizienten, Reihenfolge je Splat: `[koeffizient][rgb]`
 * @param offset Startindex dieses Splats in `rest`
 * @param dir    **Normierte** Richtung von der Kamera zum Splat
 */
export function shDelta(
  degree: number,
  rest: Float32Array,
  offset: number,
  dir: Vec3,
): [number, number, number] {
  if (degree < 1) return [0, 0, 0];

  const [x, y, z] = dir;
  const out: [number, number, number] = [0, 0, 0];

  /** Koeffizient `i` (ab 0 für das erste Band nach dem Gleichanteil) gewichtet addieren. */
  const add = (i: number, weight: number): void => {
    const at = offset + i * 3;
    out[0] += weight * rest[at];
    out[1] += weight * rest[at + 1];
    out[2] += weight * rest[at + 2];
  };

  add(0, -C1 * y);
  add(1, C1 * z);
  add(2, -C1 * x);

  if (degree >= 2) {
    const xx = x * x;
    const yy = y * y;
    const zz = z * z;
    add(3, C2[0] * x * y);
    add(4, C2[1] * y * z);
    add(5, C2[2] * (2 * zz - xx - yy));
    add(6, C2[3] * x * z);
    add(7, C2[4] * (xx - yy));

    if (degree >= 3) {
      add(8, C3[0] * y * (3 * xx - yy));
      add(9, C3[1] * x * y * z);
      add(10, C3[2] * y * (4 * zz - xx - yy));
      add(11, C3[3] * z * (2 * zz - 3 * xx - 3 * yy));
      add(12, C3[4] * x * (4 * zz - xx - yy));
      add(13, C3[5] * z * (xx - yy));
      add(14, C3[6] * x * (xx - 3 * yy));
    }
  }

  return out;
}
