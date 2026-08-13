# ADR 0005 — Die Lücke ist die Posenschätzung, nicht das Training

**Datum:** 2026-08-13 · **Zustand:** angenommen · **Ändert:** [ADR 0001](0001-eigener-renderer-statt-supersplat.md)

## Lage

Die Nachtrecherche vom 12.08. hielt fest: Splats **anzuzeigen** ist gelöst, Splats
**auszurechnen** macht 2026 jedes bekannte Werkzeug auf einem Server. Daraus wurde die
Wette abgeleitet, die VOLU trägt: die Rechnung auf das Gerät des Besuchers holen.

Beim Aufbau der Phase-1-Kette am 13.08. stellte sich heraus, dass dieser Satz so nicht
mehr stimmt. **[Brush](https://github.com/ArthurBrussee/brush)** (Rust, WebGPU,
quelloffen, Fassung 0.3.0) trainiert Gauss-Splats **im Browser** — laut eigener Angabe
seit 0.2 „so schnell wie gsplat, bei etwas besserer Güte". Es lief in diesem Projekt
gegen echte Daten und hat funktioniert.

Der Satz war also zu grob. Was Brush **nicht** kann, ist ebenso wichtig: es nimmt
**fertige Kameraposen** entgegen (COLMAP- oder Nerfstudio-Format) und frisst **kein
Video**. Die Posen kamen im Versuch von COLMAP — einem Programm, das auf einem
Schreibtischrechner Minuten braucht und im Browser nicht läuft.

## Erwogen

1. **An der alten Formulierung festhalten.** Bequem und falsch. Eine These, die man
   gegen eine bekannte Gegeninstanz nicht anpasst, ist keine These mehr.
2. **Das Vorhaben aufgeben.** Wäre angebracht, wenn Brush die ganze Kette abdeckte. Es
   deckt die zweite Hälfte ab.
3. **Die These schärfen und die erste Hälfte zum Kern machen.**

## Entscheidung

Die Lücke wird neu benannt: **Posenschätzung aus rohem Video auf dem Gerät.**

Damit zerfällt Phase 2 in zwei ungleiche Teile:

| Teil                                        | Zustand                                              |
| ------------------------------------------- | ---------------------------------------------------- |
| Video → Kameraposen (Struktur aus Bewegung) | **offen** — hier liegt die Wette (VGGT/AVGGT)        |
| Posen → Splats (Optimierung)                | **gelöst** — Brush, quelloffen, im Browser lauffähig |

Das ist eine **gute** Nachricht: die zweite Hälfte muss nicht gebaut, sondern übernommen
werden. Die Kraft geht dorthin, wo tatsächlich niemand ist.

## Folgen

- **Gut:** der Umfang von Phase 2 halbiert sich. Vor der Destillation eines eigenen
  Modells steht jetzt zuerst die Frage, ob Brush als Trainingshälfte eingebunden werden
  kann — Wochen gespart, bevor eine einzige Gewichtsdatei angefasst wird.
- **Gut:** das Abbruchkriterium wird schärfer. Scheitert die Posenschätzung im Browser,
  scheitert die Wette — nicht das Produkt. Phase 1 mit Rechnung auf dem Server bleibt
  verkaufbar.
- **Schlecht:** die Erzählung wird erklärungsbedürftiger. „Wir rechnen im Browser" war
  ein Satz; „wir schätzen die Kameraposen im Browser, das Training kommt von einer
  quelloffenen Fassung" sind zwei. Nach außen zählt weiterhin nur, dass kein Video
  hochgeladen wird.
- **Anzuerkennen:** die Recherche vom 12.08. hat eine bekannte Gegeninstanz übersehen.
  Bei der nächsten Marktbehauptung wird gezielt nach dem Gegenteil gesucht, nicht nach
  Bestätigung.

## Beleg

Gemessen am 13.08.2026, vollständige Kette
Szene → Video → Bilder → COLMAP 4.1.1 → Brush 0.3.0 → `.ply` → VOLU:

- 120 von 120 Bildern registriert, Rückprojektionsfehler 0,52 px
- Kameraposen gegen die bekannte Wahrheit: mittlerer Fehler 0,065 % der Kamerabahn
- 37.899 Splats in rund 90 Sekunden auf einer RTX 5070

Die Klempnerei steht damit. Was der Versuch **nicht** zeigt: ein gerendertes Video hat
keine Bewegungsunschärfe, keinen Rolling Shutter und perfekte Belichtung.
