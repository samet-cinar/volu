/**
 * Aus einem Video wird eine Szene: die ganze Kette in einem Befehl.
 *
 *   Video → Bilder → Kameraposen (COLMAP) → Splats (Brush) → verkleinern → VOLU
 *
 * **Warum das hier steht und nicht in einer Anleitung:** die Kette hat vier
 * Glieder, jedes mit eigenen Schaltern, und die Reihenfolge ist nicht raten.
 * Am 13.08. wurde sie einmal von Hand durchgerechnet; dabei sind drei Dinge
 * aufgefallen, die ein Mensch beim zweiten Mal wieder falsch machen würde:
 *
 * 1. **Eine Kreisbahn in einer Ebene ist ein entarteter Fall.** Zwei Höhen
 *    kosten nichts und lösen ihn. Das gilt beim Filmen genauso wie beim
 *    Rendern — siehe `docs/aufnehmen.md`.
 * 2. **Die Rekonstruktion kommt fast immer auf dem Kopf heraus**, weil COLMAP
 *    sein eigenes Weltkoordinatensystem setzt. `--kippen` ist der Normalfall,
 *    nicht die Ausnahme.
 * 3. **Es entscheidet die Menge an Bildpunkten, nicht die Rechenzeit.** Ein
 *    Versuch mit 120 Bildern à 800×600 ergab 37.899 Splats, derselbe mit
 *    240 à 1600×1200 ergab 381.676. Länger trainieren half nicht.
 *
 * Aufruf:
 *   npm run rekonstruieren -- <video.mp4|bilderordner> --aus szene.ply [Schalter]
 *
 * Schalter:
 *   --aus <datei>     Zieldatei (Vorgabe: <eingabe>.ply)
 *   --bilder <n>      wie viele Bilder aus dem Video (Vorgabe 240)
 *   --breite <px>     auf diese Breite skalieren (Vorgabe: Originalbreite)
 *   --schritte <n>    Trainingsschritte (Vorgabe 30000)
 *   --sh <0..3>       Grad der Kugelflächenfunktionen im Ergebnis (Vorgabe 1)
 *   --mib <n>         Obergrenze der Zieldatei (Vorgabe 24)
 *   --kein-kippen     nicht um 180 Grad kippen
 *   --arbeit <ordner> wo die Zwischenstände liegen (Vorgabe: neben der Ausgabe)
 *   --nur-pruefen     nur nachsehen, ob alle Werkzeuge da sind
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import {
  WERKZEUGE,
  findeWerkzeug,
  bilderRate,
  waehleAbgleich,
  leseModellBericht,
  bildpunkte,
} from './kette.mjs';

// ---- Ab hier wird die Kette tatsächlich ausgeführt -------------------------

const direktAufgerufen = process.argv[1]?.endsWith('rekonstruktion.mjs');
if (!direktAufgerufen) {
  // Beim Einbinden aus einem Test passiert nichts weiter.
} else {
  const args = process.argv.slice(2);
  const wert = (name, standard) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : standard;
  };
  const schalter = (name) => args.includes(`--${name}`);

  const lauf = (befehl, argumente, still = true) =>
    execFileSync(befehl, argumente, {
      encoding: 'utf8',
      stdio: still ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      maxBuffer: 64 * 1024 * 1024,
    });

  const werkzeugOrdner = wert('werkzeuge', process.env.VOLU_WERKZEUGE ?? null);
  const suche = (name) =>
    findeWerkzeug(name, {
      umgebung: process.env,
      ordner: werkzeugOrdner,
      istDatei: (p) => existsSync(p) && statSync(p).isFile(),
      unterordner: (d) => {
        try {
          return readdirSync(d, { withFileTypes: true })
            .filter((e) => e.isDirectory())
            .map((e) => e.name);
        } catch {
          return [];
        }
      },
      imPfad: (n) => {
        try {
          lauf(n, ['--version']);
          return n;
        } catch {
          try {
            lauf(n, ['-version']);
            return n;
          } catch {
            return null;
          }
        }
      },
    });

  const gefunden = {};
  const fehlen = [];
  for (const name of Object.keys(WERKZEUGE)) {
    const pfad = suche(name);
    if (pfad) gefunden[name] = pfad;
    else fehlen.push(name);
  }

  const zeigeWerkzeuge = () => {
    for (const [name, { zweck, woher }] of Object.entries(WERKZEUGE)) {
      const pfad = gefunden[name];
      console.log(`  ${pfad ? 'da  ' : 'FEHLT'} ${name.padEnd(10)} ${zweck}`);
      if (!pfad) console.log(`         → ${woher}`);
    }
    if (fehlen.length) {
      console.log(
        `\n  Liegen die Werkzeuge woanders: --werkzeuge <ordner> oder VOLU_WERKZEUGE setzen.\n` +
          `  Einzeln geht auch, etwa VOLU_COLMAP=D:\\colmap\\bin\\colmap.exe`,
      );
    }
  };

  if (schalter('nur-pruefen')) {
    console.log('Werkzeuge:');
    zeigeWerkzeuge();
    process.exit(fehlen.length ? 1 : 0);
  }

  const eingabe = args.find(
    (a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--'),
  );
  if (!eingabe) {
    console.error(
      'Aufruf: npm run rekonstruieren -- <video.mp4|bilderordner> --aus szene.ply\n' +
        '        npm run rekonstruieren -- --nur-pruefen',
    );
    process.exit(1);
  }
  if (!existsSync(eingabe)) {
    console.error(`"${eingabe}" gibt es nicht.`);
    process.exit(1);
  }
  if (fehlen.length) {
    console.error('Es fehlen Werkzeuge:\n');
    zeigeWerkzeuge();
    process.exit(1);
  }

  const ausgabe = resolve(wert('aus', eingabe.replace(/\.[^.]+$/, '') + '.ply'));
  const arbeit = resolve(
    wert('arbeit', join(dirname(ausgabe), basename(ausgabe, '.ply') + '.arbeit')),
  );
  const bilderOrdner = join(arbeit, 'images');
  mkdirSync(bilderOrdner, { recursive: true });

  const schritt = (nummer, text) => console.log(`\n=== ${nummer}/5 ${text} ===`);
  const zahl = (n) => Number(n).toLocaleString('de-DE');

  // ---- 1. Bilder ----------------------------------------------------------
  schritt(1, 'Bilder gewinnen');
  const istOrdner = statSync(eingabe).isDirectory();

  if (istOrdner) {
    for (const name of readdirSync(eingabe)) {
      if (/\.(jpe?g|png)$/i.test(name)) {
        lauf(gefunden.ffmpeg, [
          '-v',
          'error',
          '-y',
          '-i',
          join(eingabe, name),
          join(bilderOrdner, name),
        ]);
      }
    }
  } else {
    const dauer = Number(
      lauf(gefunden.ffprobe, [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        eingabe,
      ]).trim(),
    );
    const gewuenscht = Number(wert('bilder', '240'));
    const rate = bilderRate(dauer, gewuenscht);
    const breite = wert('breite', null);
    const filter = breite ? `fps=${rate},scale=${breite}:-2` : `fps=${rate}`;
    console.log(
      `  ${dauer.toFixed(1)} s Video, ${gewuenscht} Bilder → ${rate.toFixed(2)} Bilder/s`,
    );
    lauf(gefunden.ffmpeg, [
      '-v',
      'error',
      '-y',
      '-i',
      eingabe,
      '-vf',
      filter,
      '-q:v',
      '2',
      join(bilderOrdner, 'bild_%04d.jpg'),
    ]);
  }

  const anzahlBilder = readdirSync(bilderOrdner).length;
  if (anzahlBilder < 20) {
    console.error(
      `Nur ${anzahlBilder} Bilder — das reicht nicht. Für eine Umrundung sollten es\n` +
        'mindestens 100 sein, siehe docs/aufnehmen.md.',
    );
    process.exit(1);
  }
  const masse = lauf(gefunden.ffprobe, [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height',
    '-of',
    'csv=p=0:s=x',
    join(bilderOrdner, readdirSync(bilderOrdner)[0]),
  ]).trim();
  const [bw, bh] = masse.split('x').map(Number);
  console.log(
    `  ${zahl(anzahlBilder)} Bilder à ${masse} = ${zahl(bildpunkte(anzahlBilder, bw, bh))} Bildpunkte`,
  );

  // ---- 2. Kameraposen -----------------------------------------------------
  schritt(2, 'Kameraposen schätzen (COLMAP)');
  const db = join(arbeit, 'db.db');
  const abgleich = waehleAbgleich(anzahlBilder);
  console.log(`  Abgleich: ${abgleich}`);
  lauf(gefunden.colmap, [
    'feature_extractor',
    '--database_path',
    db,
    '--image_path',
    bilderOrdner,
    '--ImageReader.single_camera',
    '1',
    '--ImageReader.camera_model',
    'PINHOLE',
  ]);
  lauf(gefunden.colmap, [abgleich, '--database_path', db]);
  const sparse = join(arbeit, 'sparse');
  mkdirSync(sparse, { recursive: true });
  lauf(gefunden.colmap, [
    'mapper',
    '--database_path',
    db,
    '--image_path',
    bilderOrdner,
    '--output_path',
    sparse,
  ]);

  const modell = join(sparse, '0');
  if (!existsSync(modell)) {
    console.error(
      'COLMAP konnte kein Modell bauen. Das liegt fast immer an der Aufnahme:\n' +
        'zu schnell gefilmt, zu wenig Überlappung, oder etwas hat sich bewegt.\n' +
        'Siehe docs/aufnehmen.md.',
    );
    process.exit(1);
  }
  const bericht = leseModellBericht(lauf(gefunden.colmap, ['model_analyzer', '--path', modell]));
  console.log(
    `  ${zahl(bericht.bilder)} von ${zahl(anzahlBilder)} Bildern registriert, ` +
      `${zahl(bericht.punkte)} Punkte, Rückprojektion ${bericht.rueckprojektionPx} px`,
  );
  if (bericht.bilder < anzahlBilder * 0.8) {
    console.log(
      `  ! Weniger als vier Fünftel der Bilder konnten eingeordnet werden.\n` +
        `    Das Ergebnis wird lückenhaft. Meist hilft langsamer filmen.`,
    );
  }

  // ---- 3. Splats ----------------------------------------------------------
  schritt(3, 'Splats rechnen (Brush)');
  const datensatz = join(arbeit, 'datensatz');
  mkdirSync(join(datensatz, 'sparse', '0'), { recursive: true });
  lauf('node', [
    '-e',
    `const {cpSync}=require('fs');` +
      `cpSync(${JSON.stringify(bilderOrdner)}, ${JSON.stringify(join(datensatz, 'images'))}, {recursive:true});` +
      `cpSync(${JSON.stringify(modell)}, ${JSON.stringify(join(datensatz, 'sparse', '0'))}, {recursive:true});`,
  ]);

  const ergebnis = join(arbeit, 'ergebnis');
  mkdirSync(ergebnis, { recursive: true });
  const schritte = wert('schritte', '30000');
  const shGrad = wert('sh', '1');
  console.log(`  ${zahl(schritte)} Schritte, SH Grad ${shGrad} — das dauert einige Minuten.`);
  lauf(
    gefunden.brush_app,
    [
      datensatz,
      '--total-steps',
      schritte,
      '--sh-degree',
      shGrad,
      '--export-path',
      ergebnis,
      '--export-name',
      'roh_{iter}.ply',
      '--export-every',
      schritte,
      '--eval-split-every',
      '8',
    ],
    false,
  );

  const roh = join(ergebnis, `roh_${String(schritte).padStart(5, '0')}.ply`);
  if (!existsSync(roh)) {
    console.error(`Brush hat keine Datei geschrieben. Erwartet: ${roh}`);
    process.exit(1);
  }

  // ---- 4. Verkleinern und ausrichten ---------------------------------------
  schritt(4, 'Verkleinern und ausrichten');
  const hier = dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
  const verkleinernArgs = [
    join(hier, 'szene-verkleinern.mjs'),
    roh,
    '--aus',
    ausgabe,
    '--sh',
    shGrad,
    '--mib',
    wert('mib', '24'),
    '--quelle',
    `Rekonstruiert aus ${basename(eingabe)} mit COLMAP + Brush`,
  ];
  if (!schalter('kein-kippen')) verkleinernArgs.push('--kippen');
  console.log(lauf('node', verkleinernArgs));

  // ---- 5. Ansehen ----------------------------------------------------------
  schritt(5, 'Vorschaubild');
  const vorschau = ausgabe.replace(/\.ply$/, '.png');
  try {
    console.log(
      lauf('npx', ['tsx', join(hier, 'szene-ansehen.mts'), ausgabe, vorschau, '--breite', '720']),
    );
  } catch {
    console.log('  (übersprungen — tsx nicht verfügbar)');
  }

  console.log(`
FERTIG
  Szene:     ${ausgabe}
  Vorschau:  ${vorschau}
  Ansehen:   npm run dev, dann /?szene=<Adresse der Datei>
  Zwischenstände liegen in ${arbeit} und können gelöscht werden.`);
}
