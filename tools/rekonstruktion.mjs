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
 * Aufruf und Schalter: `docs/aufnehmen.md`. Kurz:
 *   npm run rekonstruieren -- <video.mp4|bilderordner> --aus szene.ply
 *   npm run rekonstruieren -- --nur-pruefen
 *   npm run rekonstruieren -- video.mov --nur-posen   (Voruntersuchung, ~2 Minuten)
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname, basename, resolve } from 'node:path';
import { WERKZEUGE, findeWerkzeug } from './kette.mjs';
import { gewinneBilder, schaetzePosen, rechneSplats } from './schritte.mjs';
import { startblickAusModell } from './posen.mjs';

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

  /**
   * Ruft ein Programm auf und gibt **stdout und stderr zusammen** zurück.
   *
   * Das Zusammenlegen ist kein Detail: COLMAP schreibt seinen Bericht nach
   * stderr, nicht nach stdout. Wer nur stdout liest, bekommt eine leere
   * Zeichenkette, liest daraus „0 von 120 Bildern registriert" und meldet
   * einen Fehlschlag, während in Wahrheit alles gut ging. Genau so ist es
   * beim ersten vollständigen Durchlauf passiert.
   */
  const lauf = (befehl, argumente, still = true) => {
    const ergebnis = spawnSync(befehl, argumente, {
      encoding: 'utf8',
      stdio: still ? ['ignore', 'pipe', 'pipe'] : 'inherit',
      maxBuffer: 256 * 1024 * 1024,
    });
    if (ergebnis.error) throw ergebnis.error;
    if (ergebnis.status !== 0) {
      const fehler = new Error(`${befehl} endete mit Rückgabewert ${ergebnis.status}`);
      fehler.ausgabe = (ergebnis.stdout ?? '') + (ergebnis.stderr ?? '');
      throw fehler;
    }
    return still ? (ergebnis.stdout ?? '') + (ergebnis.stderr ?? '') : '';
  };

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

  // ---- 1 bis 3: die Schritte, die fremde Programme aufrufen ---------------
  const kasten = { lauf, gefunden, sage: (t) => console.log(t) };

  schritt(1, 'Bilder gewinnen');
  const anzahlBilder = gewinneBilder(kasten, {
    eingabe,
    bilderOrdner,
    anzahl: Number(wert('bilder', '240')),
    breite: wert('breite', null),
  });

  schritt(2, 'Kameraposen schätzen (COLMAP)');
  const modell = schaetzePosen(kasten, { arbeit, bilderOrdner, anzahlBilder });

  if (schalter('nur-posen')) {
    console.log(`
Voruntersuchung beendet - die Splats wurden bewusst nicht gerechnet.

  Taugt die Aufnahme? Zwei Zahlen entscheiden:
    - registrierte Bilder: unter vier Fuenfteln wird das Ergebnis lueckenhaft
    - Rueckprojektion: unter 0,7 px ist gut, ueber 1,0 px heisst Bewegungsunschaerfe

  Passt beides, denselben Aufruf ohne --nur-posen wiederholen. Die Bilder und
  Posen bleiben liegen, COLMAP laeuft dann nicht noch einmal.`);
    process.exit(0);
  }

  schritt(3, 'Splats rechnen (Brush)');
  /**
   * **Grad 0 als Voreinstellung — gegen die Intuition, aber gemessen.**
   *
   * Blickwinkelabhängige Farbe kostet je Splat 9 zusätzliche Zahlen, also 92
   * statt 56 Byte. Unter dem 24-MiB-Deckel fürs Veröffentlichen bedeutet das
   * 273.533 Splats mit Farbe gegen 449.380 ohne. Am Kinderzimmer verglichen,
   * beide aus demselben Blickwinkel: mit Farbe verschwimmt der Buchstaben-
   * teppich, ohne Farbe bleibt er lesbar (Schärfe 364 gegen 404).
   *
   * **Menge schlägt Farbe, solange Bytes knapp sind.** Wer den Deckel nicht
   * braucht — für den eigenen Rechner —, nimmt `--sh 1 --mib 200` und bekommt
   * beides.
   */
  const shGrad = wert('sh', '0');
  const roh = rechneSplats(kasten, {
    arbeit,
    bilderOrdner,
    modell,
    schritte: wert('schritte', '30000'),
    shGrad,
    radius: wert('radius', undefined) === undefined ? undefined : Number(wert('radius', '0')),
    himmel: schalter('himmel') ? Number(wert('streng', '1')) : undefined,
  });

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

  // Die Himmels-Splats fallen **nach** dem Training weg. Standardmäßig an: es
  // kostet eine Viertelminute und hat am Leuchtturm die Schärfe vom
  // Aufnahmestandort mehr als verdoppelt (191,5 → 437,9). Drinnen findet die
  // Regel ohnehin nichts und tut nichts. Siehe tools/himmel-splats.mjs.
  if (!schalter('himmel-behalten')) {
    verkleinernArgs.push('--himmel-weg', modell, '--bilder', bilderOrdner);
  }

  // Der Startblick aus den Kameraposen. Scheitert das, geht die Rekonstruktion
  // trotzdem weiter — der Betrachter rät dann wie bisher.
  const blick = startblickAusModell(modell, !schalter('kein-kippen'));
  if (blick) {
    verkleinernArgs.push('--blick', blick);
    console.log(`  Startblick aus den Aufnahmestellen: ${blick}`);
  }

  // Die Aufräum-Schalter gehören durchgereicht — sonst wirkt der Umkreis nur
  // beim Rechnen und nicht am Ergebnis.
  for (const name of ['beschneiden', 'nadeln']) {
    const v = wert(name, undefined);
    if (v !== undefined) verkleinernArgs.push(`--${name}`, v);
  }
  console.log(lauf('node', verkleinernArgs));

  // ---- 5. Ansehen ----------------------------------------------------------
  schritt(5, 'Vorschaubild');
  const vorschau = ausgabe.replace(/\.ply$/, '.png');
  try {
    console.log(
      // Nicht über npx: Node weigert sich seit Fassung 20, `.cmd`-Dateien ohne
      // Shell zu starten (EINVAL). `--import tsx` kommt ohne Umweg aus.
      lauf(process.execPath, [
        ...['--import', 'tsx', join(hier, 'szene-ansehen.mts')],
        ...[ausgabe, vorschau, '--breite', '720'],
      ]),
    );
  } catch (err) {
    console.log(`  (übersprungen: ${err instanceof Error ? err.message : String(err)})`);
  }

  console.log(`
FERTIG
  Szene:     ${ausgabe}
  Vorschau:  ${vorschau}
  Ansehen:   npm run dev, dann /?szene=<Adresse der Datei>
  Zwischenstände liegen in ${arbeit} und können gelöscht werden.`);
}
