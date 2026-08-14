import type { SplatScene } from './types';
import {
  MAX_FILE_BYTES,
  MAX_HEADER_BYTES,
  MAX_PROPERTIES,
  MAX_RAW_SCALE,
  MAX_SH_BYTES,
  MAX_SPLATS,
} from './limits';
import { degreeFromRestCount, restCoefficients } from '../math/sh';

export class PlyFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlyFormatError';
  }
}

/** Nullter Kugelflächenkoeffizient — rechnet f_dc in eine Farbe um. */
const SH_C0 = 0.28209479177387814;
const HEADER_END = 'end_header\n';

interface Header {
  count: number;
  props: string[];
  dataOffset: number;
  blick: Blick | null;
}

export interface Blick {
  auge: [number, number, number];
  ziel: [number, number, number];
}

/**
 * Ein Startblick im Dateikopf: `comment volu_blick ax ay az zx zy zz`.
 *
 * Die Rekonstruktion schreibt dort eine Stelle hinein, an der wirklich gefilmt
 * wurde — siehe `blickAls` in der Kamera. Ein Kommentar ist der richtige Ort
 * dafür: jeder andere .ply-Leser überliest ihn, und die Datei bleibt gültig.
 *
 * Unsinn wird stillschweigend verworfen statt zu einem Fehler zu führen. Eine
 * Szene, deren Kopf einen kaputten Blickpunkt trägt, ist immer noch ansehbar —
 * dann eben mit dem geratenen Ausschnitt.
 */
function leseBlick(text: string): Blick | null {
  const m = /^comment\s+volu_blick\s+(.+)$/m.exec(text);
  if (!m) return null;
  const w = m[1].trim().split(/\s+/).map(Number);
  if (w.length !== 6 || !w.every((v) => Number.isFinite(v))) return null;
  return { auge: [w[0], w[1], w[2]], ziel: [w[3], w[4], w[5]] };
}

function readHeader(buffer: ArrayBuffer): Header {
  const probe = new TextDecoder('ascii').decode(
    new Uint8Array(buffer, 0, Math.min(buffer.byteLength, MAX_HEADER_BYTES)),
  );

  if (!probe.startsWith('ply')) {
    throw new PlyFormatError('Das ist keine .ply-Datei — die Kennung am Anfang fehlt.');
  }

  const end = probe.indexOf(HEADER_END);
  if (end < 0) {
    throw new PlyFormatError(
      `Der Dateikopf ist unvollständig oder unsinnig lang (kein end_header in den ersten ${MAX_HEADER_BYTES / 1024} kB).`,
    );
  }

  const text = probe.slice(0, end);
  if (!text.includes('binary_little_endian')) {
    throw new PlyFormatError(
      'Diese Datei ist nicht binary_little_endian. Textbasierte .ply-Dateien werden nicht unterstützt.',
    );
  }

  const countMatch = /element vertex (\d+)/.exec(text);
  if (!countMatch) {
    throw new PlyFormatError('Im Dateikopf steht keine Splat-Anzahl (element vertex).');
  }

  const count = Number(countMatch[1]);
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new PlyFormatError(
      `Die angegebene Splat-Anzahl ist keine gültige Zahl: ${countMatch[1]}`,
    );
  }
  if (count > MAX_SPLATS) {
    throw new PlyFormatError(
      `Die Datei gibt ${count.toLocaleString('de-DE')} Splats an. Die Obergrenze liegt bei ${MAX_SPLATS.toLocaleString('de-DE')}.`,
    );
  }

  const props: string[] = [];
  for (const line of text.split('\n')) {
    const m = /^property\s+(\S+)\s+(\S+)$/.exec(line.trim());
    if (!m) continue;
    if (m[1] !== 'float' && m[1] !== 'float32') {
      throw new PlyFormatError(
        `Die Eigenschaft "${m[2]}" ist vom Typ ${m[1]}; unterstützt wird nur float.`,
      );
    }
    if (props.length >= MAX_PROPERTIES) {
      throw new PlyFormatError(`Der Dateikopf nennt mehr als ${MAX_PROPERTIES} Eigenschaften.`);
    }
    props.push(m[2]);
  }

  if (props.length === 0) {
    throw new PlyFormatError('Der Dateikopf nennt keine einzige Eigenschaft.');
  }

  return { count, props, dataOffset: end + HEADER_END.length, blick: leseBlick(text) };
}

function requireIndex(props: string[], name: string): number {
  const i = props.indexOf(name);
  if (i < 0) {
    throw new PlyFormatError(
      `Der Datei fehlt die Eigenschaft "${name}". Das sieht nicht nach einer 3D-Gauss-Splat-Datei aus.`,
    );
  }
  return i;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
/** Nicht darstellbare Zahlen aus der Datei dürfen nicht in die Szene gelangen. */
const finite = (x: number, fallback = 0): number => (Number.isFinite(x) ? x : fallback);

/**
 * Alles, was aus dem Dateikopf folgt — einmal bestimmt, dann für jeden
 * Bereich wiederverwendet.
 *
 * **Wozu die Trennung:** eine 18-MiB-Szene lässt den Besucher sonst warten,
 * bis das letzte Byte da ist. Mit dem Bauplan lässt sich ein **Anfangsstück**
 * der Datei auswerten und anzeigen, während der Rest noch lädt — der Kopf
 * verrät ja bereits, wie viele Splats kommen und wie breit ein Eintrag ist.
 */
export interface PlyBauplan {
  count: number;
  stride: number;
  dataOffset: number;
  shDegree: number;
  shStride: number;
  /** Bytes je Splat im Dateikörper. */
  readonly satzBytes: number;
  /** Ein mitgelieferter Startblick, falls die Datei einen nennt. */
  blick: Blick | null;
  spalten: {
    ix: number;
    iy: number;
    iz: number;
    ic: number[];
    io: number;
    is: number[];
    ir: number[];
    restIndices: number[];
    filePerChannel: number;
    perChannel: number;
  };
}

/** Liest den Kopf und schlägt alle Spaltennummern nach. */
export function plyBauplan(buffer: ArrayBuffer): PlyBauplan {
  if (buffer.byteLength > MAX_FILE_BYTES) {
    throw new PlyFormatError(
      `Die Datei ist ${Math.round(buffer.byteLength / 1024 / 1024)} MB groß. Die Obergrenze liegt bei ${MAX_FILE_BYTES / 1024 / 1024 / 1024} GB.`,
    );
  }

  const { count, props, dataOffset, blick } = readHeader(buffer);
  const stride = props.length;

  const ix = requireIndex(props, 'x');
  const iy = requireIndex(props, 'y');
  const iz = requireIndex(props, 'z');
  const ic = [
    requireIndex(props, 'f_dc_0'),
    requireIndex(props, 'f_dc_1'),
    requireIndex(props, 'f_dc_2'),
  ];
  const io = requireIndex(props, 'opacity');
  const is = [
    requireIndex(props, 'scale_0'),
    requireIndex(props, 'scale_1'),
    requireIndex(props, 'scale_2'),
  ];
  const ir = [
    requireIndex(props, 'rot_0'),
    requireIndex(props, 'rot_1'),
    requireIndex(props, 'rot_2'),
    requireIndex(props, 'rot_3'),
  ];

  // Kugelflächenfunktionen: die Datei nennt sie f_rest_0 … f_rest_N, geordnet
  // nach Kanal (erst alle für Rot, dann Grün, dann Blau).
  const restIndices: number[] = [];
  for (let i = 0; ; i++) {
    const at = props.indexOf(`f_rest_${i}`);
    if (at < 0) break;
    restIndices.push(at);
  }

  let shDegree = degreeFromRestCount(restIndices.length);
  // Passt das nicht in den Speicher, wird der Grad gesenkt statt aufzugeben.
  while (shDegree > 0 && count * restCoefficients(shDegree) * 3 * 4 > MAX_SH_BYTES) {
    shDegree--;
  }
  const perChannel = restCoefficients(shDegree);
  const shStride = perChannel * 3;
  // Die Datei kann mehr Koeffizienten je Kanal enthalten, als wir nutzen.
  const filePerChannel = restIndices.length / 3;

  return {
    count,
    stride,
    dataOffset,
    shDegree,
    shStride,
    satzBytes: stride * 4,
    blick,
    spalten: { ix, iy, iz, ic, io, is, ir, restIndices, filePerChannel, perChannel },
  };
}

/** Leere Felder in voller Größe — sie werden bereichsweise gefüllt. */
export function leereSzene(bauplan: PlyBauplan): SplatScene {
  const { count, shStride } = bauplan;
  return {
    count,
    positions: new Float32Array(count * 3),
    scales: new Float32Array(count * 3),
    rotations: new Float32Array(count * 4),
    opacities: new Float32Array(count),
    colors: new Float32Array(count * 3),
    shDegree: bauplan.shDegree,
    sh: new Float32Array(count * shStride),
    ...(bauplan.blick ? { blick: bauplan.blick } : {}),
  };
}

/**
 * Wertet die Splats `[von, bis)` aus und schreibt sie in eine vorhandene Szene.
 *
 * Der Puffer muss die Bytes dieses Bereichs enthalten, aber **nicht** die der
 * ganzen Datei — genau das erlaubt das Anzeigen während des Ladens.
 *
 * `nutzbar` begrenzt, wie viele Bytes des Puffers tatsächlich belegt sind. Beim
 * Laden aus dem Netz wächst die Ablage in Sprüngen und ist meist größer als der
 * gefüllte Teil — ohne diesen Wert müsste je Netzstück der ganze bisherige
 * Inhalt kopiert werden, und das wäre quadratisch im Aufwand.
 *
 * `zielVon` sagt, an welche Stelle der Zielszene der Splat `von` gehört. Ohne
 * diesen Versatz müsste jeder Bereich in eine Szene voller Größe geschrieben
 * werden, und beim Nachladen läge die ganze Szene zweimal im Speicher — einmal
 * im Hintergrund-Thread, einmal auf der Hauptseite.
 */
export function parsePlyBereich(
  buffer: ArrayBuffer,
  bauplan: PlyBauplan,
  ziel: SplatScene,
  von: number,
  bis: number,
  zielVon = von,
  nutzbar = buffer.byteLength,
): void {
  const { stride, dataOffset, shStride } = bauplan;
  const { ix, iy, iz, ic, io, is, ir, restIndices, filePerChannel, perChannel } = bauplan.spalten;
  const { positions, scales, rotations, opacities, colors, sh } = ziel;

  const noetig = dataOffset + bis * stride * 4;
  if (nutzbar < noetig) {
    throw new PlyFormatError(
      `Die Datei ist zu kurz: erwartet ${noetig.toLocaleString('de-DE')} Byte, vorhanden ${nutzbar.toLocaleString('de-DE')}. Vermutlich ist der Download abgebrochen.`,
    );
  }

  const raw = new DataView(buffer, dataOffset);

  for (let i = von; i < bis; i++) {
    const s = i - von + zielVon;
    const base = i * stride * 4;
    const at = (slot: number): number => raw.getFloat32(base + slot * 4, true);

    positions[s * 3] = finite(at(ix));
    positions[s * 3 + 1] = finite(at(iy));
    positions[s * 3 + 2] = finite(at(iz));

    for (let k = 0; k < 3; k++) {
      colors[s * 3 + k] = clamp01(0.5 + SH_C0 * finite(at(ic[k])));
      // Vor dem Exponenten begrenzen: exp(710) ist unendlich, und ein
      // einzelner solcher Splat würde die ganze Bildfläche überdecken.
      const rawScale = Math.min(MAX_RAW_SCALE, finite(at(is[k]), -6));
      scales[s * 3 + k] = Math.exp(rawScale);
    }

    opacities[s] = clamp01(sigmoid(finite(at(io))));

    // Die Datei liefert (w, x, y, z) — wir legen (x, y, z, w) ab.
    const w = finite(at(ir[0]), 1);
    const x = finite(at(ir[1]));
    const y = finite(at(ir[2]));
    const z = finite(at(ir[3]));
    const len = Math.hypot(x, y, z, w);
    if (len > 0 && Number.isFinite(len)) {
      rotations[s * 4] = x / len;
      rotations[s * 4 + 1] = y / len;
      rotations[s * 4 + 2] = z / len;
      rotations[s * 4 + 3] = w / len;
    } else {
      rotations[s * 4 + 3] = 1; // Einheitsdrehung als Rückfall
    }

    // Umsortieren von [kanal][koeffizient] auf [koeffizient][kanal].
    for (let k = 0; k < perChannel; k++) {
      const stelle = s * shStride + k * 3;
      for (let kanal = 0; kanal < 3; kanal++) {
        sh[stelle + kanal] = finite(at(restIndices[kanal * filePerChannel + k]));
      }
    }
  }
}

/** Wertet eine vollständige Datei aus. */
export function parsePly(buffer: ArrayBuffer): SplatScene {
  const bauplan = plyBauplan(buffer);
  const scene = leereSzene(bauplan);
  parsePlyBereich(buffer, bauplan, scene, 0, bauplan.count);
  return scene;
}
