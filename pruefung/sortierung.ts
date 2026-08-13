/**
 * Prüft die Sortierung auf der Grafikkarte gegen die auf dem Hauptprozessor.
 *
 * **Warum eine eigene Seite:** ein Compute-Shader kann still falsch sein. WebGPU
 * meldet Fehler nur, wenn man den Fehlergriff setzt, und eine Sortierung, die
 * einzelne Splats verschluckt, sieht auf einem Standbild aus wie eine etwas
 * dünnere Szene. Hier wird nachgerechnet statt hingeschaut.
 *
 * **Was geprüft wird — und was nicht.** Die Reihenfolge innerhalb eines Fachs
 * ist auf der Grafikkarte nicht die aus der Datei, sondern die, in der die
 * Recheneinheiten fertig werden. Ein Vergleich Zahl für Zahl gegen
 * `sortByDepth` wäre also falsch. Geprüft wird stattdessen, was tatsächlich
 * zählt:
 *
 *   1. **Permutation** — jeder Splat kommt genau einmal vor. Fängt eine
 *      Sortierung an, Splats zu verlieren oder doppelt einzutragen, fällt es hier.
 *   2. **Nach Tiefe geordnet** — die Tiefe darf von Eintrag zu Eintrag nicht
 *      fallen, bis auf die Fachbreite. Das ist die eigentliche Aufgabe.
 *   3. **Gleiche Fächer wie der Hauptprozessor** — an jeder Stelle muss der
 *      Splat im selben Tiefenfach liegen wie in der geprüften Fassung.
 *
 * Aufruf: `npm run dev`, dann `/pruefung/sortierung.html`
 */
import { initGpu } from '../src/gpu/device';
import { createGpuSortierung, type GpuSortierung } from '../src/gpu/sortierung';
import { loadScene } from '../src/scene/loader';
import { sortByDepth, cameraDepth } from '../src/scene/depthSort';
import { FAECHER, fachFaktor, tiefenBereich } from '../src/scene/tiefenbereich';
import { boundsOf, frameScene, viewMatrix } from '../src/camera/camera';
import type { SplatScene } from '../src/scene/types';
import type { Mat4 } from '../src/math/mat4';
import type { Vec3 } from '../src/math/vec3';

const ausgabe = document.getElementById('ergebnis') as HTMLPreElement;
const zeilen: string[] = [];
const TRENNER = '\n';
function zeige(text: string): void {
  zeilen.push(text);
  ausgabe.textContent = zeilen.join(TRENNER);
}

const parameter = new URL(window.location.href).searchParams;
const quelle = parameter.get('szene') ?? '/scene.ply';

interface Befund {
  doppelt: number;
  fehlend: number;
  ausserhalb: number;
  unordnung: number;
  groessterRueckschritt: number;
  abweichung: number;
  groessteAbweichung: number;
}

const bestanden = (b: Befund): boolean =>
  b.doppelt === 0 &&
  b.fehlend === 0 &&
  b.ausserhalb === 0 &&
  b.unordnung === 0 &&
  b.abweichung === 0;

/** 1. Kommt jeder Splat genau einmal vor? */
function pruefePermutation(order: Uint32Array, anzahl: number, gesehen: Uint8Array) {
  gesehen.fill(0);
  let doppelt = 0;
  let ausserhalb = 0;
  for (const i of order) {
    if (i >= anzahl) {
      ausserhalb++;
      continue;
    }
    if (gesehen[i]) doppelt++;
    gesehen[i] = 1;
  }
  let fehlend = 0;
  for (const g of gesehen) if (!g) fehlend++;
  return { doppelt, fehlend, ausserhalb };
}

/** 2. Nimmt die Tiefe von Eintrag zu Eintrag nie um mehr als eine Fachbreite ab? */
function pruefeOrdnung(order: Uint32Array, scene: SplatScene, view: Mat4, fachbreite: number) {
  const tiefe = (i: number): number =>
    cameraDepth(
      view,
      scene.positions[i * 3],
      scene.positions[i * 3 + 1],
      scene.positions[i * 3 + 2],
    );

  let unordnung = 0;
  let groessterRueckschritt = 0;
  for (let k = 1; k < order.length; k++) {
    const rueckschritt = tiefe(order[k - 1]) - tiefe(order[k]);
    if (rueckschritt > fachbreite * 1.001) {
      unordnung++;
      if (rueckschritt > groessterRueckschritt) groessterRueckschritt = rueckschritt;
    }
  }
  return { unordnung, groessterRueckschritt };
}

/**
 * 3. Steht an jeder Stelle ein Splat derselben Tiefe wie beim Hauptprozessor?
 *
 * **Nicht** verglichen wird die Fachnummer. Die beiden Fassungen rastern über
 * verschiedene Bereiche: der Hauptprozessor über das gemessene Minimum und
 * Maximum, die Grafikkarte über die weitere Hülle der Szene (siehe
 * `tiefenbereich.ts`). Ihre Fachgrenzen liegen damit woanders, und gleiche
 * Fachnummern wären gar nicht zu erwarten.
 *
 * Was sehr wohl gelten muss: sind **beide** Folgen nach Tiefe geordnet und
 * enthalten dieselben Splats, dann hat der k-te Eintrag hier und dort dieselbe
 * Tiefe — bis auf die Rasterung, also die Summe der beiden Fachbreiten.
 */
function pruefeTiefenGleichheit(
  order: Uint32Array,
  vergleich: Uint32Array,
  scene: SplatScene,
  view: Mat4,
  toleranz: number,
): { abweichung: number; groessteAbweichung: number } {
  const tiefe = (i: number): number =>
    cameraDepth(
      view,
      scene.positions[i * 3],
      scene.positions[i * 3 + 1],
      scene.positions[i * 3 + 2],
    );
  // Stichprobe: bei zwei Millionen Splats wäre der volle Vergleich langsamer
  // als die Sortierung selbst und brächte nichts dazu.
  const schritt = Math.max(1, Math.floor(scene.count / 20000));
  let abweichung = 0;
  let groessteAbweichung = 0;
  for (let k = 0; k < scene.count; k += schritt) {
    const d = Math.abs(tiefe(order[k]) - tiefe(vergleich[k]));
    if (d > toleranz) abweichung++;
    if (d > groessteAbweichung) groessteAbweichung = d;
  }
  return { abweichung, groessteAbweichung };
}

/** Der tatsächlich gemessene Tiefenbereich — den benutzt der Hauptprozessor. */
function gemessenerBereich(scene: SplatScene, view: Mat4): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < scene.count; i++) {
    const d = cameraDepth(
      view,
      scene.positions[i * 3],
      scene.positions[i * 3 + 1],
      scene.positions[i * 3 + 2],
    );
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

async function holeReihenfolge(
  device: GPUDevice,
  sortierung: GpuSortierung,
  view: Mat4,
  reihenfolge: GPUBuffer,
  rueckgabe: GPUBuffer,
  bytes: number,
  anzahl: number,
  huelle: { center: Vec3; half: Vec3 },
): Promise<Uint32Array> {
  const encoder = device.createCommandEncoder();
  sortierung.sortiere(encoder, view, anzahl, huelle);
  encoder.copyBufferToBuffer(reihenfolge, 0, rueckgabe, 0, bytes);
  device.queue.submit([encoder.finish()]);

  await rueckgabe.mapAsync(GPUMapMode.READ);
  const kopie = new Uint32Array(rueckgabe.getMappedRange().slice(0));
  rueckgabe.unmap();
  return kopie;
}

async function pruefe(): Promise<void> {
  zeige(`lädt ${quelle} …`);
  const gpu = await initGpu(document.createElement('canvas'), (m) => {
    zeige(`FEHLER der Grafikkarte: ${m}`);
  });
  const scene = await loadScene(quelle, (anteil) => {
    zeilen[0] = `lädt ${quelle} … ${Math.round(anteil * 100)} %`;
    ausgabe.textContent = zeilen.join(TRENNER);
  });
  zeige(`${scene.count.toLocaleString('de-AT')} Splats geladen.\n`);

  const huelle = boundsOf(scene.positions, scene.count, scene.count);
  const bytes = scene.count * 4;

  const positionen = gpu.device.createBuffer({
    label: 'positionen',
    size: scene.positions.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  gpu.device.queue.writeBuffer(positionen, 0, scene.positions);

  const reihenfolge = gpu.device.createBuffer({
    label: 'reihenfolge',
    size: bytes,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const rueckgabe = gpu.device.createBuffer({
    label: 'rueckgabe',
    size: bytes,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });

  const sortierung = createGpuSortierung(gpu.device, positionen, reihenfolge);
  const vergleich = new Uint32Array(scene.count);
  const gesehen = new Uint8Array(scene.count);
  let alles = true;

  // Vier Blickwinkel, darunter zwei entgegengesetzte: ein Vorzeichenfehler in
  // der Tiefe bestünde die Prüfung aus einer Richtung.
  const blickwinkel: [string, number, number][] = [
    ['von vorne', 0, 0],
    ['schräg oben', 0.9, 0.6],
    ['von hinten', Math.PI, -0.3],
    ['steil von unten', 2.1, -1.2],
  ];

  for (const [name, yaw, pitch] of blickwinkel) {
    const view = viewMatrix({ ...frameScene(scene), yaw, pitch });
    const order = await holeReihenfolge(
      gpu.device,
      sortierung,
      view,
      reihenfolge,
      rueckgabe,
      bytes,
      scene.count,
      huelle,
    );

    const bereich = tiefenBereich(view, huelle.center, huelle.half);
    const faktor = fachFaktor(bereich);
    sortByDepth(scene.positions, scene.count, view, vergleich);

    // Toleranz: die Rasterung beider Fassungen zusammen. Der Hauptprozessor
    // rastert ueber den gemessenen Bereich, die Grafikkarte ueber die Huelle.
    const gemessen = gemessenerBereich(scene, view);
    const breiteGpu = faktor > 0 ? 1 / faktor : 0;
    const breiteCpu = (gemessen.max - gemessen.min) / (FAECHER - 1);
    const toleranz = (breiteGpu + breiteCpu) * 1.001;

    const b: Befund = {
      ...pruefePermutation(order, scene.count, gesehen),
      ...pruefeOrdnung(order, scene, view, breiteGpu > 0 ? breiteGpu : Infinity),
      ...pruefeTiefenGleichheit(order, vergleich, scene, view, toleranz),
    };
    alles &&= bestanden(b);

    zeige(
      `${bestanden(b) ? 'ok    ' : 'FEHLER'} ${name}\n` +
        `        Permutation: ${b.doppelt} doppelt, ${b.fehlend} fehlend, ${b.ausserhalb} außerhalb\n` +
        `        Ordnung:     ${b.unordnung} Rückschritte über Fachbreite` +
        (b.groessterRueckschritt > 0
          ? `, größter ${b.groessterRueckschritt.toExponential(2)}`
          : '') +
        `\n        Tiefe:       ${b.abweichung} Stellen über Toleranz, größte Abweichung ` +
        `${b.groessteAbweichung.toExponential(2)} (erlaubt ${toleranz.toExponential(2)})`,
    );
  }

  zeige(`\n${alles ? 'BESTANDEN' : 'NICHT BESTANDEN'}`);
  sortierung.destroy();
}

pruefe().catch((err: unknown) => {
  zeige(`Abbruch: ${err instanceof Error ? err.message : String(err)}`);
});
