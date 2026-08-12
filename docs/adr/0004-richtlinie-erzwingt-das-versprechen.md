# ADR 0004 — Das Datenschutz-Versprechen wird technisch erzwungen, nicht behauptet

**Datum:** 2026-08-12 · **Zustand:** angenommen

## Lage

VOLU verspricht: _deine Aufnahme verlässt dein Gerät nicht._ Dieses Versprechen ist der
einzige Grund, warum jemand eine Aufnahme seiner Wohnung oder seiner Werkstatt in eine
fremde Webseite zieht.

Ein solches Versprechen ist wertlos, wenn es nur in der Beschreibung steht. Jede
Analyse-Bibliothek, jede eingebundene Schriftart, jeder Fehlerbericht-Dienst würde es
brechen — meist ohne böse Absicht, einfach beim Weiterbauen.

## Entscheidung

Das Versprechen wird an drei Stellen erzwungen:

**1. Die Inhaltsrichtlinie verbietet es uns selbst.**
`connect-src 'self'` in `public/_headers`. Damit gibt es keinen Weg, Daten an eine
fremde Adresse zu senden — kein `fetch`, kein Bild-Pixel, kein WebSocket. Das gilt für
Angreifer und für uns gleichermaßen. Wollten wir später etwas messen, müssten wir diese
Zeile ändern, und das steht sichtbar in der Versionsgeschichte.

**2. Kein `unsafe-inline`, nirgends.**
Deshalb liegt die Gestaltung in `src/ui/shell.css` statt in einem `<style>`-Block.
Das ist der Grund für eine sonst unnötige Datei.

**3. Ein Prüfskript, das den Bau scheitern lässt.**
`scripts/check-security.mjs` untersucht den fertigen Auslieferungsstand auf eingebettete
Skripte, eingebettete Gestaltung, `style=`, `onclick=`, aufgeweichte Richtlinien und
Verweise auf fremde Adressen. Es läuft in `npm run verify` und in der Prüfkette.

Das Skript ist **gegengeprüft**: mit einem eingeschleusten `<style>` schlägt es an und
liefert Exit-Code 1. Ein Prüfskript, das nie fehlschlägt, prüft nichts.

## Folgen

- **Gut:** Das Versprechen kann nicht versehentlich gebrochen werden. Wer es brechen
  will, muss es in einem Commit sichtbar tun.
- **Schlecht:** Keine eingebundenen Schriftarten, keine fertige Fehlerberichterstattung,
  keine Nutzungsstatistik. Wir arbeiten mit den Schriften des Betriebssystems.
- **Zu beachten für Phase 1:** Sobald Aufnahmen veröffentlicht werden können, muss
  `frame-ancestors` geöffnet werden. Mit Bedacht, nicht auf `*`. Und die Einwilligung
  zur Weiterverwendung muss freiwillig, verständlich und widerrufbar sein — siehe
  `SECURITY.md`, Abschnitt 5.
