import type { Mat4 } from '../math/mat4';
import type { Vec3 } from '../math/vec3';
import { cameraDepth } from './depthSort';

export interface Tiefenbereich {
  /** Kleinste vorkommende Kameratiefe (am weitesten weg). */
  min: number;
  /** Größte vorkommende Kameratiefe (am nächsten). */
  max: number;
}

/**
 * Der Tiefenbereich der ganzen Szene für einen Blickwinkel.
 *
 * **Wozu:** die Sortierung rastert die Tiefe in 65.536 Fächer. Dafür braucht sie
 * eine Unter- und eine Obergrenze. Die Fassung auf dem Hauptprozessor liest dazu
 * alle Splats einmal durch und nimmt das Minimum und Maximum. Auf der Grafikkarte
 * wäre das ein eigener Reduktionsdurchgang je Bild.
 *
 * Das geht billiger und ohne einen einzigen Splat anzufassen: die Szene steckt in
 * einem achsenparallelen Quader. Verschiebt und dreht man dessen **acht Ecken** in
 * den Kameraraum, umschließen deren kleinste und größte Tiefe zwangsläufig die
 * Tiefe jedes Splats — denn jeder Splat liegt im Quader, und eine lineare Abbildung
 * bildet einen Quader auf einen konvexen Körper mit genau diesen acht Eckpunkten ab.
 *
 * Der Preis: der Bereich ist etwas weiter als nötig, also sind die Fächer etwas
 * gröber. Bei 65.536 Fächern über eine Szenenausdehnung bleibt der Rasterfehler
 * weit unter der Größe eines Splats.
 */
export function tiefenBereich(view: Mat4, center: Vec3, half: Vec3): Tiefenbereich {
  let min = Infinity;
  let max = -Infinity;

  for (let ecke = 0; ecke < 8; ecke++) {
    const d = cameraDepth(
      view,
      center[0] + (ecke & 1 ? half[0] : -half[0]),
      center[1] + (ecke & 2 ? half[1] : -half[1]),
      center[2] + (ecke & 4 ? half[2] : -half[2]),
    );
    if (d < min) min = d;
    if (d > max) max = d;
  }

  return { min, max };
}

/** Anzahl der Fächer. Gleich der Fassung auf dem Hauptprozessor, siehe ADR 0002. */
export const FAECHER = 1 << 16;

/**
 * Umrechnungsfaktor von Tiefe auf Fachnummer.
 *
 * Ist die Szene flach wie eine Scheibe (alle Splats auf derselben Tiefe), gibt es
 * nichts zu sortieren — dann ist der Faktor null und alles landet in Fach null.
 */
export function fachFaktor({ min, max }: Tiefenbereich): number {
  const spanne = max - min;
  return spanne > 0 ? (FAECHER - 1) / spanne : 0;
}
