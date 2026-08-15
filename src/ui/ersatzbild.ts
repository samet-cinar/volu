/**
 * Das Bild, das erscheint, wenn die Grafikkarte nicht mitspielt.
 *
 * **Warum das mehr ist als Höflichkeit:** eingebettet auf der Seite eines
 * Kunden darf nie ein schwarzer Kasten mit einer Fehlermeldung stehen. Ein
 * Besucher, dessen Browser kein WebGPU kann, weiß nicht, was WebGPU ist — er
 * sieht, dass die Seite des Betriebs kaputt ist. Das ist schlimmer, als gar
 * nichts anzubieten.
 *
 * Der Ausweg kostet nichts, weil er schon da ist: die Rekonstruktion legt neben
 * jede Szene ein Vorschaubild. `leuchtturm.ply` hat `leuchtturm.png` daneben
 * liegen. Fällt die Anzeige aus, tritt das Bild an ihre Stelle — der Besucher
 * sieht den Raum, nur eben unbeweglich.
 */

/**
 * Die Adresse des Vorschaubilds zu einer Szene.
 *
 * `null`, wenn sich keine ableiten lässt — dann bleibt es bei der Meldung.
 * Fragezeichen und Anker fallen weg, sonst zeigt der Verweis ins Leere.
 */
export function vorschauAdresse(szene: string | null): string | null {
  if (!szene) return null;
  const ohneAnhang = szene.split('#')[0].split('?')[0];
  if (!/\.(ply|splat)$/i.test(ohneAnhang)) return null;
  return ohneAnhang.replace(/\.(ply|splat)$/i, '.png');
}
