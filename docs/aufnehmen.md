# Eine eigene Aufnahme machen

Die Rechnung dauert eine halbe Stunde, das Filmen zwei Minuten — und trotzdem
entscheidet **das Filmen** über das Ergebnis. Alles hier steht, weil es am
13.08.2026 gemessen wurde, nicht weil es plausibel klingt.

## Die Regeln

**Langsam umrunden, nicht schwenken.** Ein Schwenk vom Stativ liefert keine neuen
Blickwinkel, sondern dasselbe Bild aus derselben Position. Die Rekonstruktion
braucht **Parallaxe**: der Vordergrund muss sich gegen den Hintergrund
verschieben. Also gehen, nicht drehen.

**Zwei Höhen.** Eine einzige Kreisbahn in einer Ebene ist mathematisch ein
entarteter Fall — alle Kamerapositionen liegen auf einem Kreis, und die Tiefe
entlang der Blickachse ist dann schlecht bestimmt. Einmal auf Brusthöhe herum,
einmal etwas höher oder tiefer. Kostet dreißig Sekunden.

**60 bis 120 Sekunden.** Aus einer Minute werden 240 Bilder mit reichlich
Überlappung. Kürzer wird lückenhaft, viel länger bringt wenig dazu.

**Nichts darf sich bewegen.** Keine Personen im Bild, keine schwankenden Blätter,
keine laufenden Bildschirme. Die Rechnung setzt eine **starre** Szene voraus;
alles Bewegte wird zu Schlieren oder verhindert die Posenschätzung ganz. Vier
Handyvideos auf diesem Rechner scheiterten genau daran: sie zeigten einen
Monitor mit einer scrollenden Webseite.

**Gleichmäßiges Licht, kein Blitz.** Bewölkter Himmel ist ideal, direkte Sonne
mit harten Schatten schlecht. Der Schatten gehört sonst zur Textur und wandert
mit dem Objekt.

**Nicht ganz nah heran.** Der Autofokus pumpt, und die Schärfentiefe wird zu
gering. Zwei bis drei Meter Abstand, dafür ganz herum.

**Belichtung feststellen.** Auf dem iPhone: auf das Motiv tippen und halten, bis
„AE/AF-Sperre" erscheint. Sonst ändert sich die Helligkeit während der Umrundung,
und dieselbe Fläche bekommt zwei verschiedene Farben.

## Was zählt: Bildpunkte

Der Unterschied zwischen einer matschigen und einer guten Rekonstruktion war in
den Versuchen **nicht** die Rechenzeit, sondern die Menge an Bildpunkten:

| Eingabe                | Bildpunkte gesamt | Ergebnis        |
| ---------------------- | ----------------- | --------------- |
| 120 Bilder à 800×600   | 58 Millionen      | 37.899 Splats   |
| 240 Bilder à 1600×1200 | 461 Millionen     | 381.676 Splats  |
| 427 Fotos à 8256×5504  | 19,4 Milliarden   | 204.684 Splats¹ |

¹ Die Vorlage-Aufnahme des Kaktus. Weniger Splats als der mittlere Fall, aber
jeder davon sitzt — dort waren es Einzelfotos aus einer Spiegellosen, keine
Videobilder.

Länger trainieren half **nicht**: derselbe Datensatz mit 30.000 statt 15.000
Schritten ergab keine besseren, sondern dünnere Splats.

**Also: in der höchsten Auflösung filmen, die das Handy kann.** 4K statt 1080p
ist der billigste Qualitätsgewinn, den es gibt.

## Der Befehl

```bash
npm run rekonstruieren -- --nur-pruefen                    # sind alle Werkzeuge da?
npm run rekonstruieren -- video.mov --nur-posen            # taugt die Aufnahme? (~2 Min.)
npm run rekonstruieren -- video.mov --aus szene.ply        # ganz durchrechnen
```

**Immer erst `--nur-posen`.** Es hält nach der Posenschätzung an und nennt zwei
Zahlen, die vorhersagen, was herauskommt:

| Zahl                | gut      | grenzwertig | Beispiel aus der Praxis                  |
| ------------------- | -------- | ----------- | ---------------------------------------- |
| registrierte Bilder | 100 %    | unter 80 %  | Drohnenumrundung 200/200, Zimmer 170/240 |
| Rückprojektion      | < 0,7 px | > 1,0 px    | Drohnenumrundung 0,53, Zimmer 1,11       |

Die geleistete Arbeit bleibt liegen: passt es, läuft derselbe Aufruf ohne
`--nur-posen` weiter, ohne die Bilder neu zu zerlegen oder COLMAP zu wiederholen.

Was dabei passiert, in fünf Schritten: Bilder aus dem Video, Kameraposen mit
COLMAP, Splats mit Brush, verkleinern auf unter 25 MiB, Vorschaubild. Auf einer
RTX 5070 dauert das bei 240 Bildern etwa **eine halbe Stunde**, das meiste davon
der Abgleich der Bilder untereinander.

Ansehen dann mit `npm run dev` und `/?szene=<Adresse der Datei>` — oder die
Datei einfach ins Fenster ziehen.

## Die Schalter für draußen

Eine Aufnahme im Freien hat drei Krankheiten, die drinnen nicht vorkommen. Alle
drei sind gemessen, nicht vermutet — an derselben Drohnenumrundung eines
Leuchtturms, 200 Bilder, jedes Mal derselbe Blickwinkel zum Vergleich.

**Der Horizont bläht den Ausschnitt auf.** Am Rand entstehen Splats, die nichts
zeigen: beim Leuchtturm lag der halbe Abstand bei 6,7 Einheiten, der größte bei 182. Ein Prozent der Splats bestimmte, wohin die Kamera schaut.

```bash
--beschneiden 97    # wirft weg, was weiter als das 97. Perzentil vom Median-Mittelpunkt liegt
--nadeln 8          # wirft Splats weg, deren längste Achse 8× die kürzeste ist
```

**Der Himmel frisst keine Splats.** Das war eine Annahme, drei Versuche lang,
und sie ist am 14.08. widerlegt worden. Gezählt wurde direkt: jeder der 449.379
Splats des Leuchtturms in 40 Kameras projiziert und gefragt, ob er dort im
maskierten Himmel landet.

| Splats, die im Himmel liegen …    | Anteil     |
| --------------------------------- | ---------- |
| in wenigstens 1 % ihrer Ansichten | **1,05 %** |
| in mehr als der Hälfte            | **0,71 %** |
| in praktisch allen                | **0,65 %** |

**Ein Prozent.** Die blauen Schlieren über dem Dschungel fallen ins Auge, aber
sie sind ein Rundungsfehler im Splat-Haushalt. Wer sie bekämpft, gewinnt nichts —
und genau das zeigten die drei Versuche, jeder auf seine Art:

| Versuch                | Eingriff                              | Gemessen                                                               |
| ---------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| `--radius 3`           | vor dem Training, an den Startpunkten | 338.778 Splats / 31,9 % Fläche gegen 449.379 / 51,1 % — **schlechter** |
| `--himmel`             | während des Trainings, an den Bildern | Schärfe 3,0 gegen 1017,6 — **viel schlechter**                         |
| Splats nachher löschen | nach dem Training, an den Splats      | trifft 0,7 % — **wirkungslos**                                         |

Der zweite ist der lehrreiche: **Maskieren macht es schlimmer.** Wo maskiert ist,
gibt es keine Strafe mehr; Splats, die dorthin fallen, bekommen keine Rückmeldung
und bleiben als beliebige weiße und türkise Schlieren stehen. Vorher hielt die
Aufsicht sie wenigstens in Zaum.

Der dritte konnte gar nicht wirken, weil es nichts zu holen gab. Damit ist die
Frage erledigt und nicht offen:

> Der Himmel kostet ein Prozent. Was eine Aufnahme im Freien matschig macht,
> liegt woanders — an der Menge der Bildpunkte, die hineingeht.

Beide Schalter bleiben, damit die Messung nachvollziehbar bleibt, und der Befehl
warnt, wenn jemand sie benutzt. Die Himmelsmaske selbst ist übrigens in Ordnung:
blaustichig-hell oder hell-farblos, und vom oberen Bildrand aus zusammenhängend,
sodass ein blaues Auto mitten im Bild stehen bleibt. Beim Leuchtturm hat sie
14,1 % der Bildfläche erwischt und die Grenze lag auf der Baumkrone. Am Ergebnis
ändert das nichts.

## Werkzeuge

Drei Programme, die nicht im Projekt liegen können (zu groß, fremde Lizenzen):

| Werkzeug | Wofür                    | Woher                                             |
| -------- | ------------------------ | ------------------------------------------------- |
| ffmpeg   | Video in Bilder zerlegen | <https://ffmpeg.org/download.html>                |
| COLMAP   | Kameraposen schätzen     | <https://github.com/colmap/colmap/releases>       |
| Brush    | Splats rechnen           | <https://github.com/ArthurBrussee/brush/releases> |

COLMAP in der Fassung **mit CUDA** nehmen, sonst dauert der Abgleich Stunden
statt Minuten. Beide brauchen eine NVIDIA-Karte.

Liegen sie nicht im Suchpfad, genügt ein Ordner:

```bash
VOLU_WERKZEUGE=D:\werkzeuge npm run rekonstruieren -- video.mov
```

Oder einzeln, etwa `VOLU_COLMAP=D:\colmap\bin\colmap.exe`.

## Wenn es schiefgeht

**„COLMAP konnte kein Modell bauen."** Fast immer die Aufnahme: zu schnell
gefilmt, zu wenig Überlappung, oder etwas hat sich bewegt. Nicht an den
Schaltern drehen, noch einmal filmen.

**Weniger als vier Fünftel der Bilder eingeordnet.** Das Ergebnis wird lückenhaft.
Meist hilft langsamer gehen und eine zweite Runde auf anderer Höhe.

**Die Szene steht auf dem Kopf.** Der Normalfall, nicht die Ausnahme — COLMAP
setzt sein eigenes Weltkoordinatensystem. Der Befehl kippt deshalb standardmäßig;
steht es danach falsch herum, hilft `--kein-kippen`.

**Ein Schleier über der Szene.** Zu viele sehr durchsichtige Splats. Das kommt
von zu aggressiver Verdichtung; mit weniger Trainingsschritten (`--schritte
15000`) wird es sauberer, aber auch dünner.
