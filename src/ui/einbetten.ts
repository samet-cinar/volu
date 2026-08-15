/**
 * Der Einbett-Modus: dieselbe Seite, aber als Fenster in einer fremden Seite.
 *
 * **Wozu:** der Nutzen für eine Webagentur entsteht erst, wenn der Raum auf der
 * Seite des **Kunden** steht — beim Handwerker, beim Friseur, beim Hotel. Als
 * eigene Seite unter fremder Adresse ist es ein Spielzeug; als Fenster in der
 * bestehenden Seite ist es das, was die Seite verkauft.
 *
 * Was im Einbett-Modus verschwindet: alles, was zu **unserer** Seite gehört —
 * Werkzeugleiste, Erklärtafel, Messwerte, Ablagefläche für Dateien. Was bleibt:
 * die Szene, ein kleines Zeichen, und der Hinweis, wie man sich bewegt. Der
 * Besucher des Kunden soll den Raum sehen, nicht unsere Bedienoberfläche.
 *
 * Eingeschaltet über `?einbetten=1` in der Adresse. Bewusst ein Schalter und
 * kein eigener Bauwerk-Eintrag: es ist dieselbe Anwendung, dasselbe Bündel,
 * derselbe Prüfstand — nur weniger davon sichtbar.
 */

/** Liest den Schalter aus der Adresse. */
export function istEingebettet(suche: string): boolean {
  const p = new URLSearchParams(suche);
  const wert = p.get('einbetten');
  return wert !== null && wert !== '0' && wert !== 'false';
}

/**
 * Steckt die Seite tatsächlich in einem fremden Fenster?
 *
 * Wird **zusätzlich** zum Schalter geprüft, damit ein versehentlich
 * mitkopierter Parameter die Vollansicht nicht verstümmelt: wer die Adresse mit
 * `?einbetten=1` direkt öffnet, bekommt trotzdem die ganze Oberfläche.
 */
export function inFremdemFenster(fenster: { self: unknown; top: unknown }): boolean {
  return fenster.self !== fenster.top;
}
