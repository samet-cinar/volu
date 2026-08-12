import { describe, it, expect } from 'vitest';
import { quatToMat3, covariance3D, projectCovariance } from '../src/math/covariance';

const closeTo = (actual: number[], expected: number[], digits = 5): void => {
  expect(actual).toHaveLength(expected.length);
  actual.forEach((v, i) => {
    expect(v).toBeCloseTo(expected[i], digits);
  });
};

describe('quatToMat3', () => {
  it('macht aus der Einheitsdrehung die Einheitsmatrix', () => {
    closeTo(Array.from(quatToMat3([0, 0, 0, 1])), [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  });

  it('dreht bei 90 Grad um z die x-Achse auf die y-Achse', () => {
    const s = Math.SQRT1_2;
    const m = quatToMat3([0, 0, s, s]);
    // Erste Spalte ist das Bild der x-Achse.
    closeTo([m[0], m[1], m[2]], [0, 1, 0]);
  });
});

describe('covariance3D', () => {
  it('ergibt bei Einheitsdrehung und Einheitsskalierung die Einheitsmatrix', () => {
    closeTo(Array.from(covariance3D([1, 1, 1], [0, 0, 0, 1])), [1, 0, 0, 1, 0, 1]);
  });

  it('quadriert die Skalierung auf der Diagonalen', () => {
    const c = covariance3D([2, 3, 4], [0, 0, 0, 1]);
    closeTo([c[0], c[3], c[5]], [4, 9, 16]);
  });

  it('vertauscht bei 90 Grad um z die Ausdehnung von x und y', () => {
    const s = Math.SQRT1_2;
    const c = covariance3D([2, 3, 4], [0, 0, s, s]);
    closeTo([c[0], c[3], c[5]], [9, 4, 16], 4);
  });

  it('bleibt symmetrisch, also sind nur sechs Werte noetig', () => {
    expect(covariance3D([1, 2, 3], [0.2, 0.3, 0.4, 0.84])).toHaveLength(6);
  });
});

describe('projectCovariance', () => {
  const identityView = new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  const cov = covariance3D([0.1, 0.1, 0.1], [0, 0, 0, 1]);

  /** Erwartet einen sichtbaren Splat und liefert dessen 2D-Kovarianz. */
  const sichtbar = (t: [number, number, number], focal: [number, number] = [800, 800]) => {
    const result = projectCovariance(cov, identityView, t, focal);
    if (!result) throw new Error(`Splat bei ${t.join(', ')} wurde unerwartet verworfen`);
    return result;
  };

  it('macht einen Splat kleiner, je weiter er entfernt ist', () => {
    expect(sichtbar([0, 0, -2])[0]).toBeGreaterThan(sichtbar([0, 0, -20])[0]);
  });

  it('bleibt bei einem kugelfoermigen Splat in der Bildmitte rund', () => {
    const [a, b, c] = sichtbar([0, 0, -5]);
    expect(a).toBeCloseTo(c, 4);
    expect(b).toBeCloseTo(0, 6);
  });

  it('haelt die Determinante positiv, damit der Kegelschnitt gueltig bleibt', () => {
    const [a, b, c] = sichtbar([1.5, -0.8, -4], [900, 700]);
    expect(a * c - b * b).toBeGreaterThan(0);
  });

  it('gibt fuer einen Splat hinter der Kamera nichts Brauchbares zurueck', () => {
    expect(projectCovariance(cov, identityView, [0, 0, 0.5], [800, 800])).toBeNull();
  });
});
