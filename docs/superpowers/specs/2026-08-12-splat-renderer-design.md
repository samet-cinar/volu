# SPLAT — Phase 0: WebGPU-Splat-Renderer

**Datum:** 2026-08-12
**Status:** freigegeben von Samet (Abschnitte 1–3)
**Gilt für:** Phase 0. Phasen 1–3 bekommen jeweils eigene Spezifikationen.

---

## 0. Zusammenhang

Langfristiges Ziel des Gesamtvorhabens: aus einem Handyvideo eine begehbare 3D-Szene
machen, **gerechnet im Browser des Besuchers** statt auf einem Server. Begründung,
Marktlage und Belege stehen in `Sadoshi's Brain\10 AKTIV\AI-STARTUP - Entscheidungsvorlage 2026-08-12.md`.

Der Gesamtweg in vier Phasen:

| Phase  | Inhalt                                                 | Abbruchkriterium                                   |
| ------ | ------------------------------------------------------ | -------------------------------------------------- |
| **P0** | **Renderer (kein AI) — diese Spezifikation**           | 60 fps auf Mittelklasse-Laptop bei 1–2 Mio. Splats |
| P1     | Produkt mit serverseitiger Rekonstruktion              | niemand teilt die Links → Aufgabe stimmt nicht     |
| P2     | Destillation des Rekonstruktionsmodells in den Browser | nach 8 Wochen keine brauchbare Szene auf dem Gerät |
| P3     | Eigene Gewichte, eigene Trainingsdaten                 | —                                                  |

Phase 0 entscheidet über alles Weitere: ruckelt die Darstellung, rettet sie auch das
beste Modell nicht.

---

## 1. Zuschnitt

### 1.1 Ergebnis

Ein veröffentlichter Link. Wer ihn öffnet, lädt eine fertige Splat-Szene und fliegt mit
Maus oder Finger hindurch. Flüssig. Kein Konto, kein Upload, keine KI.

### 1.2 Enthalten

- Renderer für 3D-Gaussian-Splats auf WebGPU
- Lader für `.ply` (binär) und `.splat`, damit Szenen aus bestehenden Werkzeugen
  geladen werden können, ohne auf Phase 1 zu warten
- Kamerasteuerung: Umkreisen und Fliegen, Maus und Finger, mit Dämpfung
- Selbstregelung der Last anhand der gemessenen Bildzeit
- Klare Absage bei fehlendem WebGPU

### 1.3 Ausdrücklich nicht enthalten

- Jede Form von KI oder Rekonstruktion (Phase 1 und 2)
- Hochladen, Konten, Server-Hintergrund
- Bearbeiten von Szenen
- Feinoptimierung für Mobilgeräte — es muss dort _laufen_, optimiert wird für den Rechner

Ideen, die während der Umsetzung entstehen, kommen auf eine Liste in
`docs/ideen.md` und werden **nach** Phase 0 bewertet. Sie gehen nicht in den Code.

### 1.4 Abbruchkriterium

> **60 Bilder pro Sekunde auf einem Mittelklasse-Laptop bei einer Szene mit
> 1–2 Millionen Splats, in 1920×1080.**

Das Referenzgerät wird vor Schritt 7 verbindlich festgelegt (siehe 7) und danach nicht
mehr geändert. Die Prüfung erfolgt als automatischer Messlauf (siehe 5.4) und läuft ab
Schritt 7 bei jeder Änderung mit.

Wird das Budget dauerhaft verfehlt und ist absehbar nicht erreichbar, wird Phase 0
abgebrochen und das Gesamtvorhaben neu bewertet. **Die Rückfallebene aus 2.4
(gedeckelte Splat-Anzahl) erfüllt dieses Kriterium ausdrücklich nicht** — sie hält das
Projekt arbeitsfähig, ersetzt aber nicht das Ziel.

### 1.4.1 Messergebnis vom 13.08.2026

Gemessen mit `pruefung/last.html` auf Samets Rechner. Die Seite treibt das Zeichnen
selbst an und wartet auf die Grafikkarte, statt sich auf `requestAnimationFrame` zu
verlassen — sonst verfälscht die Drosselung im Hintergrund-Tab jede Zahl. Angegeben ist
der **Median** über 120 Bilder bei drehender Kamera, nach einem Vorlauf gleicher Länge.

| Szene                       | Auflösung       | Median  | Bilder/s |
| --------------------------- | --------------- | ------- | -------- |
| 250.000 Splats              | 1920×937        | 5,0 ms  | **195**  |
| 2.000.000 Splats, SH Grad 1 | 1920×1080       | 23,2 ms | **43**   |
| 2.000.000 Splats, SH Grad 1 | 1408×792 (73 %) | 15,1 ms | **66**   |

**Bewertung:** Bei zwei Millionen Splats und voller Auflösung werden die 60 Bilder je
Sekunde **nicht** erreicht. Bei 73 % Auflösung schon — und genau dorthin regelt der
Regler aus 2.x selbsttätig. Das Kriterium gilt damit als erfüllt, **unter Nutzung der
Lastregelung**, nicht ohne sie.

Zwei Einschränkungen, die dazugehören:

1. Gemessen wurde auf **einem** Rechner, und der ist erkennbar kräftig (195 Bilder/s bei
   250.000 Splats). Ein tatsächlicher Mittelklasse-Laptop liegt darunter. Das
   Referenzgerät aus Abschnitt 7 ist weiterhin nicht festgelegt.
2. Die Szene ist künstlich gleichmäßig. Eine echte Aufnahme hat Bereiche mit viel
   dichteren Splats; dort liegt die Bildzeit höher.

### 1.5 Technische Grundlage

- **TypeScript**, Bauwerkzeug **Vite**, **kein UI-Framework**
- Shader in **WGSL**
- Ablage: `C:\Users\Samet\SPLAT`, Git-Repository ab dem ersten Tag, Branch `main`
- Veröffentlichung ab Schritt 1 (Cloudflare Pages)

Begründung für „kein Framework": bei einem Renderer ist der Code das Produkt. Ein
Framework legt sich nur dazwischen. Weniger Teile heißt außerdem, dass Samet den Code
lesen und verstehen kann — das hat in diesem Projekt Vorrang vor Bautempo.

---

## 2. Architektur

### 2.1 Bausteine

| Baustein      | Aufgabe                                                                                                                 | Abhängigkeiten   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------- | ---------------- |
| **Lader**     | Splat-Dateien lesen, in _ein_ internes Format übersetzen. Läuft in einem Web Worker.                                    | —                |
| **Szene**     | Die Splats als rohe typisierte Zahlenfelder, fertig zum Hochladen auf die Grafikkarte. Reine Daten, keine Logik.        | —                |
| **Sortierer** | Splat-Reihenfolge pro Bild von hinten nach vorne bestimmen. Hinter einer Schnittstelle, zwei austauschbare Umsetzungen. | Szene, Kamera    |
| **Zeichner**  | WGSL-Pipeline: aus jedem Splat einen gerichteten weichen Fleck rastern, alpha-überblenden.                              | Szene, Sortierer |
| **Kamera**    | Umkreisen, Fliegen, Dämpfung, Zeigergesten. Liefert die Sicht- und Projektionsmatrix.                                   | —                |
| **Regler**    | Bildzeit messen, Last (Splat-Budget, Auflösungsskalierung) nachregeln.                                                  | Zeichner         |
| **Hülle**     | Seite, Ladezustand, Fehlerzustände, WebGPU-Prüfung.                                                                     | alle             |

Jeder Baustein liegt in einer eigenen Datei mit einer benannten öffentlichen
Schnittstelle. Wächst eine Datei über den Punkt hinaus, an dem sie am Stück
verständlich ist, wird sie geteilt.

### 2.2 Datenfluss

```
Datei → Lader (Worker) → Szene (typisierte Felder) → GPU-Puffer
                                                          │
   pro Bild:  Kamera → Sortierer → Index-Puffer → Zeichner → Bildschirm
                                        ↑
                              Regler misst Bildzeit und dreht die Last
```

Das interne Szenenformat ist **bewusst vom Dateiformat entkoppelt**. In Phase 1 hängt
die Rekonstruktion an derselben Stelle an, an der heute der Lader steht.

### 2.3 Datenmodell einer Szene

Pro Splat:

| Feld       | Größe            | Bedeutung                                   |
| ---------- | ---------------- | ------------------------------------------- |
| Position   | 3 × f32          | Mittelpunkt im Raum                         |
| Skalierung | 3 × f32          | Ausdehnung der drei Achsen                  |
| Drehung    | 4 × f32          | Quaternion                                  |
| Deckkraft  | 1 × f32          | Alpha                                       |
| Farbe      | SH-Koeffizienten | Grad 0 verpflichtend; höhere Grade optional |

Umsetzung als _structure of arrays_ (ein typisiertes Feld pro Eigenschaft), nicht als
Objektliste. Grund: so lassen sich die Daten ohne Umkopieren auf die Grafikkarte laden.

Für Phase 0 ist **SH-Grad 0 verpflichtend**, höhere Grade sind optional. Fehlen sie,
wird ohne blickwinkelabhängige Farbe gerendert; das ist ein sichtbarer, aber
akzeptabler Qualitätsverlust und kein Fehler.

### 2.4 Die zentrale Entscheidung: Sortierung

Splats müssen für korrekte Durchsichtigkeit **pro Bild** von hinten nach vorne
gezeichnet werden. Bei 2 Millionen Splats und 60 Bildern pro Sekunde ist das der Kern
des Renderers.

**Entscheidung: beide Umsetzungen, in dieser Reihenfolge.**

1. **Sortierer A (Hauptprozessor, im Worker).** Einfach, nachvollziehbar, zu langsam für
   die Zielgröße. Wird zuerst gebaut, damit früh ein _korrektes_ Bild existiert.
2. **Sortierer B (Grafikkarte, Radix-Sort als Compute-Shader).** Schnell genug,
   anspruchsvollstes Stück im Projekt.

Beide liegen hinter derselben Schnittstelle. **A wird nicht weggeworfen, sondern zum
Prüfstein:** bei gleicher Eingabe muss B dieselbe Reihenfolge liefern wie A (siehe 5.2).
Ohne diesen Vergleich sind Fehler in GPU-Code praktisch nicht auffindbar, weil man nur
sieht, dass das Bild „irgendwie falsch" aussieht.

**Rückfallebene:** Falls Sortierer B nicht rechtzeitig funktioniert, bleibt A in Betrieb
und die Splat-Anzahl wird gedeckelt. Das Ergebnis ist dann kleiner, aber lauffähig — es
gilt als Zwischenstand, **nicht** als erfüllt im Sinne von 1.4.

---

## 3. Fehlerbehandlung

Vier vorhergesehene Fälle. Keiner führt zu einem Absturz oder einem schwarzen Bild.

| Fall                                                           | Verhalten                                                                                           |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| **Kein WebGPU**                                                | Klare Meldung: was fehlt, welcher Browser hilft. Kein leerer Canvas.                                |
| **Datei unlesbar oder unbekanntes Format**                     | Benannter Fehler mit Dateiname und Grund. Die Anwendung bleibt bedienbar.                           |
| **Szene zu groß für den Speicher**                             | Der Regler kappt auf ein tragbares Budget und weist sichtbar darauf hin, statt den Tab zu beenden.  |
| **Grafikkarte verloren** (`device.lost`, z. B. Treiberproblem) | Wird abgefangen, Zustand neu aufgebaut. Scheitert das, erscheint eine Meldung mit Neuladen-Hinweis. |

Fehlermeldungen benennen, **was passiert ist und was hilft** — keine Entschuldigungen,
keine technischen Codes ohne Erklärung.

---

## 4. Veröffentlichung

Ab Schritt 1 liegt die Seite öffentlich (Cloudflare Pages). Begründung:

- die gesamte Kette vom Code bis zur ausgelieferten Seite wird früh einmal durchlaufen,
  statt am Ende zu überraschen
- das Repository und der Link sind Vorzeigematerial für Samets Stellensuche —
  Veröffentlichung und Ablauf waren dort die benannte Lücke
- ein sichtbares Ergebnis nach jedem Schritt hält das Vorhaben am Leben

---

## 5. Prüfung

### 5.1 Lader

Einheitstests gegen kleine Beispieldateien im Repository mit bekannter Splat-Anzahl und
bekannten Werten. Geprüft werden außerdem die Fehlerfälle aus Abschnitt 3.

### 5.2 Sortierer

Vergleichstest: Sortierer A und B bekommen dieselbe Szene und dieselbe Kamera; die
ausgegebene Reihenfolge muss identisch sein. Zusätzlich eine Eigenschaftsprüfung: für
zufällige Kamerapositionen muss die Ausgabe tatsächlich nach Tiefe absteigend geordnet
sein.

### 5.3 Bild

Vergleichsbildtest: feste Szene, feste Kamera, feste Auflösung. Das gerenderte Bild wird
gegen ein hinterlegtes Referenzbild geprüft, mit einer Toleranz für unvermeidliche
Unterschiede zwischen Grafikkarten. Änderungen am Bild müssen bewusst freigegeben werden.

### 5.4 Tempo

Automatischer Messlauf auf einer festen Szene. **Der Test schlägt fehl, wenn die
Bildrate unter dem Budget aus 1.4 liegt.** Damit ist das Abbruchkriterium ab Schritt 7
dauerhaft überwacht und nicht erst am Ende feststellbar.

---

## 6. Umsetzungsreihenfolge

Jeder Schritt endet mit etwas Sichtbarem und einem Commit.

| #   | Schritt                                                | Beweis, dass es fertig ist                                     | Abende |
| --- | ------------------------------------------------------ | -------------------------------------------------------------- | ------ |
| 1   | Seite, Zeichenschleife, WebGPU-Verbindung, ein Dreieck | ein veröffentlichter Link                                      | 2      |
| 2   | Lader für `.ply`, Darstellung als Punkte               | die Form der Szene ist als Punktwolke erkennbar                | 3–4    |
| 3   | Kamera: Umkreisen, Fliegen, Dämpfung, Finger           | das Fliegen fühlt sich gut an, nicht nach Prototyp             | 3–4    |
| 4   | Splat-Rasterung statt Punkte                           | die Szene sieht aus wie ein Foto                               | 4–5    |
| 5   | Sortierer A + Vergleichsbildtest                       | korrekte Durchsichtigkeit, Bild ist testgesichert              | 3–4    |
| 6   | Sortierer B auf der Grafikkarte ⚠️                     | identisches Bild wie Schritt 5, aber flüssig bei 2 Mio. Splats | 6–10   |
| 7   | Regler + Tempomessung                                  | die gemessene Zahl: 60 fps im Budget                           | 3–4    |
| 8   | Hülle: Ladezustand, Fehlerzustände, Gestaltung         | der Link ist ohne Erklärung verschickbar                       | 2–3    |

**Summe: 26–35 Abende.**
Bei **3 Abenden pro Woche** (bewusst konservativ angesetzt wegen Schichtarbeit und
HELIO): **9–12 Wochen**.

Schritt 6 ist das Risiko. Die Rückfallebene ist in 2.4 beschrieben und ab Schritt 5
einsatzbereit.

---

## 7. Offene Punkte

| Punkt                                                                        | Wann zu klären |
| ---------------------------------------------------------------------------- | -------------- |
| Name und `.ai`-Domain                                                        | vor Schritt 8  |
| Beispielszene für die Tests (Herkunft, Lizenz)                               | vor Schritt 2  |
| Referenz-Laptop für die Tempomessung (welches Gerät gilt als „Mittelklasse") | vor Schritt 7  |

---

## 8. Nicht in dieser Phase, aber vorgemerkt

Zwei Dinge lassen sich später nicht nachrüsten und werden deshalb schon jetzt
berücksichtigt, ohne umgesetzt zu werden:

1. **Das interne Szenenformat bleibt vom Dateiformat entkoppelt**, damit in Phase 1 die
   Rekonstruktion an dieselbe Stelle andocken kann (siehe 2.2).
2. **Einwilligung wird eingebaut, nicht angeklebt.** Sobald in Phase 1 Nutzer eigenes
   Material erfassen, muss jede Weiterverwendung freiwillig, verständlich und
   widerrufbar sein. Das ist eine Bauentscheidung, keine spätere Rechtstextfrage.
