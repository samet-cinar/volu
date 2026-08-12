# ADR 0001 — Eigener Renderer statt SuperSplat

**Datum:** 2026-08-12 · **Zustand:** angenommen

## Lage

Es gibt fertige, quelloffene Splat-Betrachter für den Browser: SuperSplat (PlayCanvas,
MIT-Lizenz), Gauzilla, mehrere WebGL-Betrachter. Sie sind ausgereift und kostenlos.
Ein Reel, das genau SuperSplat bewirbt, war der Anlass, diese Frage überhaupt zu stellen.

Der Betrachter ist also **kein Unterscheidungsmerkmal**. Das Unterscheidungsmerkmal von
VOLU liegt eine Etage tiefer: Splats nicht anzuzeigen, sondern sie auf dem Gerät des
Besuchers **zu berechnen**. Das macht bisher niemand; alle bekannten Werkzeuge laden das
Video auf einen Server.

## Erwogen

1. **Fremden Betrachter einbinden.** Sofort einsatzbereit, spart Wochen. Aber: fremde
   Datenstruktur, fremder Lebenszyklus, fremde Annahmen über die Herkunft der Szene.
2. **Eigenen Renderer bauen.** Kostet Zeit, die es woanders nicht gibt.

## Entscheidung

Eigener Renderer.

Ausschlaggebend war nicht Stolz, sondern der Anschluss: die Rekonstruktion aus Phase 2
muss ihre Ausgabe **ohne Umweg** in dieselben Puffer schreiben, aus denen gezeichnet
wird. Ein fremder Betrachter erzwingt an dieser Stelle eine Übersetzungsschicht auf
genau dem Pfad, auf den es später ankommt.

Dazu kommt: der Renderer ist der Teil, den der Bauende ohnehin beherrscht. Die Zeit ist
dort besser angelegt als in der Einarbeitung in fremden Code.

## Folgen

- **Gut:** vollständige Kontrolle über Datenfluss, Speicher und Bildrate. Keine
  Abhängigkeit, die sich unter uns ändern kann. Der Auslieferungsstand bleibt bei 31 kB.
- **Schlecht:** Funktionen, die SuperSplat mitbringt (Bearbeiten, Aufräumen,
  Stufen-Streaming), fehlen und müssen bei Bedarf selbst gebaut werden.
- **Anzuerkennen:** als _Produkt_ ist unser Betrachter nichts Besonderes. Er ist ein
  Fundament, keine Verkaufsleistung. Wer ihn allein bewertet, bewertet das Falsche.

## Wann diese Entscheidung neu zu prüfen ist

Wenn Phase 2 scheitert und VOLU ein reiner Betrachter bleibt, ist der eigene Renderer
nicht mehr zu rechtfertigen. Dann sollte auf eine fertige Lösung gewechselt werden.
