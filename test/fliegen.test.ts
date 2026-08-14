import { describe, it, expect } from 'vitest';
import { defaultCamera, eyeOf, type CameraState } from '../src/camera/camera';
import { blickAchsen, schaueUm, fliege, fliegeMitTasten } from '../src/camera/fliegen';

const nah = (a: readonly number[], b: readonly number[], stellen = 6): void => {
  a.forEach((v, i) => {
    expect(v).toBeCloseTo(b[i], stellen);
  });
};

/** Eine Kamera, die von +z aus auf den Ursprung schaut. */
const grund: CameraState = {
  ...defaultCamera(),
  target: [0, 0, 0],
  distance: 10,
  yaw: 0,
  pitch: 0,
};

describe('blickAchsen', () => {
  it('zeigt bei Gierung 0 nach −z, also vom Auge zum Ziel', () => {
    const { vor, rechts } = blickAchsen(grund);
    nah(vor, [0, 0, -1]);
    nah(rechts, [1, 0, 0]);
  });

  it('dreht mit der Gierung mit', () => {
    const { vor } = blickAchsen({ ...grund, yaw: Math.PI / 2 });
    nah(vor, [-1, 0, 0]);
  });

  it('liefert drei Achsen, die aufeinander senkrecht stehen', () => {
    // Sonst verzieht sich die Bewegung schräg, sobald man nach unten schaut.
    const { vor, rechts, hoch } = blickAchsen({ ...grund, yaw: 0.7, pitch: -0.5 });
    const punkt = (a: readonly number[], b: readonly number[]): number =>
      a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    expect(punkt(vor, rechts)).toBeCloseTo(0, 6);
    expect(punkt(vor, hoch)).toBeCloseTo(0, 6);
    expect(punkt(rechts, hoch)).toBeCloseTo(0, 6);
  });
});

describe('schaueUm', () => {
  it('lässt das Auge stehen, wo es ist', () => {
    // **Das ist der ganze Unterschied zum Umkreisen.** Beim Umkreisen wandert
    // das Auge und das Ziel bleibt; beim Umsehen genau andersherum.
    const vorher = eyeOf(grund);
    const nachher = eyeOf(schaueUm(grund, 0.6, -0.3));
    nah(nachher, vorher, 5);
  });

  it('bewegt dafür das Ziel', () => {
    const s = schaueUm(grund, Math.PI / 2, 0);
    expect(s.target).not.toEqual(grund.target);
    // Nach einer Vierteldrehung nach links schaut die Kamera entlang −x…
    nah(s.target, [-10, 0, 10], 5);
  });

  it('begrenzt die Neigung, damit die Blickmatrix nicht entartet', () => {
    const s = schaueUm(grund, 0, 99);
    expect(Math.abs(s.pitch)).toBeLessThan(Math.PI / 2);
  });
});

describe('fliege', () => {
  it('geht vorwärts in Blickrichtung', () => {
    const s = fliege(grund, [0, 0, 1], 3);
    nah(s.target, [0, 0, -3]);
    nah(eyeOf(s), [0, 0, 7]);
  });

  it('lässt den Abstand unberührt — man sieht dasselbe, nur von woanders', () => {
    const s = fliege(grund, [1, 0, 0], 4);
    expect(s.distance).toBe(grund.distance);
    expect(s.yaw).toBe(grund.yaw);
  });

  it('steigt an der Welt-Hochachse, nicht an der des Blicks', () => {
    // **Sonst fliegt man rückwärts, wenn man nach unten schaut und „hoch"
    // drückt.** Das fällt nur auf, wenn es fehlt.
    const s = fliege({ ...grund, pitch: -1.2 }, [0, 1, 0], 5);
    nah(s.target, [0, 5, 0]);
  });
});

describe('fliegeMitTasten', () => {
  const radius = 20;

  it('bewegt sich mit W nach vorn', () => {
    const s = fliegeMitTasten(grund, new Set(['w']), 1, radius);
    expect(s.target[2]).toBeLessThan(0);
  });

  it('bleibt stehen, wenn keine Bewegungstaste gehalten wird', () => {
    expect(fliegeMitTasten(grund, new Set(['x']), 1, radius)).toBe(grund);
  });

  it('hebt einander aufhebende Tasten wirklich auf', () => {
    const s = fliegeMitTasten(grund, new Set(['w', 's']), 1, radius);
    expect(s).toBe(grund);
  });

  it('ist schräg nicht schneller als geradeaus', () => {
    // Der klassische Fehler jeder Flugsteuerung: W+D addiert sich zu Wurzel
    // zwei mal Tempo, und die Diagonale wird zur Abkürzung.
    const geradeaus = fliegeMitTasten(grund, new Set(['w']), 1, radius);
    const schraeg = fliegeMitTasten(grund, new Set(['w', 'd']), 1, radius);
    const weg = (s: CameraState): number => Math.hypot(...s.target);
    expect(weg(schraeg)).toBeCloseTo(weg(geradeaus), 6);
  });

  it('richtet das Tempo nach der Szenengröße', () => {
    // Eine Rekonstruktion kennt keine Meter. Dieselbe Taste muss in einem
    // Zimmer wie über einer Insel brauchbar sein.
    const klein = fliegeMitTasten(grund, new Set(['w']), 1, 1);
    const gross = fliegeMitTasten(grund, new Set(['w']), 1, 100);
    expect(Math.hypot(...gross.target)).toBeCloseTo(100 * Math.hypot(...klein.target), 4);
  });

  it('macht mit Umschalt schnellere Schritte', () => {
    const normal = fliegeMitTasten(grund, new Set(['w']), 1, radius);
    const schnell = fliegeMitTasten(grund, new Set(['w', 'shift']), 1, radius);
    expect(Math.hypot(...schnell.target)).toBeGreaterThan(Math.hypot(...normal.target));
  });

  it('nimmt Umschalt als Abwärts, wenn Q gehalten wird — nicht als schneller', () => {
    // Q und Umschalt liegen beide auf „runter"; zusammen darf daraus kein
    // schnelles Sinken werden, das sich von einfachem Sinken unterscheidet.
    const s = fliegeMitTasten(grund, new Set(['q', 'shift']), 1, radius);
    expect(s.target[1]).toBeLessThan(0);
  });
});
