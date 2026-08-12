# ADR 0003 — Die Kovarianz-Projektion existiert zweimal

**Datum:** 2026-08-12 · **Zustand:** angenommen

## Lage

Der schwierigste Rechenweg im Projekt ist die Projektion der 3D-Kovarianz eines Splats
in die Bildebene: Drehung und Skalierung zu `Σ = R S Sᵀ Rᵀ`, dann die perspektivische
Abbildung am Ort des Splats linear annähern (`J`), dann `Σ₂D = (J·W) Σ (J·W)ᵀ`.

Ein Vorzeichenfehler darin führt nicht zu einem Absturz, sondern zu einem Bild, das
„irgendwie komisch" aussieht. Genau diese Sorte Fehler kostet Tage.

Der Rechenweg gehört in den Shader — dort läuft er millionenfach je Bild. Shader lassen
sich aber in einer Prüfkette nicht ausführen: es gibt dort keine Grafikkarte.

## Erwogen

1. **Nur im Shader.** Ehrlich in der Struktur, aber ungeprüft. Fehler zeigen sich erst
   im Bild und sind dann kaum einzukreisen.
2. **Nur auf der Hauptseite rechnen** und die Ergebnisse hochladen. Prüfbar, aber
   millionenfach je Bild auf dem Hauptprozessor — nicht tragbar.
3. **Beides.** Eine lesbare, getestete Fassung in TypeScript; eine schnelle im Shader.

## Entscheidung

Weg 3. `src/math/covariance.ts` enthält den Rechenweg als reine Funktion,
`src/gpu/shaders/splats.wgsl` dieselbe Rechnung als Shader. Die TypeScript-Fassung wird
zur Laufzeit **nicht** benutzt.

Zehn Tests halten das Verhalten fest, darunter die Fälle, die man im Bild nicht
auseinanderhalten kann: Einheitsdrehung ergibt die Einheitsmatrix, eine Drehung um
90 Grad vertauscht die Ausdehnungen, ein kugelförmiger Splat in der Bildmitte bleibt
rund, die Determinante bleibt positiv, ein Splat hinter der Kamera wird verworfen.

## Folgen

- **Gut:** Der heikelste Teil des Projekts ist geprüft. Wer den Shader ändert, hat eine
  Vorlage, gegen die er lesen kann.
- **Schlecht:** Doppelte Pflege. Eine Änderung am Shader ohne dieselbe Änderung an der
  TypeScript-Fassung führt zu einer Vorlage, die lügt.
- **Gegenmaßnahme:** In beiden Dateien steht ein Verweis auf die jeweils andere. Bei
  jeder Änderung an einer der beiden ist die andere Pflicht.
- **Erledigt am 13.08.2026:** `pruefung/gpu.html` zeichnet dieselbe Szene aus
  demselben Blickwinkel auf der Grafikkarte und vergleicht sie mit dem Bild des
  Referenz-Renderers. Gemessener Unterschied: **9 von 255** — im Bereich dessen,
  was 32-Bit-Rechnung und Rasterung erklären. Die beiden Fassungen stimmen also
  nicht nur der Absicht nach überein, sondern nachweislich.
