/**
 * Erzeugt eine Demo-Szene als echte 3DGS-.ply-Datei.
 *
 * Zweck: etwas Erkennbares zum Hinschauen, solange keine echte Aufnahme
 * vorliegt. Die Datei ist formal vollstaendig (Skalierung, Deckkraft,
 * Drehung sind gueltig), damit sie in Plan B unveraendert weiterverwendet
 * werden kann.
 *
 * Aufruf: node tools/make-demo-scene.mjs
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SH_C0 = 0.28209479177387814;
/** Farbe 0…1 in den Rohwert der Datei zurueckrechnen. */
const toFdc = (c) => (c - 0.5) / SH_C0;
/** Deckkraft 0…1 in den Rohwert zurueckrechnen (Umkehrung der Sigmoidfunktion). */
const toRawOpacity = (a) => Math.log(a / (1 - a));
/** Groesse in den Rohwert zurueckrechnen (Umkehrung des Exponenten). */
const toRawScale = (s) => Math.log(s);

const RAW_OPACITY = toRawOpacity(0.9);
const RAW_SCALE = toRawScale(0.012);

const splats = [];

function push(x, y, z, r, g, b) {
  splats.push([
    x, y, z,
    toFdc(r), toFdc(g), toFdc(b),
    RAW_OPACITY,
    RAW_SCALE, RAW_SCALE, RAW_SCALE,
    1, 0, 0, 0,
  ]);
}

/** Leichtes Rauschen, damit die Flaechen nicht wie ein Gitter wirken. */
const jitter = (amount) => (Math.random() - 0.5) * amount;

// Torus in der Mitte, in unserer Akzentfarbe.
//
// Absichtlich ZUERST geschrieben, obwohl er vorne liegt: dadurch ist die
// Datei ein Pruefstein fuer den Tiefentest. Ohne Tiefentest wuerden die
// spaeter gezeichneten Waende ihn uebermalen. Bleibt er sichtbar, arbeitet
// die Tiefe und nicht die Zeichenreihenfolge.
const R = 1.15;
const r = 0.38;
for (let i = 0; i < 55000; i++) {
  const u = Math.random() * Math.PI * 2;
  const v = Math.random() * Math.PI * 2;
  const x = (R + r * Math.cos(v)) * Math.cos(u);
  const z = (R + r * Math.cos(v)) * Math.sin(u);
  const y = r * Math.sin(v);
  // Leichter Farbverlauf ueber den Ring herum, damit Tiefe erkennbar wird.
  const t = 0.5 + 0.5 * Math.cos(v);
  push(x, y, z, 0.95, 0.42 + 0.22 * t, 0.10 + 0.14 * t);
}

// Boden
for (let i = 0; i < 45000; i++) {
  const x = (Math.random() - 0.5) * 6;
  const z = (Math.random() - 0.5) * 6;
  const shade = 0.30 + 0.06 * Math.random();
  push(x, -1.5 + jitter(0.01), z, shade, shade * 0.98, shade * 0.94);
}

// Rueckwand
for (let i = 0; i < 30000; i++) {
  const x = (Math.random() - 0.5) * 6;
  const y = -1.5 + Math.random() * 3;
  const shade = 0.22 + 0.05 * Math.random();
  push(x, y, -3 + jitter(0.01), shade * 0.9, shade * 0.95, shade * 1.15);
}

// Linke Wand
for (let i = 0; i < 30000; i++) {
  const z = (Math.random() - 0.5) * 6;
  const y = -1.5 + Math.random() * 3;
  const shade = 0.18 + 0.05 * Math.random();
  push(-3 + jitter(0.01), y, z, shade * 0.9, shade * 0.95, shade * 1.15);
}

const props = [
  'x', 'y', 'z',
  'f_dc_0', 'f_dc_1', 'f_dc_2',
  'opacity',
  'scale_0', 'scale_1', 'scale_2',
  'rot_0', 'rot_1', 'rot_2', 'rot_3',
];

const header =
  `ply\nformat binary_little_endian 1.0\ncomment SPLAT Demo-Szene, erzeugt von tools/make-demo-scene.mjs\n` +
  `element vertex ${splats.length}\n` +
  props.map((p) => `property float ${p}\n`).join('') +
  `end_header\n`;

const body = new Float32Array(splats.flat());
const target = fileURLToPath(new URL('../public/scene.ply', import.meta.url));
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, Buffer.concat([Buffer.from(header, 'ascii'), Buffer.from(body.buffer)]));

console.log(`public/scene.ply geschrieben: ${splats.length.toLocaleString('de-DE')} Splats`);
