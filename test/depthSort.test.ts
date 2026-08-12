import { describe, it, expect } from 'vitest';
import { sortByDepth, cameraDepth } from '../src/scene/depthSort';
import { lookAt } from '../src/math/mat4';

/** Kamera im Ursprung, Blick entlang -z. */
const straightOn = lookAt([0, 0, 0], [0, 0, -1], [0, 1, 0]);

describe('cameraDepth', () => {
  it('gibt fuer einen Punkt geradeaus die negative Entfernung zurueck', () => {
    expect(cameraDepth(straightOn, 0, 0, -5)).toBeCloseTo(-5, 5);
  });
});

describe('sortByDepth', () => {
  it('ordnet von hinten nach vorne, damit das Mischen stimmt', () => {
    // Reihenfolge in der Datei: nah, sehr fern, mittel
    const positions = new Float32Array([0, 0, -1, 0, 0, -5, 0, 0, -3]);
    const order = sortByDepth(positions, 3, straightOn, new Uint32Array(3));
    expect(Array.from(order)).toEqual([1, 2, 0]);
  });

  it('behaelt jeden Splat genau einmal', () => {
    const count = 500;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = Math.sin(i) * 10;
      positions[i * 3 + 1] = Math.cos(i * 1.7) * 10;
      positions[i * 3 + 2] = -1 - ((i * 37) % 100) / 10;
    }
    const order = sortByDepth(positions, count, straightOn, new Uint32Array(count));
    expect(new Set(order).size).toBe(count);
  });

  it('liefert tatsaechlich aufsteigende Tiefe', () => {
    const count = 2000;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3 + 2] = -((i * 7919) % 1000) / 10 - 0.5;
    }
    const order = sortByDepth(positions, count, straightOn, new Uint32Array(count));

    let previous = -Infinity;
    for (const index of order) {
      const depth = cameraDepth(straightOn, 0, 0, positions[index * 3 + 2]);
      expect(depth).toBeGreaterThanOrEqual(previous - 1e-3);
      previous = depth;
    }
  });

  it('kommt mit lauter gleichen Tiefen zurecht', () => {
    const positions = new Float32Array([0, 0, -2, 1, 0, -2, 2, 0, -2]);
    const order = sortByDepth(positions, 3, straightOn, new Uint32Array(3));
    expect(new Set(order).size).toBe(3);
  });

  it('kommt mit null Splats zurecht', () => {
    expect(sortByDepth(new Float32Array(0), 0, straightOn, new Uint32Array(0))).toHaveLength(0);
  });
});
