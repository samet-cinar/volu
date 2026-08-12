import { describe, it, expect } from 'vitest';
import { parsePly } from '../src/scene/ply';
import { restCoefficients } from '../src/math/sh';

const BASIS = [
  'x',
  'y',
  'z',
  'f_dc_0',
  'f_dc_1',
  'f_dc_2',
  'opacity',
  'scale_0',
  'scale_1',
  'scale_2',
  'rot_0',
  'rot_1',
  'rot_2',
  'rot_3',
];

/**
 * Baut eine `.ply` mit Kugelflächenfunktionen.
 *
 * `rest` je Splat in **Dateireihenfolge**: erst alle Koeffizienten für Rot,
 * dann für Grün, dann für Blau.
 */
function buildPly(rows: { rest: number[] }[], restProps: number): ArrayBuffer {
  const props = [...BASIS];
  for (let i = 0; i < restProps; i++) props.push(`f_rest_${i}`);

  const header =
    `ply\nformat binary_little_endian 1.0\nelement vertex ${rows.length}\n` +
    props.map((p) => `property float ${p}\n`).join('') +
    'end_header\n';

  const body = new Float32Array(rows.length * props.length);
  rows.forEach((row, i) => {
    const at = i * props.length;
    body[at + 10] = 1; // rot_0 = w, damit das Quaternion gültig ist
    row.rest.forEach((v, k) => (body[at + BASIS.length + k] = v));
  });

  const bytes = new TextEncoder().encode(header);
  const out = new Uint8Array(bytes.length + body.byteLength);
  out.set(bytes, 0);
  out.set(new Uint8Array(body.buffer), bytes.length);
  return out.buffer;
}

describe('Kugelflächenfunktionen aus der .ply', () => {
  it('erkennt Grad 0, wenn keine f_rest-Eigenschaften da sind', () => {
    const scene = parsePly(buildPly([{ rest: [] }], 0));
    expect(scene.shDegree).toBe(0);
    expect(scene.sh).toHaveLength(0);
  });

  it('erkennt Grad 1 bei neun Koeffizienten', () => {
    const scene = parsePly(buildPly([{ rest: Array.from<number>({ length: 9 }).fill(0) }], 9));
    expect(scene.shDegree).toBe(1);
    expect(scene.sh).toHaveLength(restCoefficients(1) * 3);
  });

  it('erkennt Grad 3 bei 45 Koeffizienten', () => {
    const scene = parsePly(buildPly([{ rest: Array.from<number>({ length: 45 }).fill(0) }], 45));
    expect(scene.shDegree).toBe(3);
  });

  it('sortiert von [kanal][koeffizient] auf [koeffizient][kanal] um', () => {
    // Datei: R = [1, 2, 3], G = [10, 20, 30], B = [100, 200, 300]
    const rest = [1, 2, 3, 10, 20, 30, 100, 200, 300];
    const scene = parsePly(buildPly([{ rest }], 9));

    // Erwartet: [1,10,100,  2,20,200,  3,30,300]
    expect(Array.from(scene.sh)).toEqual([1, 10, 100, 2, 20, 200, 3, 30, 300]);
  });

  it('hält mehrere Splats sauber auseinander', () => {
    const ersteZeile = [1, 0, 0, 0, 0, 0, 0, 0, 0];
    const zweiteZeile = [0, 0, 0, 0, 0, 0, 0, 0, 7];
    const scene = parsePly(buildPly([{ rest: ersteZeile }, { rest: zweiteZeile }], 9));

    const proSplat = restCoefficients(1) * 3;
    expect(scene.sh[0]).toBe(1);
    expect(scene.sh[proSplat + 8]).toBe(7);
  });

  it('lässt sich von unbrauchbaren Werten nicht anstecken', () => {
    const rest = [NaN, Infinity, -Infinity, 0, 0, 0, 0, 0, 0];
    const scene = parsePly(buildPly([{ rest }], 9));
    expect(Array.from(scene.sh).every(Number.isFinite)).toBe(true);
  });

  it('nimmt bei mehr Koeffizienten als nötig die des passenden Grades', () => {
    // 45 Werte in der Datei, aber nur die ersten 15 je Kanal gehören zu Grad 3.
    const rest = Array.from({ length: 45 }, (_, i) => i + 1);
    const scene = parsePly(buildPly([{ rest }], 45));
    // Erster Koeffizient: R = 1, G = 16, B = 31
    expect(Array.from(scene.sh.slice(0, 3))).toEqual([1, 16, 31]);
  });
});
