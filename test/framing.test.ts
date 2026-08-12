import { describe, it, expect } from 'vitest';
import { boundsOf, frameScene } from '../src/camera/camera';
import { viewProjection } from '../src/camera/camera';
import { transformPoint } from '../src/math/mat4';
import type { SplatScene } from '../src/scene/types';

function sceneFrom(points: number[][]): SplatScene {
  const count = points.length;
  return {
    count,
    positions: new Float32Array(points.flat()),
    scales: new Float32Array(count * 3).fill(0.01),
    rotations: new Float32Array(count * 4),
    opacities: new Float32Array(count).fill(1),
    colors: new Float32Array(count * 3).fill(0.5),
    shDegree: 0,
    sh: new Float32Array(0),
  };
}

describe('boundsOf', () => {
  it('findet Mitte, Ausdehnung und Radius eines Würfels', () => {
    const positions = new Float32Array([-1, -1, -1, 1, 1, 1]);
    const { center, radius, half } = boundsOf(positions, 2);
    expect(center).toEqual([0, 0, 0]);
    expect(half).toEqual([1, 1, 1]);
    expect(radius).toBeCloseTo(Math.sqrt(3), 5);
  });

  it('verschiebt die Mitte mit der Szene', () => {
    const positions = new Float32Array([9, 9, 9, 11, 11, 11]);
    expect(boundsOf(positions, 2).center).toEqual([10, 10, 10]);
  });

  it('überspringt unbrauchbare Werte statt daran zu zerbrechen', () => {
    const positions = new Float32Array([NaN, 0, 0, -1, -1, -1, 1, 1, 1, Infinity, 0, 0]);
    const { center } = boundsOf(positions, 4);
    expect(center.every(Number.isFinite)).toBe(true);
  });

  it('liefert auch für eine leere Szene etwas Brauchbares', () => {
    expect(boundsOf(new Float32Array(0), 0).radius).toBeGreaterThan(0);
  });

  it('liefert auch für einen einzigen Punkt einen Radius über null', () => {
    expect(boundsOf(new Float32Array([5, 5, 5]), 1).radius).toBeGreaterThan(0);
  });
});

describe('frameScene', () => {
  it('holt die ganze Szene ins Bild, egal wie groß sie ist', () => {
    for (const scale of [0.01, 1, 1000]) {
      const scene = sceneFrom([
        [-scale, -scale, -scale],
        [scale, scale, scale],
      ]);
      const camera = frameScene(scene);
      const vp = viewProjection(camera, 16 / 9);

      for (let i = 0; i < scene.count; i++) {
        const clip = transformPoint(vp, [
          scene.positions[i * 3],
          scene.positions[i * 3 + 1],
          scene.positions[i * 3 + 2],
        ]);
        expect(clip[3]).toBeGreaterThan(0);
        expect(Math.abs(clip[1] / clip[3])).toBeLessThanOrEqual(1);
        expect(clip[2] / clip[3]).toBeGreaterThanOrEqual(0);
        expect(clip[2] / clip[3]).toBeLessThanOrEqual(1);
      }
    }
  });

  it('setzt die nahe Ebene passend zur Szenengröße', () => {
    const klein = frameScene(
      sceneFrom([
        [-0.01, 0, 0],
        [0.01, 0, 0],
      ]),
    );
    const gross = frameScene(
      sceneFrom([
        [-500, 0, 0],
        [500, 0, 0],
      ]),
    );
    expect(klein.near).toBeLessThan(gross.near);
    expect(klein.far).toBeLessThan(gross.far);
  });
});
