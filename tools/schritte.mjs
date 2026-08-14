import { existsSync, mkdirSync, readdirSync, statSync, cpSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { bilderRate, bildpunkte, leseModellBericht, waehleAbgleich } from './kette.mjs';
import { begrenzeModell } from './begrenzen.mjs';

/**
 * Die drei Schritte, die fremde Programme aufrufen.
 *
 * Getrennt vom Treiber, weil der sonst über die eigene 300-Zeilen-Grenze wächst
 * — und weil die Schritte einzeln lesbar sein sollen: was jeder von ihnen tut,
 * steht in einer Funktion und nicht in einem durchlaufenden Skript.
 *
 * Alle drei bekommen einen **Werkzeugkasten** herein statt sich selbst zu
 * bedienen: `lauf` ruft ein Programm auf, `gefunden` sind die Pfade dorthin,
 * `sage` schreibt eine Zeile. Dadurch bleibt hier nichts stehen, was nur mit
 * echten Programmen zu haben wäre.
 */

const zahl = (n) => Number(n).toLocaleString('de-DE');

/**
 * Schritt 1: aus einem Video (oder einem Ordner voller Fotos) werden Bilder.
 *
 * Die Bilder werden **gleichmäßig über das ganze Video** verteilt genommen.
 * Nimmt man einfach die ersten n, hat man ein paar Sekunden aus einem
 * Blickwinkel statt einer Umrundung.
 */
export function gewinneBilder({ lauf, gefunden, sage }, { eingabe, bilderOrdner, anzahl, breite }) {
  // Schon zerlegt? Dann nicht noch einmal. Das macht die Voruntersuchung
  // (`--nur-posen`) erst nuetzlich: der zweite Aufruf setzt dort an, wo der
  // erste aufgehoert hat.
  const vorhanden = readdirSync(bilderOrdner);
  if (vorhanden.length >= 20) {
    sage(`  ${vorhanden.length} Bilder liegen schon da — uebersprungen.`);
    return vorhanden.length;
  }

  if (statSync(eingabe).isDirectory()) {
    for (const name of readdirSync(eingabe)) {
      if (!/\.(jpe?g|png)$/i.test(name)) continue;
      cpSync(join(eingabe, name), join(bilderOrdner, name));
    }
  } else {
    const roh = lauf(gefunden.ffprobe, [
      ...['-v', 'error', '-show_entries', 'format=duration'],
      ...['-of', 'csv=p=0', eingabe],
    ]);
    const dauer = Number(roh.trim());
    const rate = bilderRate(dauer, anzahl);
    const filter = breite ? `fps=${rate},scale=${breite}:-2` : `fps=${rate}`;
    sage(`  ${dauer.toFixed(1)} s Video, ${anzahl} Bilder → ${rate.toFixed(2)} Bilder/s`);
    lauf(gefunden.ffmpeg, [
      ...['-v', 'error', '-y', '-i', eingabe],
      ...['-vf', filter, '-q:v', '2', join(bilderOrdner, 'bild_%04d.jpg')],
    ]);
  }

  const dateien = readdirSync(bilderOrdner);
  if (dateien.length < 20) {
    throw new Error(
      `Nur ${dateien.length} Bilder — das reicht nicht. Für eine Umrundung sollten es\n` +
        'mindestens 100 sein, siehe docs/aufnehmen.md.',
    );
  }

  const masse = lauf(gefunden.ffprobe, [
    ...['-v', 'error', '-select_streams', 'v:0'],
    ...['-show_entries', 'stream=width,height'],
    ...['-of', 'csv=p=0:s=x', join(bilderOrdner, dateien[0])],
  ]).trim();
  const [bw, bh] = masse.split('x').map(Number);
  sage(
    `  ${zahl(dateien.length)} Bilder à ${masse} = ` +
      `${zahl(bildpunkte(dateien.length, bw, bh))} Bildpunkte`,
  );
  return dateien.length;
}

/** Schritt 2: COLMAP schätzt, wo die Kamera bei jedem Bild stand. */
export function schaetzePosen({ lauf, gefunden, sage }, { arbeit, bilderOrdner, anzahlBilder }) {
  const db = join(arbeit, 'db.db');
  const fertigesModell = join(arbeit, 'sparse', '0');
  if (existsSync(fertigesModell)) {
    sage('  Posen liegen schon da — uebersprungen.');
    berichteModell({ lauf, gefunden, sage }, fertigesModell, anzahlBilder);
    return fertigesModell;
  }

  const abgleich = waehleAbgleich(anzahlBilder);
  sage(`  Abgleich: ${abgleich}`);

  lauf(gefunden.colmap, [
    ...['feature_extractor', '--database_path', db, '--image_path', bilderOrdner],
    ...['--ImageReader.single_camera', '1', '--ImageReader.camera_model', 'PINHOLE'],
  ]);
  lauf(gefunden.colmap, [abgleich, '--database_path', db]);

  const sparse = join(arbeit, 'sparse');
  mkdirSync(sparse, { recursive: true });
  lauf(gefunden.colmap, [
    ...['mapper', '--database_path', db, '--image_path', bilderOrdner],
    ...['--output_path', sparse],
  ]);

  const modell = join(sparse, '0');
  if (!existsSync(modell)) {
    throw new Error(
      'COLMAP konnte kein Modell bauen. Das liegt fast immer an der Aufnahme:\n' +
        'zu schnell gefilmt, zu wenig Überlappung, oder etwas hat sich bewegt.\n' +
        'Siehe docs/aufnehmen.md.',
    );
  }

  berichteModell({ lauf, gefunden, sage }, modell, anzahlBilder);
  return modell;
}

/** Sagt, was COLMAP geschafft hat — und ob das reicht. */
function berichteModell({ lauf, gefunden, sage }, modell, anzahlBilder) {
  const bericht = leseModellBericht(lauf(gefunden.colmap, ['model_analyzer', '--path', modell]));
  if (bericht.bilder === null) {
    // Lieber zugeben, dass die Zahl fehlt, als eine falsche melden.
    sage('  (COLMAPs Bericht war nicht lesbar — das Modell steht trotzdem.)');
    return;
  }
  sage(
    `  ${zahl(bericht.bilder)} von ${zahl(anzahlBilder)} Bildern registriert, ` +
      `${zahl(bericht.punkte)} Punkte, Rückprojektion ${bericht.rueckprojektionPx} px`,
  );
  if (bericht.bilder < anzahlBilder * 0.8) {
    sage(
      '  ! Weniger als vier Fünftel der Bilder konnten eingeordnet werden.\n' +
        '    Das Ergebnis wird lückenhaft. Meist hilft langsamer filmen.',
    );
  }
  if (bericht.rueckprojektionPx !== null && bericht.rueckprojektionPx > 1) {
    sage(
      `  ! Rückprojektion ${bericht.rueckprojektionPx} px — über 1,0 heißt meist\n` +
        '    Bewegungsunschärfe. Langsamer schwenken, mehr Licht.',
    );
  }
}

/** Schritt 3: Brush rechnet aus Bildern und Posen die Splats. */
export function rechneSplats(
  { lauf, gefunden, sage },
  { arbeit, bilderOrdner, modell, schritte, shGrad, radius, himmel },
) {
  // Brush erwartet den COLMAP-Aufbau: `images/` neben `sparse/0/`.
  const datensatz = join(arbeit, 'datensatz');
  mkdirSync(join(datensatz, 'sparse', '0'), { recursive: true });
  cpSync(bilderOrdner, join(datensatz, 'images'), { recursive: true });

  // Beide Schalter sind gemessen wirkungslos bis schädlich. Sie bleiben, damit
  // die Messung nachvollziehbar ist — aber niemand soll sie versehentlich
  // benutzen und danach rätseln, warum das Ergebnis schlechter wurde.
  if (radius || himmel) {
    sage(
      '  ! Achtung: --radius und --himmel haben in der Messung vom 14.08. nichts\n' +
        '    gebracht (--himmel machte es deutlich schlechter). Der Himmel hält nur\n' +
        '    rund 1 % der Splats. Siehe docs/aufnehmen.md.',
    );
  }

  if (radius) {
    // Vorher begrenzen statt hinterher wegschneiden: was jenseits des Umkreises
    // liegt, soll gar nicht erst Splats verbrauchen.
    const b = begrenzeModell(modell, join(datensatz, 'sparse', '0'), radius);
    sage(
      `  Umkreis ${radius}× halber Abstand: ${zahl(b.nachher)} von ${zahl(b.vorher)} Punkten` +
        ` bleiben (Grenze ${b.grenze.toFixed(2)})`,
    );
  } else {
    cpSync(modell, join(datensatz, 'sparse', '0'), { recursive: true });
  }

  if (himmel) {
    // Den Himmel aus den Bildern nehmen, nicht aus den Startpunkten: Splats
    // wachsen dort, wo die Bilder es verlangen. Was maskiert ist, verlangt
    // nichts mehr.
    sage('  Himmelsmasken werden gebaut …');
    const hier = dirname(fileURLToPath(import.meta.url));
    const ausgabe = lauf(process.execPath, [
      ...[join(hier, 'himmel-masken.mjs'), join(datensatz, 'images'), join(datensatz, 'masks')],
      ...['--streng', String(himmel)],
    ]);
    // Nur die letzten beiden Zeilen: der Anteil und eine mögliche Warnung.
    const zeilen = ausgabe.trim().split(/\r?\n/);
    for (const zeile of zeilen.slice(-2)) sage(`  ${zeile.trim()}`);
  }

  const ergebnis = join(arbeit, 'ergebnis');
  mkdirSync(ergebnis, { recursive: true });
  sage(`  ${zahl(schritte)} Schritte, SH Grad ${shGrad} — das dauert einige Minuten.`);

  lauf(
    gefunden.brush_app,
    [
      ...[datensatz, '--total-steps', String(schritte), '--sh-degree', String(shGrad)],
      ...['--export-path', ergebnis, '--export-name', 'roh_{iter}.ply'],
      ...['--export-every', String(schritte), '--eval-split-every', '8'],
    ],
    false,
  );

  const roh = join(ergebnis, `roh_${String(schritte).padStart(5, '0')}.ply`);
  if (!existsSync(roh)) throw new Error(`Brush hat keine Datei geschrieben. Erwartet: ${roh}`);
  return roh;
}
