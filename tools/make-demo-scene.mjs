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
/**
 * `--gross` erzeugt eine Szene in der Größenordnung, die das Abbruchkriterium nennt.
 *
 * Sie landet bewusst **nicht** unter `public/`: Cloudflare Pages nimmt keine Datei
 * über 25 MiB an, und `public/` wird beim Bau unverändert nach `dist/` kopiert. Eine
 * 184-MB-Datei dort lässt die Veröffentlichung scheitern. Unter `pruefung/` liegt sie
 * im Entwicklungsserver trotzdem erreichbar — und ist im Auslieferungsstand nie dabei.
 */
const gross = process.argv.includes('--gross');

/**
 * Fester Zufallskeim statt `Math.random()`.
 *
 * Ohne ihn entstünde bei jedem Lauf eine andere Szene — und ein
 * Vergleichsbild gegen eine zufällige Szene wäre wertlos. Mulberry32 ist
 * winzig, schnell und liefert auf jedem Rechner dieselbe Folge.
 */
function zufallsfolge(keim) {
  let a = keim >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const zufall = zufallsfolge(20260813);
const anteil = klein ? 0.06 : gross ? 8 : 1;
/**
 * Alle erzeugten Szenen liegen außerhalb von `public/`.
 *
 * Dort liegt seit 13.08. die echte Aufnahme. Ein `npm run scene:demo` hätte sie
 * wortlos überschrieben — und sie ist nicht wiederherstellbar, sie kam aus einer
 * 1,4-GB-Sammlung. Erzeugtes und Echtes teilen sich keinen Ordner mehr.
 */
const zielOrdner = klein ? '../test/fixtures/' : '../pruefung/szenen/';
const anzahl = (n) => Math.max(4, Math.round(n * anteil));

/** Die Splats in menschenlesbarer Form. Die Umrechnung passiert erst beim Schreiben. */
const splats = [];

/**
 * @param p  Position [x, y, z]
 * @param c  Farbe [r, g, b] in 0…1
 * @param s  Ausdehnung je Achse in Welteinheiten (vor der Drehung)
 * @param q  Drehung als (w, x, y, z)
 * @param a  Deckkraft 0…1
 * @param n  Flächennormale — daraus entsteht das wandernde Glanzlicht
 */
function push(p, c, s, q = [1, 0, 0, 0], a = 0.92, n = null) {
  splats.push({ p, c, s, q, a, n });
}

/**
 * Koeffizienten für Grad 1, so gewählt, dass der Zuschlag ungefähr
 * `glanz · (Blickrichtung · −Normale)` ergibt: die Fläche leuchtet auf, wenn
 * sie der Kamera zugewandt ist. Das ist die einfachste ehrliche Näherung
 * eines Glanzlichts und genügt, um zu sehen, ob die Auswertung stimmt.
 */
const C1 = 0.4886025119029199;
function glanzKoeffizienten(n, glanz) {
  if (!n) return [0, 0, 0];
  return [(glanz * n[1]) / C1, (-glanz * n[2]) / C1, (glanz * n[0]) / C1];
}

const jitter = (amount) => (zufall() - 0.5) * amount;

// ---- Torus in der Mitte, in der Marken-Akzentfarbe -------------------------
//
// Absichtlich ZUERST geschrieben, obwohl er vorne liegt: dadurch ist die Datei
// ein Prüfstein für die Sortierung. Ohne sie würden die später geschriebenen
// Wände ihn übermalen.
const R = 1.15;
const r = 0.4;
for (let i = 0; i < anzahl(90000); i++) {
  const u = zufall() * Math.PI * 2;
  const v = zufall() * Math.PI * 2;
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
  const normale = [cv * Math.cos(u), Math.sin(v), cv * Math.sin(u)];
  push(
    [x, y, z],
    [0.96, 0.4 + 0.26 * shade, 0.08 + 0.18 * shade],
    [0.055, 0.02, 0.055],
    q,
    0.92,
    normale,
  );
}

// ---- Boden ----------------------------------------------------------------
for (let i = 0; i < anzahl(70000); i++) {
  const x = (zufall() - 0.5) * 6.4;
  const z = (zufall() - 0.5) * 6.4;
  // Sanfte Aufhellung zur Mitte hin, damit die Fläche nicht tot wirkt.
  const glow = Math.max(0, 1 - Math.hypot(x, z) / 4);
  const shade = 0.26 + 0.12 * glow + zufall() * 0.03;
  push([x, -1.5 + jitter(0.006), z], [shade, shade * 0.98, shade * 0.93], [0.06, 0.004, 0.06]);
}

// ---- Rückwand -------------------------------------------------------------
for (let i = 0; i < anzahl(45000); i++) {
  const x = (zufall() - 0.5) * 6.4;
  const y = -1.5 + zufall() * 3;
  const shade = 0.2 + 0.04 * zufall();
  push(
    [x, y, -3.2 + jitter(0.006)],
    [shade * 0.92, shade * 0.96, shade * 1.18],
    [0.06, 0.06, 0.004],
  );
}

// ---- Linke Wand -----------------------------------------------------------
for (let i = 0; i < anzahl(45000); i++) {
  const z = (zufall() - 0.5) * 6.4;
  const y = -1.5 + zufall() * 3;
  const shade = 0.16 + 0.04 * zufall();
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

/** Grad 1: drei Koeffizienten je Kanal, in der Datei nach Kanal geordnet. */
const SH_PRO_KANAL = 3;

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
  ...Array.from({ length: SH_PRO_KANAL * 3 }, (_, i) => `f_rest_${i}`),
];

function schreibePly() {
  const header =
    'ply\nformat binary_little_endian 1.0\n' +
    'comment VOLU Demo-Szene, erzeugt von tools/make-demo-scene.mjs\n' +
    `element vertex ${splats.length}\n` +
    PROPS.map((p) => `property float ${p}\n`).join('') +
    'end_header\n';

  const body = new Float32Array(splats.length * PROPS.length);
  splats.forEach(({ p, c, s, q, a, n }, i) => {
    const k = glanzKoeffizienten(n, 0.28);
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
        // Nach Kanal geordnet, wie es das Format verlangt: erst Rot, dann
        // Grün, dann Blau. Hier für alle drei gleich — ein weißes Glanzlicht.
        ...k,
        ...k,
        ...k,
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

const basis = gross ? 'gross' : 'demo';
schreibe(`${basis}.ply`, schreibePly());
schreibe(`${basis}.splat`, schreibeSplat());

console.log(
  `${zielOrdner.replace('../', '')}${basis}.{ply,splat} geschrieben: ` +
    `${splats.length.toLocaleString('de-DE')} Splats`,
);
