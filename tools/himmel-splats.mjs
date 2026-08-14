import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { himmelMaske } from './himmel.mjs';
import { lesePosen } from './posen.mjs';

/**
 * Findet die Splats, die aus jeder Sicht im Himmel liegen — und wirft sie
 * **nach** dem Training weg.
 *
 * **Der Zeitpunkt ist das Ganze.** Zwei frühere Versuche sind gemessen
 * gescheitert: die Startpunkte vorher zu begrenzen, und mit einer Himmelsmaske
 * zu trainieren. Der zweite machte es sogar deutlich schlechter, weil ein
 * maskierter Bereich **keine Strafe mehr trägt** — die Splats dort wachsen dann
 * unbeaufsichtigt zu Schlieren. Hinterher zu löschen kann dagegen nichts
 * verderben: das Training läuft unverändert, es wird nur weggenommen.
 *
 * **Und es zählt eine Menge, obwohl es fast nichts trifft.** Am Leuchtturm:
 *
 * | | |
 * | --- | --- |
 * | Anteil der Splats, die im Himmel liegen | 0,87 % |
 * | Anteil an der Gesamtfläche aller Splats | **14,8 %** |
 * | Schärfe vom Aufnahmestandort, vorher → nachher | **191,5 → 437,6** |
 *
 * Die Himmels-Splats sind rund zwanzigmal so groß wie der Durchschnitt. Wer sie
 * zählt, hält sie für einen Rundungsfehler; wer ihre Fläche misst, sieht den
 * Nebel, der über der ganzen Szene liegt. Genau dieser Irrtum ist am 14.08.
 * einmal passiert und steht deshalb hier.
 *
 * Gearbeitet wird ohne Zwischendateien: die Masken entstehen im Speicher aus
 * den Bildern, mit denen ohnehin trainiert wurde.
 */

/**
 * `cameras.bin`, nur der PINHOLE-Fall.
 *
 * Aufbau: 8 Byte Anzahl, dann je Kamera Kennung (4) und Modell (4), Breite und
 * Höhe als 64-Bit-Zahlen, dann die Parameter als Doubles.
 */
export function leseKamera(bytes) {
  const s = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const modell = s.getInt32(12, true);
  if (modell !== 1) {
    throw new Error(`Kameramodell ${modell} — hergeleitet ist nur PINHOLE (1).`);
  }
  return {
    breite: Number(s.getBigUint64(16, true)),
    hoehe: Number(s.getBigUint64(24, true)),
    fx: s.getFloat64(32, true),
    fy: s.getFloat64(40, true),
    cx: s.getFloat64(48, true),
    cy: s.getFloat64(56, true),
  };
}

/** Die Drehmatrix zu einem Quaternion (w,x,y,z), zeilenweise. */
export function drehung([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

/**
 * Wo landet ein Weltpunkt im Bild? `null`, wenn hinter der Kamera oder daneben.
 *
 * Die Weltkoordinate kommt über `R·p + t` in die Kamera; geteilt wird durch die
 * Tiefe, dann skaliert die Brennweite.
 */
export function projiziere(p, r, t, kamera) {
  const z = r[2][0] * p[0] + r[2][1] * p[1] + r[2][2] * p[2] + t[2];
  if (z <= 1e-6) return null;
  const x = r[0][0] * p[0] + r[0][1] * p[1] + r[0][2] * p[2] + t[0];
  const y = r[1][0] * p[0] + r[1][1] * p[1] + r[1][2] * p[2] + t[1];
  const u = Math.round((kamera.fx * x) / z + kamera.cx);
  const v = Math.round((kamera.fy * y) / z + kamera.cy);
  if (u < 0 || v < 0 || u >= kamera.breite || v >= kamera.hoehe) return null;
  return { u, v, tiefe: z };
}

/**
 * Zählt je Splat, in wie vielen Ansichten er zu sehen ist und in wie vielen
 * davon im Himmel — und gibt zurück, wer die Schwelle reißt.
 *
 * `hole(pose)` liefert die Maske eines Bildes oder `null`, wenn es keine gibt.
 * Als Rückruf, damit hier keine Dateien gelesen werden und die Rechnung prüfbar
 * bleibt.
 *
 * **Achtung auf die Konvention: hier ist ein Wert ungleich null Himmel.**
 * `himmelMaske` aus `himmel.mjs` macht es genau andersherum — dort ist 0 der
 * Himmel, weil Brush eine Maske so erwartet. Wer das verwechselt, löscht die
 * Szene und behält den Himmel; beim ersten Durchlauf fielen so 98 % der Splats.
 * `findeHimmelSplats` dreht deshalb um.
 */
export function himmelSplats({
  punkte,
  anzahl,
  posen,
  kamera,
  hole,
  anteil = 0.5,
  mindestens = 2,
}) {
  const himmel = new Int32Array(anzahl);
  // **Zwei Zähler, mit Absicht.** `gesehen` beantwortet „gibt es überhaupt ein
  // Bild, auf dem dieser Splat vorkommt"; `bewertet` nur „auf wie vielen davon
  // ließ sich Himmel oder nicht entscheiden". Ein Bild ohne Maske belegt den
  // Splat, darf aber das Himmelsverhältnis nicht verwässern — sonst rettet ein
  // fehlendes Bild Splats, die weg gehören.
  const gesehen = new Int32Array(anzahl);
  const bewertet = new Int32Array(anzahl);
  // Der **nächste** Standort, aus dem der Splat je zu sehen war. Aus ihm folgt,
  // wie groß er höchstens sein darf — siehe `nebelSplats`.
  const naechste = new Float64Array(anzahl).fill(Infinity);

  for (const pose of posen) {
    const maske = hole(pose);
    const r = drehung(pose.q);
    for (let i = 0; i < anzahl; i++) {
      const stelle = projiziere(punkte(i), r, pose.t, kamera);
      if (!stelle) continue;
      gesehen[i]++;
      if (stelle.tiefe < naechste[i]) naechste[i] = stelle.tiefe;
      if (!maske) continue;
      bewertet[i]++;
      if (maske[stelle.v * kamera.breite + stelle.u]) himmel[i]++;
    }
  }

  const imHimmel = new Set();
  const ohneBeleg = new Set();
  for (let i = 0; i < anzahl; i++) {
    if (gesehen[i] < mindestens) ohneBeleg.add(i);
    else if (bewertet[i] > 0 && himmel[i] / bewertet[i] >= anteil) imHimmel.add(i);
  }
  return { imHimmel, ohneBeleg, gesehen, naechste };
}

/**
 * Splats, die **größer sind, als ihre Beobachtung hergibt** — der Nebel.
 *
 * Eine echte Oberfläche ist klein gegen die Entfernung, aus der man sie sieht.
 * Ein Splat, dessen längster Halbmesser ein Zehntel seines nächsten
 * Beobachtungsabstands erreicht, überspannt rund sechs Grad des Blickfelds; das
 * ist keine Fläche mehr, das ist Dunst. Am Leuchtturm gemessen:
 *
 * | Grenze | entfernt | Schärfe | gefüllte Fläche |
 * | --- | --- | --- | --- |
 * | aus | – | 493 | 99,5 % |
 * | 0,20 | 0,05 % | 650 | 99,5 % |
 * | 0,10 | 0,19 % | 858 | 98,4 % |
 * | **0,05** | **0,66 %** | **1026** | **97,4 %** |
 * | 0,02 | 4,94 % | 1314 | 95,4 % |
 * | 0,01 | 17,2 % | 1774 | 92,9 % |
 * | 0,005 | 39,9 % | 3551 | **65,6 %** |
 *
 * **Die letzte Zeile ist eine Warnung, kein Erfolg.** Bei 0,005 ist der Turm
 * durchlöchert; die Schärfe steigt, weil Löcher Kanten sind. Das ist genau die
 * Schwäche des Maßes, die in `szene-vergleich.mts` steht — die gefüllte Fläche
 * ist der Wächter, nicht die Schärfe.
 *
 * Voreingestellt ist deshalb **0,05**: der größte Teil des Gewinns, weit weg
 * von der Kante. 0,02 misst besser und nimmt siebenmal so viel weg.
 *
 * Gemessen wird gegen den **nächsten** Standort, nicht den mittleren: das ist
 * die strengste Beobachtung, die es gibt, und damit die vorsichtigste Regel.
 * Wer nie gesehen wurde, fällt nicht hierunter — dafür gibt es `ohneBeleg`.
 *
 * **Ungeprüft bei Innenräumen.** Dort steht die Kamera nah an der Wand, und
 * eine echte Wandfläche kann das Verhältnis erreichen, ohne Nebel zu sein. Die
 * Zahlen oben stammen aus **einer** Außenaufnahme.
 */
export function nebelSplats({ groesste, naechste, anzahl, faktor = 0.05 }) {
  const weg = new Set();
  if (!faktor) return weg;
  for (let i = 0; i < anzahl; i++) {
    if (!Number.isFinite(naechste[i])) continue;
    if (groesste(i) / naechste[i] >= faktor) weg.add(i);
  }
  return weg;
}

/**
 * Dreht die Konvention um: aus „0 ist Himmel" wird „1 ist Himmel".
 *
 * Klingt nach einer Zeile, ist aber die Stelle, an der beim ersten Durchlauf
 * 98 % der Splats verschwanden — `himmelMaske` schreibt 0 für Himmel, weil
 * Brush eine Maske so erwartet, und `himmelSplats` liest ungleich null als
 * Himmel. Deshalb steht die Umkehr in einer eigenen, geprüften Funktion.
 */
export function alsHimmelEins(maske) {
  const gedreht = new Uint8Array(maske.length);
  for (let i = 0; i < maske.length; i++) gedreht[i] = maske[i] === 0 ? 1 : 0;
  return gedreht;
}

/**
 * Der ganze Vorgang für ein COLMAP-Modell samt seiner Bilder.
 *
 * `jede` überspringt Posen: benachbarte Bilder einer Umrundung zeigen fast
 * dasselbe, und jede fünfte reicht für die Frage „liegt der Splat im Himmel".
 * Das ist der Unterschied zwischen einer und fünf Minuten.
 *
 * Zurück kommen **zwei** Mengen, weil zwei verschiedene Dinge gemeint sind:
 * `imHimmel` ist belegt und gehört trotzdem nicht zur Szene, `ohneBeleg` ist
 * durch **zu wenige** Bilder gestützt. Am Leuchtturm sind das 0,11 % der
 * Splats ohne jede Ansicht — und 19,3 % ihrer Fläche.
 *
 * `mindestens` verlangt zwei Ansichten statt einer. **Aus einem einzigen Bild
 * ist keine Tiefe bestimmbar** — ein Splat, den nur eine Kamera je gesehen hat,
 * kann überall auf dem Sehstrahl liegen. Genau daraus entstehen die
 * ausgefransten Ränder, wo die Drohne nur einmal vorbeikam.
 */
export function findeHimmelSplats({
  punkte,
  groesste,
  anzahl,
  modell,
  bilderOrdner,
  jede = 5,
  anteil = 0.5,
  nebel = 0.05,
  mindestens = 2,
}) {
  const kamera = leseKamera(readFileSync(join(modell, 'cameras.bin')));
  const alle = lesePosen(join(modell, 'images.bin'));
  const posen = alle.filter((_, i) => i % jede === 0);
  const vorhanden = new Set(readdirSync(bilderOrdner));
  const ffmpeg = process.env.VOLU_FFMPEG ?? 'ffmpeg';

  const hole = (pose) => {
    if (!vorhanden.has(pose.name)) return null;
    const roh = spawnSync(
      ffmpeg,
      ...[
        [
          ...['-v', 'error', '-i', join(bilderOrdner, pose.name)],
          ...['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
        ],
        { maxBuffer: 512 * 1024 * 1024 },
      ],
    );
    if (roh.status !== 0) return null;
    return alsHimmelEins(himmelMaske(roh.stdout, kamera.breite, kamera.hoehe));
  };

  const { imHimmel, ohneBeleg, naechste } = himmelSplats({
    punkte,
    anzahl,
    posen,
    kamera,
    hole,
    anteil,
    mindestens,
  });
  return {
    imHimmel,
    ohneBeleg,
    imNebel: groesste ? nebelSplats({ groesste, naechste, anzahl, faktor: nebel }) : new Set(),
    ansichten: posen.length,
  };
}
