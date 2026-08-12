# Änderungen

Nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).
Versionierung nach [SemVer](https://semver.org/lang/de/).

## [0.2.1] — 2026-08-12

### Neu

- **`.splat`-Format wird gelesen** (32 Byte je Splat, Ausdehnung linear, Farbe und
  Drehung auf Bytes gestaucht). Die Oberfläche hat es vorher beworben, ohne es zu
  können — wer eine `.splat` ablegte, bekam „das ist keine .ply-Datei".
- **Formaterkennung über den Inhalt**, nicht über die Dateiendung. Eine umbenannte
  Datei funktioniert; die Endung dient nur noch der Fehlermeldung.
- **Vergleichstest beider Formate:** die Demo-Szene wird aus derselben Quelle in
  beide Formate geschrieben, und ein Test prüft, dass beide Parser dasselbe liefern.
  Das fängt genau die Fehler, die einzeln unauffällig bleiben — eine vergessene
  Exponentialfunktion, ein vertauschtes Quaternion, ein falscher Farbfaktor.
- Werden mehrere Dateien abgelegt, wird die genommen, die nach einer Szene aussieht.

### Behoben

- Der Ladebalken animierte `width` und erzwang damit bei jeder Fortschrittsmeldung eine
  neue Layout-Berechnung — ausgerechnet während geladen wird. Jetzt über `transform`.

## [0.2.0] — 2026-08-12

Aus dem Punktbetrachter wird ein echter Splat-Renderer mit Marke.

### Neu

- **Echte Gauss-Splat-Rasterung.** 3D-Kovarianz aus Skalierung und Drehung, Projektion
  in die Bildebene über eine Jacobi-Näherung, Kegelschnitt im Fragment-Shader,
  vormultipliziertes Alpha-Mischen. Der Rechenweg liegt zusätzlich als geprüfte
  TypeScript-Fassung vor (`src/math/covariance.ts`, ADR 0003).
- **Tiefensortierung** als Zählsortierung in einem eigenen Thread. Die Anzeige nutzt die
  zuletzt fertige Reihenfolge, damit die Bildrate nie an der Sortierung hängt (ADR 0002).
- **Lastregelung**: die Auflösung folgt der gemessenen Bildzeit.
- **Messwerte** in der Oberfläche: Bildrate, Bildzeit, Auflösung, Güte, Splat-Anzahl —
  und die Serverlast, die per Bauart null ist.
- **Eigene Dateien** per Ziehen-und-Ablegen oder Dateiwahl. Sie verlassen das Gerät nicht.
- **Steuerung**: Verschieben mit Umschalt, Tastatur (WASD und Pfeile), Zwei-Finger-Zoom,
  Nachlauf, langsames Umkreisen im Leerlauf (aus bei reduzierter Bewegung).
- **Startblick** passt sich der Szene an, getrennt nach Höhe und Breite.
- **Marke VOLU**: Zeichen, Farbwelt, Typografie, Oberfläche, Erklärtafel.
- **Sicherheitskopfzeilen** und eine Inhaltsrichtlinie ohne `unsafe-*`, die Verbindungen
  nach außen technisch ausschließt (ADR 0004).
- **Gehärteter Parser**: Grenzwerte gegen Speicherangriffe, Wertprüfung gegen `NaN`,
  `Infinity` und überlaufende Skalierungen. 12 Tests halten die Abwehr fest.
- **Prüfskript** `check:security`, das den Auslieferungsstand gegen das eigene
  Versprechen prüft und den Bau scheitern lässt. Gegengeprüft.
- **Handwerk**: ESLint (streng, mit Typprüfung), Prettier, GitHub-Actions-Kette,
  Größenbudget, `ARCHITECTURE.md`, `SECURITY.md`, `CONTRIBUTING.md`, vier ADRs.

### Geändert

- Splats werden nicht mehr als runde Punkte gezeichnet.
- **Der Tiefentest ist entfallen.** Bei undurchsichtigen Punkten war er richtig; bei
  durchsichtigen Splats übernimmt die Sortierung diese Aufgabe.
- Die Demo-Szene nutzt flache, gerichtete Splats — so sieht eine echte Rekonstruktion
  aus, und nur so lässt sich die Kovarianz-Projektion überhaupt beurteilen.

### Behoben

- Der Regler senkte die Auflösung nach einem einzelnen Aussetzer. Bildzeiten über 100 ms
  sind kein Messwert fürs Zeichnen, sondern ein unterbrochener Tab, und werden verworfen.

## [0.1.0] — 2026-08-12

Fundament (Plan A).

### Neu

- WebGPU-Anbindung mit benannten Fehlerfällen statt schwarzem Bild.
- Vektor- und Matrixrechnung mit WebGPU-Tiefenkonvention (0 … 1, nicht −1 … 1).
- Kamerazustand mit Umkreisen und begrenzter Neigung.
- Parser für 3D-Gauss-Splat-Dateien im `.ply`-Format.
- Darstellung als Punktwolke, Laden im Hintergrund mit Fortschritt.
