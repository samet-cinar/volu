# Mitarbeiten

## Loslegen

```bash
npm ci                  # Sperrdatei entscheidet, nicht der Zufall
npm run scene:demo      # erzeugt public/scene.ply
npm run dev
```

Voraussetzung: Node ≥ 20.19 (siehe `.nvmrc`) und ein Browser mit WebGPU.

## Vor jedem Commit

```bash
npm run verify
```

Das ist dieselbe Kette wie in der Prüfung auf GitHub: Formatierung, Linter, Typen, Bau,
Tests, Sicherheitsprüfung. Läuft in wenigen Sekunden.

## Die vier Regeln

**1. Was ohne Grafikkarte auskommt, ist eine reine Funktion und hat einen Test.**
Mathematik, Kamera, Sortierung, Dateiformat, Regelung, Textausgabe — alles davon ist
prüfbar, ohne einen Browser zu starten. Nur Pufferanlage und Zeichenaufruf dürfen im
GPU-Pfad liegen. Näheres in `ARCHITECTURE.md`.

**2. Wer `src/gpu/shaders/splats.wgsl` ändert, ändert `src/math/covariance.ts` mit.**
Die beiden enthalten denselben Rechenweg. Warum das so ist, steht in `docs/adr/0003`.

**3. Keine Laufzeit-Abhängigkeiten.**
`dependencies` in der `package.json` bleibt leer. Werkzeuge für die Entwicklung sind in
Ordnung; ausgeliefert wird nur, was in diesem Repository steht. Grund: `docs/adr/0004`.

**4. Nichts, was eine Verbindung nach außen braucht.**
Keine eingebundenen Schriftarten, keine Nutzungsstatistik, keine Fehlerberichte an
Dritte. Die Inhaltsrichtlinie verbietet es ohnehin, und `npm run verify` fängt es ab.

## Tests

Vitest, in Node, ohne Browser. Ein Test beschreibt **Verhalten**, nicht Umsetzung:

```ts
it('kippt nie über den Pol, egal wie weit gezogen wird', () => { … });
```

statt

```ts
it('ruft clampPitch auf', () => { … });
```

Bei Fehlerfällen gehört der Fall in den Testnamen — die Sammlung in
`test/plyHardening.test.ts` ist zugleich die Liste der abgewehrten Angriffe.

## Commits

Beschreibende Zeilen in der Gegenwart, Deutsch, mit Begründung im Rumpf, wenn die
Änderung nicht offensichtlich ist. Was **warum** so ist, gehört in den Code oder in ein
ADR — nicht in eine Commit-Nachricht, die später niemand liest.

## Größere Entscheidungen

Eine Entscheidung, die schwer rückgängig zu machen ist, bekommt eine kurze Notiz unter
`docs/adr/`: Lage, Erwogen, Entscheidung, Folgen — und ausdrücklich auch die
Nachteile. Vier Beispiele liegen dort.

## Sprache

Code, Kommentare, Tests und Dokumentation sind auf Deutsch. Fachbegriffe, für die es
keine gebräuchliche Übersetzung gibt (Splat, Shader, Quaternion), bleiben stehen.
