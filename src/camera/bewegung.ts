import { type CameraState, clampPitch } from './camera';
import { type Vec3, add, cross, normalize, scale as scaleVec } from '../math/vec3';

/**
 * Wie sich eine Kamera auf Eingaben hin bewegt — als **reine Funktionen**.
 *
 * Hier steht kein einziger Zugriff auf den Browser. Das ist kein Selbstzweck:
 * Kamerabewegung ist der Teil, der sich falsch *anfühlen* kann, ohne falsch zu
 * *sein*. Nur getrennt von Zeigern und Tasten lässt er sich in Tests festhalten
 * — was `test/controls.test.ts` in vierzehn Fällen tut.
 *
 * Die Gegenseite ist `eingabe.ts` (Browser-Ereignisse, keine Kamera),
 * zusammengeführt werden beide in `controls.ts`.
 */

export interface Momentum {
  yaw: number;
  pitch: number;
}

/** Eine volle Bildhöhe ziehen entspricht einer halben Umdrehung. */
const DRAG_TO_RADIANS = Math.PI;
const MIN_DISTANCE_FACTOR = 0.02;
const MAX_DISTANCE_FACTOR = 40;
/** Anteil des Schwungs, der nach einer Sekunde übrig ist. */
const MOMENTUM_PER_SECOND = 0.0005;
const DEAD_ZONE = 1e-5;
/** Nach so vielen Sekunden ohne Eingabe beginnt das langsame Umkreisen. */
const IDLE_AFTER_SECONDS = 12;
/** Umdrehungen je Sekunde im Leerlauf. */
export const IDLE_SPEED = 0.045;
/** Wie schnell das Umkreisen einsetzt, damit es nicht schlagartig beginnt. */
const IDLE_FADE_SECONDS = 3;
/** Umdrehung je Sekunde beim Halten einer Pfeiltaste. */
export const TASTEN_DREHUNG = 1.4;
/** Radverstellung je Sekunde beim Halten von Plus oder Minus. */
export const TASTEN_ZOOM = 600;

export function applyDrag(
  state: CameraState,
  dxPixels: number,
  dyPixels: number,
  viewportHeight: number,
): { state: CameraState; momentum: Momentum } {
  const factor = DRAG_TO_RADIANS / Math.max(1, viewportHeight);
  const dYaw = -dxPixels * factor;
  const dPitch = -dyPixels * factor;
  return {
    state: { ...state, yaw: state.yaw + dYaw, pitch: clampPitch(state.pitch + dPitch) },
    momentum: { yaw: dYaw, pitch: dPitch },
  };
}

export function applyZoom(state: CameraState, wheelDelta: number, sceneRadius = 1): CameraState {
  const factor = Math.exp(wheelDelta * 0.0015);
  const min = sceneRadius * MIN_DISTANCE_FACTOR;
  const max = sceneRadius * MAX_DISTANCE_FACTOR;
  return { ...state, distance: Math.min(max, Math.max(min, state.distance * factor)) };
}

/** Richtung von der Kamera zum Ziel, sowie die beiden Bildschirmachsen im Raum. */
function basisOf(state: CameraState): { right: Vec3; up: Vec3 } {
  const cp = Math.cos(state.pitch);
  const toEye: Vec3 = [cp * Math.sin(state.yaw), Math.sin(state.pitch), cp * Math.cos(state.yaw)];
  const right = normalize(cross([0, 1, 0], toEye));
  const up = cross(toEye, right);
  return { right, up };
}

/**
 * Verschiebt den Blickpunkt in der Bildebene. Die Verschiebung wächst mit dem
 * Abstand, damit sich das Ziehen unabhängig von der Zoomstufe gleich anfühlt.
 */
export function applyPan(
  state: CameraState,
  dxPixels: number,
  dyPixels: number,
  viewportHeight: number,
): CameraState {
  const { right, up } = basisOf(state);
  const worldPerPixel =
    (2 * state.distance * Math.tan(state.fovY / 2)) / Math.max(1, viewportHeight);
  const target = add(
    add(state.target, scaleVec(right, -dxPixels * worldPerPixel)),
    scaleVec(up, dyPixels * worldPerPixel),
  );
  return { ...state, target };
}

export function dampen(momentum: Momentum, dtSeconds: number): Momentum {
  const keep = Math.pow(MOMENTUM_PER_SECOND, dtSeconds);
  const yaw = momentum.yaw * keep;
  const pitch = momentum.pitch * keep;
  return {
    yaw: Math.abs(yaw) < DEAD_ZONE ? 0 : yaw,
    pitch: Math.abs(pitch) < DEAD_ZONE ? 0 : pitch,
  };
}

/** Wie stark das Umkreisen im Leerlauf gerade wirkt, 0 … 1. */
export function idleStrength(idleSeconds: number): number {
  if (idleSeconds <= IDLE_AFTER_SECONDS) return 0;
  return Math.min(1, (idleSeconds - IDLE_AFTER_SECONDS) / IDLE_FADE_SECONDS);
}

/** Welche Tasten die Kamera bewegen — und in welche Richtung. */
export const TASTEN = {
  linksHerum: ['arrowleft', 'a'],
  rechtsHerum: ['arrowright', 'd'],
  hoeher: ['arrowup', 'w'],
  tiefer: ['arrowdown', 's'],
  naeher: ['+', '='],
  weiter: ['-'],
} as const;

/** Alle Tasten, auf die überhaupt reagiert wird. */
export const ALLE_TASTEN: ReadonlySet<string> = new Set(Object.values(TASTEN).flat());

/**
 * Ein Zeitschritt mit gehaltenen Tasten. Rein: was gehalten wird, kommt als
 * Menge herein, nicht als Tastaturereignis.
 */
export function applyKeys(
  state: CameraState,
  gehalten: ReadonlySet<string>,
  dtSeconds: number,
  sceneRadius = 1,
): CameraState {
  const turn = TASTEN_DREHUNG * dtSeconds;
  const irgendeine = (keys: readonly string[]): boolean => keys.some((k) => gehalten.has(k));

  let next = state;
  if (irgendeine(TASTEN.linksHerum)) next = { ...next, yaw: next.yaw - turn };
  if (irgendeine(TASTEN.rechtsHerum)) next = { ...next, yaw: next.yaw + turn };
  if (irgendeine(TASTEN.hoeher)) next = { ...next, pitch: clampPitch(next.pitch + turn) };
  if (irgendeine(TASTEN.tiefer)) next = { ...next, pitch: clampPitch(next.pitch - turn) };
  if (irgendeine(TASTEN.naeher)) next = applyZoom(next, -TASTEN_ZOOM * dtSeconds, sceneRadius);
  if (irgendeine(TASTEN.weiter)) next = applyZoom(next, TASTEN_ZOOM * dtSeconds, sceneRadius);
  return next;
}

/** Ein Zeitschritt Nachlauf nach dem Loslassen. */
export function applyMomentum(
  state: CameraState,
  momentum: Momentum,
  dtSeconds: number,
): { state: CameraState; momentum: Momentum } {
  return {
    state: {
      ...state,
      yaw: state.yaw + momentum.yaw,
      pitch: clampPitch(state.pitch + momentum.pitch),
    },
    momentum: dampen(momentum, dtSeconds),
  };
}

/** Ein Zeitschritt langsames Umkreisen im Leerlauf. */
export function applyIdle(state: CameraState, idleSeconds: number, dtSeconds: number): CameraState {
  const strength = idleStrength(idleSeconds);
  if (strength === 0) return state;
  return { ...state, yaw: state.yaw + IDLE_SPEED * strength * dtSeconds * Math.PI };
}
