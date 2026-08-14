/**
 * Findet den Himmel in einem Bild und schreibt eine Maske dafür.
 *
 * **Warum das nötig ist:** eine Rekonstruktion im Freien steckt einen guten Teil
 * ihrer Splats in Wolken. Der Himmel hat keine Tiefe — er ist unendlich weit weg
 * und sieht aus jedem Blickwinkel gleich aus —, also kann die Rechnung dort
 * nichts lernen und füllt den Raum mit großen, fast durchsichtigen Flecken. Beim
 * Leuchtturm waren das die blauen Schlieren über dem Dschungel.
 *
 * Ein Versuch, das über die **Startpunkte** zu lösen, ist am 14.08. gemessen
 * gescheitert: Splats wachsen dort, wo die Bilder es verlangen, und der Himmel
 * verlangt es weiterhin. Man muss ihn aus den **Bildern** nehmen.
 *
 * **Das hier ist eine Faustregel, kein Modell.** Sie erkennt blauen Himmel und
 * helle Wolken zuverlässig und versagt bei allem anderen: grauer Himmel über
 * grauer Fassade, Innenräume, Sonnenuntergänge. Deshalb meldet sie, wie viel sie
 * maskiert hat — wer 90 % seines Bildes verliert, soll das erfahren und nicht
 * eine Stunde rechnen.
 *
 * Zwei Regeln, die zusammengehören:
 *
 * 1. **Farbe** — Himmel ist blaustichig und hell, Wolken sind hell und farblos.
 * 2. **Zusammenhang** — nur was vom oberen Bildrand aus erreichbar ist, gilt als
 *    Himmel. Ohne diese zweite Regel verschwindet jedes blaue Auto und jede
 *    weiße Wand mitten im Bild.
 */

/** Ist diese Farbe für sich genommen himmelverdächtig? */
export function himmelFarbe(r, g, b, streng = 1) {
  const hell = Math.max(r, g, b);
  const dunkel = Math.min(r, g, b);
  const saettigung = hell === 0 ? 0 : (hell - dunkel) / hell;

  // Blauer Himmel: blau deutlich über rot, und insgesamt hell.
  const blau = b > r + 12 * streng && b > 90;
  // Wolke oder Dunst: hell und fast farblos.
  const wolke = dunkel > 150 && saettigung < 0.15 * streng + 0.05;
  return blau || wolke;
}

/**
 * Baut die Maske: 0 wo Himmel ist, 255 sonst.
 *
 * Brush kopiert den **Rotkanal** der Maske in den Alphakanal des Bildes, und was
 * dort null ist, wird beim Training ignoriert.
 */
export function himmelMaske(rgb, breite, hoehe, { streng = 1, randTiefe = 1 } = {}) {
  const anzahl = breite * hoehe;
  const verdaechtig = new Uint8Array(anzahl);
  for (let i = 0; i < anzahl; i++) {
    verdaechtig[i] = himmelFarbe(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], streng) ? 1 : 0;
  }

  // Ansatzpunkte: die verdächtigen Bildpunkte in den obersten Zeilen.
  const maske = new Uint8Array(anzahl).fill(255);
  const stapel = [];
  for (let y = 0; y < Math.min(randTiefe, hoehe); y++) {
    for (let x = 0; x < breite; x++) {
      const i = y * breite + x;
      if (verdaechtig[i] && maske[i] === 255) {
        maske[i] = 0;
        stapel.push(i);
      }
    }
  }

  flute(stapel, verdaechtig, maske, breite, hoehe);
  return maske;
}

/**
 * Flutfüllung über die vier Nachbarn — nur zusammenhängender Himmel zählt.
 *
 * Ein eigener Stapel statt Rekursion: bei 1600×900 wäre der Aufrufstapel bei
 * einem wolkenlosen Himmel längst übergelaufen.
 */
function flute(stapel, verdaechtig, maske, breite, hoehe) {
  while (stapel.length > 0) {
    const i = stapel.pop();
    const x = i % breite;
    const y = (i / breite) | 0;
    const nachbarn = [
      x > 0 ? i - 1 : -1,
      x < breite - 1 ? i + 1 : -1,
      y > 0 ? i - breite : -1,
      y < hoehe - 1 ? i + breite : -1,
    ];
    for (const n of nachbarn) {
      if (n >= 0 && verdaechtig[n] && maske[n] === 255) {
        maske[n] = 0;
        stapel.push(n);
      }
    }
  }
}

/** Welcher Anteil des Bildes ist maskiert? */
export function anteilHimmel(maske) {
  let n = 0;
  for (const v of maske) if (v === 0) n++;
  return n / maske.length;
}
