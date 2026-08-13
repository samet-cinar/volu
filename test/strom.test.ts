import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createStromleser } from '../src/scene/strom';
import { parsePly, PlyFormatError } from '../src/scene/ply';
import { leereSzene, plyBauplan } from '../src/scene/ply';
import type { SplatScene } from '../src/scene/types';

let datei: Uint8Array;

beforeAll(() => {
  const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
  execFileSync(process.execPath, [skript, '--klein']);
  datei = new Uint8Array(
    readFileSync(fileURLToPath(new URL('./fixtures/demo.ply', import.meta.url))),
  );
});

/** Spielt die Datei in Stücken ein und setzt die Teile wieder zusammen. */
function durchleiten(stueckGroesse: number): { scene: SplatScene; teile: number } {
  const leser = createStromleser();
  let ziel: SplatScene | null = null;
  let teile = 0;

  for (let at = 0; at < datei.length; at += stueckGroesse) {
    leser.nimm(datei.subarray(at, Math.min(datei.length, at + stueckGroesse)));
    for (;;) {
      const stueck = leser.hole();
      if (!stueck) break;
      teile++;
      ziel ??= leereSzene(leser.bauplan!);
      const { von, teil } = stueck;
      ziel.positions.set(teil.positions, von * 3);
      ziel.scales.set(teil.scales, von * 3);
      ziel.rotations.set(teil.rotations, von * 4);
      ziel.opacities.set(teil.opacities, von);
      ziel.colors.set(teil.colors, von * 3);
      if (teil.sh.length > 0) ziel.sh.set(teil.sh, von * leser.bauplan!.shStride);
    }
  }

  if (!ziel) throw new Error('Es kam nie ein Teil an.');
  return { scene: ziel, teile };
}

const felder = ['positions', 'scales', 'rotations', 'opacities', 'colors', 'sh'] as const;

describe('createStromleser', () => {
  it('setzt die Szene aus Netzstücken exakt so zusammen wie ein Lesen am Stück', () => {
    const ganz = parsePly(datei.buffer.slice(0, datei.length) as ArrayBuffer);
    // 64 kB ist die Größenordnung, in der ein Browser Netzstücke liefert.
    const { scene, teile } = durchleiten(64 * 1024);

    expect(teile).toBeGreaterThan(1);
    expect(scene.count).toBe(ganz.count);
    for (const feld of felder) {
      expect(Array.from(scene[feld]), `Feld ${feld}`).toEqual(Array.from(ganz[feld]));
    }
  });

  it('kommt auch mit winzigen und mit sehr großen Stücken klar', () => {
    const ganz = parsePly(datei.buffer.slice(0, datei.length) as ArrayBuffer);
    for (const groesse of [7, 1, datei.length]) {
      const { scene } = durchleiten(groesse);
      expect(Array.from(scene.positions), `Stückgröße ${groesse}`).toEqual(
        Array.from(ganz.positions),
      );
    }
  });

  it('meldet erst dann etwas, wenn ein Splat wirklich vollständig ist', () => {
    const bauplan = plyBauplan(datei.buffer.slice(0, datei.length) as ArrayBuffer);
    const leser = createStromleser();

    // Kopf plus ein halber Satz: es gibt nichts auszuliefern.
    leser.nimm(datei.subarray(0, bauplan.dataOffset + Math.floor(bauplan.satzBytes / 2)));
    expect(leser.bauplan).not.toBeNull();
    expect(leser.fertig).toBe(0);
    expect(leser.hole()).toBeNull();

    // Der Rest des ersten Satzes macht genau einen Splat vollständig.
    leser.nimm(
      datei.subarray(
        bauplan.dataOffset + Math.floor(bauplan.satzBytes / 2),
        bauplan.dataOffset + bauplan.satzBytes,
      ),
    );
    expect(leser.fertig).toBe(1);
    expect(leser.hole()?.bis).toBe(1);
  });

  it('wartet geduldig, solange der Kopf noch nicht ganz da ist', () => {
    const leser = createStromleser();
    leser.nimm(datei.subarray(0, 10));
    expect(leser.bauplan).toBeNull();
    expect(leser.hole()).toBeNull();
  });

  it('meldet eine Datei, die gar keine .ply ist, sofort — statt zu warten', () => {
    const leser = createStromleser();
    expect(() => {
      leser.nimm(new TextEncoder().encode('das ist keine ply-datei, sondern irgendwas anderes'));
    }).toThrow(PlyFormatError);
  });
});
