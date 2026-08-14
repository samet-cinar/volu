/**
 * Schreibt für einen Ordner voller Bilder die Himmelsmasken.
 *
 * Gelesen und geschrieben wird über ffmpeg — dadurch braucht dieses Projekt
 * keinen eigenen Bilddecoder und keine fremde Bibliothek. ffmpeg ist ohnehin
 * Voraussetzung der Kette.
 *
 * Aufruf: node tools/himmel-masken.mjs <bilderordner> <maskenordner> [--streng 1]
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, mkdirSync } from 'node:fs';
import { join, parse } from 'node:path';
import { himmelMaske, anteilHimmel } from './himmel.mjs';

const args = process.argv.slice(2);
const [bilderOrdner, maskenOrdner] = args.filter((a) => !a.startsWith('--'));
const wert = (name, standard) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : standard;
};
const ffmpeg = process.env.VOLU_FFMPEG ?? 'ffmpeg';
const ffprobe = process.env.VOLU_FFPROBE ?? 'ffprobe';
const streng = Number(wert('streng', '1'));

if (!bilderOrdner || !maskenOrdner) {
  console.error('Aufruf: node tools/himmel-masken.mjs <bilderordner> <maskenordner>');
  process.exit(1);
}
mkdirSync(maskenOrdner, { recursive: true });

const bilder = readdirSync(bilderOrdner).filter((n) => /\.(jpe?g|png)$/i.test(n));
if (bilder.length === 0) {
  console.error(`In "${bilderOrdner}" liegen keine Bilder.`);
  process.exit(1);
}

const masse = spawnSync(
  ffprobe,
  [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height',
    '-of',
    'csv=p=0:s=x',
    join(bilderOrdner, bilder[0]),
  ],
  { encoding: 'utf8' },
).stdout.trim();
const [breite, hoehe] = masse.split('x').map(Number);
console.log(`${bilder.length} Bilder à ${breite}×${hoehe}`);

let summe = 0;
let groesster = 0;
for (const [nr, name] of bilder.entries()) {
  const roh = spawnSync(
    ffmpeg,
    ['-v', 'error', '-i', join(bilderOrdner, name), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 512 * 1024 * 1024 },
  );
  if (roh.status !== 0) throw new Error(`ffmpeg konnte "${name}" nicht lesen.`);

  const maske = himmelMaske(roh.stdout, breite, hoehe, { streng });
  const anteil = anteilHimmel(maske);
  summe += anteil;
  if (anteil > groesster) groesster = anteil;

  const ziel = join(maskenOrdner, `${parse(name).name}.mask.png`);
  const schreiben = spawnSync(
    ffmpeg,
    [
      '-v',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'gray',
      '-s',
      `${breite}x${hoehe}`,
      '-i',
      '-',
      ziel,
    ],
    { input: Buffer.from(maske), maxBuffer: 512 * 1024 * 1024 },
  );
  if (schreiben.status !== 0) throw new Error(`ffmpeg konnte "${ziel}" nicht schreiben.`);

  if (nr % 40 === 0) console.log(`  ${nr}/${bilder.length} …`);
}

const mittel = summe / bilder.length;
console.log(
  `  Himmel im Mittel ${(mittel * 100).toFixed(1)} %, höchstens ${(groesster * 100).toFixed(1)} %`,
);
if (mittel > 0.7) {
  console.log(
    '  ! Über 70 % maskiert — die Faustregel greift hier daneben.\n' +
      '    Mit --streng 0.5 wird sie zurückhaltender, ganz weglassen ist auch eine Antwort.',
  );
} else if (mittel < 0.01) {
  console.log(
    '  ! Fast nichts maskiert. Kein Himmel im Bild, oder er ist grau —\n' +
      '    dann bringt die Maske nichts.',
  );
}
