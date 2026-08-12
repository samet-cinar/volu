import { type CameraState, clampPitch } from './camera';

export interface Momentum {
  yaw: number;
  pitch: number;
}

export interface Controls {
  /** Einmal je Bild aufrufen: laesst den Schwung nach dem Loslassen auslaufen. */
  glide(dtSeconds: number): void;
  detach(): void;
}

/** Eine volle Bildhoehe ziehen entspricht einer halben Umdrehung. */
const DRAG_TO_RADIANS = Math.PI;
const MIN_DISTANCE = 0.05;
const MAX_DISTANCE = 5000;
/** Anteil des Schwungs, der nach einer Sekunde uebrig ist. */
const MOMENTUM_PER_SECOND = 0.0005;
/** Darunter gilt der Schwung als beendet. */
const DEAD_ZONE = 1e-5;

export function applyDrag(
  state: CameraState,
  dxPixels: number,
  dyPixels: number,
  viewportHeight: number,
): { state: CameraState; momentum: Momentum } {
  const scale = DRAG_TO_RADIANS / Math.max(1, viewportHeight);
  const dYaw = -dxPixels * scale;
  const dPitch = -dyPixels * scale;
  return {
    state: { ...state, yaw: state.yaw + dYaw, pitch: clampPitch(state.pitch + dPitch) },
    momentum: { yaw: dYaw, pitch: dPitch },
  };
}

export function applyZoom(state: CameraState, wheelDelta: number): CameraState {
  const factor = Math.exp(wheelDelta * 0.0015);
  const distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, state.distance * factor));
  return { ...state, distance };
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

export function attachControls(
  canvas: HTMLCanvasElement,
  getState: () => CameraState,
  setState: (s: CameraState) => void,
): Controls {
  const active = new Map<number, { x: number; y: number }>();
  let momentum: Momentum = { yaw: 0, pitch: 0 };
  let pinchDistance = 0;

  const down = (e: PointerEvent): void => {
    // Das Einfangen des Zeigers kann fehlschlagen (etwa bei einer bereits
    // beendeten Zeigerkennung). Das darf das Ziehen nicht verhindern.
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ohne Einfangen weitermachen */
    }
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    momentum = { yaw: 0, pitch: 0 };
  };

  const move = (e: PointerEvent): void => {
    const prev = active.get(e.pointerId);
    if (!prev) return;
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (active.size === 1) {
      const result = applyDrag(
        getState(),
        e.clientX - prev.x,
        e.clientY - prev.y,
        canvas.clientHeight,
      );
      setState(result.state);
      momentum = result.momentum;
      return;
    }

    const points = [...active.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    if (pinchDistance > 0) setState(applyZoom(getState(), (pinchDistance - distance) * 3));
    pinchDistance = distance;
  };

  const up = (e: PointerEvent): void => {
    active.delete(e.pointerId);
    if (active.size < 2) pinchDistance = 0;
  };

  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    setState(applyZoom(getState(), e.deltaY));
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });

  return {
    glide(dtSeconds: number): void {
      if (active.size > 0 || (momentum.yaw === 0 && momentum.pitch === 0)) return;
      const s = getState();
      setState({ ...s, yaw: s.yaw + momentum.yaw, pitch: clampPitch(s.pitch + momentum.pitch) });
      momentum = dampen(momentum, dtSeconds);
    },

    detach(): void {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
    },
  };
}
