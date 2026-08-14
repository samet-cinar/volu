import { describe, it, expect } from 'vitest';
import { blickAls, eyeOf, startblickFuer, frameScene } from '../src/camera/camera';
import { parsePly } from '../src/scene/ply';
import type { SplatScene } from '../src/scene/types';
import { blickKommentar } from '../tools/szene-verkleinern.mjs';

/** Eine Szene aus wenigen Punkten — mehr braucht der Startblick nicht. */
function szene(punkte: number[][], blick?: SplatScene['blick']): SplatScene {
  return {
    count: punkte.length,
    positions: Float32Array.from(punkte.flat()),
    scales: new Float32Array(punkte.length * 3),
    rotations: new Float32Array(punkte.length * 4),
    opacities: new Float32Array(punkte.length),
    colors: new Float32Array(punkte.length * 3),
    shDegree: 0,
    sh: new Float32Array(0),
    ...(blick ? { blick } : {}),
  };
}

/** Baut eine minimale .ply mit frei wählbaren Kommentaren. */
function plyMit(kommentare: string[]): ArrayBuffer {
  const felder = [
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
  const kopf =
    'ply\nformat binary_little_endian 1.0\n' +
    kommentare.map((k) => `comment ${k}\n`).join('') +
    'element vertex 1\n' +
    felder.map((f) => `property float ${f}\n`).join('') +
    'end_header\n';
  const werte = new Float32Array([0, 0, 0, 0, 0, 0, 5, -3, -3, -3, 1, 0, 0, 0]);
  const bytes = new Uint8Array(kopf.length + werte.byteLength);
  bytes.set(new TextEncoder().encode(kopf));
  bytes.set(new Uint8Array(werte.buffer), kopf.length);
  return bytes.buffer;
}

describe('blickAls', () => {
  it('ist die Umkehrung von eyeOf', () => {
    // **Der eigentliche Beweis.** Wenn beide Richtungen zueinander passen,
    // steht die Kamera hinterher genau dort, wo sie hingehört.
    for (const auge of [
      [3, 1, 4] as const,
      [-2, 5, -7] as const,
      [0, 9, 0.001] as const,
      [-6, -6, -6] as const,
    ]) {
      const ziel: [number, number, number] = [1, -1, 2];
      const zurueck = eyeOf(blickAls([...auge], ziel, 10));
      expect(zurueck[0]).toBeCloseTo(auge[0], 5);
      expect(zurueck[1]).toBeCloseTo(auge[1], 5);
      expect(zurueck[2]).toBeCloseTo(auge[2], 5);
    }
  });

  it('behält das Ziel und den Abstand', () => {
    const s = blickAls([0, 0, 8], [0, 0, 0], 4);
    expect(s.target).toEqual([0, 0, 0]);
    expect(s.distance).toBeCloseTo(8, 10);
  });

  it('fällt bei Auge gleich Ziel nicht auseinander', () => {
    // Ein entarteter Blick darf keine Division durch null ergeben.
    const s = blickAls([2, 2, 2], [2, 2, 2], 5);
    expect(Number.isFinite(s.yaw)).toBe(true);
    expect(Number.isFinite(s.pitch)).toBe(true);
    expect(s.distance).toBeGreaterThan(0);
    expect(s.near).toBeGreaterThan(0);
    expect(s.far).toBeGreaterThan(s.near);
  });

  it('richtet die nahe Ebene nach dem Abstand, nicht nach der Szene', () => {
    // Von innen ist die Wand hinter einem näher als jedes Maß der ganzen Szene.
    const drinnen = blickAls([0, 0, 0.5], [0, 0, 0], 100);
    expect(drinnen.near).toBeLessThan(0.5);
  });
});

describe('startblickFuer', () => {
  const wuerfel = [
    [-1, -1, -1],
    [1, -1, -1],
    [-1, 1, -1],
    [1, 1, -1],
    [-1, -1, 1],
    [1, -1, 1],
    [-1, 1, 1],
    [1, 1, 1],
  ];

  it('rät weiter, solange die Datei nichts mitliefert', () => {
    expect(startblickFuer(szene(wuerfel))).toEqual(frameScene(szene(wuerfel)));
  });

  it('nimmt den mitgelieferten Blick, wenn es einen gibt', () => {
    const s = startblickFuer(szene(wuerfel, { auge: [0, 0, 3], ziel: [0, 0, 0] }));
    expect(s.target).toEqual([0, 0, 0]);
    expect(s.distance).toBeCloseTo(3, 6);
  });

  it('lässt die Kamera drinnen stehen, wo drinnen gefilmt wurde', () => {
    // **Der Punkt der ganzen Übung.** Ein Raum: Splats ringsum, gefilmt aus
    // der Mitte. Geraten landet die Kamera außerhalb und zeigt die Rückwand.
    const raum = [];
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      raum.push([10 * Math.cos(a), 0, 10 * Math.sin(a)]);
    }
    const geraten = frameScene(szene(raum));
    const mitBlick = startblickFuer(szene(raum, { auge: [0.5, 0, 0.5], ziel: [0, 0, 0] }));
    expect(geraten.distance).toBeGreaterThan(10);
    expect(mitBlick.distance).toBeLessThan(1);
  });
});

describe('der Blick im Dateikopf', () => {
  it('wird gelesen, wenn er dasteht', () => {
    const s = parsePly(plyMit(['volu_blick 1 2 3 4 5 6']));
    expect(s.blick).toEqual({ auge: [1, 2, 3], ziel: [4, 5, 6] });
  });

  it('bleibt aus, wenn kein Kommentar dasteht', () => {
    expect(parsePly(plyMit([])).blick).toBeUndefined();
  });

  it('steht neben anderen Kommentaren, ohne sie zu stören', () => {
    const s = parsePly(plyMit(['Rekonstruiert aus film.mp4', 'volu_blick 0 1 0 0 0 0']));
    expect(s.blick?.auge).toEqual([0, 1, 0]);
  });

  it('verwirft Unsinn stillschweigend, statt die Szene zu verweigern', () => {
    // Eine kaputte Zeile im Kopf darf keine sonst brauchbare Datei sperren.
    for (const kaputt of ['volu_blick 1 2 3', 'volu_blick a b c d e f', 'volu_blick']) {
      const s = parsePly(plyMit([kaputt]));
      expect(s.count).toBe(1);
      expect(s.blick).toBeUndefined();
    }
  });
});

describe('blickKommentar', () => {
  it('schreibt sechs Zahlen als Kommentar', () => {
    expect(blickKommentar('1 2 3 4 5 6')).toEqual(['volu_blick 1 2 3 4 5 6']);
  });

  it('schweigt, wo nichts Gültiges steht', () => {
    // "null" kam wirklich vor: eine Aufrufkette reichte das Wort durch, und
    // im Dateikopf stand danach "volu_blick null".
    for (const unsinn of ['null', 'undefined', '', '1 2 3', 'a b c d e f', 'NaN 0 0 0 0 0']) {
      expect(blickKommentar(unsinn)).toEqual([]);
    }
    expect(blickKommentar(undefined)).toEqual([]);
  });
});
