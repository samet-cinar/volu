# SPLAT

3D-Szenen aus einem Handyvideo — **gerechnet im Browser des Besuchers**, nicht auf einem
Server. Kein Konto, kein Upload, offline lauffähig.

> **Stand:** Phase 0, Plan A abgeschlossen. Der Renderer zeigt fertige Szenen als
> Punktwolke und lässt sich umkreisen. Die Rekonstruktion aus Video ist Phase 1 und 2.

## Warum

Splats im Browser *anzeigen* ist gelöstes Gebiet. Splats *berechnen* macht 2026 jedes
Werkzeug auf einem Server — das Video wird hochgeladen. Genau dort ist die Lücke, und sie
hat eine schöne Folge: rechnet das Gerät des Besuchers, kosten hunderttausend Besucher
null Euro.

Vollständige Begründung, Belege und Bauplan: `docs/`.

## Starten

```bash
npm install
node tools/make-demo-scene.mjs   # erzeugt public/scene.ply
npm run dev
```

Voraussetzung: ein Browser mit WebGPU (Chrome, Edge, Firefox oder Safari in aktueller
Fassung). Fehlt es, sagt die Seite es klar.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm run dev` | Entwicklungsserver |
| `npm test` | alle Tests einmal |
| `npm run test:watch` | Tests laufend |
| `npm run build` | Typprüfung und Auslieferungsstand nach `dist/` |
| `node tools/make-demo-scene.mjs` | Demo-Szene neu erzeugen |

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/gpu/` | WebGPU-Anbindung, Renderer, WGSL-Shader |
| `src/scene/` | internes Szenenformat, `.ply`-Parser, Laden im Hintergrund |
| `src/camera/` | Kamerazustand, Steuerung mit Maus und Finger |
| `src/math/` | Vektor- und Matrixrechnung |
| `src/ui/` | Lade- und Fehlerzustände |
| `tools/` | Hilfsskripte (Demo-Szene) |
| `docs/` | Spezifikation, Baupläne, Produktfläche |

Die reinen Teile (Mathematik, Kamera, Parser, Zustände) sind vom GPU-Code getrennt und
lassen sich ohne Grafikkarte testen. Deshalb laufen 29 Tests in unter einer Sekunde in
Node.

## Beispielszene

`public/scene.ply` wird von `tools/make-demo-scene.mjs` erzeugt und ist keine echte
Aufnahme, sondern eine konstruierte Prüfszene: Boden, zwei Wände, ein Torus.

Der Torus steht in der Datei **zuerst**, obwohl er vorne liegt. Das ist Absicht — ohne
Tiefentest würden die später gezeichneten Wände ihn übermalen. Bleibt er sichtbar,
arbeitet die Tiefe und nicht die Zeichenreihenfolge.

Eine echte Aufnahme mit geklärter Herkunft und Lizenz steht noch aus.

## Noch nicht drin

- Splats werden als runde Punkte gezeichnet, nicht als gerichtete Flecken (Plan B)
- keine Sortierung, also noch keine korrekte Durchsichtigkeit (Plan B)
- keine Lastregelung und keine Tempomessung (Plan C)
- keine Rekonstruktion aus Video (Phase 1 und 2)
