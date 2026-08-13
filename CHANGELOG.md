# Änderungen

Nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).
Versionierung nach [SemVer](https://semver.org/lang/de/).

## [0.5.1] — 2026-08-13

### Neu

- **Stand-Bildschirm** unter `/stand/` im Entwicklungsserver: Fortschritt je Phase,
  gemessene Zahlen, offene Punkte mit Zuständigkeit, die letzten Commits — und die
  **laufende Szene** gleich daneben im Rahmen. Die Seite lädt sich alle fünf
  Sekunden neu.
- `npm run stand` erzeugt die Daten dafür aus Git, `package.json` und einem echten
  Testlauf. Nur was sich nicht messen lässt (Phasen, offene Punkte), steht von Hand
  in `stand/fortschritt.json`.

Wie die Prüfseite liegt auch der Stand-Bildschirm außerhalb des Auslieferungsstandes:
`dist/` enthält acht Dateien, keine davon gehört dazu.

## [0.5.0] — 2026-08-13

### Neu

- **Gleichheitsprüfung: Shader gegen Referenz-Renderer.** `pruefung/gpu.html`
  zeichnet dieselbe Szene aus demselben Blickwinkel auf der Grafikkarte und
  vergleicht das Ergebnis mit dem Bild des Referenz-Renderers.
  **Gemessen: größter Unterschied 9 von 255** — die beiden Fassungen des
  Rechenwegs stimmen überein. Damit ist der offene Punkt aus ADR 0003 geschlossen.
  Die Seite ist nur im Entwicklungsserver erreichbar; `dist/` enthält sie nicht.
- **Bildrückgabe von der Grafikkarte** (`renderer.capture`). Nebenbei die
  Grundlage für ein späteres „Bild speichern".

### Bemerkenswert

Zwei Fallen bei der Bildrückgabe, beide im Code ausgeschrieben:

- `getCurrentTexture()` liefert bei **jedem** Aufruf eine neue Textur. Die Kopie
  muss im selben Befehlsblock stehen wie das Zeichnen — sonst kopiert man eine
  frische, leere Textur und bekommt ein schwarzes Bild.
- `requestAnimationFrame` wird in einem Tab, der nicht im Vordergrund liegt, auf
  nahezu null gedrosselt. Die Prüfung wartet deshalb auf
  `queue.onSubmittedWorkDone()` statt auf das nächste Bild.

## [0.4.1] — 2026-08-13

### Behoben

- **Auf einer echten Grafikkarte blieb das Bild schwarz.** Der Uniform-Block war
  176 Byte groß, die Struktur im Shader verlangte 192 — ein abschließendes
  `vec3u` erzwingt eine 16-Byte-Ausrichtung. WebGPU lehnt die Bindung in so einem
  Fall **stumm** ab: keine Ausnahme, kein Eintrag in der Konsole, nur ein
  schwarzes Bild. Gefunden bei der ersten Prüfung auf echter Hardware.
- **Fehler der Grafikkarte werden nicht mehr verschluckt.** `uncapturederror`
  wird abgefangen, in die Konsole geschrieben und in der Oberfläche angezeigt.
  Genau das hätte den Fehler oben sofort sichtbar gemacht.

### Neu

- **Der Shader-Test vergleicht die Blockgröße** mit `src/gpu/uniformLayout.ts`.
  Gegengeprüft: mit dem alten `vec3u` schlägt er an („expected 192 to be 176").
- Die Belegung des Blocks liegt jetzt als eigene, dokumentierte Datei vor.

### Gemessen

Erste Prüfung auf echter Hardware: **250.000 Splats bei ~195 Bildern pro Sekunde**,
5,0 ms Bildzeit, 1920×937 bei voller Güte, Kugelflächenfunktionen Grad 1 aktiv.
Das Glanzlicht wandert beim Drehen sichtbar mit.

## [0.4.0] — 2026-08-13

### Neu

- **Referenz-Renderer auf dem Hauptprozessor** (`src/render/reference.ts`). Er geht
  denselben Weg wie der Shader — Kovarianz, Projektion, Kegelschnitt, Sortierung,
  Mischen — nur langsam und in TypeScript. Damit entsteht ohne Grafikkarte ein
  vollständiges Bild.
- **Vergleichsbildprüfung.** Das erzeugte Bild wird gegen ein eingechecktes PNG
  geprüft. Weicht es ab, wird das tatsächliche Bild danebengelegt, damit man beide
  ansehen kann. Schließt den offenen Punkt aus ADR 0003.
- **Eigener PNG-Schreiber und -Leser** (`src/render/png.ts`, gut 100 Zeilen auf
  `zlib`). Eine Abhängigkeit dafür wäre ein schlechter Tausch, und ein
  Vergleichsbild soll man ansehen können, ohne ein Werkzeug zu installieren.
- Ein Test belegt, dass die blickwinkelabhängige Farbe tatsächlich wirkt: dieselbe
  Szene mit und ohne Kugelflächenfunktionen ergibt sichtbar verschiedene Bilder.

### Behoben

- **Die Demo-Szene war nicht reproduzierbar.** Sie nutzte `Math.random()`, also
  entstand bei jedem Lauf eine andere Szene — ein Vergleichsbild dagegen wäre
  wertlos gewesen. Jetzt mit festem Zufallskeim (Mulberry32); zwei Läufe liefern
  Byte für Byte dieselbe Datei.

## [0.3.0] — 2026-08-13

### Neu

- **Kugelflächenfunktionen bis Grad 3.** Die Farbe eines Splats hängt jetzt vom
  Blickwinkel ab: Glanzlichter wandern mit, statt aufgemalt zu sein. Das ist bei
  echten Aufnahmen der sichtbare Unterschied zwischen matt und lackiert.
  Der Rechenweg liegt wie die Kovarianz zweimal vor — geprüft in `src/math/sh.ts`,
  schnell in `splats.wgsl` (ADR 0003).
- **Umsortierung beim Lesen**: die Datei ordnet die Koeffizienten nach Kanal, wir
  nach Koeffizient, damit der Shader die drei Kanäle in einem Zug liest. Sieben
  Tests halten das fest — genau hier verdreht man etwas.
- **Speicherbudget für die Koeffizienten.** Grad 3 belegt 180 Byte je Splat; bei
  zwei Millionen Splats wären das 360 MB. Reicht es nicht, wird der Grad gesenkt
  statt den Ladevorgang scheitern zu lassen.
- **Die Speichergrenzen der Grafikkarte werden angehoben**, soweit das Gerät es
  zulässt. WebGPU deckelt einen Block sonst auf 128 MiB.
- Die Messwerte zeigen den Grad an, die Erklärtafel erklärt ihn.
- Die Demo-Szene hat ein wanderndes Glanzlicht auf dem Torus — sonst ließe sich
  nicht beurteilen, ob die Auswertung stimmt.
- **Die Shader werden in der Prüfkette eingelesen.** Ein Shader wird sonst erst
  beim Öffnen der Seite übersetzt; ein Tippfehler fällt also erst dem Nutzer auf.
  Der Test liest alle `.wgsl`-Dateien mit einem echten WGSL-Parser und prüft
  zusätzlich, dass die Bindungsnummern zu `renderer.ts` passen. Gegengeprüft.

### Behoben

- **Der Shader hätte sich nicht übersetzen lassen.** WGSL erlaubt kein dynamisches
  Indizieren eines mit `let` erzeugten Feldes; die Gewichte der Bänder lagen genau
  so vor. Gefunden beim erneuten Lesen, bevor es jemand gesehen hat — der neue
  Shader-Test fängt diese Art Fehler ab jetzt selbst.
- `points.wgsl` entfernt: der Punkt-Shader aus der ersten Fassung wurde seit der
  Splat-Rasterung nicht mehr benutzt.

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
