<div align="center">

# VOLU

**Räume, gerechnet auf deinem Gerät.**

Begehbare 3D-Aufnahmen im Browser — ohne Upload, ohne Konto, ohne Server.

[Architektur](ARCHITECTURE.md) · [Sicherheit](SECURITY.md) · [Mitarbeiten](CONTRIBUTING.md) · [Entscheidungen](docs/adr/) · [Änderungen](CHANGELOG.md)

</div>

---

## Was das ist

Eine Szene aus **3D-Gauss-Splats**: statt Dreiecken besteht sie aus Millionen weicher,
gerichteter Farbflecken, jeder mit Lage, Ausdehnung, Drehung und Deckkraft. Du fliegst
mit Maus oder Finger hindurch.

Das Besondere ist nicht, dass es läuft. Das Besondere ist, **wo** es läuft: vollständig
auf der Grafikkarte des Besuchers. Keine Datei wird hochgeladen, kein Server rechnet
mit, und die Seite kann gar keine Verbindung nach außen aufbauen — das verbietet ihre
eigene Inhaltsrichtlinie.

**Grenzkosten pro Besucher: null.** Auch bei hunderttausend an einem Tag.

Gemessen am 13.08.2026: **250.000 Splats bei 278 Bildern pro Sekunde**.
Bei **zwei Millionen** Splats sind es 43 Bilder/s in voller Auflösung — dorthin, wo
es reicht, regelt die Lastregelung von selbst. Sortiert wird auf der Grafikkarte, im
selben Befehlsblock wie das Bild ([ADR 0006](docs/adr/0006-sortierung-auf-der-grafikkarte.md)).

> **Stand:** Phase 0. Der Renderer zeigt fertige Aufnahmen. Die Rekonstruktion aus einem
> Handyvideo ist Phase 1 und 2 und noch nicht gebaut.

## Warum es das gibt

Splats im Browser **anzuzeigen** ist gelöstes Gebiet — SuperSplat, Gauzilla und andere
tun das seit Jahren, quelloffen und gut.

Splats **auszurechnen** macht fast jedes bekannte Werkzeug auf einem Server: Room360,
vid2scene, Pocket 3D AI, Pixal3D — alle laden das Video hoch.

Fast jedes. [Brush](https://github.com/ArthurBrussee/brush) trainiert Splats bereits im
Browser, quelloffen und gut. **Aber es braucht fertige Kameraposen und frisst kein
Video.** Genau dort liegt die Lücke, und sie ist damit schärfer als anfangs gedacht:

| Schritt                                     | Zustand                                  |
| ------------------------------------------- | ---------------------------------------- |
| Video → Kameraposen (Struktur aus Bewegung) | **offen** — hier liegt die Wette         |
| Posen → Splats (Optimierung)                | **gelöst** — Brush, im Browser lauffähig |

Rechnet das Gerät des Besuchers, kostet Reichweite nichts. Die Begründung steht in
`docs/superpowers/specs/2026-08-12-splat-renderer-design.md`, die Korrektur daran in
[ADR 0005](docs/adr/0005-die-luecke-ist-die-posenschaetzung.md).

## Loslegen

```bash
npm ci
npm run dev
```

Die Aufnahme liegt im Projekt (`public/scene.ply`, 24 MiB) — ein frischer Klon zeigt
sofort etwas Echtes. Ihre Herkunft steht unter [Die Aufnahme](#die-aufnahme).

Voraussetzung: Node ≥ 20.19 und ein Browser mit WebGPU (Chrome, Edge, Firefox oder
Safari in aktueller Fassung). Fehlt WebGPU, sagt die Seite es in einem klaren Satz.

**Eigene Aufnahme ansehen:** eine `.ply` oder `.splat` einfach ins Fenster ziehen. Sie
wird im Tab gelesen und verlässt das Gerät nicht. Über das Format entscheidet der
**Inhalt**, nicht die Dateiendung — eine umbenannte Datei funktioniert trotzdem.

## Befehle

| Befehl                      | Zweck                                                                   |
| --------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`               | Entwicklungsserver                                                      |
| `npm run verify`            | **die ganze Kette**: Format, Linter, Typen, Bau, Tests, Sicherheit      |
| `npm test`                  | 221 Tests, unter einer Sekunde, ohne Browser                            |
| `npm run build`             | Typprüfung und Auslieferungsstand nach `dist/`                          |
| `npm run check:security`    | prüft `dist/` gegen das eigene Sicherheitsversprechen                   |
| `npm run check:grenzen`     | prüft `dist/` gegen die Grenzen der Veröffentlichung                    |
| `npm run deploy`            | veröffentlicht `dist/` (braucht Anmeldung, siehe unten)                 |
| `npm run scene:demo`        | erzeugte Prüfszene neu bauen (nach `pruefung/szenen/`)                  |
| `npm run szene:verkleinern` | echte Aufnahme unter die 25-MiB-Grenze drücken, optional kippen         |
| `npm run szene:ansehen`     | Szene ohne Browser und ohne Grafikkarte in ein PNG rendern              |
| `npm run szene:umrundung`   | Umrundung als Bildfolge **und Video**, mit Wahrheit der Kameraposen     |
| `npm run rekonstruieren`    | **eigenes Video → eigene Szene** (siehe [Aufnehmen](docs/aufnehmen.md)) |
| `npm run stand`             | Stand-Daten aus Git, Version und Testlauf erzeugen                      |
| `/stand/`                   | im Entwicklungsserver: **Stand-Bildschirm** mit laufender Szene         |
| `/pruefung/gpu.html`        | im Entwicklungsserver: Shader gegen Referenz-Renderer messen            |
| `/pruefung/sortierung.html` | im Entwicklungsserver: Sortierung der Grafikkarte nachrechnen           |

## Steuerung

| Eingabe                                                  | Wirkung                 |
| -------------------------------------------------------- | ----------------------- |
| Ziehen                                                   | drehen                  |
| Umschalt + Ziehen, mittlere Maustaste                    | verschieben             |
| Rad, zwei Finger, <kbd>+</kbd> <kbd>−</kbd>              | näher, weiter           |
| <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, Pfeile | umkreisen               |
| Datei ins Fenster ziehen                                 | eigene Aufnahme ansehen |

## Aufbau

```
src/math/     Vektoren, Matrizen, Kovarianz          ohne Grafikkarte prüfbar
src/camera/   Zustand, Bewegung, Eingabe, Ausschnitt   ohne Grafikkarte prüfbar
src/scene/    Dateiformat, Grenzwerte, Sortierung     ohne Grafikkarte prüfbar
src/ui/       Zustände, Messwerte, Gestaltung         ohne Grafikkarte prüfbar
src/render/   Referenz-Renderer, PNG (nur fuer Tests)  ohne Grafikkarte pruefbar
src/gpu/      Anbindung, Pipeline, Shader, Regler     braucht eine Grafikkarte
```

Der Leitgedanke: **alles, was ohne Grafikkarte auskommt, ist eine reine Funktion und hat
einen Test.** Deshalb laufen 221 Tests in unter einer Sekunde in Node, ganz ohne Browser.
Näheres in [ARCHITECTURE.md](ARCHITECTURE.md).

## Die Aufnahme

![Die Demo-Aufnahme: ein Kaktus im Terrakottatopf](docs/bilder/kaktus-cc0.png)

Ein Kaktus, aufgenommen von **steam studio / 3D SCAN STUDIO iris** (Tokio) aus 427 Fotos
einer Nikon Z7II, gerechnet mit Postshot v0.5.250 über 30.000 Schritte. Veröffentlicht
unter **CC0** — kommerziell und nichtkommerziell frei, ohne Auflagen. Das Studio bittet
um die Nennung von <https://www.steam-studio.jp>; sie steht in der Seite selbst, in
diesem README und als Kommentar im Dateikopf der `.ply`.

Zwei Eingriffe, beide nachvollziehbar im Kopf der Datei:

- **Kugelflächenfunktionen entfernt** — aus 101,8 MiB werden 24,0 MiB, und von 452.451
  Splats bleiben **449.377**. Die Farbe wandert dadurch nicht mehr mit dem Blickwinkel.
  Das war eine gemessene Entscheidung, keine bequeme: bei gleicher Dateigröße lagen
  449.377 Splats **ohne** Glanz näher an der bestmöglichen Fassung (452.451 Splats mit
  Glanz, 39,7 MiB) als 273.533 Splats **mit** Glanz — größte Abweichung 31 gegen 96 von 255. Auf mattem Ton und wolligen Stacheln trägt der Blickwinkel wenig bei, die Anzahl
  dagegen viel.
- **Um 180 Grad gekippt** — die Aufnahme kam auf dem Kopf aus Postshot: Topf oben,
  Pflanze unten. Mitgedreht werden Lage, Drehung **und** Kugelflächenfunktionen; ein
  Bildvergleich in `test/verkleinern.test.ts` beweist es.

Beides macht `npm run szene:verkleinern` (siehe Befehle). Eigene Aufnahmen gehen genauso.

## Veröffentlichen

```bash
npm run verify     # muss durchlaufen — sonst nicht veröffentlichen
npm run deploy
```

Zwei Dinge, die dabei schon Zeit gekostet haben und deshalb hier stehen:

- **`--branch main` ist nicht optional.** Ohne das Kennzeichen landet der Stand auf
  einer Vorschau-Adresse statt auf der Produktionsdomain. Die Ausgabe sieht in beiden
  Fällen nach Erfolg aus. Der Befehl in `package.json` hat es fest eingebaut — wer ihn
  von Hand tippt, vergisst es. Danach immer die Produktionsdomain im Browser prüfen.
- **Keine Datei über 25 MiB.** Cloudflare Pages lehnt sie ab, und zwar erst nach
  Minuten Hochladen. `public/` wird beim Bau unverändert kopiert, also gehört dort
  nichts hinein, was nur zum Messen da ist — Prüfszenen liegen unter
  `pruefung/szenen/` und sind im Auslieferungsstand nie dabei. `npm run check:grenzen`
  lässt den Bau scheitern, bevor der Anbieter es tut.

## Sicherheit in drei Sätzen

Die Inhaltsrichtlinie steht auf `default-src 'none'` mit `connect-src 'self'` — es gibt
keinen Weg, Daten an eine fremde Adresse zu senden, auch nicht für uns. `dependencies`
ist leer, es wird nichts nachgeladen. Der Parser behandelt jede `.ply` als möglichen
Angriff und hat dafür Grenzwerte, die in zwölf Tests festgehalten sind.

Und weil ein Versprechen ohne Prüfung keines ist: `npm run check:security` lässt den Bau
scheitern, sobald ein eingebettetes Skript, eine aufgeweichte Richtlinie oder ein
Verweis nach draußen auftaucht. Vollständig in [SECURITY.md](SECURITY.md).

## Eine eigene Szene machen

```bash
npm run rekonstruieren -- --nur-pruefen        # sind alle Werkzeuge da?
npm run rekonstruieren -- video.mov --aus meine-szene.ply
```

Video → Bilder → Kameraposen (COLMAP) → Splats (Brush) → verkleinern → VOLU, in
einem Befehl. Das Filmen entscheidet dabei mehr als jede Einstellung: die Regeln
und die gemessenen Zahlen dazu stehen in **[docs/aufnehmen.md](docs/aufnehmen.md)**.

Das läuft auf **deinem Rechner**, nicht auf einem Server — passend zum Rest.

## Was noch nicht drin ist

- Rekonstruktion **im Browser** (Phase 2 — der eigentliche Zweck des Ganzen).
  Auf dem Schreibtisch geht sie schon, siehe oben.
- Eine teilbare Adresse je Szene und das Einbetten auf fremden Seiten.

## Lizenz

MIT — siehe [LICENSE](LICENSE).
