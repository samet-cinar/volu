import { describe, it, expect } from 'vitest';
import { parseSplat, SplatFormatError, SPLAT_STRIDE } from '../src/scene/splat';
import { parseScene } from '../src/scene/parse';

interface Roh {
  position?: [number, number, number];
  scale?: [number, number, number];
  rgba?: [number, number, number, number];
  /** Quaternion als (w, x, y, z), jeweils −1 … 1. */
  quat?: [number, number, number, number];
}

/** Baut eine `.splat` im Speicher. */
function buildSplat(splats: Roh[]): ArrayBuffer {
  const buffer = new ArrayBuffer(splats.length * SPLAT_STRIDE);
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);

  splats.forEach((s, i) => {
    const at = i * SPLAT_STRIDE;
    const position = s.position ?? [0, 0, 0];
    const scale = s.scale ?? [1, 1, 1];
    const rgba = s.rgba ?? [255, 255, 255, 255];
    const quat = s.quat ?? [1, 0, 0, 0];

    for (let k = 0; k < 3; k++) {
      view.setFloat32(at + k * 4, position[k], true);
      view.setFloat32(at + 12 + k * 4, scale[k], true);
      bytes[at + 24 + k] = rgba[k];
    }
    bytes[at + 27] = rgba[3];
    // Auf 0 … 255 begrenzen, wie es echte Schreiber tun: w = 1 ergäbe 256 und
    // liefe im Byte auf 0 über. Deshalb ist 1 in diesem Format nicht exakt
    // darstellbar — der größte Wert ist (255 − 128) / 128 = 0,992.
    for (let k = 0; k < 4; k++) {
      bytes[at + 28 + k] = Math.min(255, Math.max(0, Math.round(quat[k] * 128 + 128)));
    }
  });

  return buffer;
}

describe('parseSplat', () => {
  it('liest die Anzahl aus der Dateigröße', () => {
    expect(parseSplat(buildSplat([{}, {}, {}])).count).toBe(3);
  });

  it('übernimmt die Positionen unverändert', () => {
    const scene = parseSplat(buildSplat([{ position: [1.5, -2.25, 3] }]));
    expect(Array.from(scene.positions.slice(0, 3))).toEqual([1.5, -2.25, 3]);
  });

  it('nimmt die Ausdehnung linear, ohne Exponentialfunktion', () => {
    // Genau hier unterscheidet sich .splat von .ply — ein häufiger Fehler.
    const scene = parseSplat(buildSplat([{ scale: [0.05, 0.05, 0.05] }]));
    expect(scene.scales[0]).toBeCloseTo(0.05, 6);
  });

  it('rechnet Farbbytes auf 0 … 1 um', () => {
    const scene = parseSplat(buildSplat([{ rgba: [255, 128, 0, 255] }]));
    expect(scene.colors[0]).toBeCloseTo(1, 5);
    expect(scene.colors[1]).toBeCloseTo(128 / 255, 5);
    expect(scene.colors[2]).toBe(0);
  });

  it('nimmt den Alphawert als Deckkraft', () => {
    expect(parseSplat(buildSplat([{ rgba: [0, 0, 0, 51] }])).opacities[0]).toBeCloseTo(0.2, 2);
  });

  it('entpackt die Drehung und legt sie als (x, y, z, w) ab', () => {
    const scene = parseSplat(buildSplat([{ quat: [1, 0, 0, 0] }]));
    const [x, y, z, w] = scene.rotations;
    expect(x).toBeCloseTo(0, 5);
    expect(y).toBeCloseTo(0, 5);
    expect(z).toBeCloseTo(0, 5);
    expect(Math.abs(w)).toBeCloseTo(1, 5);
  });

  it('behandelt eine halbe Drehung um y richtig', () => {
    // w = 0, y = 1 lässt sich im Byte darstellen und ist damit ein
    // aussagekräftigerer Fall als die Einheitsdrehung.
    const scene = parseSplat(buildSplat([{ quat: [0, 0, 0.992, 0] }]));
    expect(scene.rotations[1]).toBeCloseTo(1, 3);
    expect(scene.rotations[3]).toBeCloseTo(0, 3);
  });

  it('liefert immer ein Quaternion der Länge eins', () => {
    const scene = parseSplat(buildSplat([{ quat: [0.5, 0.5, 0.5, 0.5] }, { quat: [0, 0, 0, 0] }]));
    for (let i = 0; i < scene.count; i++) {
      expect(Math.hypot(...scene.rotations.slice(i * 4, i * 4 + 4))).toBeCloseTo(1, 5);
    }
  });

  it('lehnt eine Größe ab, die nicht in Blöcke aufgeht', () => {
    expect(() => parseSplat(new ArrayBuffer(SPLAT_STRIDE + 7))).toThrow(SplatFormatError);
  });

  it('lehnt eine leere Datei ab', () => {
    expect(() => parseSplat(new ArrayBuffer(0))).toThrow(/leer/);
  });

  it('lässt keine negative Ausdehnung durch', () => {
    expect(parseSplat(buildSplat([{ scale: [-5, 1, 1] }])).scales[0]).toBeGreaterThanOrEqual(0);
  });
});

describe('parseScene', () => {
  it('erkennt eine .splat an der Blockgröße, ohne die Endung zu brauchen', () => {
    expect(parseScene(buildSplat([{}, {}]), 'umbenannt.txt').count).toBe(2);
  });

  it('erkennt eine .ply an der Kennung am Anfang', () => {
    const props = [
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
    const header =
      'ply\nformat binary_little_endian 1.0\nelement vertex 0\n' +
      props.map((p) => `property float ${p}\n`).join('') +
      'end_header\n';
    const bytes = new TextEncoder().encode(header);
    expect(parseScene(bytes.buffer, 'egal.dat').count).toBe(0);
  });

  it('nennt bei unbekanntem Inhalt beide Formate und den Dateinamen', () => {
    const junk = new Uint8Array(17).fill(9);
    expect(() => parseScene(junk.buffer, 'kaputt.bin')).toThrow(/kaputt\.bin/);
    expect(() => parseScene(junk.buffer, 'kaputt.bin')).toThrow(/\.splat/);
  });

  it('lehnt eine leere Datei mit ihrem Namen ab', () => {
    expect(() => parseScene(new ArrayBuffer(0), 'nichts.ply')).toThrow(/nichts\.ply/);
  });
});
