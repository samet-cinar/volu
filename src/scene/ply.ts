import type { SplatScene } from './types';

export class PlyFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlyFormatError';
  }
}

/** Nullter Kugelflaechenkoeffizient — rechnet f_dc in eine Farbe um. */
const SH_C0 = 0.28209479177387814;
const HEADER_END = 'end_header\n';

interface Header {
  count: number;
  props: string[];
  dataOffset: number;
}

function readHeader(buffer: ArrayBuffer): Header {
  const probe = new TextDecoder('ascii').decode(
    new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 65536)),
  );

  if (!probe.startsWith('ply')) {
    throw new PlyFormatError('Das ist keine .ply-Datei — der Kopf fehlt.');
  }

  const end = probe.indexOf(HEADER_END);
  if (end < 0) {
    throw new PlyFormatError('Der Dateikopf ist unvollständig (kein end_header gefunden).');
  }

  const text = probe.slice(0, end);
  if (!text.includes('binary_little_endian')) {
    throw new PlyFormatError('Nur binary_little_endian wird unterstützt.');
  }

  const countMatch = /element vertex (\d+)/.exec(text);
  if (!countMatch) {
    throw new PlyFormatError('Im Kopf steht keine Splat-Anzahl (element vertex).');
  }

  const props: string[] = [];
  for (const line of text.split('\n')) {
    const m = /^property\s+(\S+)\s+(\S+)$/.exec(line.trim());
    if (!m) continue;
    if (m[1] !== 'float' && m[1] !== 'float32') {
      throw new PlyFormatError(
        `Eigenschaft "${m[2]}" ist vom Typ ${m[1]}; nur float wird unterstützt.`,
      );
    }
    props.push(m[2]);
  }

  return { count: Number(countMatch[1]), props, dataOffset: end + HEADER_END.length };
}

function requireIndex(props: string[], name: string): number {
  const i = props.indexOf(name);
  if (i < 0) throw new PlyFormatError(`Der Datei fehlt die Eigenschaft "${name}".`);
  return i;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

export function parsePly(buffer: ArrayBuffer): SplatScene {
  const { count, props, dataOffset } = readHeader(buffer);
  const stride = props.length;

  const expected = dataOffset + count * stride * 4;
  if (buffer.byteLength < expected) {
    throw new PlyFormatError(
      `Die Datei ist zu kurz: erwartet ${expected} Byte, vorhanden ${buffer.byteLength}.`,
    );
  }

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

  const raw = new DataView(buffer, dataOffset);
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 4);
  const opacities = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const base = i * stride * 4;
    const at = (slot: number): number => raw.getFloat32(base + slot * 4, true);

    positions[i * 3] = at(ix);
    positions[i * 3 + 1] = at(iy);
    positions[i * 3 + 2] = at(iz);

    for (let k = 0; k < 3; k++) {
      colors[i * 3 + k] = clamp01(0.5 + SH_C0 * at(ic[k]));
      scales[i * 3 + k] = Math.exp(at(is[k]));
    }

    opacities[i] = sigmoid(at(io));

    // Die Datei liefert (w, x, y, z) — wir legen (x, y, z, w) ab.
    const w = at(ir[0]);
    const x = at(ir[1]);
    const y = at(ir[2]);
    const z = at(ir[3]);
    const len = Math.hypot(x, y, z, w) || 1;
    rotations[i * 4] = x / len;
    rotations[i * 4 + 1] = y / len;
    rotations[i * 4 + 2] = z / len;
    rotations[i * 4 + 3] = w / len;
  }

  return { count, positions, scales, rotations, opacities, colors };
}
