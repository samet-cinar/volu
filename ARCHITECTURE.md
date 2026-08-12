# Architektur

Dieses Dokument beschreibt, **wie** VOLU gebaut ist und **warum** so. Was gebaut werden
soll, steht in `docs/superpowers/specs/`. Einzelne größere Entscheidungen liegen als
kurze Notizen in `docs/adr/`.

---

## Der Leitgedanke

> Alles, was ohne Grafikkarte auskommt, ist eine reine Funktion und hat einen Test.
> Alles, was eine Grafikkarte braucht, ist so dünn wie möglich.

Das ist keine Stilfrage. Ein Renderer lässt sich schlecht automatisch prüfen — es gibt
keine Grafikkarte in einer Prüfkette. Also wird alles Prüfbare aus dem GPU-Pfad
herausgezogen: Mathematik, Kamera, Sortierung, Dateiformat, Regelung, Textausgabe.
Übrig bleiben Pufferanlage und Zeichenaufruf.

Das Ergebnis: **111 Tests laufen in unter einer Sekunde in Node**, ganz ohne Browser.

Der auffälligste Fall ist die Kovarianz-Projektion. Sie existiert **zweimal**: einmal in
`src/math/covariance.ts` als lesbare, getestete TypeScript-Fassung, einmal in
`src/gpu/shaders/splats.wgsl` als Shader. Die doppelte Pflege ist Absicht — sie ist der
Preis dafür, den schwierigsten Rechenweg des Projekts überhaupt prüfen zu können.

---

## Die Schichten

```
                 ┌──────────────┐
   Datei  ──────▶│    Lader     │  eigener Thread, wird danach beendet
                 └──────┬───────┘
                        │  SplatScene  (typisierte Zahlenfelder)
          ┌─────────────┼─────────────┐
          ▼             ▼             ▼
   ┌────────────┐ ┌───────────┐ ┌──────────┐
   │  Renderer  │ │ Sortierer │ │  Kamera  │
   │  (WebGPU)  │◀│  (Thread) │ │  (rein)  │
   └─────┬──────┘ └───────────┘ └────┬─────┘
         │                            │
         │        ┌──────────┐        │
         └───────▶│  Regler  │◀───────┘
                  └────┬─────┘
                       ▼
                 ┌──────────┐
                 │  Hülle   │  Zustand, Messwerte, Bedienung
                 └──────────┘
```

| Ordner        | Aufgabe                                   | Braucht eine Grafikkarte? |
| ------------- | ----------------------------------------- | ------------------------- |
| `src/math/`   | Vektoren, Matrizen, Kovarianz             | nein                      |
| `src/camera/` | Kamerazustand, Steuerung, Bildausschnitt  | nein                      |
| `src/scene/`  | Dateiformat, Grenzwerte, Tiefensortierung | nein                      |
| `src/ui/`     | Zustandstexte, Messwerte, Ablegefläche    | nein                      |
| `src/gpu/`    | Anbindung, Pipeline, Shader, Lastregelung | **ja**                    |

---

## Die drei Rechenwege

Die Anwendung nutzt drei nebenläufige Wege, und zwar aus je einem konkreten Grund:

| Weg            | Was dort läuft                   | Warum getrennt                                                                                                                                                                                                                                                                        |
| -------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Hauptseite** | Bedienung, Kamera, Zeichenaufruf | muss jederzeit auf Eingaben reagieren                                                                                                                                                                                                                                                 |
| **Lader**      | `.ply` auswerten                 | Das Auswerten von zwei Millionen Splats dauert Sekunden. Auf der Hauptseite würde die Seite so lange einfrieren. Der Thread wird je Datei neu erzeugt und danach beendet, damit eine kaputte Datei nichts hinterlässt.                                                                |
| **Sortierer**  | Tiefenreihenfolge                | Bei jedem Bild neu, für alle Splats. Die Anzeige nutzt die **zuletzt fertige** Reihenfolge, statt zu warten — dadurch hängt die Bildrate nie an der Sortierung. Beim schnellen Drehen hinkt die Reihenfolge ein bis zwei Bilder nach, was man nicht sieht; ein Ruckeln dagegen schon. |

Das Zielfeld der Sortierung wandert zwischen Hauptseite und Thread **hin und her**,
statt je Bild neu angelegt zu werden. Bei zwei Millionen Splats spart das 8 MB
Speicherverkehr pro Bild.

---

## Wie ein Bild entsteht

1. **Kamera** liefert Blick- und Projektionsmatrix aus dem aktuellen Zustand.
2. **Sortierer** bekommt die Blickmatrix und liefert — irgendwann — eine Reihenfolge.
3. **Renderer** lädt die neueste Reihenfolge auf die Grafikkarte, wenn eine vorliegt.
4. Für jeden Splat zeichnet der Vertex-Shader ein Viereck:
   - Kovarianz aus Skalierung und Drehung: `Σ = R S Sᵀ Rᵀ`
   - Perspektive am Ort des Splats linear angenähert (Jacobi-Matrix `J`)
   - `Σ₂D = (J·W) Σ (J·W)ᵀ`, plus eine Untergrenze gegen Flackern
   - Halbachse über die Eigenwerte, Viereck auf drei Standardabweichungen
5. Der Fragment-Shader wertet darin die Gauss-Funktion aus und mischt
   vormultipliziert über das bereits Gezeichnete.
6. **Regler** misst die Bildzeit und dreht bei Bedarf die Auflösung.

**Kein Tiefentest.** Splats sind durchsichtig; die Reihenfolge macht der Sortierer.
(In der ersten Fassung, als Splats noch Punkte waren, gab es einen — das war damals
richtig und ist es heute nicht mehr.)

---

## Bewusste Nicht-Entscheidungen

- **Kein UI-Framework.** Bei einem Renderer ist der Code das Produkt; ein Framework legt sich nur dazwischen. Die Oberfläche ist gut 200 Zeilen.
- **Keine Laufzeit-Abhängigkeiten.** `dependencies` ist leer. Nichts wird nachgeladen, es gibt keine Angriffsfläche über die Lieferkette.
- **Keine Zustandsverwaltung.** Der gesamte veränderliche Zustand sind drei Werte in `main.ts`: Kamera, Renderer, Szenenradius.
- **Kein helles Thema.** Ein Betrachter für 3D-Aufnahmen wird auf dunklem Grund gelesen, sonst überstrahlt die Oberfläche die Szene.

---

## Wo es später weitergeht

Der Anschlusspunkt für Phase 1 ist bewusst schon da: **`SplatScene` ist vom
Dateiformat entkoppelt.** Die Rekonstruktion aus Video wird genau diese Struktur
liefern, und weder Renderer noch Sortierer noch Kamera merken den Unterschied.

Das interne Format nutzt `Float32Array<ArrayBuffer>` und nicht `ArrayBufferLike`.
Das ist kein Zufall: WebGPU nimmt keine geteilten Puffer entgegen, und zum Übergeben
an einen Thread müssen die Felder übertragbar sein.
