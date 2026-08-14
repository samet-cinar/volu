/**
 * Findet den Himmel in einem Bild und schreibt eine Maske dafür.
 *
 * **Diese Maske löst das Problem nicht, für das sie gebaut wurde. Sie wird für
 * die Rekonstruktion nicht mehr empfohlen.** Der Reihe nach:
 *
 * Die Annahme war, eine Rekonstruktion im Freien stecke einen guten Teil ihrer
 * Splats in den Himmel — er hat keine Tiefe, die Rechnung kann dort nichts
 * lernen, und die blauen Schlieren über dem Dschungel des Leuchtturms fielen
 * auf. Am 14.08. wurde nachgezählt statt weiter angenommen: jeder der 449.379
 * Splats in 40 Kameras projiziert. **1,05 % landen überhaupt je im Himmel,
 * 0,71 % in der Mehrheit ihrer Ansichten.** Ein Prozent.
 *
 * Vorher waren schon zwei Eingriffe gemessen gescheitert: die Startpunkte zu
 * begrenzen, und mit genau dieser Maske zu trainieren. Der zweite machte es
 * deutlich schlechter, weil ein maskierter Bereich **keine Strafe mehr trägt**
 * und die Splats dort unbeaufsichtigt zu Schlieren werden.
 *
 * Was hier steht, ist trotzdem richtig und getestet — nur eben nicht die
 * Antwort auf „warum ist die Szene matschig". Zwei Regeln, die zusammengehören:
 *
 * 1. **Farbe** — Himmel ist blaustichig und hell, Wolken sind hell und farblos.
 * 2. **Zusammenhang** — nur was vom oberen Bildrand aus erreichbar ist, gilt als
 *    Himmel. Ohne diese zweite Regel verschwindet jedes blaue Auto und jede
 *    weiße Wand mitten im Bild.
 *
 * **Eine Faustregel, kein Modell.** Sie versagt bei grauem Himmel über grauer
 * Fassade, in Innenräumen und bei Sonnenuntergängen, und meldet deshalb, wie
 * viel sie maskiert hat.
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
