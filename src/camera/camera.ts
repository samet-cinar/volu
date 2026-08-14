import { type Vec3, add } from '../math/vec3';
import { type Mat4, lookAt, multiply, perspective } from '../math/mat4';
import type { SplatScene } from '../scene/types';

export interface CameraState {
  target: Vec3;
  distance: number;
  /** Drehung um die Hochachse, in Radiant. */
  yaw: number;
  /** Neigung, in Radiant. Wird durch clampPitch begrenzt. */
  pitch: number;
  fovY: number;
  near: number;
  far: number;
}

/** Knapp unter dem Pol, damit die Blickmatrix nicht entartet. */
const PITCH_LIMIT = Math.PI / 2 - 0.01;

export function defaultCamera(): CameraState {
  return {
    target: [0, 0, 0],
    distance: 5,
    yaw: 0,
    pitch: 0,
    fovY: Math.PI / 3,
    near: 0.05,
    far: 500,
  };
}

export function clampPitch(pitch: number): number {
  return Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, pitch));
}

export function eyeOf(s: CameraState): Vec3 {
  const cp = Math.cos(s.pitch);
  const offset: Vec3 = [
    s.distance * cp * Math.sin(s.yaw),
    s.distance * Math.sin(s.pitch),
    s.distance * cp * Math.cos(s.yaw),
  ];
  return add(s.target, offset);
}

export interface Bounds {
  center: Vec3;
  /** Halber Durchmesser der Szene (umschließende Kugel). */
  radius: number;
  /** Halbe Ausdehnung je Achse. */
  half: Vec3;
}

/**
 * Umfang der Szene.
 *
 * Bei sehr großen Szenen wird nur eine gleichmäßige Stichprobe gelesen: für
 * die Wahl des Startblicks ist das genau genug, und es hält den Start auch
 * bei Millionen Splats unter einer Millisekunde.
 */
export function boundsOf(positions: Float32Array, count: number, maxSamples = 50_000): Bounds {
  const leer: Bounds = { center: [0, 0, 0], radius: 1, half: [1, 1, 1] };
  if (count === 0) return leer;

  const stride = Math.max(1, Math.floor(count / maxSamples));
  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < count; i += stride) {
    const x = positions[i * 3];
    const y = positions[i * 3 + 1];
    const z = positions[i * 3 + 2];
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue;
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (z < minZ) minZ = z;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
    if (z > maxZ) maxZ = z;
  }

  if (!Number.isFinite(minX)) return leer;

  const center: Vec3 = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  const half: Vec3 = [(maxX - minX) / 2, (maxY - minY) / 2, (maxZ - minZ) / 2];
  const radius = Math.max(1e-3, Math.hypot(half[0], half[1], half[2]));
  return { center, radius, half };
}

/**
 * Startblick, bei dem die ganze Szene ins Bild passt — und zwar knapp.
 *
 * Eine umschließende Kugel als Maß wäre einfacher, führt aber bei flachen
 * Szenen (ein Raum ist breiter als hoch) zu viel Luft oben und unten. Deshalb
 * werden Höhe und Breite getrennt betrachtet. Für die Breite zählt der
 * schlechteste Fall beim Umkreisen, also die Diagonale in der Grundfläche.
 */
export function frameScene(scene: SplatScene, aspect = 16 / 9): CameraState {
  const { center, half, radius } = boundsOf(scene.positions, scene.count);
  const base = defaultCamera();

  const tan = Math.tan(base.fovY / 2);
  const halfWidthWorst = Math.max(1e-4, Math.hypot(half[0], half[2]));
  const forHeight = half[1] / tan;
  const forWidth = halfWidthWorst / (tan * Math.max(0.2, aspect));
  const distance = Math.max(1e-3, Math.max(forHeight, forWidth) + halfWidthWorst);

  return {
    ...base,
    target: center,
    distance,
    pitch: 0.15,
    near: Math.max(1e-4, radius / 5000),
    far: (distance + radius) * 6,
  };
}

/**
 * Ein mitgelieferter Blickpunkt statt eines geratenen.
 *
 * `frameScene` stellt die Kamera immer **außerhalb** der Szene auf. Bei einem
 * Objekt ist das richtig, bei einem Innenraum sieht man die Rückseite der
 * Wände. Ob eine Szene hohl ist, ließ sich den Splats nicht ansehen (gemessen
 * am 14.08.: der Leuchtturm, eine Außenaufnahme, wirkte innenraumartiger als
 * ein Zimmer). Also wird nicht geraten: die Rekonstruktion legt eine **wirklich
 * gefilmte** Stelle in den Dateikopf, und die gilt.
 *
 * Dies ist die Umkehrung von `eyeOf` — der Test hält beide Richtungen zusammen.
 */
export function blickAls(auge: Vec3, ziel: Vec3, sceneRadius: number): CameraState {
  const dx = auge[0] - ziel[0];
  const dy = auge[1] - ziel[1];
  const dz = auge[2] - ziel[2];
  const distance = Math.max(1e-3, Math.hypot(dx, dy, dz));
  const base = defaultCamera();
  return {
    ...base,
    target: ziel,
    distance,
    yaw: Math.atan2(dx, dz),
    pitch: clampPitch(Math.asin(Math.max(-1, Math.min(1, dy / distance)))),
    // Die nahe Ebene richtet sich nach dem Abstand, nicht nach der Szene: von
    // innen ist die Wand hinter einem näher als jedes Maß der ganzen Szene.
    near: Math.max(1e-4, Math.min(distance, sceneRadius) / 500),
    far: (distance + sceneRadius) * 6,
  };
}

/**
 * Der Startblick einer Szene: der mitgelieferte, sonst der geratene.
 *
 * Die eine Stelle, an der beide Wege zusammenkommen — damit niemand irgendwo
 * `frameScene` aufruft und den mitgelieferten Blick dabei übergeht.
 */
export function startblickFuer(scene: SplatScene, aspect = 16 / 9): CameraState {
  if (!scene.blick) return frameScene(scene, aspect);
  const { radius } = boundsOf(scene.positions, scene.count);
  return blickAls(scene.blick.auge, scene.blick.ziel, radius);
}

/** Nur die Blickmatrix — die Splat-Rasterung und der Sortierer brauchen sie einzeln. */
export function viewMatrix(s: CameraState): Mat4 {
  return lookAt(eyeOf(s), s.target, [0, 1, 0]);
}

export function viewProjection(s: CameraState, aspect: number): Mat4 {
  return multiply(perspective(s.fovY, aspect, s.near, s.far), viewMatrix(s));
}
