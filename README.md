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

Gemessen am 13.08.2026: **250.000 Splats bei rund 195 Bildern pro Sekunde**.
Bei **zwei Millionen** Splats sind es 43 Bilder/s in voller Auflösung und 66 bei
73 % — dorthin regelt die Lastregelung von selbst.

> **Stand:** Phase 0. Der Renderer zeigt fertige Aufnahmen. Die Rekonstruktion aus einem
> Handyvideo ist Phase 1 und 2 und noch nicht gebaut.

## Warum es das gibt

Splats im Browser **anzuzeigen** ist gelöstes Gebiet — SuperSplat, Gauzilla und andere
tun das seit Jahren, quelloffen und gut.

Splats **auszurechnen** macht 2026 jedes bekannte Werkzeug auf einem Server: Room360,
vid2scene, Pocket 3D AI, Pixal3D — alle laden das Video hoch. Dort liegt die Lücke, und
sie hat eine schöne Folge: rechnet das Gerät des Besuchers, kostet Reichweite nichts.

Die vollständige Begründung samt Belegen steht in
`docs/superpowers/specs/2026-08-12-splat-renderer-design.md`.

## Loslegen

```bash
npm ci
npm run scene:demo    # erzeugt public/scene.ply
npm run dev
```

Voraussetzung: Node ≥ 20.19 und ein Browser mit WebGPU (Chrome, Edge, Firefox oder
Safari in aktueller Fassung). Fehlt WebGPU, sagt die Seite es in einem klaren Satz.

**Eigene Aufnahme ansehen:** eine `.ply` oder `.splat` einfach ins Fenster ziehen. Sie
wird im Tab gelesen und verlässt das Gerät nicht. Über das Format entscheidet der
**Inhalt**, nicht die Dateiendung — eine umbenannte Datei funktioniert trotzdem.

## Befehle

| Befehl                   | Zweck                                                              |
| ------------------------ | ------------------------------------------------------------------ |
| `npm run dev`            | Entwicklungsserver                                                 |
| `npm run verify`         | **die ganze Kette**: Format, Linter, Typen, Bau, Tests, Sicherheit |
| `npm test`               | 143 Tests, unter einer Sekunde, ohne Browser                       |
| `npm run build`          | Typprüfung und Auslieferungsstand nach `dist/`                     |
| `npm run check:security` | prüft `dist/` gegen das eigene Sicherheitsversprechen              |
| `npm run check:grenzen`  | prüft `dist/` gegen die Grenzen der Veröffentlichung               |
| `npm run deploy`         | veröffentlicht `dist/` (braucht Anmeldung, siehe unten)            |
| `npm run scene:demo`     | Demo-Szene neu erzeugen (schreibt `.ply` **und** `.splat`)         |
| `npm run stand`          | Stand-Daten aus Git, Version und Testlauf erzeugen                 |
| `/stand/`                | im Entwicklungsserver: **Stand-Bildschirm** mit laufender Szene    |
| `/pruefung/gpu.html`     | im Entwicklungsserver: Shader gegen Referenz-Renderer messen       |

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
src/camera/   Zustand, Steuerung, Bildausschnitt      ohne Grafikkarte prüfbar
src/scene/    Dateiformat, Grenzwerte, Sortierung     ohne Grafikkarte prüfbar
src/ui/       Zustände, Messwerte, Gestaltung         ohne Grafikkarte prüfbar
src/render/   Referenz-Renderer, PNG (nur fuer Tests)  ohne Grafikkarte pruefbar
src/gpu/      Anbindung, Pipeline, Shader, Regler     braucht eine Grafikkarte
```

Der Leitgedanke: **alles, was ohne Grafikkarte auskommt, ist eine reine Funktion und hat
einen Test.** Deshalb laufen 143 Tests in unter einer Sekunde in Node, ganz ohne Browser.
Näheres in [ARCHITECTURE.md](ARCHITECTURE.md).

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

## Was noch nicht drin ist

- Rekonstruktion aus Video (Phase 1 und 2 — der eigentliche Zweck des Ganzen)
- Sortierung auf der Grafikkarte (heute im Thread, siehe ADR 0002)
- Stufenweises Nachladen sehr großer Szenen

## Lizenz

MIT — siehe [LICENSE](LICENSE).
