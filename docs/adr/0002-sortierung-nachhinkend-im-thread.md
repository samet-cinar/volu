# ADR 0002 — Sortierung läuft nachhinkend in einem eigenen Thread

**Datum:** 2026-08-12 · **Zustand:** abgelöst durch [ADR 0006](0006-sortierung-auf-der-grafikkarte.md) am 13.08.2026

## Lage

Durchsichtige Splats müssen von hinten nach vorne gezeichnet werden, sonst stimmt das
Mischen nicht und die Szene wird matschig. Die Reihenfolge hängt vom Blickwinkel ab,
muss also bei jeder Kamerabewegung neu bestimmt werden — für **alle** Splats.

Bei zwei Millionen Splats sind das zwei Millionen Tiefen und eine Sortierung, sechzig
Mal je Sekunde. Auf der Hauptseite gerechnet fällt die Bildrate auf die Sortierdauer.

## Erwogen

1. **Auf der Hauptseite sortieren, jedes Bild.** Immer korrekt, aber die Bildrate ist
   an die Sortierdauer gekettet.
2. **Auf der Grafikkarte sortieren** (Radix-Sort als Compute-Shader). Schnellster Weg,
   aber das anspruchsvollste Stück Code im ganzen Projekt und schwer zu prüfen.
3. **In einem Thread sortieren und die zuletzt fertige Reihenfolge verwenden.**

## Entscheidung

Weg 3, mit einer **Zählsortierung** statt einer Vergleichssortierung.

Zwei Punkte, die zusammengehören:

**Nachhinken statt warten.** Die Anzeige fragt nie nach der Reihenfolge zum aktuellen
Blickwinkel, sondern nimmt die zuletzt gelieferte. Beim schnellen Drehen ist sie ein
bis zwei Bilder alt. Das sieht man nicht — Splats sind weich und überlappen. Ein
Ruckeln sieht man dagegen sofort.

**Zählsortierung.** Die Tiefe wird auf 16 Bit gerastert, dann in einem Durchgang
einsortiert. Laufzeit linear statt n·log(n), kein Müll für die Speicherbereinigung,
kein Vergleichsaufruf je Element. Der Rasterfehler liegt weit unter der Ausdehnung
eines Splats.

## Folgen

- **Gut:** Die Bildrate ist von der Splat-Anzahl entkoppelt. Der Sortierweg ist eine
  reine Funktion (`sortByDepth`) und in sechs Tests festgehalten.
- **Schlecht:** In einem Bild direkt nach einem harten Kameraschnitt ist die
  Reihenfolge kurz falsch. Sichtbar wäre das nur bei einem Sprung um 180 Grad.
- **Offen:** Weg 2 (Grafikkarte) bleibt der schnellere. Falls die Sortierung je zum
  Engpass wird, ist die Schnittstelle bereits so geschnitten, dass sie sich austauschen
  lässt — und die vorhandene Fassung wird dann zum Prüfstein für die neue.

## Nachtrag, 13.08.2026

So gekommen, und schneller als gedacht: Weg 2 steht seit dem 13.08. und ist in
[ADR 0006](0006-sortierung-auf-der-grafikkarte.md) beschrieben. Der Auslöser war nicht
die Bildrate, sondern das Nachhinken selbst — ein bekannter Fehler im Fundament wird
teurer, je mehr darauf steht. `sortByDepth` bleibt als Prüfstein und für den
Referenz-Renderer erhalten, genau wie hier vorgesehen.
