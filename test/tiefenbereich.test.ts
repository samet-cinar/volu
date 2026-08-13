import { describe, it, expect } from 'vitest';
import { tiefenBereich, fachFaktor, FAECHER } from '../src/scene/tiefenbereich';
import { cameraDepth } from '../src/scene/depthSort';
import { viewMatrix, defaultCamera } from '../src/camera/camera';
import { boundsOf } from '../src/camera/camera';
import type { Vec3 } from '../src/math/vec3';

const kamera = (yaw: number, pitch: number) =>
  viewMatrix({ ...defaultCamera(), target: [0, 0, 0], distance: 6, yaw, pitch });

describe('tiefenBereich', () => {
  it('umschließt jeden Punkt im Quader — auch bei schrägem Blick', () => {
    const center: Vec3 = [0.4, -1.2, 2];
    const half: Vec3 = [1.5, 0.8, 2.3];

    // Viele Blickwinkel, und in jedem viele Punkte aus dem Quader: keiner darf
    // aus dem gemeldeten Bereich fallen.
    for (const [yaw, pitch] of [
      [0, 0],
      [0.7, 0.4],
      [2.4, -0.9],
      [-1.3, 1.2],
    ]) {
      const view = kamera(yaw, pitch);
      const { min, max } = tiefenBereich(view, center, half);
      expect(max).toBeGreaterThanOrEqual(min);

      for (let i = 0; i < 200; i++) {
        const t = (a: number) => (i * 0.6180339887 * (a + 1)) % 1;
        const d = cameraDepth(
          view,
          center[0] + (t(0) * 2 - 1) * half[0],
          center[1] + (t(1) * 2 - 1) * half[1],
          center[2] + (t(2) * 2 - 1) * half[2],
        );
        expect(d).toBeGreaterThanOrEqual(min - 1e-4);
        expect(d).toBeLessThanOrEqual(max + 1e-4);
      }
    }
  });

  it('stimmt mit dem gemessenen Bereich einer echten Punktwolke überein', () => {
    // Punkte auf einer Kugel: der Quader ist dann eng, der Unterschied zwischen
    // umschließend und gemessen klein.
    const n = 4000;
    const positions = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = (i * 2.399963) % (Math.PI * 2);
      const v = Math.acos(1 - (2 * (i + 0.5)) / n);
      positions[i * 3] = Math.sin(v) * Math.cos(u);
      positions[i * 3 + 1] = Math.sin(v) * Math.sin(u);
      positions[i * 3 + 2] = Math.cos(v);
    }
    const view = kamera(0.9, 0.3);
    const { center, half } = boundsOf(positions, n, n);
    const { min, max } = tiefenBereich(view, center, half);

    let echtMin = Infinity;
    let echtMax = -Infinity;
    for (let i = 0; i < n; i++) {
      const d = cameraDepth(view, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]);
      if (d < echtMin) echtMin = d;
      if (d > echtMax) echtMax = d;
    }

    expect(min).toBeLessThanOrEqual(echtMin);
    expect(max).toBeGreaterThanOrEqual(echtMax);
    // Wie viel weiter darf der Bereich höchstens sein? Für eine Kugel im
    // umschreibenden Würfel ist der schlechteste Fall herleitbar: die Tiefe
    // einer Ecke ist z·(±hx, ±hy, ±hz), die Spanne über alle acht Ecken also
    // 2(|zx|hx + |zy|hy + |zz|hz). Bei gleichen Halbachsen und einer
    // Blickrichtung auf der Raumdiagonalen wird das 2h√3, während die Kugel
    // nur 2h misst. Mehr als √3 ≈ 1,73 darf es also nie werden.
    expect(max - min).toBeLessThan((echtMax - echtMin) * Math.sqrt(3) * 1.02);
  });

  it('meldet einen leeren Bereich, wenn die Szene ein Punkt ist', () => {
    const { min, max } = tiefenBereich(kamera(0, 0), [1, 2, 3], [0, 0, 0]);
    expect(max).toBe(min);
  });
});

describe('fachFaktor', () => {
  it('bildet den ganzen Bereich auf die Fächer ab, ohne über den Rand zu laufen', () => {
    const bereich = { min: -12, max: -4 };
    const f = fachFaktor(bereich);
    expect(Math.floor((bereich.min - bereich.min) * f)).toBe(0);
    expect(Math.floor((bereich.max - bereich.min) * f)).toBe(FAECHER - 1);
  });

  it('gibt null zurück, wenn alles auf derselben Tiefe liegt', () => {
    expect(fachFaktor({ min: -5, max: -5 })).toBe(0);
  });
});
