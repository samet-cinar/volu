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

**Der Himmel legt einen Nebel über die Szene.** Er hat keine Tiefe, also kann
die Rechnung dort nichts lernen und setzt wenige, dafür riesige Splats hin. Am
Leuchtturm gemessen:

|                                             |            |
| ------------------------------------------- | ---------- |
| Anteil der Splats, die im Himmel liegen     | 0,87 %     |
| ihr Anteil an der Gesamtfläche aller Splats | **14,8 %** |

**Zählen führt hier in die Irre, messen nicht.** Ein Prozent klingt nach
Rundungsfehler; diese Splats sind aber rund zwanzigmal so groß wie der
Durchschnitt, und aus dem Aufnahmestandort liegen sie als Schleier über allem.
Genau dieser Irrtum ist am 14.08. einmal passiert.

**Es kommt darauf an, wann man eingreift.** Drei Versuche, drei Zeitpunkte:

| Versuch                 | Eingriff                              | Gemessen                                                               |
| ----------------------- | ------------------------------------- | ---------------------------------------------------------------------- |
| `--radius 3`            | vor dem Training, an den Startpunkten | 338.778 Splats / 31,9 % Fläche gegen 449.379 / 51,1 % — **schlechter** |
| `--himmel`              | während des Trainings, an den Bildern | Schärfe 3,0 gegen 1017,6 — **viel schlechter**                         |
| **Standard, seit 0.20** | **nach dem Training, an den Splats**  | **Schärfe 191,5 → 437,9 — mehr als verdoppelt**                        |

Der mittlere ist der lehrreiche: **Maskieren während des Trainings macht es
schlimmer.** Wo maskiert ist, gibt es keine Strafe mehr; Splats, die dorthin
fallen, bekommen keine Rückmeldung und wachsen unbeaufsichtigt zu Schlieren.
Vorher hielt die Aufsicht sie wenigstens in Zaum.

Hinterher zu löschen kann dagegen nichts verderben — das Training läuft
unverändert, es wird nur weggenommen. Jeder Splat wird in jede fünfte Kamera
projiziert; wer in der Mehrheit seiner Ansichten im maskierten Himmel landet,
fliegt raus. Das passiert **von selbst**, kostet eine Viertelminute und lässt
sich mit `--himmel-behalten` abstellen. Drinnen findet die Regel nichts und tut
nichts.

## Nur behalten, was die Bilder hergeben

Aus demselben Durchgang kommen zwei weitere Regeln, die dieselbe Frage stellen:
**ist dieser Splat durch die Aufnahme gedeckt?**

| Regel                      | Splats | Anteil an der Fläche | Schärfe danach |
| -------------------------- | ------ | -------------------- | -------------- |
| (nichts)                   | –      | –                    | 191,5          |
| im Himmel                  | 0,87 % | 14,8 %               | 437,9          |
| durch kein Bild belegt     | 0,11 % | 19,3 %               | 493,0          |
| größer als die Beobachtung | 0,66 % | 41,3 %               | **1026,1**     |

**Anderthalb Prozent der Splats halten drei Viertel der Fläche.** Wenige,
riesige, fast durchsichtige Gebilde — der Nebel über allem.

- **Durch kein Bild belegt:** keine der Ansichten hat diesen Splat je gesehen.
  Was keine Kamera gesehen hat, kann die Rechnung nicht gelernt haben.
- **Größer als die Beobachtung** (`--nebel`, Standard 0,05): eine echte
  Oberfläche ist klein gegen die Entfernung, aus der man sie sieht.

Wie weit man gehen darf, ist gemessen — und die Schärfe allein lügt dabei:

| `--nebel` | entfernt   | Schärfe  | gefüllte Fläche |
| --------- | ---------- | -------- | --------------- |
| 0,20      | 0,05 %     | 650      | 99,5 %          |
| **0,05**  | **0,66 %** | **1026** | **97,4 %**      |
| 0,02      | 4,94 %     | 1314     | 95,4 %          |
| 0,005     | 39,9 %     | 3551     | **65,6 %**      |

Bei 0,005 ist der Leuchtturm durchlöchert. Die Schärfe steigt trotzdem, **weil
Löcher Kanten sind.** Die gefüllte Fläche ist der Wächter, nicht die Schärfe.

**Bei Innenräumen ungeprüft:** dort steht die Kamera nah an der Wand, und eine
echte Wandfläche kann das Verhältnis erreichen, ohne Nebel zu sein. Wenn eine
Innenaufnahme löchrig wird, zuerst `--nebel 0.2` versuchen.

`--radius` und `--himmel` bleiben nur noch da, damit die Messungen
nachvollziehbar bleiben; der Befehl warnt, wenn jemand sie benutzt.

## Was ins 24-MiB-Budget passt

Cloudflare Pages nimmt keine Datei über 25 MiB. Darin steckt ein Tausch, den man
einmal messen und dann nie wieder diskutieren muss: **blickwinkelabhängige Farbe
oder mehr Splats?** Ein Splat kostet mit Farbe 92 Byte, ohne 56.

Am Kinderzimmer verglichen, alle aus demselben Blickwinkel:

| Fassung                | Splats      | Schärfe | Urteil am Bild               |
| ---------------------- | ----------- | ------- | ---------------------------- |
| ohne Deckel, mit Farbe | 1.117.859   | 400     | die Vorlage                  |
| **24 MiB, ohne Farbe** | **449.380** | **404** | **Buchstabenteppich lesbar** |
| 24 MiB, mit Farbe      | 273.533     | 364     | Teppich verschwimmt          |
| 12 MiB, mit Farbe      | 136.762     | 320     | deutlich weicher             |

**Menge schlägt Farbe, solange Bytes knapp sind.** Deshalb rechnet der Befehl
standardmäßig mit `--sh 0`. Wer den Deckel nicht braucht — für den eigenen
Rechner, für eine Vorführung vom USB-Stick —, nimmt `--sh 1 --mib 200` und
bekommt beides.

Bemerkenswert: 449.380 Splats mit 24 MiB liegen in der Schärfe **über** der
ungekürzten Fassung mit 1,1 Millionen. Das ist kein Widerspruch, sondern die
bekannte Schwäche des Maßes — beim Ausdünnen fallen zuerst die großen, weichen
Splats, und weniger Weichzeichnung misst als mehr Schärfe. Das Bild entscheidet,
nicht die Zahl.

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
