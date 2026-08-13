# ADR 0006 — Die Sortierung läuft auf der Grafikkarte

**Datum:** 2026-08-13 · **Zustand:** angenommen · **Löst ab:** [ADR 0002](0002-sortierung-nachhinkend-im-thread.md)

## Lage

ADR 0002 entschied sich für eine Zählsortierung in einem eigenen Thread, deren Ergebnis
ein bis zwei Bilder nachhinkt. Der Grund war Aufwand: eine Sortierung auf der
Grafikkarte galt als „das anspruchsvollste Stück Code im ganzen Projekt und schwer zu
prüfen". Derselbe ADR hielt aber fest, dass Weg 2 der schnellere bleibt und die
vorhandene Fassung dann zum Prüfstein wird.

Zwei Dinge haben sich seither geändert. Erstens ist mit dem Referenz-Renderer und der
Vergleichsseite unter `pruefung/` eine Bauweise etabliert, mit der sich Code auf der
Grafikkarte tatsächlich prüfen lässt. Zweitens war das Nachhinken der einzige bekannte
Fehler im Renderer — und ein bekannter Fehler in einem Fundament wird teurer, je mehr
darauf steht.

## Entscheidung

Dieselbe Zählsortierung, nur als Compute-Shader: zählen, Präfixsumme, streuen. Drei
Durchgänge im **selben Befehlsblock** wie das Bild.

Zwei Entwurfsentscheidungen, die Arbeit gespart haben:

**Der Tiefenbereich kommt aus der Hülle, nicht aus einem Reduktionsdurchgang.** Die
Sortierung braucht eine Unter- und Obergrenze der Tiefe. Statt sie je Bild über alle
Splats zu bestimmen, werden die acht Ecken des Szenenquaders in den Kameraraum gerechnet
— deren Tiefen umschließen jeden Splat zwangsläufig. Der Bereich wird dadurch bis zu
√3 weiter als nötig, die Fächer also etwas gröber; bei 65.536 Fächern bleibt der
Rasterfehler weit unter der Größe eines Splats. Ein ganzer Durchgang je Bild entfällt.

**Die Präfixsumme läuft in einer einzigen Arbeitsgruppe.** 256 Fäden nehmen sich je 256
der 65.536 Fächer vor. Ein mehrstufiger Scan über mehrere Aufrufe wäre schneller und
deutlich schwerer zu lesen; bei dieser Größe ist der Unterschied nicht messbar.

## Folgen

- **Gut, und der eigentliche Grund:** die Reihenfolge gehört jetzt zu **diesem** Bild.
  Der bekannte Fehler aus ADR 0002 ist keiner mehr.
- **Gut, unerwartet:** bei 250.000 Splats fällt die Bildzeit von 5,0 auf 3,6 ms
  (195 → 278 Bilder/s). Nicht weil das Sortieren schneller wäre, sondern weil die
  Reihenfolge nicht mehr je Bild als Megabyte zur Grafikkarte übertragen wird.
- **Neutral:** bei zwei Millionen Splats bleibt es bei 23,3 ms. Dort bestimmt die
  Rasterung die Bildzeit; drei Compute-Durchgänge über zwei Millionen Splats kosten
  weniger als eine halbe Millisekunde.
- **Schlecht:** innerhalb eines Tiefenfachs ist die Reihenfolge nicht mehr die aus der
  Datei, sondern die, in der die Recheneinheiten fertig werden. Für das Bild ohne
  Bedeutung, für einen Vergleichstest sehr wohl — geprüft wird deshalb auf Permutation,
  Ordnung und gleiche Tiefe an gleicher Stelle, nicht Zahl für Zahl.
- **Bleibt:** `sortByDepth` auf dem Hauptprozessor. Der Referenz-Renderer braucht es,
  und es ist der Prüfstein, den ADR 0002 vorgesehen hat.

## Was die Prüfung gefunden hat

Beim ersten Lauf schlug `/pruefung/sortierung.html` sofort an: `layout: 'auto'` leitet
das Bindungslayout aus dem ab, was ein Durchgang **tatsächlich** anfasst. Der
Präfix-Durchgang liest nur die Fächer und bekam daher ein Layout mit einer einzigen
Bindung — eine gemeinsame Bindegruppe mit allen vieren wurde abgelehnt. Das Layout wird
jetzt von Hand angegeben.

Ohne die Prüfseite wäre das im Browser als Folge von Validierungsmeldungen und einem
unsortierten Bild aufgefallen, also als etwas, das man für einen Fehler in der Rasterung
hält. Der Aufwand für die Seite hat sich beim ersten Lauf bezahlt gemacht.
