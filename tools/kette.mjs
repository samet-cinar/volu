import { join } from 'node:path';

/**
 * Was man über die Rekonstruktionskette wissen muss — ohne sie auszuführen.
 *
 * Getrennt von `rekonstruktion.mjs`, weil das die prüfbaren Teile sind: welche
 * Werkzeuge es braucht und wo sie liegen könnten, wie viele Bilder aus einem
 * Video zu holen sind, welcher Abgleich zu wie vielen Bildern passt, und wie
 * COLMAPs Bericht zu lesen ist. Der Treiber daneben ruft nur noch Programme
 * auf — und Programmaufrufe prüft man nicht in Tests, sondern indem man sie
 * laufen lässt.
 */

/** Werkzeuge, die nicht im Projekt liegen können — zu groß, fremde Lizenz. */
export const WERKZEUGE = {
  ffmpeg: {
    zweck: 'Video in Einzelbilder zerlegen',
    woher: 'https://ffmpeg.org/download.html',
  },
  ffprobe: {
    zweck: 'Länge und Auflösung des Videos lesen',
    woher: 'https://ffmpeg.org/download.html',
  },
  colmap: {
    zweck: 'Kameraposen aus den Bildern schätzen',
    woher: 'https://github.com/colmap/colmap/releases (Fassung mit CUDA)',
  },
  brush_app: {
    zweck: 'Splats aus den Bildern und Posen rechnen',
    woher: 'https://github.com/ArthurBrussee/brush/releases',
  },
};

/**
 * Sucht ein Werkzeug: erst über die Umgebungsvariable, dann im Werkzeugordner,
 * dann im Suchpfad.
 *
 * Rein bis auf die übergebenen Prüfungen — dadurch prüfbar.
 *
 * `istDatei` muss wirklich **Datei** prüfen, nicht bloß Vorhandensein: der
 * Werkzeugordner enthält ein Verzeichnis `colmap/`, und `existsSync` sagt dazu
 * ja. Der erste Durchlauf hat genau deshalb versucht, ein Verzeichnis
 * auszuführen.
 */
export function findeWerkzeug(
  name,
  { umgebung = {}, ordner = null, istDatei, imPfad, unterordner = () => [] },
) {
  const ausUmgebung = umgebung[`VOLU_${name.toUpperCase()}`];
  if (ausUmgebung) {
    if (!istDatei(ausUmgebung)) {
      throw new Error(
        `VOLU_${name.toUpperCase()} zeigt auf "${ausUmgebung}", dort liegt aber nichts.`,
      );
    }
    return ausUmgebung;
  }

  if (ordner) {
    // Auch **eine Ebene tiefer** nachsehen, und zwar in jedem Unterordner:
    // entpackte Programme heißen selten so wie ihre ausführbare Datei. Brush
    // etwa liegt in `brush/`, das Programm heißt `brush_app.exe` — beim ersten
    // Lauf genau daran gescheitert.
    const stellen = [
      join(ordner, `${name}.exe`),
      join(ordner, name),
      join(ordner, 'bin', `${name}.exe`),
    ];
    for (const unter of unterordner(ordner)) {
      stellen.push(join(ordner, unter, `${name}.exe`), join(ordner, unter, 'bin', `${name}.exe`));
    }
    for (const kandidat of stellen) {
      if (istDatei(kandidat)) return kandidat;
    }
  }

  const gefunden = imPfad(name);
  if (gefunden) return gefunden;
  return null;
}

/**
 * Wie oft je Sekunde ein Bild genommen wird, damit am Ende `anzahl` Bilder
 * gleichmäßig über das ganze Video verteilt herauskommen.
 *
 * Gleichmäßig ist wichtig: nimmt man einfach die ersten n Bilder, hat man ein
 * paar Sekunden Video aus einem Blickwinkel und keine Rundumsicht.
 */
export function bilderRate(dauerSekunden, anzahl) {
  if (!(dauerSekunden > 0) || !(anzahl > 0)) return 1;
  return anzahl / dauerSekunden;
}

/**
 * Welcher Abgleich zwischen den Bildern?
 *
 * `exhaustive` vergleicht jedes Bild mit jedem — n²/2 Paare, dafür findet es
 * auch den Ringschluss am Ende einer Umrundung zuverlässig. Ab ein paar hundert
 * Bildern wird das zäh; dann ist `sequential` richtig, das nur benachbarte
 * Bilder vergleicht. Bei einem Video aus einer durchgehenden Fahrt ist die
 * Nachbarschaft in der Datei auch die räumliche.
 */
export function waehleAbgleich(anzahlBilder, grenze = 400) {
  return anzahlBilder <= grenze ? 'exhaustive_matcher' : 'sequential_matcher';
}

/** Liest die Zahlen aus der Ausgabe von `colmap model_analyzer`. */
export function leseModellBericht(text) {
  const zahl = (muster) => {
    const treffer = muster.exec(text);
    return treffer ? Number(treffer[1].replace(/,/g, '')) : null;
  };
  return {
    bilder: zahl(/Registered images:\s*([\d,]+)/),
    punkte: zahl(/Points:\s*([\d,]+)/),
    beobachtungen: zahl(/Observations:\s*([\d,]+)/),
    rueckprojektionPx: zahl(/Mean reprojection error:\s*([\d.]+)/),
  };
}

/**
 * Wie viel Information trägt die Eingabe?
 *
 * Die Zahl, die am 13.08. alles erklärt hat: 120 Bilder à 800×600 sind
 * 58 Millionen Bildpunkte, die Vorlage-Aufnahme hatte 19,4 Milliarden. Wer sie
 * vorher sieht, spart sich einen Durchlauf.
 */
export function bildpunkte(anzahl, breite, hoehe) {
  return anzahl * breite * hoehe;
}
