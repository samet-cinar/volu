/**
 * Erzeugt eine Demo-Szene als echte 3DGS-.ply-Datei.
 *
 * Zweck: etwas Erkennbares zum Hinschauen, solange keine echte Aufnahme
 * vorliegt. Die Datei ist formal vollständig (Skalierung, Deckkraft,
 * Drehung sind gültig) und nutzt bewusst **flache, gerichtete** Splats —
 * genau so sieht eine echte Rekonstruktion aus, und nur so lässt sich
 * prüfen, ob die Kovarianz-Projektion im Shader stimmt.
 *
 * Aufruf: node tools/make-demo-scene.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SH_C0 = 0.28209479177387814;
const toFdc = (c) => (c - 0.5) / SH_C0;
const toRawOpacity = (a) => Math.log(a / (1 - a));
const toRawScale = (s) => Math.log(s);

/**
 * Mit `--klein` entsteht eine winzige Szene unter `test/fixtures/` statt der
 * vollen unter `public/`. Der Vergleichstest der beiden Formate braucht das.
 */
const klein = process.argv.includes('--klein');
const anteil = klein ? 0.002 : 1;
const zielOrdner = klein ? '../test/fixtures/' : '../public/';
const anzahl = (n) => Math.max(4, Math.round(n * anteil));

/** Die Splats in menschenlesbarer Form. Die Umrechnung passiert erst beim Schreiben. */
const splats = [];

/**
 * @param p  Position [x, y, z]
 * @param c  Farbe [r, g, b] in 0…1
 * @param s  Ausdehnung je Achse in Welteinheiten (vor der Drehung)
 * @param q  Drehung als (w, x, y, z)
 * @param a  Deckkraft 0…1
 */
function push(p, c, s, q = [1, 0, 0, 0], a = 0.92) {
  splats.push({ p, c, s, q, a });
}

const jitter = (amount) => (Math.random() - 0.5) * amount;

// ---- Torus in der Mitte, in der Marken-Akzentfarbe -------------------------
//
// Absichtlich ZUERST geschrieben, obwohl er vorne liegt: dadurch ist die Datei
// ein Prüfstein für die Sortierung. Ohne sie würden die später geschriebenen
// Wände ihn übermalen.
const R = 1.15;
const r = 0.4;
for (let i = 0; i < anzahl(90000); i++) {
  const u = Math.random() * Math.PI * 2;
  const v = Math.random() * Math.PI * 2;
  const cv = Math.cos(v);
  const x = (R + r * cv) * Math.cos(u);
  const z = (R + r * cv) * Math.sin(u);
  const y = r * Math.sin(v);

  // Ein flacher Splat, der in der Oberfläche liegt: klein entlang der
  // Normalen, breiter in der Fläche. Die Drehung um die Hochachse folgt
  // dem Ring, das genügt für den Eindruck.
  const half = u / 2;
  const q = [Math.cos(half), 0, Math.sin(half), 0];
  const shade = 0.55 + 0.45 * cv;
  push([x, y, z], [0.96, 0.4 + 0.26 * shade, 0.08 + 0.18 * shade], [0.055, 0.02, 0.055], q);
}

// ---- Boden ----------------------------------------------------------------
for (let i = 0; i < anzahl(70000); i++) {
  const x = (Math.random() - 0.5) * 6.4;
  const z = (Math.random() - 0.5) * 6.4;
  // Sanfte Aufhellung zur Mitte hin, damit die Fläche nicht tot wirkt.
  const glow = Math.max(0, 1 - Math.hypot(x, z) / 4);
  const shade = 0.26 + 0.12 * glow + Math.random() * 0.03;
  push([x, -1.5 + jitter(0.006), z], [shade, shade * 0.98, shade * 0.93], [0.06, 0.004, 0.06]);
}

// ---- Rückwand -------------------------------------------------------------
for (let i = 0; i < anzahl(45000); i++) {
  const x = (Math.random() - 0.5) * 6.4;
  const y = -1.5 + Math.random() * 3;
  const shade = 0.2 + 0.04 * Math.random();
  push(
    [x, y, -3.2 + jitter(0.006)],
    [shade * 0.92, shade * 0.96, shade * 1.18],
    [0.06, 0.06, 0.004],
  );
}

// ---- Linke Wand -----------------------------------------------------------
for (let i = 0; i < anzahl(45000); i++) {
  const z = (Math.random() - 0.5) * 6.4;
  const y = -1.5 + Math.random() * 3;
  const shade = 0.16 + 0.04 * Math.random();
  push(
    [-3.2 + jitter(0.006), y, z],
    [shade * 0.92, shade * 0.96, shade * 1.18],
    [0.004, 0.06, 0.06],
  );
}

// ---------------------------------------------------------------------------
// Schreiben — beide Formate aus **derselben** Quelle. Nur so ist der
// Vergleichstest aussagekräftig: weicht das Ergebnis ab, liegt es an einem
// der beiden Parser und nicht an unterschiedlichen Ausgangsdaten.
// ---------------------------------------------------------------------------

const PROPS = [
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

function schreibePly() {
  const header =
    'ply\nformat binary_little_endian 1.0\n' +
    'comment VOLU Demo-Szene, erzeugt von tools/make-demo-scene.mjs\n' +
    `element vertex ${splats.length}\n` +
    PROPS.map((p) => `property float ${p}\n`).join('') +
    'end_header\n';

  const body = new Float32Array(splats.length * PROPS.length);
  splats.forEach(({ p, c, s, q, a }, i) => {
    body.set(
      [
        p[0],
        p[1],
        p[2],
        toFdc(c[0]),
        toFdc(c[1]),
        toFdc(c[2]),
        toRawOpacity(a),
        toRawScale(s[0]),
        toRawScale(s[1]),
        toRawScale(s[2]),
        q[0],
        q[1],
        q[2],
        q[3],
      ],
      i * PROPS.length,
    );
  });

  return Buffer.concat([Buffer.from(header, 'ascii'), Buffer.from(body.buffer)]);
}

const STRIDE = 32;
const zuByte = (v) => Math.min(255, Math.max(0, Math.round(v)));

function schreibeSplat() {
  const buffer = Buffer.alloc(splats.length * STRIDE);

  splats.forEach(({ p, c, s, q, a }, i) => {
    const at = i * STRIDE;
    for (let k = 0; k < 3; k++) {
      buffer.writeFloatLE(p[k], at + k * 4);
      // Hier steht die Ausdehnung linear — anders als in .ply.
      buffer.writeFloatLE(s[k], at + 12 + k * 4);
      buffer[at + 24 + k] = zuByte(c[k] * 255);
    }
    buffer[at + 27] = zuByte(a * 255);
    for (let k = 0; k < 4; k++) buffer[at + 28 + k] = zuByte(q[k] * 128 + 128);
  });

  return buffer;
}

function schreibe(name, inhalt) {
  const ziel = fileURLToPath(new URL(zielOrdner + name, import.meta.url));
  mkdirSync(dirname(ziel), { recursive: true });
  writeFileSync(ziel, inhalt);
  return ziel;
}

const basis = klein ? 'demo' : 'scene';
schreibe(`${basis}.ply`, schreibePly());
schreibe(`${basis}.splat`, schreibeSplat());

console.log(
  `${zielOrdner.replace('../', '')}${basis}.{ply,splat} geschrieben: ` +
    `${splats.length.toLocaleString('de-DE')} Splats`,
);
