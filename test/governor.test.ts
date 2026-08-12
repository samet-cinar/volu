import { describe, it, expect } from 'vitest';
import { createGovernor, nextScale, MIN_SCALE, MAX_SCALE } from '../src/gpu/governor';

const TARGET = 1000 / 60;

describe('nextScale', () => {
  it('senkt die Auflösung, wenn die Bilder zu lange brauchen', () => {
    expect(nextScale(1, 40, TARGET)).toBeLessThan(1);
  });

  it('hebt sie wieder an, wenn viel Luft ist', () => {
    expect(nextScale(0.6, 5, TARGET)).toBeGreaterThan(0.6);
  });

  it('lässt sie in Ruhe, wenn die Bildzeit knapp passt', () => {
    expect(nextScale(0.8, TARGET, TARGET)).toBeCloseTo(0.8, 6);
  });

  it('geht nie unter die Untergrenze, egal wie schlecht es läuft', () => {
    let scale = 1;
    for (let i = 0; i < 200; i++) scale = nextScale(scale, 500, TARGET);
    expect(scale).toBeGreaterThanOrEqual(MIN_SCALE);
  });

  it('geht nie über die volle Auflösung hinaus', () => {
    let scale = 1;
    for (let i = 0; i < 200; i++) scale = nextScale(scale, 1, TARGET);
    expect(scale).toBeLessThanOrEqual(MAX_SCALE);
  });
});

describe('createGovernor', () => {
  it('meldet erst nach genügend Messwerten eine Bildrate', () => {
    const g = createGovernor();
    expect(g.fps).toBe(0);
    for (let i = 0; i < 40; i++) g.sample(16.7);
    expect(g.fps).toBeGreaterThan(55);
    expect(g.fps).toBeLessThan(65);
  });

  it('lässt sich von einem einzelnen Ausreißer nicht aus der Ruhe bringen', () => {
    const g = createGovernor();
    for (let i = 0; i < 60; i++) g.sample(16.7);
    const before = g.scale;
    g.sample(400);
    expect(g.scale).toBeCloseTo(before, 6);
  });

  it('senkt die Auflösung, wenn es dauerhaft zu langsam bleibt', () => {
    const g = createGovernor();
    for (let i = 0; i < 400; i++) g.sample(45);
    expect(g.scale).toBeLessThan(1);
  });
});
