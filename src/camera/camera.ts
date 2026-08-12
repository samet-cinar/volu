import { type Vec3, add } from '../math/vec3';
import { type Mat4, lookAt, multiply, perspective } from '../math/mat4';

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

export function viewProjection(s: CameraState, aspect: number): Mat4 {
  const view = lookAt(eyeOf(s), s.target, [0, 1, 0]);
  const proj = perspective(s.fovY, aspect, s.near, s.far);
  return multiply(proj, view);
}
