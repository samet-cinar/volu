import { describe, it, expect } from 'vitest';
import {
  applyDrag,
  applyZoom,
  applyPan,
  dampen,
  idleStrength,
  applyKeys,
  applyMomentum,
  applyIdle,
} from '../src/camera/bewegung';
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

/**
 * Die Zeitschritte waren vor der Aufteilung im Ereigniscode eingeschlossen und
 * damit ohne Browser nicht prüfbar. Genau dafür wurde geteilt.
 */
describe('applyKeys', () => {
  it('dreht nach links und rechts, in entgegengesetzte Richtungen', () => {
    const s = defaultCamera();
    const links = applyKeys(s, new Set(['arrowleft']), 0.1);
    const rechts = applyKeys(s, new Set(['arrowright']), 0.1);
    expect(links.yaw).toBeLessThan(s.yaw);
    expect(rechts.yaw).toBeGreaterThan(s.yaw);
    expect(links.yaw - s.yaw).toBeCloseTo(-(rechts.yaw - s.yaw), 10);
  });

  it('kennt für jede Richtung zwei Tasten, Pfeil und Buchstabe', () => {
    const s = defaultCamera();
    for (const [pfeil, buchstabe] of [
      ['arrowleft', 'a'],
      ['arrowright', 'd'],
      ['arrowup', 'w'],
      ['arrowdown', 's'],
    ]) {
      const mitPfeil = applyKeys(s, new Set([pfeil]), 0.1);
      const mitBuchstabe = applyKeys(s, new Set([buchstabe]), 0.1);
      expect(mitBuchstabe.yaw, pfeil).toBeCloseTo(mitPfeil.yaw, 10);
      expect(mitBuchstabe.pitch, pfeil).toBeCloseTo(mitPfeil.pitch, 10);
    }
  });

  it('kippt nie über den Pol, egal wie lange gehalten wird', () => {
    let s = defaultCamera();
    for (let i = 0; i < 500; i++) s = applyKeys(s, new Set(['arrowup']), 0.05);
    expect(Math.abs(s.pitch)).toBeLessThan(Math.PI / 2);
  });

  it('bewegt nichts, wenn keine bekannte Taste gehalten wird', () => {
    const s = defaultCamera();
    expect(applyKeys(s, new Set(['q', 'shift']), 0.1)).toEqual(s);
  });

  it('hebt sich auf, wenn beide Richtungen gleichzeitig gehalten werden', () => {
    const s = defaultCamera();
    const beide = applyKeys(s, new Set(['arrowleft', 'arrowright']), 0.1);
    expect(beide.yaw).toBeCloseTo(s.yaw, 10);
  });
});

describe('applyMomentum', () => {
  it('bewegt die Kamera und schwächt den Schwung im selben Schritt', () => {
    const s = defaultCamera();
    const { state, momentum } = applyMomentum(s, { yaw: 0.1, pitch: 0.05 }, 0.016);
    expect(state.yaw).toBeCloseTo(s.yaw + 0.1, 10);
    expect(Math.abs(momentum.yaw)).toBeLessThan(0.1);
  });

  it('kommt zum Stillstand statt ewig nachzulaufen', () => {
    let s = defaultCamera();
    let m = { yaw: 1, pitch: 1 };
    for (let i = 0; i < 200; i++) ({ state: s, momentum: m } = applyMomentum(s, m, 0.016));
    expect(m.yaw).toBe(0);
    expect(m.pitch).toBe(0);
  });
});

describe('applyIdle', () => {
  it('rührt sich nicht, solange die Wartezeit nicht um ist', () => {
    const s = defaultCamera();
    expect(applyIdle(s, 5, 0.016)).toEqual(s);
  });

  it('setzt sanft ein statt schlagartig', () => {
    const s = defaultCamera();
    const frueh = applyIdle(s, 13, 0.016).yaw - s.yaw;
    const spaet = applyIdle(s, 30, 0.016).yaw - s.yaw;
    expect(frueh).toBeGreaterThan(0);
    expect(frueh).toBeLessThan(spaet);
  });

  it('dreht immer in dieselbe Richtung', () => {
    const s = defaultCamera();
    expect(applyIdle(s, 60, 0.016).yaw).toBeGreaterThan(s.yaw);
  });
});
