/**
 * Rendert eine Umrundung einer Szene als Bildfolge und als Video.
 *
 * Zwei Zwecke, beide echt:
 *
 * 1. **Ein Video von einer Aufnahme**, ohne Bildschirmmitschnitt — für die Seite,
 *    für ein Reel, für eine E-Mail an einen Kunden.
 * 2. **Ein Prüfvideo mit bekannter Wahrheit.** Für Phase 1 muss die Kette
 *    Video → Kameraposen → Splats stimmen. Prüft man sie mit einem Handyvideo,
 *    weiß niemand, wie die Kamera wirklich stand — jeder Fehler lässt sich auf
 *    „schlecht gefilmt" schieben. Hier ist die Wahrheit bekannt: die Posen
 *    schreibt dieses Werkzeug in `posen.json` mit. Weicht die Schätzung ab, liegt
 *    es an der Kette.
 *
 * Aufruf:
 *   npx tsx tools/umrundung.mts public/scene.ply --aus ordner [--bilder 120] [--breite 800]
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { renderReference } from '../src/render/reference';
import { encodePng } from '../src/render/png';
import { parseScene } from '../src/scene/parse';
import { frameScene, eyeOf, type CameraState } from '../src/camera/camera';

const args = process.argv.slice(2);
const eingabe = args.find((a) => !a.startsWith('--'));
const wert = (name: string, standard: string): string => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? (args[i + 1] ?? standard) : standard;
};

if (!eingabe) {
  console.error('Aufruf: npx tsx tools/umrundung.mts <datei.ply> --aus <ordner> [--bilder 120]');
  process.exit(1);
}

const ausOrdner = wert('aus', 'umrundung');
const bilder = Number(wert('bilder', '120'));
const breite = Number(wert('breite', '800'));
const hoehe = Math.round((breite * 3) / 4);
const bilderOrdner = join(ausOrdner, 'bilder');
mkdirSync(bilderOrdner, { recursive: true });

const datei = readFileSync(eingabe);
const scene = parseScene(
  datei.buffer.slice(datei.byteOffset, datei.byteOffset + datei.byteLength),
  basename(eingabe),
);

const grund = frameScene(scene, breite / hoehe);
/**
 * Zwei Höhen statt einer. Eine einzige Kreisbahn ist für die Posenschätzung ein
 * entarteter Fall: alle Kamerazentren liegen auf einem Kreis in einer Ebene, und
 * die Tiefe entlang der Blickachse ist dann schlecht bestimmt. Zwei Höhen kosten
 * nichts und lösen das — dieselbe Regel gilt beim Filmen mit dem Handy.
 */
const posen: { datei: string; yaw: number; pitch: number; auge: number[] }[] = [];

const start = performance.now();
for (let i = 0; i < bilder; i++) {
  const anteil = i / bilder;
  const kamera: CameraState = {
    ...grund,
    yaw: anteil * Math.PI * 2,
    pitch: i % 2 === 0 ? 0.22 : 0.52,
  };
  const bild = renderReference(scene, kamera, breite, hoehe);
  const name = `bild_${String(i).padStart(4, '0')}.png`;
  writeFileSync(join(bilderOrdner, name), encodePng(bild));
  posen.push({ datei: name, yaw: kamera.yaw, pitch: kamera.pitch, auge: eyeOf(kamera) });
  if (i % 20 === 0) console.log(`  ${i}/${bilder} …`);
}

writeFileSync(
  join(ausOrdner, 'posen.json'),
  JSON.stringify({ breite, hoehe, fovY: grund.fovY, ziel: grund.target, posen }, null, 2),
);

// Bewusst durch einen echten Videokodierer: die Kette soll dieselben
// Kompressionsartefakte sehen wie bei einem Handyvideo.
const video = join(ausOrdner, 'umrundung.mp4');
execFileSync(
  'ffmpeg',
  [
    '-y',
    '-framerate',
    '30',
    '-i',
    join(bilderOrdner, 'bild_%04d.png'),
    '-c:v',
    'libx264',
    '-crf',
    '18',
    '-pix_fmt',
    'yuv420p',
    video,
  ],
  { stdio: 'ignore' },
);

console.log(`${eingabe}
  ${scene.count.toLocaleString('de-DE')} Splats, SH Grad ${scene.shDegree}
  ${bilder} Bilder à ${breite}×${hoehe} in ${((performance.now() - start) / 1000).toFixed(0)} s
  geschrieben: ${video} und ${bilderOrdner}
  Wahrheit der Kameraposen: ${join(ausOrdner, 'posen.json')}`);
