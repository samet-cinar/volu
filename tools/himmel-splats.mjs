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
export function himmelSplats({ punkte, anzahl, posen, kamera, hole, anteil = 0.5 }) {
  const himmel = new Int32Array(anzahl);
  const gesehen = new Int32Array(anzahl);

  for (const pose of posen) {
    const maske = hole(pose);
    if (!maske) continue;
    const r = drehung(pose.q);
    for (let i = 0; i < anzahl; i++) {
      const stelle = projiziere(punkte(i), r, pose.t, kamera);
      if (!stelle) continue;
      gesehen[i]++;
      if (maske[stelle.v * kamera.breite + stelle.u]) himmel[i]++;
    }
  }

  const weg = new Set();
  for (let i = 0; i < anzahl; i++) {
    if (gesehen[i] > 0 && himmel[i] / gesehen[i] >= anteil) weg.add(i);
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
 */
export function findeHimmelSplats({
  punkte,
  anzahl,
  modell,
  bilderOrdner,
  jede = 5,
  anteil = 0.5,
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

  return {
    weg: himmelSplats({ punkte, anzahl, posen, kamera, hole, anteil }),
    ansichten: posen.length,
  };
}
