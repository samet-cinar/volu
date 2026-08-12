import { type CameraState, clampPitch } from './camera';
import { type Vec3, add, cross, normalize, scale as scaleVec } from '../math/vec3';

export interface Momentum {
  yaw: number;
  pitch: number;
}

export interface Controls {
  /** Einmal je Bild aufrufen. Lässt den Schwung auslaufen und dreht im Leerlauf weiter. */
  step(dtSeconds: number): void;
  /** Setzt die Leerlaufzeit zurück, etwa nach einem Klick auf einen Knopf. */
  poke(): void;
  detach(): void;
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
const IDLE_SPEED = 0.045;
/** Wie schnell das Umkreisen einsetzt, damit es nicht schlagartig beginnt. */
const IDLE_FADE_SECONDS = 3;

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

interface ControlOptions {
  /** Halber Durchmesser der Szene; begrenzt das Zoomen sinnvoll. */
  sceneRadius?: () => number;
  /**
   * Ob im Leerlauf langsam weitergedreht werden darf. Wird auf `false`
   * gesetzt, wenn im Betriebssystem weniger Bewegung gewünscht ist.
   */
  idleOrbit?: () => boolean;
}

export function attachControls(
  canvas: HTMLCanvasElement,
  getState: () => CameraState,
  setState: (s: CameraState) => void,
  options: ControlOptions = {},
): Controls {
  const active = new Map<number, { x: number; y: number }>();
  const pressed = new Set<string>();
  let momentum: Momentum = { yaw: 0, pitch: 0 };
  let pinchDistance = 0;
  let panning = false;
  let idleSeconds = 0;

  const radius = (): number => options.sceneRadius?.() ?? 1;
  const wake = (): void => {
    idleSeconds = 0;
  };

  const down = (e: PointerEvent): void => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ohne Einfangen weitermachen */
    }
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    panning = e.button === 1 || e.button === 2 || e.shiftKey;
    momentum = { yaw: 0, pitch: 0 };
    wake();
  };

  const move = (e: PointerEvent): void => {
    const prev = active.get(e.pointerId);
    if (!prev) return;
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    wake();

    const dx = e.clientX - prev.x;
    const dy = e.clientY - prev.y;

    if (active.size === 1) {
      if (panning) {
        setState(applyPan(getState(), dx, dy, canvas.clientHeight));
        return;
      }
      const result = applyDrag(getState(), dx, dy, canvas.clientHeight);
      setState(result.state);
      momentum = result.momentum;
      return;
    }

    const points = [...active.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    if (pinchDistance > 0) {
      setState(applyZoom(getState(), (pinchDistance - distance) * 3, radius()));
    }
    pinchDistance = distance;
  };

  const up = (e: PointerEvent): void => {
    active.delete(e.pointerId);
    if (active.size < 2) pinchDistance = 0;
    if (active.size === 0) panning = false;
  };

  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    wake();
    setState(applyZoom(getState(), e.deltaY, radius()));
  };

  const contextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  const keyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.isContentEditable)) return;
    if (!KEYS.has(e.key.toLowerCase())) return;
    e.preventDefault();
    pressed.add(e.key.toLowerCase());
    wake();
  };
  const keyUp = (e: KeyboardEvent): void => void pressed.delete(e.key.toLowerCase());
  const blur = (): void => {
    pressed.clear();
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', contextMenu);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);

  /** Tastatur: dreht, kippt und zoomt, solange eine Taste gehalten wird. */
  function stepKeys(state: CameraState, dtSeconds: number): void {
    const turn = 1.4 * dtSeconds;
    const held = (...keys: string[]): boolean => keys.some((k) => pressed.has(k));

    let next = state;
    if (held('arrowleft', 'a')) next = { ...next, yaw: next.yaw - turn };
    if (held('arrowright', 'd')) next = { ...next, yaw: next.yaw + turn };
    if (held('arrowup', 'w')) next = { ...next, pitch: clampPitch(next.pitch + turn) };
    if (held('arrowdown', 's')) next = { ...next, pitch: clampPitch(next.pitch - turn) };
    if (held('+', '=')) next = applyZoom(next, -600 * dtSeconds, radius());
    if (held('-')) next = applyZoom(next, 600 * dtSeconds, radius());
    setState(next);
  }

  /** Nachlauf nach dem Loslassen. */
  function stepMomentum(state: CameraState, dtSeconds: number): void {
    setState({
      ...state,
      yaw: state.yaw + momentum.yaw,
      pitch: clampPitch(state.pitch + momentum.pitch),
    });
    momentum = dampen(momentum, dtSeconds);
  }

  /** Langsames Umkreisen, wenn längere Zeit niemand etwas tut. */
  function stepIdle(state: CameraState, dtSeconds: number): void {
    idleSeconds += dtSeconds;
    if (options.idleOrbit && !options.idleOrbit()) return;

    const strength = idleStrength(idleSeconds);
    if (strength > 0) {
      setState({ ...state, yaw: state.yaw + IDLE_SPEED * strength * dtSeconds * Math.PI });
    }
  }

  return {
    step(dtSeconds: number): void {
      const state = getState();

      if (pressed.size > 0) {
        stepKeys(state, dtSeconds);
      } else if (active.size > 0) {
        // Solange jemand zieht, führt der Zeiger — hier ist nichts zu tun.
      } else if (momentum.yaw !== 0 || momentum.pitch !== 0) {
        stepMomentum(state, dtSeconds);
      } else {
        stepIdle(state, dtSeconds);
      }
    },

    poke: wake,

    detach(): void {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', contextMenu);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
    },
  };
}

const KEYS = new Set([
  'arrowleft',
  'arrowright',
  'arrowup',
  'arrowdown',
  'a',
  'd',
  'w',
  's',
  '+',
  '=',
  '-',
]);
