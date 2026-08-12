import type { SplatScene } from '../scene/types';
import { type CameraState, viewMatrix, viewProjection, eyeOf } from '../camera/camera';
import { projectCovariance, covariance3D, type Quat } from '../math/covariance';
import { sortByDepth } from '../scene/depthSort';
import { shDelta } from '../math/sh';
import { restCoefficients } from '../math/sh';
import { normalize, sub, type Vec3 } from '../math/vec3';

/**
 * Referenz-Renderer auf dem Hauptprozessor.
 *
 * **Wozu das gut ist:** ein Shader lässt sich ohne Grafikkarte nicht ausführen,
 * und in einer Prüfkette gibt es keine. Dieser Renderer geht denselben Weg wie
 * `splats.wgsl` — Kovarianz, Projektion, Kegelschnitt, Sortierung, Mischen —
 * nur langsam und in TypeScript. Damit lässt sich ein vollständiges Bild
 * erzeugen und gegen ein hinterlegtes Vergleichsbild prüfen.
 *
 * **Was er nicht kann:** er beweist nicht, dass der Shader dasselbe tut. Er
 * beweist, dass der *Rechenweg* stimmt. Zusammen mit ADR 0003 (beide Fassungen
 * werden gemeinsam geändert) und der Shader-Prüfung ist das die beste
 * Absicherung, die ohne Grafikkarte möglich ist.
 *
 * Absichtlich langsam und geradeaus geschrieben: eine Referenz, die man nicht
 * mehr lesen kann, taugt nicht als Referenz.
 */

export interface Bild {
  width: number;
  height: number;
  /** Drei Bytes je Bildpunkt, zeilenweise von oben nach unten. */
  rgb: Uint8ClampedArray;
}

/** Wie viele Standardabweichungen ein Splat abdeckt — wie im Shader. */
const CUTOFF = 3;
/** Untergrenze der Deckkraft, ab der ein Splat nichts mehr beiträgt. */
const MIN_ALPHA = 1 / 255;

const HINTERGRUND: readonly [number, number, number] = [0.043, 0.051, 0.071];

export function renderReference(
  scene: SplatScene,
  camera: CameraState,
  width: number,
  height: number,
): Bild {
  const view = viewMatrix(camera);
  const viewProj = viewProjection(camera, width / height);
  const eye = eyeOf(camera);
  const focal = height / 2 / Math.tan(camera.fovY / 2);

  // Drehanteil der Blickmatrix, 3x3 in Spaltenreihenfolge.
  const viewRot = new Float32Array([
    view[0],
    view[1],
    view[2],
    view[4],
    view[5],
    view[6],
    view[8],
    view[9],
    view[10],
  ]);

  const order = sortByDepth(scene.positions, scene.count, view, new Uint32Array(scene.count));
  const shStride = restCoefficients(scene.shDegree) * 3;

  // Farbe wird als Gleitkomma gesammelt und erst am Ende auf Bytes gebracht.
  const acc = new Float32Array(width * height * 3);
  for (let i = 0; i < width * height; i++) {
    acc[i * 3] = HINTERGRUND[0];
    acc[i * 3 + 1] = HINTERGRUND[1];
    acc[i * 3 + 2] = HINTERGRUND[2];
  }

  for (const id of order) {
    const p: Vec3 = [
      scene.positions[id * 3],
      scene.positions[id * 3 + 1],
      scene.positions[id * 3 + 2],
    ];

    // In den Kameraraum.
    const t: Vec3 = [
      view[0] * p[0] + view[4] * p[1] + view[8] * p[2] + view[12],
      view[1] * p[0] + view[5] * p[1] + view[9] * p[2] + view[13],
      view[2] * p[0] + view[6] * p[1] + view[10] * p[2] + view[14],
    ];

    const cov3 = covariance3D(
      [scene.scales[id * 3], scene.scales[id * 3 + 1], scene.scales[id * 3 + 2]],
      [
        scene.rotations[id * 4],
        scene.rotations[id * 4 + 1],
        scene.rotations[id * 4 + 2],
        scene.rotations[id * 4 + 3],
      ] as Quat,
    );

    const cov2 = projectCovariance(cov3, viewRot, t, [focal, focal]);
    if (!cov2) continue;

    const [a, b, c] = cov2;
    const det = a * c - b * b;
    if (det <= 0) continue;

    // Mittelpunkt in Bildpunkten.
    const clipW = -t[2];
    const clipX = viewProj[0] * p[0] + viewProj[4] * p[1] + viewProj[8] * p[2] + viewProj[12];
    const clipY = viewProj[1] * p[0] + viewProj[5] * p[1] + viewProj[9] * p[2] + viewProj[13];
    const cx = (clipX / clipW / 2 + 0.5) * width;
    const cy = (0.5 - clipY / clipW / 2) * height;

    const mid = 0.5 * (a + c);
    const spread = Math.sqrt(Math.max(0.01, mid * mid - det));
    const radius = CUTOFF * Math.sqrt(mid + spread);
    if (!Number.isFinite(radius) || radius <= 0) continue;

    // Kegelschnitt: die Umkehrung der 2D-Kovarianz.
    const conicA = c / det;
    const conicB = -b / det;
    const conicC = a / det;

    let farbe: [number, number, number] = [
      scene.colors[id * 3],
      scene.colors[id * 3 + 1],
      scene.colors[id * 3 + 2],
    ];
    if (scene.shDegree > 0) {
      const dir = normalize(sub(p, eye));
      const delta = shDelta(scene.shDegree, scene.sh, id * shStride, dir);
      farbe = [
        Math.max(0, farbe[0] + delta[0]),
        Math.max(0, farbe[1] + delta[1]),
        Math.max(0, farbe[2] + delta[2]),
      ];
    }

    const opacity = scene.opacities[id];
    const x0 = Math.max(0, Math.floor(cx - radius));
    const x1 = Math.min(width - 1, Math.ceil(cx + radius));
    const y0 = Math.max(0, Math.floor(cy - radius));
    const y1 = Math.min(height - 1, Math.ceil(cy + radius));

    for (let py = y0; py <= y1; py++) {
      for (let px = x0; px <= x1; px++) {
        const dx = px + 0.5 - cx;
        // Im Bild zeigt y nach unten, in der Kovarianz nach oben.
        const dy = -(py + 0.5 - cy);

        const power = -0.5 * (conicA * dx * dx + conicC * dy * dy) - conicB * dx * dy;
        if (power > 0) continue;

        const alpha = Math.min(0.99, opacity * Math.exp(power));
        if (alpha < MIN_ALPHA) continue;

        const at = (py * width + px) * 3;
        acc[at] = farbe[0] * alpha + acc[at] * (1 - alpha);
        acc[at + 1] = farbe[1] * alpha + acc[at + 1] * (1 - alpha);
        acc[at + 2] = farbe[2] * alpha + acc[at + 2] * (1 - alpha);
      }
    }
  }

  const rgb = new Uint8ClampedArray(width * height * 3);
  for (let i = 0; i < rgb.length; i++) rgb[i] = Math.round(acc[i] * 255);
  return { width, height, rgb };
}

/** Größter Unterschied zweier Bilder, 0 … 255. Für Vergleiche. */
export function groessterUnterschied(a: Bild, b: Bild): number {
  if (a.width !== b.width || a.height !== b.height) return 255;
  let max = 0;
  for (let i = 0; i < a.rgb.length; i++) max = Math.max(max, Math.abs(a.rgb[i] - b.rgb[i]));
  return max;
}
