import { describe, it, expect } from 'vitest';
import { parsePly, PlyFormatError } from '../src/scene/ply';
import { MAX_SPLATS, MAX_SCALE } from '../src/scene/limits';

const PROPS = [
  'x', 'y', 'z',
  'f_dc_0', 'f_dc_1', 'f_dc_2',
  'opacity',
  'scale_0', 'scale_1', 'scale_2',
  'rot_0', 'rot_1', 'rot_2', 'rot_3',
];

/** Baut eine .ply im Speicher — so lassen sich Angriffe gezielt nachstellen. */
function buildPly(rows: number[][], overrides: { count?: number; props?: string[] } = {}): ArrayBuffer {
  const props = overrides.props ?? PROPS;
  const count = overrides.count ?? rows.length;
  const header =
    `ply\nformat binary_little_endian 1.0\nelement vertex ${count}\n` +
    props.map((p) => `property float ${p}\n`).join('') +
    'end_header\n';

  const headerBytes = new TextEncoder().encode(header);
  const body = new Float32Array(rows.flat());
  const out = new Uint8Array(headerBytes.length + body.byteLength);
  out.set(headerBytes, 0);
  out.set(new Uint8Array(body.buffer), headerBytes.length);
  return out.buffer;
}

const gueltig = [0, 0, 0, 0, 0, 0, 0, -3, -3, -3, 1, 0, 0, 0];

describe('Grenzwerte gegen bösartige Dateien', () => {
  it('lehnt eine absurd hohe Splat-Anzahl ab, statt Speicher anzufordern', () => {
    const ply = buildPly([gueltig], { count: MAX_SPLATS + 1 });
    expect(() => parsePly(ply)).toThrow(/Obergrenze/);
  });

  it('lehnt eine Splat-Anzahl ab, die keine gültige Zahl ist', () => {
    const ply = buildPly([gueltig], { count: Number.MAX_SAFE_INTEGER + 1000 });
    expect(() => parsePly(ply)).toThrow(PlyFormatError);
  });

  it('lehnt einen Kopf ohne end_header ab, statt ewig zu suchen', () => {
    const junk = new TextEncoder().encode('ply\nformat binary_little_endian 1.0\n'.padEnd(200, 'x'));
    expect(() => parsePly(junk.buffer as ArrayBuffer)).toThrow(/end_header/);
  });

  it('lehnt einen Kopf ohne jede Eigenschaft ab', () => {
    const header = 'ply\nformat binary_little_endian 1.0\nelement vertex 0\nend_header\n';
    const bytes = new TextEncoder().encode(header);
    expect(() => parsePly(bytes.buffer as ArrayBuffer)).toThrow(/keine einzige Eigenschaft/);
  });

  it('lehnt Textdateien im .ply-Gewand ab', () => {
    const header = 'ply\nformat ascii 1.0\nelement vertex 1\nproperty float x\nend_header\n1 2 3\n';
    const bytes = new TextEncoder().encode(header);
    expect(() => parsePly(bytes.buffer as ArrayBuffer)).toThrow(/binary_little_endian/);
  });

  it('lehnt eine Datei ab, der die Splat-Eigenschaften fehlen', () => {
    const ply = buildPly([[1, 2, 3]], { props: ['x', 'y', 'z'] });
    expect(() => parsePly(ply)).toThrow(/f_dc_0/);
  });
});

describe('Wertprüfung', () => {
  it('lässt keine unendliche Skalierung entstehen', () => {
    const angriff = [...gueltig];
    angriff[7] = 1000; // exp(1000) wäre unendlich
    const scene = parsePly(buildPly([angriff]));
    expect(Number.isFinite(scene.scales[0])).toBe(true);
    expect(scene.scales[0]).toBeLessThanOrEqual(MAX_SCALE);
  });

  it('ersetzt NaN-Positionen durch null, statt sie weiterzureichen', () => {
    const angriff = [...gueltig];
    angriff[0] = NaN;
    const scene = parsePly(buildPly([angriff]));
    expect(Number.isFinite(scene.positions[0])).toBe(true);
  });

  it('hält die Deckkraft immer zwischen null und eins', () => {
    for (const wert of [-1e30, 1e30, NaN]) {
      const angriff = [...gueltig];
      angriff[6] = wert;
      const scene = parsePly(buildPly([angriff]));
      expect(scene.opacities[0]).toBeGreaterThanOrEqual(0);
      expect(scene.opacities[0]).toBeLessThanOrEqual(1);
    }
  });

  it('hält die Farbe immer zwischen null und eins', () => {
    const angriff = [...gueltig];
    angriff[3] = 1e30;
    angriff[4] = -1e30;
    const scene = parsePly(buildPly([angriff]));
    expect(scene.colors[0]).toBe(1);
    expect(scene.colors[1]).toBe(0);
  });

  it('ersetzt ein Null-Quaternion durch die Einheitsdrehung', () => {
    const angriff = [...gueltig];
    angriff[10] = 0;
    angriff[11] = 0;
    angriff[12] = 0;
    angriff[13] = 0;
    const scene = parsePly(buildPly([angriff]));
    expect(Array.from(scene.rotations.slice(0, 4))).toEqual([0, 0, 0, 1]);
    expect(Math.hypot(...scene.rotations.slice(0, 4))).toBeCloseTo(1, 6);
  });

  it('liefert für jeden Splat ein Quaternion der Länge eins', () => {
    const rows = [gueltig, [...gueltig.slice(0, 10), 0.3, 0.4, 0.5, 0.6]];
    const scene = parsePly(buildPly(rows));
    for (let i = 0; i < scene.count; i++) {
      expect(Math.hypot(...scene.rotations.slice(i * 4, i * 4 + 4))).toBeCloseTo(1, 5);
    }
  });
});
