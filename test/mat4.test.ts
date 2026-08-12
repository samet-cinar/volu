import { describe, it, expect } from 'vitest';
import { perspective, lookAt, multiply, identity, transformPoint } from '../src/math/mat4';

const near = 0.1;
const far = 100;

describe('perspective', () => {
  it('bildet die nahe Ebene auf Tiefe 0 und die ferne auf 1 ab (WebGPU-Konvention)', () => {
    const p = perspective(Math.PI / 3, 16 / 9, near, far);
    const atNear = transformPoint(p, [0, 0, -near]);
    const atFar = transformPoint(p, [0, 0, -far]);
    expect(atNear[2] / atNear[3]).toBeCloseTo(0, 5);
    expect(atFar[2] / atFar[3]).toBeCloseTo(1, 5);
  });
});

describe('lookAt', () => {
  it('legt die Kamera so, dass das Ziel geradeaus vor ihr liegt', () => {
    const v = lookAt([0, 0, 5], [0, 0, 0], [0, 1, 0]);
    const origin = transformPoint(v, [0, 0, 0]);
    expect(origin[0]).toBeCloseTo(0, 5);
    expect(origin[1]).toBeCloseTo(0, 5);
    expect(origin[2]).toBeCloseTo(-5, 5);
  });

  it('legt einen Punkt rechts von der Kamera auf positives x', () => {
    const v = lookAt([0, 0, 5], [0, 0, 0], [0, 1, 0]);
    const right = transformPoint(v, [2, 0, 0]);
    expect(right[0]).toBeCloseTo(2, 5);
  });
});

describe('multiply', () => {
  it('laesst eine Matrix durch die Einheitsmatrix unveraendert', () => {
    const p = perspective(Math.PI / 4, 1, near, far);
    const r = multiply(p, identity());
    for (let i = 0; i < 16; i++) expect(r[i]).toBeCloseTo(p[i], 6);
  });
});
