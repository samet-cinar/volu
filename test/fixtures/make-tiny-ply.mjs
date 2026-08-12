import { writeFileSync } from 'node:fs';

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

// Drei Splats mit bewusst einfachen Werten:
//   f_dc  = 0        -> Farbe 0.5
//   opacity = 0      -> Deckkraft 0.5 (Sigmoid)
//   scale = 0        -> Skalierung 1 (Exponent)
//   rot (w,x,y,z) = (1,0,0,0) -> Einheitsdrehung
const rows = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  [1, 2, 3, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  [-1, -2, -3, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
];

const header =
  `ply\nformat binary_little_endian 1.0\nelement vertex ${rows.length}\n` +
  props.map((p) => `property float ${p}\n`).join('') +
  `end_header\n`;

const body = new Float32Array(rows.flat());
const out = Buffer.concat([Buffer.from(header, 'ascii'), Buffer.from(body.buffer)]);
writeFileSync(new URL('./tiny.ply', import.meta.url), out);
console.log(`tiny.ply geschrieben: ${rows.length} Splats`);
