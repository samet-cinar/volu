import { describe, it, expect } from 'vitest';
import { defaultCamera, eyeOf, clampPitch, viewProjection } from '../src/camera/camera';
import { transformPoint } from '../src/math/mat4';
import type { Vec3 } from '../src/math/vec3';

const origin: Vec3 = [0, 0, 0];

describe('eyeOf', () => {
  it('setzt die Kamera bei yaw=0 und pitch=0 auf die positive z-Achse', () => {
    const s = { ...defaultCamera(), target: origin, distance: 5, yaw: 0, pitch: 0 };
    const eye = eyeOf(s);
    expect(eye[0]).toBeCloseTo(0, 5);
    expect(eye[1]).toBeCloseTo(0, 5);
    expect(eye[2]).toBeCloseTo(5, 5);
  });

  it('dreht bei yaw = 90 Grad auf die positive x-Achse', () => {
    const s = { ...defaultCamera(), target: origin, distance: 5, yaw: Math.PI / 2, pitch: 0 };
    const eye = eyeOf(s);
    expect(eye[0]).toBeCloseTo(5, 5);
    expect(eye[2]).toBeCloseTo(0, 5);
  });

  it('haelt den Abstand zum Ziel bei beliebigen Winkeln ein', () => {
    const target: Vec3 = [1, 2, 3];
    const s = { ...defaultCamera(), target, distance: 7, yaw: 1.1, pitch: -0.4 };
    const eye = eyeOf(s);
    expect(Math.hypot(eye[0] - 1, eye[1] - 2, eye[2] - 3)).toBeCloseTo(7, 5);
  });
});

describe('clampPitch', () => {
  it('laesst die Kamera nicht ueber den Pol kippen', () => {
    expect(clampPitch(99)).toBeLessThan(Math.PI / 2);
    expect(clampPitch(-99)).toBeGreaterThan(-Math.PI / 2);
    expect(clampPitch(0.3)).toBeCloseTo(0.3, 6);
  });
});

describe('viewProjection', () => {
  it('legt das Ziel in die Bildmitte', () => {
    const s = { ...defaultCamera(), target: origin, distance: 5 };
    const clip = transformPoint(viewProjection(s, 16 / 9), origin);
    expect(clip[0] / clip[3]).toBeCloseTo(0, 5);
    expect(clip[1] / clip[3]).toBeCloseTo(0, 5);
  });
});
