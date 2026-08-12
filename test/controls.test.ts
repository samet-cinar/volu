import { describe, it, expect } from 'vitest';
import { applyDrag, applyZoom, dampen } from '../src/camera/controls';
import { defaultCamera } from '../src/camera/camera';

describe('applyDrag', () => {
  it('dreht horizontal proportional zur Zeigerbewegung', () => {
    const before = defaultCamera();
    const { state } = applyDrag(before, 100, 0, 800);
    expect(state.yaw).not.toBeCloseTo(before.yaw, 6);
    expect(state.pitch).toBeCloseTo(before.pitch, 6);
  });

  it('kippt nie ueber den Pol, egal wie weit gezogen wird', () => {
    const { state } = applyDrag(defaultCamera(), 0, -100000, 800);
    expect(Math.abs(state.pitch)).toBeLessThan(Math.PI / 2);
  });

  it('gibt einen Schwung zurueck, der zur Bewegung passt', () => {
    const { momentum } = applyDrag(defaultCamera(), 50, 0, 800);
    expect(momentum.yaw).not.toBe(0);
  });
});

describe('applyZoom', () => {
  it('verringert den Abstand beim Heranzoomen', () => {
    const before = defaultCamera();
    expect(applyZoom(before, -100).distance).toBeLessThan(before.distance);
  });

  it('laesst den Abstand nie auf null oder darunter fallen', () => {
    let s = defaultCamera();
    for (let i = 0; i < 200; i++) s = applyZoom(s, -500);
    expect(s.distance).toBeGreaterThan(0);
  });
});

describe('dampen', () => {
  it('laesst den Schwung mit der Zeit auslaufen', () => {
    const after = dampen({ yaw: 1, pitch: 1 }, 0.016);
    expect(Math.abs(after.yaw)).toBeLessThan(1);
  });

  it('kommt nach kurzer Zeit praktisch zum Stillstand', () => {
    let m = { yaw: 1, pitch: 1 };
    for (let i = 0; i < 120; i++) m = dampen(m, 0.016);
    expect(Math.abs(m.yaw)).toBeLessThan(0.01);
  });
});
