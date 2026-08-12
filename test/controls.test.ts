import { describe, it, expect } from 'vitest';
import { applyDrag, applyZoom, applyPan, dampen, idleStrength } from '../src/camera/controls';
import { defaultCamera } from '../src/camera/camera';

describe('applyDrag', () => {
  it('dreht horizontal proportional zur Zeigerbewegung', () => {
    const before = defaultCamera();
    const { state } = applyDrag(before, 100, 0, 800);
    expect(state.yaw).not.toBeCloseTo(before.yaw, 6);
    expect(state.pitch).toBeCloseTo(before.pitch, 6);
  });

  it('kippt nie über den Pol, egal wie weit gezogen wird', () => {
    const { state } = applyDrag(defaultCamera(), 0, -100000, 800);
    expect(Math.abs(state.pitch)).toBeLessThan(Math.PI / 2);
  });

  it('gibt einen Schwung zurück, der zur Bewegung passt', () => {
    const { momentum } = applyDrag(defaultCamera(), 50, 0, 800);
    expect(momentum.yaw).not.toBe(0);
  });
});

describe('applyZoom', () => {
  it('verringert den Abstand beim Heranzoomen', () => {
    const before = defaultCamera();
    expect(applyZoom(before, -100, 5).distance).toBeLessThan(before.distance);
  });

  it('lässt den Abstand nie auf null fallen', () => {
    let s = defaultCamera();
    for (let i = 0; i < 200; i++) s = applyZoom(s, -500, 5);
    expect(s.distance).toBeGreaterThan(0);
  });

  it('richtet die Grenzen nach der Größe der Szene', () => {
    let klein = { ...defaultCamera(), distance: 0.1 };
    let gross = { ...defaultCamera(), distance: 1000 };
    for (let i = 0; i < 200; i++) {
      klein = applyZoom(klein, -500, 0.05);
      gross = applyZoom(gross, -500, 500);
    }
    expect(klein.distance).toBeLessThan(gross.distance);
  });
});

describe('applyPan', () => {
  it('verschiebt den Blickpunkt zur Seite', () => {
    const before = defaultCamera();
    const after = applyPan(before, 100, 0, 800);
    expect(after.target).not.toEqual(before.target);
  });

  it('verschiebt weiter, wenn die Kamera weiter weg steht', () => {
    const nah = applyPan({ ...defaultCamera(), distance: 1 }, 100, 0, 800);
    const fern = applyPan({ ...defaultCamera(), distance: 100 }, 100, 0, 800);
    const weg = (t: readonly number[]): number => Math.hypot(t[0], t[1], t[2]);
    expect(weg(fern.target)).toBeGreaterThan(weg(nah.target));
  });

  it('lässt Abstand und Winkel unangetastet', () => {
    const before = defaultCamera();
    const after = applyPan(before, 40, 25, 800);
    expect(after.distance).toBe(before.distance);
    expect(after.yaw).toBe(before.yaw);
    expect(after.pitch).toBe(before.pitch);
  });
});

describe('dampen', () => {
  it('lässt den Schwung mit der Zeit auslaufen', () => {
    expect(Math.abs(dampen({ yaw: 1, pitch: 1 }, 0.016).yaw)).toBeLessThan(1);
  });

  it('kommt nach kurzer Zeit praktisch zum Stillstand', () => {
    let m = { yaw: 1, pitch: 1 };
    for (let i = 0; i < 120; i++) m = dampen(m, 0.016);
    expect(Math.abs(m.yaw)).toBeLessThan(0.01);
  });
});

describe('idleStrength', () => {
  it('bleibt aus, solange jemand bedient', () => {
    expect(idleStrength(0)).toBe(0);
    expect(idleStrength(5)).toBe(0);
  });

  it('setzt weich ein statt schlagartig', () => {
    const kurz = idleStrength(13);
    const laenger = idleStrength(14);
    expect(kurz).toBeGreaterThan(0);
    expect(kurz).toBeLessThan(1);
    expect(laenger).toBeGreaterThan(kurz);
  });

  it('geht nie über volle Stärke hinaus', () => {
    expect(idleStrength(10_000)).toBe(1);
  });
});
