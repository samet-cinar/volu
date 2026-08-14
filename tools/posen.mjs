import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { lesePunkte, mittelpunkt } from './begrenzen.mjs';

/**
 * Liest, wo die Kamera beim Filmen stand — aus COLMAPs `images.bin`.
 *
 * **Warum das nötig ist:** der Startblick wird bisher aus dem umschließenden
 * Quader der Splats geraten, und die Kamera landet dabei immer **außerhalb**.
 * Bei einem Objekt ist das richtig, bei einem Innenraum sieht man die Rückseite
 * der Wände. Am 14.08. wurde versucht, „hohl" an den Splats selbst zu erkennen
 * (Anteil im Kern des Quaders); das Maß trennt nicht — der Leuchtturm, eine
 * reine Außenaufnahme, sah damit innenraumartiger aus als Samets Zimmer
 * (79,3 % gegen 67,6 %).
 *
 * Der Ausweg braucht kein Maß: **es gibt bereits Blickpunkte, von denen aus die
 * Szene nachweislich zu sehen ist** — jede Stelle, an der gefilmt wurde. Drinnen
 * steht die Kamera drinnen, draußen draußen. Die Rekonstruktion kennt sie
 * ohnehin und wirft sie bisher nur weg.
 *
 * Das Dateiformat ist COLMAPs eigenes, geprüft an einem echten Modell mit 200
 * Bildern: eine 64-Bit-Anzahl, dann je Bild Kennung, Drehung als Quaternion
 * (w,x,y,z), Verschiebung, Kamerakennung, der Dateiname bis zum Nullbyte und
 * schließlich die Bildpunkte, die übersprungen werden.
 */

const BYTES_JE_PUNKT2D = 24; // zwei Doubles und eine 64-Bit-Kennung

/** Kennung für „dieser Bildpunkt gehört zu keinem 3D-Punkt". */
const UNGUELTIG = 2n ** 64n - 1n;

/**
 * Alle Posen aus `images.bin`. Reihenfolge wie in der Datei.
 *
 * Mit `mitSicht` kommen zusätzlich die Kennungen der 3D-Punkte mit, die dieses
 * Bild wirklich sieht. Sie sind der Unterschied zwischen einem brauchbaren und
 * einem unbrauchbaren Zielpunkt — siehe `blickpunkt`.
 */
export function lesePosen(pfad, { mitSicht = false } = {}) {
  const roh = readFileSync(pfad);
  const sicht = new DataView(roh.buffer, roh.byteOffset, roh.byteLength);
  const anzahl = Number(sicht.getBigUint64(0, true));
  const posen = [];
  let o = 8;
  for (let i = 0; i < anzahl; i++) {
    const id = sicht.getUint32(o, true);
    o += 4;
    const q = [0, 1, 2, 3].map((k) => sicht.getFloat64(o + k * 8, true));
    o += 32;
    const t = [0, 1, 2].map((k) => sicht.getFloat64(o + k * 8, true));
    o += 24;
    o += 4; // Kamerakennung
    let name = '';
    while (roh[o] !== 0) name += String.fromCharCode(roh[o++]);
    o++;
    const punkte = Number(sicht.getBigUint64(o, true));
    o += 8;
    const gesehen = [];
    if (mitSicht) {
      for (let k = 0; k < punkte; k++) {
        // Je Bildpunkt: zwei Doubles Bildkoordinate, dann die Kennung.
        const kennung = sicht.getBigUint64(o + k * BYTES_JE_PUNKT2D + 16, true);
        if (kennung !== UNGUELTIG) gesehen.push(Number(kennung));
      }
    }
    o += punkte * BYTES_JE_PUNKT2D;
    posen.push({ id, name, q, t, ...(mitSicht ? { gesehen } : {}) });
  }
  return posen;
}

/**
 * Wo die Kamera im Weltkoordinatensystem stand.
 *
 * COLMAP legt Drehung und Verschiebung so ab, dass ein Weltpunkt über
 * `R·x + t` in die Kamera kommt. Der Ursprung der Kamera ist also der Punkt,
 * der auf null abgebildet wird: `C = −Rᵀ·t`.
 */
export function kameraZentrum(q, t) {
  const [w, x, y, z] = q;
  // Rᵀ Zeile für Zeile — also die Spalten von R.
  const rt = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ];
  return rt.map((zeile) => -(zeile[0] * t[0] + zeile[1] * t[1] + zeile[2] * t[2]));
}

/** Median je Achse — ein Ausreißer unter den Posen soll nichts verschieben. */
export function medianPunkt(punkte) {
  if (punkte.length === 0) throw new Error('Kein Punkt, von dem ein Median zu bilden wäre.');
  return [0, 1, 2].map((achse) => {
    const werte = punkte.map((p) => p[achse]).sort((a, b) => a - b);
    return werte[Math.floor(werte.length / 2)];
  });
}

/**
 * Der Startblick: eine **echte** Aufnahmestelle, gerichtet auf die Mitte.
 *
 * Nicht der Mittelwert aller Stellen — der läge bei einer Umrundung genau im
 * Mittelpunkt, also mitten im Motiv. Genommen wird die Pose, die dem Median
 * aller Posen am nächsten liegt: dort ist tatsächlich einmal jemand gestanden.
 *
 * `kippen` spiegelt y und z, weil `szene-verkleinern --kippen` das mit den
 * Splats ebenso tut. Ohne diese Spiegelung zeigte der Blick unter die Szene.
 */
export function blickpunkt(posen, ziel, { kippen = true } = {}) {
  const zentren = posen.map((p) => kameraZentrum(p.q, p.t));
  const mitte = medianPunkt(zentren);
  const abstand = (p) => Math.hypot(p[0] - mitte[0], p[1] - mitte[1], p[2] - mitte[2]);
  let auge = zentren[0];
  let gewaehlt = 0;
  zentren.forEach((z, i) => {
    if (abstand(z) < abstand(auge)) {
      auge = z;
      gewaehlt = i;
    }
  });

  const spiegel = (p) => (kippen ? [p[0], -p[1], -p[2]] : p);
  return { auge: spiegel(auge), ziel: spiegel(ziel), pose: posen[gewaehlt] };
}

/**
 * Der Startblick für ein ganzes COLMAP-Modell, fertig für den Dateikopf.
 *
 * Gibt `null` zurück, wenn etwas fehlt oder schiefgeht. Ein fehlender
 * Startblick darf eine halbstündige Rekonstruktion nicht zunichtemachen — der
 * Betrachter rät dann eben wieder.
 */
export function startblickAusModell(modell, kippen = true) {
  const bilder = join(modell, 'images.bin');
  const punkte = join(modell, 'points3D.bin');
  if (!existsSync(bilder) || !existsSync(punkte)) return null;
  try {
    const posen = lesePosen(bilder, { mitSicht: true });
    if (posen.length === 0) return null;
    const alle = lesePunkte(readFileSync(punkte));
    const m = mittelpunkt(alle);
    const { auge, ziel, pose } = blickpunkt(posen, [m.x, m.y, m.z], { kippen });

    // **Das Ziel muss aus dem Blickfeld dieser einen Kamera kommen.** Der
    // Median der ganzen Wolke war beim Zimmer 36 Einheiten entfernt: die
    // Kamera stand richtig, schaute aber an allem vorbei auf ferne Reste, und
    // das Bild war brauner Matsch. Gemessen am 14.08.
    const nah = zielAusSicht(pose, alle);
    const endgueltig = nah ? (kippen ? [nah[0], -nah[1], -nah[2]] : nah) : ziel;
    return [...auge, ...endgueltig].map((v) => v.toFixed(4)).join(' ');
  } catch {
    return null;
  }
}

/** Der Median der 3D-Punkte, die genau dieses Bild sieht. */
export function zielAusSicht(pose, punkte) {
  if (!pose?.gesehen?.length) return null;
  const nachId = new Map(punkte.map((p) => [p.id, p]));
  const gesehen = pose.gesehen.map((id) => nachId.get(id)).filter(Boolean);
  if (gesehen.length === 0) return null;
  return medianPunkt(gesehen.map((p) => [p.x, p.y, p.z]));
}
