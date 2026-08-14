/**
 * Rendert mehrere Fassungen einer Szene aus **demselben** Blickwinkel und misst
 * die Schärfe.
 *
 * **Wozu:** „sieht besser aus" ist bei Splats keine Aussage. Zwei Fassungen
 * unterscheiden sich in Anzahl, Größe und Ausrichtung ihrer Splats, und der
 * automatische Bildausschnitt richtet sich nach der Szenenausdehnung — die bei
 * jeder Fassung anders ist. Verglichen wird deshalb mit **einer** Kamera, die
 * aus der ersten Datei stammt.
 *
 * **Was gemessen wird:** die Varianz des Laplace-Operators über das Bild, nur
 * dort, wo etwas ist. Das ist das übliche Maß für Bildschärfe.
 *
 * **Was es nicht kann:** Rauschen von Detail unterscheiden. Eine schlecht
 * trainierte Fassung mit körnigen Splats misst hoch und sieht schlechter aus —
 * genau das ist am 13.08. bei einem Modell mit 1,5 Millionen Splats passiert.
 * Die Zahl ist ein Hinweis, das Bild daneben ist das Urteil.
 *
 * Aufruf:
 *   npm run szene:vergleich -- a.ply b.ply [--yaw 0.7] [--pitch 0.2] [--abstand 0.4]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { renderReference, type Bild } from '../src/render/reference';
import { encodePng } from '../src/render/png';
import { parseScene } from '../src/scene/parse';
import { startblickFuer, type CameraState } from '../src/camera/camera';

const args = process.argv.slice(2);
const dateien = args.filter((a) => a.endsWith('.ply'));
const wert = (name: string, standard: number): number => {
  const i = args.indexOf(`--${name}`);
  const v = i >= 0 ? Number(args[i + 1]) : Number.NaN;
  return Number.isFinite(v) ? v : standard;
};

if (dateien.length < 1) {
  console.error('Aufruf: npm run szene:vergleich -- a.ply b.ply [--yaw 0.7] [--abstand 0.4]');
  process.exit(1);
}

const BREITE = wert('breite', 900);
const HOEHE = Math.round(BREITE * 0.7);

function lade(pfad: string) {
  const roh = readFileSync(pfad);
  return parseScene(
    roh.buffer.slice(roh.byteOffset, roh.byteOffset + roh.byteLength),
    basename(pfad),
  );
}

/** Varianz des Laplace-Operators, nur über Bildpunkte, die nicht Hintergrund sind. */
function schaerfe(bild: Bild): { wert: number; anteil: number } {
  const { width: w, height: h, rgb } = bild;
  const grau = new Float64Array(w * h);
  for (let i = 0; i < w * h; i++) {
    grau[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
  }
  const werte: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      // Der Hintergrund liegt bei rund 13 von 255; alles darüber ist Szene.
      if (grau[i] < 20) continue;
      werte.push(4 * grau[i] - grau[i - 1] - grau[i + 1] - grau[i - w] - grau[i + w]);
    }
  }
  if (werte.length === 0) return { wert: 0, anteil: 0 };
  const mittel = werte.reduce((a, b) => a + b, 0) / werte.length;
  const varianz = werte.reduce((a, b) => a + (b - mittel) ** 2, 0) / werte.length;
  return { wert: varianz, anteil: werte.length / (w * h) };
}

const erste = lade(dateien[0]);
// Bringt die erste Datei einen Blickpunkt mit, gilt der - sonst der geratene.
const basis = startblickFuer(erste, BREITE / HOEHE);
const kamera: CameraState = {
  ...basis,
  yaw: wert('yaw', basis.yaw),
  pitch: wert('pitch', basis.pitch),
  distance: basis.distance * wert('abstand', 1),
};
console.log(
  `Eine Kamera für alle: yaw ${kamera.yaw.toFixed(2)}, pitch ${kamera.pitch.toFixed(2)}, ` +
    `Abstand ${kamera.distance.toFixed(2)} (aus ${basename(dateien[0])})\n`,
);

for (const datei of dateien) {
  const scene = datei === dateien[0] ? erste : lade(datei);
  const bild = renderReference(scene, kamera, BREITE, HOEHE);
  const s = schaerfe(bild);
  const ziel = datei.replace(/\.ply$/, '.vergleich.png');
  writeFileSync(ziel, encodePng(bild));
  console.log(
    `${basename(datei).padEnd(24)} ${scene.count.toLocaleString('de-DE').padStart(9)} Splats  ` +
      `SH ${scene.shDegree}  Schärfe ${s.wert.toFixed(1).padStart(7)}  ` +
      `Fläche ${(s.anteil * 100).toFixed(1)} %`,
  );
}
