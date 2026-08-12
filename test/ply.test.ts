import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parsePly, PlyFormatError } from '../src/scene/ply';

let buffer: ArrayBuffer;

beforeAll(() => {
  const script = fileURLToPath(new URL('./fixtures/make-tiny-ply.mjs', import.meta.url));
  execFileSync(process.execPath, [script]);
  const file = readFileSync(fileURLToPath(new URL('./fixtures/tiny.ply', import.meta.url)));
  buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
});

describe('parsePly', () => {
  it('liest die richtige Anzahl Splats', () => {
    expect(parsePly(buffer).count).toBe(3);
  });

  it('uebernimmt die Positionen unveraendert', () => {
    const s = parsePly(buffer);
    expect(Array.from(s.positions.slice(3, 6))).toEqual([1, 2, 3]);
  });

  it('rechnet f_dc = 0 in die Farbe 0.5 um', () => {
    expect(parsePly(buffer).colors[0]).toBeCloseTo(0.5, 5);
  });

  it('rechnet opacity = 0 in die Deckkraft 0.5 um', () => {
    expect(parsePly(buffer).opacities[0]).toBeCloseTo(0.5, 5);
  });

  it('rechnet scale = 0 in die Skalierung 1 um', () => {
    expect(parsePly(buffer).scales[0]).toBeCloseTo(1, 5);
  });

  it('legt die Drehung als (x, y, z, w) ab', () => {
    expect(Array.from(parsePly(buffer).rotations.slice(0, 4))).toEqual([0, 0, 0, 1]);
  });

  it('lehnt eine Datei ohne ply-Kennung mit klarem Fehler ab', () => {
    const junk = new TextEncoder().encode('das ist keine ply-datei\n').buffer as ArrayBuffer;
    expect(() => parsePly(junk)).toThrow(PlyFormatError);
  });

  it('lehnt eine abgeschnittene Datei mit klarem Fehler ab', () => {
    const cut = buffer.slice(0, buffer.byteLength - 8);
    expect(() => parsePly(cut)).toThrow(/zu kurz/);
  });
});
