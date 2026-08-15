/**
 * Rendert eine Szene mit dem Referenz-Renderer auf dem Hauptprozessor in ein PNG.
 *
 * Zweck: eine neu hereingeholte oder verkleinerte Aufnahme **ansehen**, ohne
 * Browser und ohne Grafikkarte. Wer eine Szene nur an ihrer Dateigröße misst,
 * merkt einen Farbstich oder eine kaputte Drehung erst live.
 *
 * Aufruf: npx tsx tools/szene-ansehen.mts <datei.ply> [ziel.png] [--breite 640]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { renderReference } from '../src/render/reference';
import { encodePng } from '../src/render/png';
import { parseScene } from '../src/scene/parse';
import { startblickFuer } from '../src/camera/camera';

const args = process.argv.slice(2);
const eingabe = args.find((a) => !a.startsWith('--'));
// Ohne Angabe **neben die Szene**, nicht ins Arbeitsverzeichnis: der
// Betrachter sucht das Ersatzbild genau dort, unter demselben Namen.
const eingabePfad = args.find((a) => !a.startsWith('--')) ?? '';
const ziel =
  args.filter((a) => !a.startsWith('--'))[1] ?? eingabePfad.replace(/\.(ply|splat)$/i, '.png');
const wert = (name: string, standard: number): number => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? Number(args[i + 1]) : standard;
};

if (!eingabe) {
  console.error('Aufruf: npx tsx tools/szene-ansehen.mts <datei.ply> [ziel.png] [--breite 640]');
  process.exit(1);
}

const breite = wert('breite', 640);
const hoehe = Math.round(breite * 0.625);

const datei = readFileSync(eingabe);
const scene = parseScene(
  datei.buffer.slice(datei.byteOffset, datei.byteOffset + datei.byteLength),
  basename(eingabe),
);

// Denselben Blick wie die Anzeige: das Bild ist ihr Ersatz, wenn die
// Grafikkarte nicht mitspielt, und darf keinen anderen Raum zeigen.
const rahmen = startblickFuer(scene, breite / hoehe);
const kamera = {
  ...rahmen,
  yaw: wert('yaw', 0.6),
  pitch: wert('pitch', 0.35),
  // Der Bildausschnitt umfasst immer die ganze Szene. Bei einer Aufnahme im
  // Freien ist das zu weit weg, um etwas zu erkennen — deshalb ein Faktor.
  distance: rahmen.distance * wert('abstand', 1),
};

const start = performance.now();
const bild = renderReference(scene, kamera, breite, hoehe);
writeFileSync(ziel, encodePng(bild));

console.log(
  `${eingabe}
  ${scene.count.toLocaleString('de-DE')} Splats, SH Grad ${scene.shDegree}
  gezeichnet in ${((performance.now() - start) / 1000).toFixed(1)} s
  geschrieben: ${ziel} (${breite}×${hoehe})`,
);
