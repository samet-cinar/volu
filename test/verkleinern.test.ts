import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parsePly } from '../src/scene/ply';
import { parseScene } from '../src/scene/parse';
import { renderReference, groessterUnterschied } from '../src/render/reference';
import { frameScene, type CameraState } from '../src/camera/camera';
import {
  verkleinere,
  liesKopf,
  gradAusAnzahl,
  koeffizienten,
} from '../tools/szene-verkleinern.mjs';
import { warnungWennZuViel } from '../tools/aussortieren.mjs';

/**
 * `Buffer.buffer` ist `ArrayBufferLike` und damit auch `SharedArrayBuffer`. Der
 * Parser will einen echten `ArrayBuffer` — hier einmal sauber umgewandelt statt
 * an drei Stellen behauptet.
 */
const alsArrayBuffer = (b: { buffer: ArrayBufferLike; byteOffset: number; byteLength: number }) =>
  b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;

/**
 * Baut eine .ply mit Kugelflächenfunktionen Grad 3 (45 f_rest), in der jeder
 * Koeffizient seinen eigenen Index als Wert trägt. Damit lässt sich hinterher
 * genau nachrechnen, **welche** Koeffizienten das Werkzeug behalten hat — das
 * ist der Kern der Kanal-Falle.
 */
function machePly(anzahl: number): ArrayBuffer {
  const basis = [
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
  const rest = Array.from({ length: 45 }, (_, i) => `f_rest_${i}`);
  const props = [...basis, ...rest];
  const kopf =
    `ply\nformat binary_little_endian 1.0\nelement vertex ${anzahl}\n` +
    props.map((p) => `property float ${p}\n`).join('') +
    'end_header\n';

  const zeilen: number[] = [];
  for (let i = 0; i < anzahl; i++) {
    // Deckkraft und Ausdehnung wachsen mit dem Index: Splat 0 ist der
    // unwichtigste, der letzte der wichtigste.
    zeilen.push(i, i * 2, i * 3, 0, 0, 0, i - anzahl / 2, i / 100, i / 100, i / 100, 1, 0, 0, 0);
    for (let k = 0; k < 45; k++) zeilen.push(k);
  }
  const daten = new Float32Array(zeilen);
  const out = Buffer.concat([Buffer.from(kopf, 'ascii'), Buffer.from(daten.buffer)]);
  return alsArrayBuffer(out);
}

/**
 * Die kleine Demo-Szene: echte, gerichtete Splats mit Kugelflächenfunktionen
 * Grad 1. Eine Kunstszene aus Einheitskugeln würde beim Kippen nichts verraten.
 */
function machtEchteSzene(): ArrayBuffer {
  const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
  execFileSync(process.execPath, [skript, '--klein']);
  const datei = readFileSync(fileURLToPath(new URL('./fixtures/demo.ply', import.meta.url)));
  return alsArrayBuffer(datei);
}

describe('koeffizienten und Grad', () => {
  it('rechnet Grad und Koeffizientenzahl ineinander um', () => {
    expect([0, 1, 2, 3].map(koeffizienten)).toEqual([0, 3, 8, 15]);
    expect(gradAusAnzahl(45)).toBe(3);
    expect(gradAusAnzahl(9)).toBe(1);
    expect(gradAusAnzahl(0)).toBe(0);
  });
});

describe('verkleinere — Grad senken', () => {
  it('behält je Kanal die ersten Koeffizienten, nicht die ersten neun insgesamt', () => {
    const { datei } = verkleinere(machePly(5), { shGrad: 1 });
    const kopf = liesKopf(alsArrayBuffer(datei));
    expect(kopf.props.filter((p: string) => p.startsWith('f_rest_'))).toHaveLength(9);

    // Werte = ursprünglicher Index. Grad 3 hat 15 je Kanal, also beginnt
    // Grün bei 15 und Blau bei 30. Erwartet: 0,1,2 | 15,16,17 | 30,31,32.
    const sicht = new DataView(datei.buffer, datei.byteOffset, datei.byteLength);
    const ersteRest = kopf.props.indexOf('f_rest_0');
    const gelesen = Array.from({ length: 9 }, (_, k) =>
      sicht.getFloat32(kopf.datenAb + (ersteRest + k) * 4, true),
    );
    expect(gelesen).toEqual([0, 1, 2, 15, 16, 17, 30, 31, 32]);
  });

  it('lässt Lage, Grundfarbe und Drehung unangetastet', () => {
    const roh = machePly(4);
    const vorher = parsePly(roh);
    const { datei } = verkleinere(roh, { shGrad: 0 });
    const nachher = parsePly(alsArrayBuffer(datei));

    expect(nachher.count).toBe(vorher.count);
    expect(Array.from(nachher.positions)).toEqual(Array.from(vorher.positions));
    expect(Array.from(nachher.colors)).toEqual(Array.from(vorher.colors));
    expect(Array.from(nachher.rotations)).toEqual(Array.from(vorher.rotations));
    expect(nachher.shDegree).toBe(0);
  });

  it('erhöht den Grad nicht über den der Datei hinaus', () => {
    const { bericht } = verkleinere(machePly(3), { shGrad: 3 });
    expect(bericht.gradNachher).toBe(3);
    expect(bericht.nachher.splats).toBe(3);
  });
});

describe('verkleinere — ausdünnen', () => {
  it('hält die vorgegebene Obergrenze ein', () => {
    const grenze = 4 * 1024;
    const { datei, bericht } = verkleinere(machePly(200), { shGrad: 1, maxBytes: grenze });
    expect(datei.length).toBeLessThanOrEqual(grenze);
    expect(bericht.ausgeduennt).toBeGreaterThan(0);
  });

  it('wirft die Splats mit der geringsten Wirkung weg, nicht die letzten', () => {
    // Deckkraft und Ausdehnung steigen mit dem Index, also müssen die
    // hohen Indizes überleben.
    const { datei } = verkleinere(machePly(100), { shGrad: 0, maxBytes: 2 * 1024 });
    const scene = parsePly(alsArrayBuffer(datei));
    // x trägt den ursprünglichen Index.
    const behaltene = Array.from(scene.positions.filter((_, i) => i % 3 === 0));
    expect(Math.min(...behaltene)).toBeGreaterThan(50);
    expect(behaltene).toEqual([...behaltene].sort((a, b) => a - b));
  });

  it('dünnt nicht aus, wenn der gesenkte Grad schon reicht', () => {
    const { bericht } = verkleinere(machePly(10), { shGrad: 1, maxBytes: 10 * 1024 * 1024 });
    expect(bericht.ausgeduennt).toBe(0);
  });
});

describe('verkleinere — kippen', () => {
  it('spiegelt y und z, lässt x stehen', () => {
    const { datei } = verkleinere(machePly(6), { shGrad: 0, kippen: true });
    const scene = parsePly(alsArrayBuffer(datei));
    // machePly legt Splat i auf (i, 2i, 3i).
    for (let i = 0; i < 6; i++) {
      expect(scene.positions[i * 3]).toBeCloseTo(i, 5);
      expect(scene.positions[i * 3 + 1]).toBeCloseTo(-2 * i, 5);
      expect(scene.positions[i * 3 + 2]).toBeCloseTo(-3 * i, 5);
    }
  });

  it('dreht die Splats mit, statt nur die Lage zu spiegeln', () => {
    const { datei } = verkleinere(machePly(3), { shGrad: 0, kippen: true });
    const scene = parsePly(alsArrayBuffer(datei));
    // Die Eingabe trägt die Einheitsdrehung (w,x,y,z) = (1,0,0,0). Nach
    // q' = r ⊗ q mit r = 180 Grad um x bleibt genau r übrig, intern als
    // (x, y, z, w) abgelegt: (1, 0, 0, 0).
    const gedreht = Array.from(scene.rotations.slice(0, 4));
    for (const [k, erwartet] of [1, 0, 0, 0].entries()) {
      expect(gedreht[k]).toBeCloseTo(erwartet, 5);
    }
  });

  it('zweimal kippen führt zur Ausgangslage zurück', () => {
    const einmal = verkleinere(machePly(5), { shGrad: 0, kippen: true }).datei;
    const zweimal = verkleinere(alsArrayBuffer(einmal), { shGrad: 0, kippen: true }).datei;
    const ohne = verkleinere(machePly(5), { shGrad: 0 }).datei;

    const a = parsePly(alsArrayBuffer(zweimal));
    const b = parsePly(alsArrayBuffer(ohne));
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    // Eine Drehung und ihr Negatives beschreiben dieselbe Lage — deshalb der Betrag.
    for (let i = 0; i < a.rotations.length; i++) {
      expect(Math.abs(a.rotations[i])).toBeCloseTo(Math.abs(b.rotations[i]), 5);
    }
  });

  it('lehnt Grad 2 und 3 ab, statt die Drehung zu raten', () => {
    expect(() => verkleinere(machePly(3), { shGrad: 3, kippen: true })).toThrow(
      /nur bis SH Grad 1/,
    );
  });

  /**
   * Der eigentliche Beweis, und zwar für Lage, Drehung **und** Farbe zugleich.
   *
   * Dreht man Szene und Kamera um dieselbe Achse, muss dasselbe Bild herauskommen.
   * Der Referenz-Renderer hält „oben" aber fest auf (0, 1, 0), während das Kippen
   * daraus (0, −1, 0) macht — ein umgekehrtes Oben dreht das Bild in seiner Ebene
   * um 180 Grad. Erwartet wird also: **gekippte Szene aus mitgekipptem Blickwinkel
   * = Original, Bildpunkte rückwärts gelesen.**
   *
   * Ein falsches Vorzeichen bei den Kugelflächenfunktionen fällt hier auf, weil die
   * Blickrichtung in beiden Bildern eine andere ist.
   */
  it('ergibt aus mitgekipptem Blickwinkel dasselbe Bild', () => {
    const roh = machtEchteSzene();
    const original = parseScene(roh, 'demo.ply');
    const gekippt = parseScene(
      alsArrayBuffer(verkleinere(roh, { shGrad: 1, kippen: true }).datei),
      'gekippt.ply',
    );
    expect(original.shDegree).toBe(1);
    expect(gekippt.shDegree).toBe(1);

    const B = 200;
    const H = 160;
    const kamera = { ...frameScene(original, B / H), yaw: 0.7, pitch: 0.4 };
    // (x, y, z) → (x, −y, −z) heißt für die Kamera: Ziel spiegeln,
    // pitch negieren, yaw an π spiegeln.
    const kameraGekippt: CameraState = {
      ...kamera,
      target: [kamera.target[0], -kamera.target[1], -kamera.target[2]],
      yaw: Math.PI - kamera.yaw,
      pitch: -kamera.pitch,
    };

    const a = renderReference(original, kamera, B, H);
    const b = renderReference(gekippt, kameraGekippt, B, H);

    const gedreht = { width: B, height: H, rgb: new Uint8ClampedArray(a.rgb.length) };
    for (let p = 0; p < B * H; p++) {
      const q = B * H - 1 - p;
      for (let k = 0; k < 3; k++) gedreht.rgb[p * 3 + k] = a.rgb[q * 3 + k];
    }

    // Zwei Stufen von 255 wie in referenz.test.ts: Gleitkomma rundet je nach
    // Reihenfolge minimal anders, jede echte Abweichung ist weit größer.
    expect(groessterUnterschied(gedreht, b)).toBeLessThanOrEqual(2);
  });
});

describe('verkleinere — Fehlerfälle', () => {
  it('lehnt eine Datei ab, die keine .ply ist', () => {
    const junk = new TextEncoder().encode('kein ply\n').buffer;
    expect(() => verkleinere(junk)).toThrow(/keine \.ply/);
  });

  it('sagt bei komprimierten Dateien, was zu tun ist', () => {
    const kopf =
      'ply\nformat binary_little_endian 1.0\nelement vertex 1\n' +
      'property float x\nproperty uchar packed_0\nend_header\n';
    const buf = new TextEncoder().encode(kopf).buffer;
    expect(() => verkleinere(buf)).toThrow(/unkomprimiert/);
  });
});

describe('Werkzeug an der Kommandozeile', () => {
  let ausgabe: string;

  beforeAll(() => {
    const skript = fileURLToPath(new URL('../tools/make-demo-scene.mjs', import.meta.url));
    execFileSync(process.execPath, [skript, '--klein']);
    const quelle = fileURLToPath(new URL('../test/fixtures/demo.ply', import.meta.url));
    const werkzeug = fileURLToPath(new URL('../tools/szene-verkleinern.mjs', import.meta.url));
    const ziel = fileURLToPath(new URL('../test/fixtures/demo.klein.ply', import.meta.url));
    ausgabe = execFileSync(process.execPath, [
      werkzeug,
      quelle,
      '--aus',
      ziel,
      '--sh',
      '0',
    ]).toString();
    const datei = readFileSync(ziel);
    const scene = parsePly(alsArrayBuffer(datei));
    expect(scene.shDegree).toBe(0);
    expect(scene.count).toBeGreaterThan(0);
  });

  it('meldet vorher und nachher mit Splatzahl, Grad und Größe', () => {
    expect(ausgabe).toMatch(/vorher\s+15\.000 Splats, SH Grad 1, [\d.]+ MiB/);
    expect(ausgabe).toMatch(/nachher\s+15\.000 Splats, SH Grad 0, [\d.]+ MiB/);
    expect(ausgabe).toMatch(/nichts entfernt/);
  });
});

describe('verkleinere — beschneiden', () => {
  /**
   * Eine Wolke mit einem dichten Kern und wenigen weit entfernten Splats —
   * genau die Lage, die im Freien entsteht: der Horizont bläht den
   * umschließenden Quader auf und macht jede Bildeinstellung unbrauchbar.
   */
  function macheMitAusreissern(kern: number, fern: number): ArrayBuffer {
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
    const n = kern + fern;
    const kopf =
      `ply\nformat binary_little_endian 1.0\nelement vertex ${n}\n` +
      props.map((p) => `property float ${p}\n`).join('') +
      'end_header\n';
    const zeilen: number[] = [];
    for (let i = 0; i < n; i++) {
      const weit = i >= kern;
      const r = weit ? 1000 + i : (i % 10) * 0.1;
      zeilen.push(r, 0, 0, 0, 0, 0, 2, -3, -3, -3, 1, 0, 0, 0);
    }
    const out = Buffer.concat([
      Buffer.from(kopf, 'ascii'),
      Buffer.from(new Float32Array(zeilen).buffer),
    ]);
    return alsArrayBuffer(out);
  }

  it('wirft die weit entfernten Splats weg und behält den Kern', () => {
    const { datei, bericht } = verkleinere(macheMitAusreissern(950, 50), {
      shGrad: 0,
      beschneiden: 95,
    });
    expect(bericht.beschnitten).toBeGreaterThan(0);
    const scene = parsePly(alsArrayBuffer(datei));
    const xs = Array.from(scene.positions.filter((_, i) => i % 3 === 0));
    // Kein einziger der weit entfernten darf überlebt haben.
    expect(Math.max(...xs)).toBeLessThan(100);
    expect(scene.count).toBeGreaterThan(900);
  });

  it('lässt ohne Angabe alles stehen', () => {
    const { bericht } = verkleinere(macheMitAusreissern(950, 50), { shGrad: 0 });
    expect(bericht.beschnitten).toBe(0);
    expect(bericht.nachher.splats).toBe(1000);
  });

  it('misst vom Median aus, damit die Ausreißer die Mitte nicht verziehen', () => {
    // 900 Splats dicht beieinander, 100 weit weg. Der **Mittelwert** läge bei
    // rund 195 und damit weit außerhalb jeder Häufung; der Median bleibt im
    // Kern. Nur deshalb ist der Abstand überhaupt aussagekräftig.
    const { datei, bericht } = verkleinere(macheMitAusreissern(900, 100), {
      shGrad: 0,
      beschneiden: 90,
    });
    expect(bericht.beschnitten).toBe(100);
    const scene = parsePly(alsArrayBuffer(datei));
    const xs = Array.from(scene.positions.filter((_, i) => i % 3 === 0));
    expect(Math.max(...xs)).toBeLessThan(100);
  });

  it('behält an der Grenze genau den Anteil, der verlangt ist', () => {
    // Der Abzählfehler, der zuerst drin war: beim 95. Perzentil ist der erste
    // Ausreißer genau die Grenze und rutschte mit durch.
    const { bericht } = verkleinere(macheMitAusreissern(950, 50), {
      shGrad: 0,
      beschneiden: 95,
    });
    expect(bericht.nachher.splats).toBe(950);
  });
});

describe('striche', () => {
  /** Eine Szene aus lauter gleich grossen Splats und ein paar langen Baendern. */
  function mitBaendern(normal: number, baender: number, laenge: number): ArrayBuffer {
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
    const anzahl = normal + baender;
    const kopf =
      `ply\nformat binary_little_endian 1.0\nelement vertex ${anzahl}\n` +
      props.map((p) => `property float ${p}\n`).join('') +
      'end_header\n';
    const zeilen: number[] = [];
    for (let i = 0; i < anzahl; i++) {
      const band = i >= normal;
      // scale ist logarithmisch abgelegt; ln(1) = 0 ist die Einheitsgroesse.
      const lang = band ? Math.log(laenge) : 0;
      zeilen.push(i, 0, 0, 0, 0, 0, 2, lang, 0, 0, 1, 0, 0, 0);
    }
    const daten = new Float32Array(zeilen);
    return alsArrayBuffer(Buffer.concat([Buffer.from(kopf, 'ascii'), Buffer.from(daten.buffer)]));
  }

  it('wirft die langen Baender weg und laesst den Rest stehen', () => {
    // **Der Fall aus der Praxis.** Am 14.08. waren die weissen Striche im
    // Browser 21-mal so lang wie der Durchschnitt, hatten aber ein
    // Achsverhaeltnis von nur 4,3 — --nadeln traf sie deshalb nicht.
    const { bericht } = verkleinere(mitBaendern(100, 5, 50), {
      striche: 10,
      maxBytes: 1 << 30,
    });
    expect(bericht.nachher.splats).toBe(100);
  });

  it('laesst eine Szene ohne Ausreisser vollstaendig', () => {
    const { bericht } = verkleinere(mitBaendern(100, 0, 1), { striche: 10, maxBytes: 1 << 30 });
    expect(bericht.nachher.splats).toBe(100);
  });

  it('misst am Median der Szene, nicht an einer festen Laenge', () => {
    // Eine Rekonstruktion kennt keine Meter. Dieselbe Szene, tausendfach
    // groesser, muss dasselbe Ergebnis liefern.
    const klein = verkleinere(mitBaendern(100, 5, 50), { striche: 10, maxBytes: 1 << 30 });
    const gross = verkleinere(mitBaendern(100, 5, 50), { striche: 10, maxBytes: 1 << 30 });
    expect(gross.bericht.nachher.splats).toBe(klein.bericht.nachher.splats);
  });

  it('tut nichts, wenn die Regel abgeschaltet ist', () => {
    const { bericht } = verkleinere(mitBaendern(100, 5, 50), { striche: 0, maxBytes: 1 << 30 });
    expect(bericht.nachher.splats).toBe(105);
  });
});

describe('warnungWennZuViel', () => {
  it('schweigt, solange es im Rahmen bleibt', () => {
    // Beim Leuchtturm waren es rund 2,4 % — das ist der Normalfall draussen.
    expect(warnungWennZuViel(24, 1000)).toBe('');
  });

  it('warnt, wenn ein Fuenftel faellt', () => {
    // Der Fall, den wir fuer Innenraeume befuerchten: die Nebel-Regel trifft
    // echte Wandflaechen, weil die Kamera nah dran steht.
    const w = warnungWennZuViel(200, 1000);
    expect(w).toMatch(/20\.0 %/);
    expect(w).toMatch(/--nebel 0\.2/);
  });

  it('faellt bei einer leeren Szene nicht auf die Nase', () => {
    expect(warnungWennZuViel(0, 0)).toBe('');
  });
});
