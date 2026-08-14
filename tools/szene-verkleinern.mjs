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
import { findeHimmelSplats } from './himmel-splats.mjs';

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
 * Kippt die Szene um 180 Grad um die x-Achse: `(x, y, z) → (x, −y, −z)`.
 *
 * **Wozu:** eine Rekonstruktion aus Postshot, COLMAP oder einem Handy steht selten
 * so herum, wie ein Mensch sie aufstellen würde. Diese Aufnahme kam auf dem Kopf —
 * Topf oben, Pflanze unten. Ohne Kippen hilft kein Blickwinkel.
 *
 * **Was mitgedreht werden muss:** die Lage **und** die Drehung jedes Splats. Ein
 * Splat ist ein gerichtetes Ellipsoid; kippt man nur die Lage, steht die Szene
 * richtig herum, aber jede einzelne Fläche zeigt in die falsche Richtung. Die
 * Drehung der Welt `r` kommt dabei **vor** die des Splats: `q' = r ⊗ q`. Für
 * 180 Grad um x ist `r = (w 0, x 1, y 0, z 0)`, und mit der Dateireihenfolge
 * `(w, x, y, z)` bleibt davon `(w, x, y, z) → (−x, w, −z, y)`.
 *
 * **Die Kugelflächenfunktionen kippen mit.** Sie beschreiben Farbe als Funktion der
 * Blickrichtung, und die Blickrichtung kippt ebenfalls. Für Grad 1 wertet 3DGS aus
 * als `−y·c₀ + z·c₁ − x·c₂`. Setzt man die gekippte Richtung `(x, −y, −z)` ein und
 * verlangt für **jede** Richtung dasselbe Ergebnis, folgt zwingend `c₀' = −c₀`,
 * `c₁' = −c₁`, `c₂' = c₂`. Ein Vorzeichen an dieser Stelle sieht auf einem Standbild
 * aus wie eine Lichtstimmung und nicht wie ein Fehler — deshalb steht in
 * `test/verkleinern.test.ts` ein Bildvergleich dagegen: die gekippte Szene aus dem
 * mitgekippten Blickwinkel muss dasselbe Bild ergeben wie das Original, um 180 Grad
 * gedreht. Das prüft Lage, Drehung und Farbe in einem.
 *
 * Grad 2 und 3 sind **nicht** hergeleitet und werden abgelehnt statt geraten.
 */
function kippe(werte, spalten) {
  const { iy, iz, ir, shPaare } = spalten;
  werte[iy] = -werte[iy];
  werte[iz] = -werte[iz];
  const [w, x, y, z] = ir.map((i) => werte[i]);
  werte[ir[0]] = -x;
  werte[ir[1]] = w;
  werte[ir[2]] = -z;
  werte[ir[3]] = y;
  for (const i of shPaare) werte[i] = -werte[i];
}

/**
 * Spaltennummern, die zum Kippen gebraucht werden — bezogen auf die **Ausgabe**.
 *
 * `shPaare` sind die Koeffizienten, deren Vorzeichen wechselt: je Kanal die zur
 * y- und zur z-Basis, also die ersten beiden des Dreierblocks.
 */
function kippSpalten(props, gradZiel) {
  const noetig = (name) => {
    const i = props.indexOf(name);
    if (i < 0) throw new PlyFehler(`Zum Kippen fehlt die Eigenschaft "${name}".`);
    return i;
  };
  if (gradZiel > 1) {
    throw new PlyFehler(
      `Kippen ist nur bis SH Grad 1 hergeleitet, die Datei hätte Grad ${gradZiel}. ` +
        'Mit --sh 1 oder --sh 0 erneut aufrufen.',
    );
  }
  const shPaare = [];
  for (let kanal = 0; kanal < 3; kanal++) {
    if (gradZiel < 1) break;
    const erste = kanal * 3;
    shPaare.push(noetig(`f_rest_${erste}`), noetig(`f_rest_${erste + 1}`));
  }
  return {
    iy: noetig('y'),
    iz: noetig('z'),
    ir: ['rot_0', 'rot_1', 'rot_2', 'rot_3'].map(noetig),
    shPaare,
  };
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

/**
 * Wirft weg, was weiter als das `perzentil` vom Mittelpunkt entfernt liegt.
 *
 * **Wozu:** eine Rekonstruktion im Freien erzeugt am Horizont und im Himmel
 * Splats, die nichts zeigen, aber alles verderben — sie blähen den
 * umschließenden Quader auf, und der Blickausschnitt richtet sich danach. Beim
 * Leuchtturm lag der halbe Abstand bei 6,7 Einheiten und der größte bei 182:
 * ein Prozent der Splats hat das Bild unbrauchbar gemacht.
 *
 * Der Mittelpunkt ist der **Median**, nicht der Mittelwert — sonst zögen die
 * Ausreißer genau die Mitte weg, gegen die man sie messen will.
 */
function innerhalb(roh, { anzahl, props, datenAb }, perzentil) {
  const stride = props.length;
  const [ix, iy, iz] = ['x', 'y', 'z'].map((n) => props.indexOf(n));
  const lies = (i, slot) => roh.getFloat32(datenAb + (i * stride + slot) * 4, true);

  const median = (werte) => {
    const s = Float64Array.from(werte).sort();
    return s[Math.floor(s.length / 2)];
  };
  const mitte = [ix, iy, iz].map((slot) =>
    median(Array.from({ length: anzahl }, (_, i) => lies(i, slot))),
  );

  const abstand = new Float64Array(anzahl);
  for (let i = 0; i < anzahl; i++) {
    abstand[i] = Math.hypot(lies(i, ix) - mitte[0], lies(i, iy) - mitte[1], lies(i, iz) - mitte[2]);
  }
  // Der Index muss den **letzten** Splat treffen, der noch drinbleibt. Nimmt
  // man `floor(anzahl * perzentil / 100)`, ist das bereits der erste Ausreißer,
  // und der rutscht dann mit durch.
  const sortiert = Float64Array.from(abstand).sort();
  const index = Math.max(0, Math.ceil((anzahl * perzentil) / 100) - 1);
  const grenze = sortiert[Math.min(anzahl - 1, index)];

  const behalten = [];
  for (let i = 0; i < anzahl; i++) if (abstand[i] <= grenze) behalten.push(i);
  return { behalten, grenze, mitte };
}

/**
 * Findet die **Nadeln**: Splats, deren längster Halbmesser den mittleren um mehr
 * als `verhaeltnis` übertrifft.
 *
 * Zu unterscheiden von einer **Scheibe** — die ist flach (ein Halbmesser winzig,
 * die anderen beiden ähnlich) und genau richtig für eine Oberfläche. Eine Nadel
 * hat dagegen **einen** langen und zwei kurze Halbmesser und zeigt nichts an;
 * sie entsteht dort, wo die Tiefe schlecht bestimmt ist, und schießt als heller
 * Strich quer durchs Bild. Beim Leuchtturm waren es die weißen Striche über dem
 * Dschungel.
 *
 * Gemessen wird also `groesster / mittlerer` — nicht `groesster / kleinster`,
 * denn das trifft die Scheiben mit.
 */
function nadeln(roh, { anzahl, props, datenAb }, verhaeltnis) {
  const stride = props.length;
  const is = ['scale_0', 'scale_1', 'scale_2'].map((n) => props.indexOf(n));
  if (is.some((i) => i < 0)) return new Set();

  const raus = new Set();
  for (let i = 0; i < anzahl; i++) {
    const basis = datenAb + i * stride * 4;
    const s = is
      .map((slot) => Math.exp(roh.getFloat32(basis + slot * 4, true)))
      .sort((a, b) => a - b);
    if (s[2] > s[1] * verhaeltnis) raus.add(i);
  }
  return raus;
}

/** Die `zielAnzahl` wirkungsvollsten Splats, wieder in Dateireihenfolge. */
function waehleSplats(roh, { anzahl, props, datenAb }, zielAnzahl, beschnitten = null) {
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
  const kandidaten = beschnitten
    ? beschnitten.behalten
    : Array.from({ length: anzahl }, (_, i) => i);
  return kandidaten
    .slice()
    .sort((a, b) => bewertet[b] - bewertet[a])
    .slice(0, zielAnzahl)
    .sort((a, b) => a - b);
}

/**
 * @param buffer   Inhalt der Eingabedatei
 * @param optionen { shGrad?, maxBytes?, kommentare?, kippen? }
 * @returns        { datei: Buffer, bericht: {...} }
 */
/**
 * Der Startblick als Kommentarzeile — oder gar nichts.
 *
 * Sechs endliche Zahlen oder nichts: eine Datei soll lieber schweigen als
 * etwas Unwahres über sich behaupten.
 */
export function blickKommentar(roh) {
  if (typeof roh !== 'string') return [];
  const zahlen = roh.trim().split(/\s+/).map(Number);
  if (zahlen.length !== 6 || !zahlen.every((z) => Number.isFinite(z))) return [];
  return [`volu_blick ${zahlen.join(' ')}`];
}

export function verkleinere(buffer, optionen = {}) {
  const kopfDaten = liesKopf(buffer);
  const { anzahl, props, datenAb } = kopfDaten;
  const stride = props.length;
  const roh = new DataView(buffer instanceof ArrayBuffer ? buffer : buffer.buffer, 0);
  const vorher = { bytes: datenAb + anzahl * stride * 4, splats: anzahl };

  const gradDatei = waehleEigenschaften(props, 0).gradDatei;
  const gradNachher = Math.min(optionen.shGrad ?? gradDatei, gradDatei);
  const { behalten, namenNeu } = waehleEigenschaften(props, gradNachher);
  const spalten = optionen.kippen ? kippSpalten(namenNeu, gradNachher) : null;

  // Erst beschneiden, dann ausdünnen: was ohnehin wegfällt, soll den Platz
  // nicht mitbestimmen.
  const beschnitten =
    optionen.beschneiden && optionen.beschneiden < 100
      ? innerhalb(roh, kopfDaten, optionen.beschneiden)
      : null;

  // Nadeln fliegen zusätzlich raus, unabhängig davon, wo sie liegen — und was
  // der Aufrufer sonst noch als überflüssig erkannt hat (siehe `entferne`).
  const spitzen = new Set(optionen.nadeln ? nadeln(roh, kopfDaten, optionen.nadeln) : []);
  for (const i of optionen.entferne ?? []) spitzen.add(i);
  const uebrig =
    (beschnitten ? beschnitten.behalten : null)?.filter((i) => !spitzen.has(i)) ??
    (spitzen.size > 0
      ? Array.from({ length: anzahl }, (_, i) => i).filter((i) => !spitzen.has(i))
      : null);
  const gefiltert = uebrig ? { behalten: uebrig } : null;
  const nachSchnitt = gefiltert ? gefiltert.behalten.length : anzahl;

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
  const zielAnzahl = Math.max(1, Math.min(nachSchnitt, passt));

  // `null` heißt: alle behalten, ohne Umweg über eine Indexliste.
  let indizes = zielAnzahl >= anzahl ? null : waehleSplats(roh, kopfDaten, zielAnzahl, gefiltert);
  if (!indizes && gefiltert) indizes = gefiltert.behalten;
  const gradVorher = gradDatei;

  // ---- Schreiben -----------------------------------------------------------
  const anzahlNeu = indizes ? indizes.length : anzahl;
  const alleKommentare = [
    ...kommentare,
    `verkleinert mit tools/szene-verkleinern.mjs: ` +
      `${anzahl} -> ${anzahlNeu} Splats, SH Grad ${gradVorher} -> ${gradNachher}` +
      (beschnitten ? `, beschnitten beim ${optionen.beschneiden}. Perzentil` : '') +
      (spitzen.size > 0 ? `, ${spitzen.size} Nadeln entfernt` : ''),
  ];
  const kopfText = kopf(anzahlNeu, alleKommentare);
  const daten = Buffer.alloc(anzahlNeu * strideNeu * 4);
  const ziel = new DataView(daten.buffer, daten.byteOffset, daten.byteLength);

  const zeile = new Float64Array(strideNeu);
  for (let n = 0; n < anzahlNeu; n++) {
    const i = indizes ? indizes[n] : n;
    const basis = datenAb + i * stride * 4;
    for (let s = 0; s < strideNeu; s++) zeile[s] = roh.getFloat32(basis + behalten[s] * 4, true);
    if (spalten) kippe(zeile, spalten);
    for (let s = 0; s < strideNeu; s++) {
      ziel.setFloat32(n * strideNeu * 4 + s * 4, zeile[s], true);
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
      beschnitten: beschnitten ? anzahl - beschnitten.behalten.length : 0,
      nadeln: spitzen.size,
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

  // `--himmel-weg <modellordner> --bilder <ordner>` wirft die Splats weg, die
  // aus der Mehrheit der Aufnahmestellen im Himmel liegen. Am Leuchtturm sind
  // das 0,9 % der Splats, aber 15 % ihrer Fläche — der Nebel über der Szene.
  let entferne;
  if (wert('himmel-weg', undefined)) {
    const kopf = liesKopf(roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength));
    const sicht = new DataView(roh.buffer, roh.byteOffset, roh.byteLength);
    const stride = kopf.props.length;
    const [ix, iy, iz] = ['x', 'y', 'z'].map((n) => kopf.props.indexOf(n));
    const lies = (i, slot) => sicht.getFloat32(kopf.datenAb + (i * stride + slot) * 4, true);
    const isk = ['scale_0', 'scale_1', 'scale_2'].map((n) => kopf.props.indexOf(n));
    const { imHimmel, ohneBeleg, imNebel, ansichten } = findeHimmelSplats({
      punkte: (i) => [lies(i, ix), lies(i, iy), lies(i, iz)],
      groesste: (i) => Math.max(...isk.map((s) => Math.exp(lies(i, s)))),
      nebel: Number(wert('nebel', '0.05')),
      anzahl: kopf.anzahl,
      modell: wert('himmel-weg', ''),
      bilderOrdner: wert('bilder', ''),
      jede: Number(wert('jede', '5')),
      anteil: Number(wert('himmel-anteil', '0.5')),
    });
    entferne = new Set([...imHimmel, ...ohneBeleg, ...imNebel]);
    const zahl = (n) => n.toLocaleString('de-DE');
    console.log(
      `  Aus ${ansichten} Ansichten entfernt: ${zahl(imHimmel.size)} im Himmel, ` +
        `${zahl(ohneBeleg.size)} durch kein Bild belegt, ${zahl(imNebel.size)} groesser als ihre Beobachtung`,
    );
  }

  const { datei, bericht } = verkleinere(
    roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength),
    {
      entferne,
      shGrad: sh === undefined ? undefined : Number(sh),
      maxBytes: mib * 1024 * 1024,
      kippen: args.includes('--kippen'),
      beschneiden: Number(wert('beschneiden', '100')),
      nadeln: wert('nadeln', undefined) === undefined ? undefined : Number(wert('nadeln', '0')),
      kommentare: [
        ...(wert('quelle', '') || '').split('|').filter(Boolean),
        ...(args.includes('--kippen') ? ['um 180 Grad um die x-Achse gekippt'] : []),
        // Der Startblick reist im Dateikopf mit. Beschneiden verschiebt keinen
        // Punkt und Kippen ist schon eingerechnet, also bleibt er gültig.
        //
        // Geprüft wird hier, nicht beim Lesen: ein `--blick null` aus einer
        // Aufrufkette schrieb sonst wortwörtlich „volu_blick null" in den Kopf
        // — der Betrachter verwirft das zwar, aber die Datei behauptet dann
        // etwas, das nicht stimmt. Genau so ist es beim ersten Versuch passiert.
        ...blickKommentar(wert('blick', undefined)),
      ],
    },
  );
  writeFileSync(aus, datei);

  const mibVon = (b) => `${(b / 1024 / 1024).toFixed(1)} MiB`;
  const zahl = (n) => n.toLocaleString('de-DE');
  console.log(`${eingabe}
  vorher   ${zahl(bericht.vorher.splats)} Splats, SH Grad ${bericht.gradVorher}, ${mibVon(bericht.vorher.bytes)}
  nachher  ${zahl(bericht.nachher.splats)} Splats, SH Grad ${bericht.gradNachher}, ${mibVon(bericht.nachher.bytes)}
  ${
    bericht.beschnitten > 0
      ? `beschnitten: ${zahl(bericht.beschnitten)} Splats weit außerhalb
  `
      : ''
  }${bericht.ausgeduennt > 0 ? `entfernt insgesamt: ${zahl(bericht.ausgeduennt)} Splats` : 'nichts entfernt — der gesenkte Grad hat gereicht'}
  geschrieben: ${aus}`);
}
