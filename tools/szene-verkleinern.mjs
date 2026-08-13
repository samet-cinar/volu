/**
 * Verkleinert eine echte 3DGS-`.ply` so weit, dass sie veröffentlicht werden kann.
 *
 * **Warum es das braucht:** eine echte Aufnahme hat Kugelflächenfunktionen bis Grad 3
 * (45 Koeffizienten je Splat) und schnell eine Million Splats — 100 MB und mehr.
 * Cloudflare Pages nimmt keine Datei über 25 MiB an. Ein Werkzeug, das blind Splats
 * wegwirft, ruiniert dabei das Bild; dieses hier zieht zwei Hebel in der Reihenfolge,
 * die am wenigsten kostet:
 *
 * 1. **Grad der Kugelflächenfunktionen senken.** Der größte Hebel und der billigste:
 *    von Grad 3 auf Grad 1 fallen 36 der 45 Koeffizienten weg — gut zwei Drittel der
 *    Datei. Verloren geht nur, wie stark sich die Farbe mit dem Blickwinkel ändert.
 *    Form, Lage und Grundfarbe bleiben Bit für Bit gleich.
 * 2. **Splats ausdünnen.** Erst wenn das nicht reicht. Es fallen die Splats mit der
 *    geringsten sichtbaren Wirkung weg — Deckkraft mal Ausdehnung. Das ist eine
 *    Faustregel, keine Wahrheit: ein durchsichtiger großer Splat kann wichtiger sein
 *    als ein kleiner dichter. Sie ist aber deutlich besser als Zufall, und das
 *    Ergebnis lässt sich ansehen.
 *
 * **Die Falle, die hier lauert:** `f_rest_0 … f_rest_44` sind **kanalweise** geordnet —
 * erst alle 15 Koeffizienten für Rot, dann Grün, dann Blau. Wer beim Senken auf Grad 1
 * einfach `f_rest_0 … f_rest_8` behält, nimmt neun Rot-Koeffizienten und keinen für
 * Grün und Blau. Das Bild bekommt dann einen Farbstich, der aussieht wie ein
 * Beleuchtungsfehler. Richtig ist: je Kanal die ersten drei.
 *
 * Aufruf:
 *   node tools/szene-verkleinern.mjs <eingabe.ply> [--aus <ziel.ply>] [--sh 1] [--mib 24]
 */
import { readFileSync, writeFileSync } from 'node:fs';

const HEADER_END = 'end_header\n';

/** Koeffizienten je Kanal für einen Grad: 0 → 0, 1 → 3, 2 → 8, 3 → 15. */
export const koeffizienten = (grad) => (grad + 1) * (grad + 1) - 1;

/** Aus der Anzahl f_rest-Eigenschaften den Grad ableiten. */
export function gradAusAnzahl(anzahl) {
  for (let grad = 3; grad >= 1; grad--) if (koeffizienten(grad) * 3 === anzahl) return grad;
  return 0;
}

export class PlyFehler extends Error {
  constructor(message) {
    super(message);
    this.name = 'PlyFehler';
  }
}

/** Liest den Kopf und gibt Eigenschaftsnamen, Anzahl und Datenbeginn zurück. */
export function liesKopf(buffer) {
  const sicht = new Uint8Array(buffer);
  const probe = new TextDecoder('ascii').decode(sicht.subarray(0, Math.min(sicht.length, 65536)));
  if (!probe.startsWith('ply')) throw new PlyFehler('Das ist keine .ply-Datei.');
  const ende = probe.indexOf(HEADER_END);
  if (ende < 0) throw new PlyFehler('Der Dateikopf ist unvollständig (kein end_header).');
  const text = probe.slice(0, ende);
  if (!text.includes('binary_little_endian')) {
    throw new PlyFehler('Nur binary_little_endian wird unterstützt.');
  }
  const anzahl = /element vertex (\d+)/.exec(text);
  if (!anzahl) throw new PlyFehler('Im Kopf steht keine Splat-Anzahl (element vertex).');

  const props = [];
  for (const zeile of text.split('\n')) {
    const m = /^property\s+(\S+)\s+(\S+)$/.exec(zeile.trim());
    if (!m) continue;
    if (m[1] !== 'float' && m[1] !== 'float32') {
      throw new PlyFehler(
        `Eigenschaft "${m[2]}" ist vom Typ ${m[1]}; dieses Werkzeug kann nur float. ` +
          `Komprimierte .ply-Fassungen (etwa aus SuperSplat) zuerst unkomprimiert ausgeben.`,
      );
    }
    props.push(m[2]);
  }
  return { anzahl: Number(anzahl[1]), props, datenAb: ende + HEADER_END.length };
}

const sigmoid = (x) => 1 / (1 + Math.exp(-x));

/**
 * Wie sichtbar ist dieser Splat? Deckkraft mal mittlere Ausdehnung.
 * Bewusst grob — siehe Kopfkommentar.
 */
function wirkung(lies, io, is) {
  const deckkraft = sigmoid(lies(io));
  const ausdehnung = (Math.exp(lies(is[0])) + Math.exp(lies(is[1])) + Math.exp(lies(is[2]))) / 3;
  return deckkraft * ausdehnung;
}

/**
 * Welche Spalten der Eingabe wandern in welcher Reihenfolge in die Ausgabe?
 *
 * Erst alles außer `f_rest`, dann je Kanal die ersten Koeffizienten — und wieder
 * kanalweise geordnet, damit jeder Leser die Datei erwartungsgemäß versteht.
 */
function waehleEigenschaften(props, gradZiel) {
  const restIndizes = [];
  for (let i = 0; ; i++) {
    const at = props.indexOf(`f_rest_${i}`);
    if (at < 0) break;
    restIndizes.push(at);
  }
  const behalten = [];
  const namenNeu = [];
  for (const [i, name] of props.entries()) {
    if (name.startsWith('f_rest_')) continue;
    behalten.push(i);
    namenNeu.push(name);
  }
  const jeKanalDatei = restIndizes.length / 3;
  const jeKanalZiel = koeffizienten(gradZiel);
  let lfd = 0;
  for (let kanal = 0; kanal < 3; kanal++) {
    for (let k = 0; k < jeKanalZiel; k++) {
      behalten.push(restIndizes[kanal * jeKanalDatei + k]);
      namenNeu.push(`f_rest_${lfd++}`);
    }
  }
  return { behalten, namenNeu, gradDatei: gradAusAnzahl(restIndizes.length) };
}

/** Die `zielAnzahl` wirkungsvollsten Splats, wieder in Dateireihenfolge. */
function waehleSplats(roh, { anzahl, props, datenAb }, zielAnzahl) {
  const io = props.indexOf('opacity');
  const is = ['scale_0', 'scale_1', 'scale_2'].map((n) => props.indexOf(n));
  if (io < 0 || is.some((i) => i < 0)) {
    throw new PlyFehler('Zum Ausdünnen braucht es opacity und scale_0..2 in der Datei.');
  }
  const stride = props.length;
  const bewertet = new Float64Array(anzahl);
  for (let i = 0; i < anzahl; i++) {
    const basis = datenAb + i * stride * 4;
    bewertet[i] = wirkung((slot) => roh.getFloat32(basis + slot * 4, true), io, is);
  }
  return Array.from({ length: anzahl }, (_, i) => i)
    .sort((a, b) => bewertet[b] - bewertet[a])
    .slice(0, zielAnzahl)
    .sort((a, b) => a - b);
}

/**
 * @param buffer   Inhalt der Eingabedatei
 * @param optionen { shGrad?: number, maxBytes?: number, kommentare?: string[] }
 * @returns        { datei: Buffer, bericht: {...} }
 */
export function verkleinere(buffer, optionen = {}) {
  const kopfDaten = liesKopf(buffer);
  const { anzahl, props, datenAb } = kopfDaten;
  const stride = props.length;
  const roh = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer, 0);
  const vorher = { bytes: datenAb + anzahl * stride * 4, splats: anzahl };

  const gradDatei = waehleEigenschaften(props, 0).gradDatei;
  const gradNachher = Math.min(optionen.shGrad ?? gradDatei, gradDatei);
  const { behalten, namenNeu } = waehleEigenschaften(props, gradNachher);

  // ---- Wie viele Splats passen noch? ---------------------------------------
  const strideNeu = behalten.length;
  const kopf = (n, kommentare) =>
    `ply\nformat binary_little_endian 1.0\n` +
    kommentare.map((z) => `comment ${z}\n`).join('') +
    `element vertex ${n}\n` +
    namenNeu.map((p) => `property float ${p}\n`).join('') +
    HEADER_END;

  const kommentare = optionen.kommentare ?? [];
  const kopfBytes = Buffer.byteLength(kopf(anzahl, [...kommentare, 'x'.repeat(60)]), 'ascii');
  const maxBytes = optionen.maxBytes ?? Infinity;
  const passt = Math.floor((maxBytes - kopfBytes) / (strideNeu * 4));
  const zielAnzahl = Math.max(1, Math.min(anzahl, passt));

  // `null` heißt: alle behalten, ohne Umweg über eine Indexliste.
  const indizes = zielAnzahl >= anzahl ? null : waehleSplats(roh, kopfDaten, zielAnzahl);
  const gradVorher = gradDatei;

  // ---- Schreiben -----------------------------------------------------------
  const anzahlNeu = indizes ? indizes.length : anzahl;
  const alleKommentare = [
    ...kommentare,
    `verkleinert mit tools/szene-verkleinern.mjs: ` +
      `${anzahl} -> ${anzahlNeu} Splats, SH Grad ${gradVorher} -> ${gradNachher}`,
  ];
  const kopfText = kopf(anzahlNeu, alleKommentare);
  const daten = Buffer.alloc(anzahlNeu * strideNeu * 4);
  const ziel = new DataView(daten.buffer, daten.byteOffset, daten.byteLength);

  for (let n = 0; n < anzahlNeu; n++) {
    const i = indizes ? indizes[n] : n;
    const basis = datenAb + i * stride * 4;
    for (let s = 0; s < strideNeu; s++) {
      ziel.setFloat32(
        n * strideNeu * 4 + s * 4,
        roh.getFloat32(basis + behalten[s] * 4, true),
        true,
      );
    }
  }

  const datei = Buffer.concat([Buffer.from(kopfText, 'ascii'), daten]);
  return {
    datei,
    bericht: {
      vorher,
      nachher: { bytes: datei.length, splats: anzahlNeu },
      gradVorher,
      gradNachher,
      ausgeduennt: anzahl - anzahlNeu,
    },
  };
}

// ---- Aufruf von der Kommandozeile ------------------------------------------
const direktAufgerufen = process.argv[1]?.endsWith('szene-verkleinern.mjs');
if (direktAufgerufen) {
  const args = process.argv.slice(2);
  const eingabe = args.find((a) => !a.startsWith('--'));
  const wert = (name, standard) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : standard;
  };
  if (!eingabe) {
    console.error(
      'Aufruf: node tools/szene-verkleinern.mjs <eingabe.ply> [--aus ziel.ply] [--sh 1] [--mib 24]',
    );
    process.exit(1);
  }
  const aus = wert('aus', eingabe.replace(/\.ply$/i, '') + '.klein.ply');
  const mib = Number(wert('mib', 24));
  const sh = wert('sh', undefined);

  const roh = readFileSync(eingabe);
  const { datei, bericht } = verkleinere(
    roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength),
    {
      shGrad: sh === undefined ? undefined : Number(sh),
      maxBytes: mib * 1024 * 1024,
      kommentare: (wert('quelle', '') || '').split('|').filter(Boolean),
    },
  );
  writeFileSync(aus, datei);

  const mibVon = (b) => `${(b / 1024 / 1024).toFixed(1)} MiB`;
  const zahl = (n) => n.toLocaleString('de-DE');
  console.log(`${eingabe}
  vorher   ${zahl(bericht.vorher.splats)} Splats, SH Grad ${bericht.gradVorher}, ${mibVon(bericht.vorher.bytes)}
  nachher  ${zahl(bericht.nachher.splats)} Splats, SH Grad ${bericht.gradNachher}, ${mibVon(bericht.nachher.bytes)}
  ${bericht.ausgeduennt > 0 ? `ausgedünnt: ${zahl(bericht.ausgeduennt)} Splats mit der geringsten Wirkung` : 'nichts ausgedünnt — der gesenkte Grad hat gereicht'}
  geschrieben: ${aus}`);
}
