import { describe, it, expect } from 'vitest';
import { restCoefficients, degreeFromRestCount, shDelta, MAX_SH_DEGREE } from '../src/math/sh';
import { normalize, type Vec3 } from '../src/math/vec3';

describe('restCoefficients', () => {
  it('zählt die Koeffizienten je Kanal ohne den Gleichanteil', () => {
    expect(restCoefficients(0)).toBe(0);
    expect(restCoefficients(1)).toBe(3);
    expect(restCoefficients(2)).toBe(8);
    expect(restCoefficients(3)).toBe(15);
  });

  it('geht nie über den höchsten bekannten Grad hinaus', () => {
    expect(restCoefficients(99)).toBe(restCoefficients(MAX_SH_DEGREE));
  });
});

describe('degreeFromRestCount', () => {
  it('erkennt den Grad an der Anzahl der f_rest-Eigenschaften', () => {
    expect(degreeFromRestCount(0)).toBe(0);
    expect(degreeFromRestCount(9)).toBe(1);
    expect(degreeFromRestCount(24)).toBe(2);
    expect(degreeFromRestCount(45)).toBe(3);
  });

  it('rundet bei unvollständigen Dateien auf den nächstkleineren Grad ab', () => {
    // Die Anzahl gilt über alle drei Kanäle: Grad 1 braucht 3 × 3 = 9 Werte,
    // Grad 2 braucht 8 × 3 = 24, Grad 3 braucht 15 × 3 = 45.
    expect(degreeFromRestCount(30)).toBe(2);
    expect(degreeFromRestCount(23)).toBe(1);
    expect(degreeFromRestCount(8)).toBe(0);
    expect(degreeFromRestCount(5)).toBe(0);
  });
});

describe('shDelta', () => {
  const nach = (v: Vec3): Vec3 => normalize(v);

  it('gibt bei Grad 0 keinen Zuschlag', () => {
    expect(shDelta(0, new Float32Array(45), 0, [0, 0, 1])).toEqual([0, 0, 0]);
  });

  it('hängt bei Grad 1 vom Blickwinkel ab', () => {
    const rest = new Float32Array(9);
    rest[6] = 1; // dritter Koeffizient, roter Kanal — der mit x
    const vonVorne = shDelta(1, rest, 0, nach([0, 0, 1]));
    const vonDerSeite = shDelta(1, rest, 0, nach([1, 0, 0]));
    expect(vonVorne[0]).toBeCloseTo(0, 6);
    expect(vonDerSeite[0]).not.toBeCloseTo(0, 3);
  });

  it('kehrt bei ungeraden Bändern mit der Richtung das Vorzeichen um', () => {
    const rest = new Float32Array(9);
    rest[0] = 1;
    const hin = shDelta(1, rest, 0, nach([0, 1, 0]));
    const zurueck = shDelta(1, rest, 0, nach([0, -1, 0]));
    expect(hin[0]).toBeCloseTo(-zurueck[0], 6);
  });

  it('behält bei geraden Bändern das Vorzeichen', () => {
    const rest = new Float32Array(24);
    rest[7 * 3] = 1; // achter Koeffizient — Grad 2, Anteil (xx − yy)
    const hin = shDelta(2, rest, 0, nach([1, 0, 0]));
    const zurueck = shDelta(2, rest, 0, nach([-1, 0, 0]));
    expect(hin[0]).toBeCloseTo(zurueck[0], 6);
  });

  it('hält die drei Farbkanäle auseinander', () => {
    const rest = new Float32Array(9);
    rest[0] = 1; // nur rot
    const [r, g, b] = shDelta(1, rest, 0, nach([0, 1, 0]));
    expect(r).not.toBe(0);
    expect(g).toBe(0);
    expect(b).toBe(0);
  });

  it('liest ab dem angegebenen Startindex, damit mehrere Splats in einem Feld liegen', () => {
    const proSplat = 3 * 3;
    const rest = new Float32Array(proSplat * 2);
    rest[proSplat] = 1; // erster Koeffizient des ZWEITEN Splats
    expect(shDelta(1, rest, 0, nach([0, 1, 0]))[0]).toBe(0);
    expect(shDelta(1, rest, proSplat, nach([0, 1, 0]))[0]).not.toBe(0);
  });

  it('rechnet bei Grad 3 alle 15 Koeffizienten mit', () => {
    const rest = new Float32Array(45);
    rest[14 * 3] = 1; // letzter Koeffizient des höchsten Bandes
    const mitGrad2 = shDelta(2, rest, 0, nach([1, 0.3, 0.2]));
    const mitGrad3 = shDelta(3, rest, 0, nach([1, 0.3, 0.2]));
    expect(mitGrad2[0]).toBeCloseTo(0, 6);
    expect(mitGrad3[0]).not.toBeCloseTo(0, 3);
  });
});
