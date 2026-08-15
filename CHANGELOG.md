# Änderungen

Nach [Keep a Changelog](https://keepachangelog.com/de/1.1.0/).
Versionierung nach [SemVer](https://semver.org/lang/de/).

## [0.24.0] — 2026-08-15

### Neu — ein Bild statt eines Fehlers

Auf der Seite eines Kunden darf nie ein schwarzer Kasten mit einer Meldung über
WebGPU stehen. Ein Besucher weiß nicht, was WebGPU ist — er sieht, dass die
Seite des Betriebs kaputt ist. Das ist schlimmer, als gar nichts anzubieten.

Der Ausweg lag schon da: die Rekonstruktion legt neben jede Szene ein
Vorschaubild. Kann die Grafikkarte nicht, tritt `leuchtturm.png` an die Stelle
von `leuchtturm.ply` — der Besucher sieht den Raum, nur unbeweglich. Erst wenn
auch das Bild nicht lädt, kommt die Meldung.

**Zwei Mängel im Vorschau-Werkzeug, die dabei aufgefallen sind:**

- Es rahmte mit `frameScene` statt mit dem mitgelieferten Startblick. Das
  Ersatzbild hätte einen **anderen** Blick gezeigt als die Anzeige, die es
  ersetzt — bei einem Innenraum den Blick von außen auf die Wand.
- Ohne Zielangabe schrieb es `szene.png` ins Arbeitsverzeichnis. Der Betrachter
  sucht das Bild aber **neben der Szene**, unter demselben Namen. Jetzt landet
  es dort.

**Ungeprüft:** ein echter Browser ohne WebGPU stand nicht zur Verfügung. Die
Ableitung des Bildnamens ist getestet, das Zusammenspiel im Browser nicht.

## [0.23.1] — 2026-08-15

### Geändert — ohne Blickwinkelfarbe veröffentlichen, weil Menge sie schlägt

Unter dem 24-MiB-Deckel kostet Farbe zu viel: ein Splat mit ist 92 Byte, ohne 56. Am Kinderzimmer gemessen, alles aus demselben Blickwinkel:

| Fassung                | Splats      | Schärfe | am Bild                  |
| ---------------------- | ----------- | ------- | ------------------------ |
| ohne Deckel, mit Farbe | 1.117.859   | 400     | die Vorlage              |
| **24 MiB, ohne Farbe** | **449.380** | **404** | Buchstabenteppich lesbar |
| 24 MiB, mit Farbe      | 273.533     | 364     | Teppich verschwimmt      |

`--sh 0` ist deshalb die neue Voreinstellung der Kette. Wer den Deckel nicht
braucht, nimmt `--sh 1 --mib 200` und bekommt beides.

Dass die gekürzte Fassung **schärfer** misst als die ungekürzte, ist kein
Widerspruch: beim Ausdünnen fallen zuerst die großen, weichen Splats, und
weniger Weichzeichnung misst als mehr Schärfe. Das Bild entscheidet.

## [0.23.0] — 2026-08-15

### Neu — der Raum lässt sich in eine fremde Seite einbetten

Der Nutzen entsteht erst, wenn der Raum auf der Seite des **Kunden** steht.
Bis jetzt ging das gar nicht: `frame-ancestors 'self'` und
`X-Frame-Options: SAMEORIGIN` haben jedes Einbetten verboten.

Beides ist gefallen — als **bewusste Entscheidung**, deren Begründung in
`public/_headers` steht. Die Gefahr, gegen die die Zeilen schützen, heißt
Clickjacking und setzt voraus, dass es hier etwas zu erklicken gibt, das
Schaden anrichtet: kein Konto, keine Sitzung, kein Server, keine Daten, und
`connect-src 'self'` verbietet jedes Senden nach außen. Wer einen Klick
erschleicht, gewinnt einen anderen Blickwinkel auf einen Leuchtturm. Was bleibt,
ist kein Sicherheits- sondern ein Kostenproblem: fremde Seiten können unsere
Auslieferung verbrauchen.

`?einbetten=1` streicht dabei alles zusammen, was zu **unserer** Seite gehört:
Werkzeugleiste, Erklärtafel, Messwerte, Ablagefläche. Es bleibt die Szene, ein
kleines Zeichen und der Bewegungshinweis. Die Statuskarte hilft beim Laden und
verschwindet, sobald der Raum steht — ein Dateipfad auf einer Kundenseite ist
nur Rauschen.

Geprüft wird beides **echt**: `pruefung/einbetten.html` ist die Seite eines
erfundenen Handwerksbetriebs, die den Raum über einen anderen Port einbindet —
für den Browser eine fremde Herkunft, also der wirkliche Fall.

**Zwei Prüfungen kamen dazu**, weil beide Fehler live passiert sind:

- Die Sicherheitsprüfung meldet jetzt, wenn `X-Frame-Options` zurückkommt: es
  überstimmt `frame-ancestors` still und würde das Einbetten wieder verbieten.
- Dieselbe Prüfung liest `_headers` **ohne Kommentarzeilen**. Die Datei erklärt
  ihre eigenen Entscheidungen, und dabei kommen Kopfzeilennamen im Fließtext
  vor — die naive Suche hielt die Erklärung für die Sache selbst.

### Behoben — `hidden` tat nichts

`.hud { display: flex }` ist stärker als das eingebaute `[hidden]` des Browsers.
Für `#stats`, `#about` und `#drop` stand die Gegenregel einzeln da; für `#tools`
fehlte sie, und der Einbett-Modus lief ins Leere — die Werkzeugleiste blieb
sichtbar. Jetzt einmal für alle `.hud`.

### Gemessen — Innenräume funktionieren

Der erste Innenraum durch die **ganze** Kette: 225 Fotos eines Kinderzimmers aus
dem Deep-Blending-Datensatz, unser COLMAP, unser Brush, unsere Aufräumregeln.

|                     |                                  |
| ------------------- | -------------------------------- |
| registrierte Bilder | **225 von 225**                  |
| Rückprojektion      | **0,604 px** (Leuchtturm: 0,786) |
| Splats              | 1.117.859                        |

Der Buchstabenteppich ist lesbar. Damit ist die offene Frage beantwortet: die
Posenschätzung kann Innenräume, und Samets Zimmervideo war der Engpass — nicht
der Code.

**Und die Warnung aus 0.22 hat ihren ersten echten Fall gefangen.** Mit
`--nebel 0.02` fielen drinnen 14,8 % der Splats und die gefüllte Fläche stürzte
auf 77,9 % — Löcher, genau wie befürchtet, weil die Kamera drinnen nah an der
Wand steht. Der Standard 0,05 hält 99,4 %.

## [0.22.0] — 2026-08-14

### Neu — Fliegen statt Umkreisen

Die Kamera hat einen festen Punkt umkreist. Für einen Kaktus auf einem Tisch ist
das richtig; für eine Insel, einen Raum oder eine Straße ist es falsch — dort
will man **hindurch**, nicht **herum**. W A S D haben bis jetzt nur gedreht, nie
bewegt. Samets Urteil dazu war „die Bewegung ist scheisse", und es stimmte.

- **W A S D** bewegen, **Leertaste** hoch, **Q** runter, **Umschalt** schneller
- **Ziehen** sieht sich um, ohne die Stelle zu verlassen
- **F** wechselt zwischen Fliegen und Umkreisen

Der Zustand der Kamera bleibt derselbe (Ziel, Abstand, Gierung, Neigung); nur
die Bedeutung ändert sich. Umkreisen dreht das **Auge um das Ziel**, Fliegen
dreht das **Ziel um das Auge**. Dadurch bleibt der Rest unverändert — dieselbe
Blickmatrix, derselbe Sortierer.

Eine Szene mit gefilmtem Standort im Dateikopf startet **von selbst** im
Flugbetrieb: sie ist ein Ort. Eine ohne startet im Umkreisen: sie ist ein Ding.

Das Tempo hängt an der Szenengröße, nicht an einer festen Zahl — eine
Rekonstruktion kennt keine Meter. Schräg fliegen ist nicht schneller als
geradeaus, und „hoch" steht auf der Welt-Hochachse, damit man beim Blick nach
unten steigt statt rückwärts zu fliegen. 16 Tests.

### Neu — die weißen Striche

Im Browser waren nach allen bisherigen Regeln noch helle Striche zu sehen.
`--nadeln 8` traf davon **null** Splats: sie haben ein Achsverhältnis von nur
4,3. Gemessen sind es papierdünne, fast durchsichtige Bänder —

|                   | die 2000 längsten | alle  |
| ----------------- | ----------------- | ----- |
| längste Halbachse | 1,081             | 0,051 |
| längste/mittlere  | 4,3               | 3,4   |
| Deckkraft         | 0,094             | –     |

**Die Form trennt sie nicht, die Länge schon.** `--striche <faktor>` (Standard 10) wirft weg, was länger als das Zehnfache des **Medians der Szene selbst**
ist. Gegen den Median, weil eine Rekonstruktion keine Meter kennt.

Schärfe 936,8 → 1116,4 bei 98,2 % gefüllter Fläche. Bei Faktor 6 fällt die
Fläche auf 95,2 % — dort beginnt es, echte Oberfläche zu fressen.

### Geändert — zwei Ansichten statt einer

`ohneBeleg` verlangt jetzt **zwei** Ansichten. Aus einem einzigen Bild ist keine
Tiefe bestimmbar; ein Splat, den nur eine Kamera gesehen hat, kann überall auf
dem Sehstrahl liegen. Daraus entstehen die ausgefransten Ränder, wo die Drohne
nur einmal vorbeikam. Kostet 0,18 % der Splats.

## [0.21.0] — 2026-08-14

### Neu — nur behalten, was die Bilder hergeben: Schärfe 191,5 → 1026,1

Drei Regeln, die alle dasselbe fragen: **ist dieser Splat durch die Aufnahme
gedeckt?** Alle drei greifen **nach** dem Training, wo nichts mehr zu verderben
ist, und alle drei sind an derselben Drohnenumrundung gemessen.

| Regel                          | Splats     | Anteil an der Fläche | Schärfe danach |
| ------------------------------ | ---------- | -------------------- | -------------- |
| (nichts)                       | –          | –                    | 191,5          |
| im Himmel                      | 0,87 %     | 14,8 %               | 437,9          |
| **durch kein Bild belegt**     | **0,11 %** | **19,3 %**           | 493,0          |
| **größer als die Beobachtung** | **0,66 %** | **41,3 %**           | **1026,1**     |

**Die mittlere Spalte ist die eigentliche Nachricht.** Anderthalb Prozent der
Splats halten drei Viertel der gesamten Splat-Fläche. Es sind wenige, riesige,
fast durchsichtige Gebilde — der Nebel, der über allem lag.

- **Durch kein Bild belegt:** 1.802 Splats hat keine der 80 Ansichten je
  gesehen. Was keine Kamera gesehen hat, kann die Rechnung nicht gelernt haben.
- **Größer als die Beobachtung:** eine echte Oberfläche ist klein gegen die
  Entfernung, aus der man sie sieht. Wessen längster Halbmesser ein Zwanzigstel
  seines nächsten Beobachtungsabstands erreicht, überspannt fast drei Grad des
  Blickfelds — das ist Dunst, keine Fläche. Einstellbar mit `--nebel`.

### Wo die Grenze liegt — und warum die Schärfe allein lügt

| `--nebel`           | entfernt   | Schärfe  | gefüllte Fläche |
| ------------------- | ---------- | -------- | --------------- |
| 0,20                | 0,05 %     | 650      | 99,5 %          |
| **0,05 (Standard)** | **0,66 %** | **1026** | **97,4 %**      |
| 0,02                | 4,94 %     | 1314     | 95,4 %          |
| 0,005               | 39,9 %     | 3551     | **65,6 %**      |

Bei 0,005 ist der Leuchtturm durchlöchert. Die Schärfe steigt trotzdem, **weil
Löcher Kanten sind** — genau die Schwäche des Maßes, die seit dem 13.08. in
`szene-vergleich.mts` dokumentiert ist. Die gefüllte Fläche ist der Wächter.

Voreingestellt ist deshalb 0,05: der größte Teil des Gewinns, weit weg von der
Kante. **Bei Innenräumen ungeprüft** — dort steht die Kamera nah an der Wand,
und eine echte Wandfläche kann das Verhältnis erreichen, ohne Nebel zu sein.

## [0.20.0] — 2026-08-14

### Neu — die Himmels-Splats fallen nach dem Training weg

**Schärfe vom Aufnahmestandort: 191,5 → 437,9.** Der Leuchtturm steht danach mit
Gebäude, Weg und Plattform da, wo vorher ein Schleier lag. Das ist der erste
Eingriff gegen den Himmel, der etwas bringt — nach zwei gescheiterten.

Der Unterschied ist der **Zeitpunkt**. Vorher eingreifen (Startpunkte begrenzen)
nimmt der Rechnung nur den Anfang weg; während des Trainings eingreifen
(maskieren) macht es schlimmer, weil ein maskierter Bereich keine Strafe mehr
trägt und die Splats dort unbeaufsichtigt wuchern. **Hinterher** löschen kann
dagegen nichts verderben: das Training läuft unverändert, es wird nur
weggenommen.

Jeder Splat wird in jede fünfte Kamera projiziert; wer in der Mehrheit seiner
Ansichten im Himmel landet, fliegt raus. Standardmäßig an, abschaltbar mit
`--himmel-behalten`, kostet rund eine Viertelminute.

### Korrigiert — 0.19.1 hat die falsche Größe gemessen

Dort stand, der Himmel halte 1 % der Splats und sei damit ein Rundungsfehler.
Die Zahl stimmt und der Schluss war falsch:

|                                             |            |
| ------------------------------------------- | ---------- |
| Anteil der Splats, die im Himmel liegen     | 0,87 %     |
| ihr Anteil an der Gesamtfläche aller Splats | **14,8 %** |

Diese Splats sind rund zwanzigmal so groß wie der Durchschnitt. Wer sie zählt,
hält sie für nichts; wer ihre Fläche misst, sieht den Nebel.

### Ein Vorzeichen, das 98 % der Szene gelöscht hat

Beim ersten Durchlauf blieben von 1.574.712 Splats 6.598 übrig. `himmelMaske`
schreibt **0 für Himmel** (so erwartet Brush eine Maske), die neue Auswertung
liest **ungleich null als Himmel** — die Szene fiel weg und der Himmel blieb.
Die Umkehr steht jetzt in einer eigenen Funktion mit zwei Tests, einer davon
gegen die echte Ausgabe von `himmelMaske` statt gegen ein nachgebautes Beispiel.
Der erste Test hatte den Fehler nicht gefunden, weil er meine eigene Konvention
voraussetzte.

## [0.19.1] — 2026-08-14

### Gemessen — der Himmel hält ein Prozent der Splats, nicht „einen guten Teil"

Die Annahme, die drei Versuche und zwei Fassungen lang im Projekt stand, ist
falsch. Statt weiter zu vermuten wurde gezählt: jeder der 449.379 Splats des
Leuchtturms in 40 Kameras projiziert und gefragt, ob er dort im maskierten
Himmel landet.

| Splats, die im Himmel liegen …    | Anteil     |
| --------------------------------- | ---------- |
| in wenigstens 1 % ihrer Ansichten | **1,05 %** |
| in mehr als der Hälfte            | **0,71 %** |
| in praktisch allen                | **0,65 %** |

Damit erledigt sich die ganze Fragestellung, samt des dritten Ansatzes, der noch
als offener Punkt notiert war (Splats nach dem Training löschen): er trifft
0,7 % und kann nichts bewirken.

Die blauen Schlieren fallen auf, aber sie sind ein Rundungsfehler im
Splat-Haushalt. Was eine Aufnahme im Freien matschig macht, liegt woanders — an
der Menge der Bildpunkte, die hineingeht.

`--radius` und `--himmel` bleiben erhalten, damit die Messungen nachvollziehbar
bleiben. Die Kette **warnt** jetzt, wenn jemand sie benutzt, und die
Kopfkommentare der beiden Werkzeuge sagen selbst, dass sie nichts taugen.

## [0.19.0] — 2026-08-14

### Gemessen — die Himmelsmaske macht es schlechter, nicht besser

Die Vorhersage aus 0.18.0 war falsch. Derselbe Leuchtturm, dieselbe Kamera,
einmal mit und einmal ohne Maske: **Schärfe 3,0 gegen 1017,6.** Aus der Nähe ist
die maskierte Fassung ein einziger grüner Schleier.

Der Grund ist mechanisch und im Nachhinein offensichtlich: wo maskiert ist, gibt
es **keine Strafe mehr**. Splats, die dorthin fallen, bekommen keine Rückmeldung
und bleiben als beliebige weiße und türkise Schlieren stehen. Vorher hielt die
Aufsicht sie wenigstens in Zaum.

Damit sind zwei Versuche an derselben Sache gescheitert — `--radius` über die
Startpunkte, `--himmel` über die Bilder — und beide aus demselben Grund:

> Splats im Himmel entstehen nicht aus Startpunkten und verschwinden nicht durch
> weniger Aufsicht. Sie entstehen, weil die Rechnung dort nichts Besseres mit
> ihnen anzufangen weiß.

Beide Schalter bleiben, damit die Messung nachvollziehbar bleibt; `docs/aufnehmen.md`
rät ausdrücklich von beiden ab. Der nächste Ansatz wäre, die Splats im
maskierten Bereich **nach** dem Training zu löschen — ungeprüft.

## [0.18.0] — 2026-08-14

### Neu — den Himmel aus den Bildern nehmen

`--himmel` maskiert vor dem Training den Himmel in allen Bildern. Er hat keine
Tiefe — unendlich weit weg, aus jedem Blickwinkel gleich —, also kann die
Rechnung dort nichts lernen und füllt ihn mit großen, fast durchsichtigen
Flecken. Beim Leuchtturm waren das die blauen Schlieren über dem Dschungel.

Zwei Regeln, die zusammengehören:

1. **Farbe** — blaustichig und hell, oder hell und farblos.
2. **Zusammenhang** — nur was vom oberen Bildrand aus erreichbar ist, zählt.

Die zweite Regel ist der ganze Punkt. Ohne sie verschwindet jedes blaue Auto und
jedes helle Fenster mitten im Bild; ein Test hält das fest, ein zweiter, dass
der Himmel links und rechts an einem Turm vorbei zusammenhängend bleibt.

Das ist eine **Faustregel, kein Modell**, und sie versagt bei grauem Himmel über
grauer Fassade, bei Sonnenuntergängen und in Innenräumen. Deshalb meldet sie den
maskierten Anteil und warnt über 70 % und unter 1 % — bevor eine halbe Stunde
gerechnet wird, nicht danach. Beim Leuchtturm: 14,1 % im Mittel, 26,7 % im
schlimmsten Bild, Grenze auf der Baumkrone.

### Neu — Startpunkte auf einen Umkreis begrenzen

`--radius <faktor>` wirft aus dem COLMAP-Modell alles heraus, was weiter als das
Vielfache des halben Abstands vom Median-Mittelpunkt liegt. Median, nicht
Mittelwert: sonst ziehen genau die Ausreißer den Mittelpunkt zu sich, die weg
sollen.

**Gemessen hat es das Ergebnis verschlechtert** — 338.778 Splats und 31,9 %
gefüllte Fläche gegenüber 449.379 und 51,1 % ohne. Splats wachsen dort, wo die
Bilder es verlangen, nicht dort, wo Startpunkte liegen; die Begrenzung nimmt der
Rechnung nur den Anfang weg. Der Schalter bleibt für den Fall, dass eine Szene
tatsächlich zu weit reicht, aber der richtige Hebel ist `--himmel`.

Das negative Ergebnis steht in `docs/aufnehmen.md`, damit es niemand — ich
eingeschlossen — ein zweites Mal versucht.

## [0.17.0] — 2026-08-14

### Neu — ein Blickwinkel in der Adresse

`?yaw=&pitch=&abstand=` neben `?szene=`. Damit lässt sich ein bestimmter Blick
weitergeben, statt zu schreiben „dreh mal nach links und geh näher ran".

`abstand` ist bewusst ein **Faktor** auf den selbst gewählten Ausschnitt, kein
absoluter Wert: der hinge von der Größe der Szene ab, und die ist bei jeder
Aufnahme anders. So funktioniert dieselbe Adresse für einen Kaktus wie für eine
Drohnenaufnahme.

Das ist der erste Schritt zu dem, was als „teilbare Adresse je Szene" offen steht.

## [0.16.0] — 2026-08-14

### Neu — Ausreißer beschneiden und Nadeln entfernen

Eine Aufnahme im Freien erzeugt am Horizont Splats, die nichts zeigen, aber alles
verderben: sie blähen den umschließenden Quader auf, und der Blickausschnitt
richtet sich danach. Beim Leuchtturm lag der halbe Abstand bei 6,7 Einheiten und
der größte bei 182 — **ein Prozent der Splats machte das Bild unbrauchbar.**

- `--beschneiden <perzentil>` wirft weg, was weiter als das Perzentil vom
  **Median**-Mittelpunkt entfernt liegt. Median, nicht Mittelwert: sonst zögen die
  Ausreißer genau die Mitte weg, gegen die man sie misst.
- `--nadeln <verhältnis>` entfernt Splats, deren längster Halbmesser den
  **mittleren** um mehr als das Verhältnis übertrifft. Gemessen wird bewusst
  `größter / mittlerer` — `größter / kleinster` träfe die flachen **Scheiben** mit,
  und die sind genau richtig für eine Oberfläche.
- `npm run szene:ansehen` bekommt `--abstand`, weil der Bildausschnitt immer die
  ganze Szene umfasst und das im Freien zu weit weg ist.

**Ein Abzählfehler, den ein Test gefunden hat:** beim 95. Perzentil ist der erste
Ausreißer genau die Grenze und rutschte mit durch. Der Index muss den letzten
Splat treffen, der noch drinbleibt.

## [0.15.0] — 2026-08-14

### Neu — die Voruntersuchung, damit kein Abend an einer schlechten Aufnahme hängt

`--nur-posen` hält nach der Posenschätzung an: **zwei Minuten statt dreißig**, um
zu erfahren, ob eine Aufnahme taugt. Die geleistete Arbeit bleibt dabei liegen —
passt es, läuft derselbe Aufruf ohne den Schalter weiter, ohne die Bilder neu zu
zerlegen oder COLMAP zu wiederholen.

Der Anlass war ein Fehlschlag: ein 12-Sekunden-Zimmervideo lief dreißig Minuten
durch und ergab Nebel. Die Zahlen, die das vorher gesagt hätten, standen längst
da — sie waren nur zu spät zu sehen:

| Zahl                | Zimmervideo | Drohnenumrundung |
| ------------------- | ----------- | ---------------- |
| registrierte Bilder | 170 von 240 | **200 von 200**  |
| Punkte              | 15.211      | **96.651**       |
| Rückprojektion      | 1,11 px     | **0,53 px**      |

Dazu eine zweite Warnung, die dem Zimmervideo gefehlt hat: **über 1,0 Bildpunkten
Rückprojektion** heißt fast immer Bewegungsunschärfe.

## [0.14.0] — 2026-08-14

### Geändert — die Aufnahme auf der Startseite ist doppelt so dicht

Nah herangezoomt war sie unscharf: wattige Stacheln, matschige Erdkörner. Der Grund
war eine Entscheidung vom Vortag, kein Fehler — die CC0-Sammlung enthält **sechs**
Fassungen derselben Szene (142k bis 2 Mio. Splats), und gewählt war die zweitkleinste,
weil sie mit Kugelflächenfunktionen Grad 1 unter die 25-MiB-Grenze passte.

Bei gleicher Dateigröße standen zwei Wege offen. Gemessen wurde gegen die
**bestmögliche** Fassung — alle 452.451 Splats bei Grad 1, 39,7 MiB, zu groß zum
Veröffentlichen — bei gleicher Kamera, nah herangezoomt:

| Fassung                       | Splats  | größte Abweichung |
| ----------------------------- | ------- | ----------------- |
| bisher (aus dem 209k-Modell)  | 204.684 | 53 von 255        |
| **449.377 Splats ohne Glanz** | 449.377 | **31 von 255**    |
| 273.533 Splats mit Glanz      | 273.533 | 96 von 255        |

Die Wahl ist damit eindeutig, und sie ist die unerwartete: **ohne** blickwinkel­abhängige
Farbe, dafür mit doppelt so vielen Splats. Auf mattem Ton und wolligen Stacheln trägt der
Blickwinkel wenig bei, die Anzahl dagegen viel.

Der mittlere Abstand taugte hier **nicht** als Urteil und wurde verworfen: die alte
Fassung stammt aus einem eigenen Trainingslauf, ist also keine Teilmenge der dichten —
der Mittelwert misst dann nur „sieht insgesamt ähnlich aus", nicht die Güte im Detail.

Die Erklärtafel sagt jetzt, warum die Farbe hier **nicht** mit dem Blickwinkel wandert,
statt zu behaupten, dass sie es tut.

## [0.13.0] — 2026-08-13

### Behoben — drei Fehler, die erst der vollständige Durchlauf zeigte

Alle drei fallen in dieselbe Klasse: das Werkzeug **meldete etwas Falsches über
sich selbst**, während die Arbeit in Wahrheit gelang. Das ist schlimmer als ein
Absturz — es schickt jemanden los, seine Aufnahme zu wiederholen, obwohl sie gut
war.

1. **COLMAP schreibt seinen Bericht nach stderr.** Gelesen wurde nur stdout, also
   eine leere Zeichenkette, daraus „0 von 120 Bildern registriert" und die
   Warnung, die Aufnahme sei schlecht. Tatsächlich waren es 120 von 120 bei
   0,52 px Rückprojektionsfehler. `lauf()` legt beide Kanäle zusammen.
2. **Ein unlesbarer Bericht wurde als „null Bilder" ausgegeben.** Jetzt steht da,
   dass die Zahl fehlt — statt eine zu erfinden.
3. **Das Vorschaubild wurde still übersprungen**, mit der Begründung „tsx nicht
   verfügbar". Der wahre Grund: Node weigert sich seit Fassung 20, `.cmd`-Dateien
   ohne Shell zu starten, und unter Windows heißt `npx` eben `npx.cmd`. Der Umweg
   über `npx` entfällt, es läuft direkt `node --import tsx`.

Dazu der Schnitt, den die eigene 300-Zeilen-Grenze verlangt hat: `schritte.mjs`
trägt die drei Schritte, die fremde Programme aufrufen, `rekonstruktion.mjs` nur
noch Werkzeugsuche und Verdrahtung (220 Zeilen).

### Neu — aus einem eigenen Video wird eine eigene Szene

`npm run rekonstruieren -- video.mov --aus szene.ply` führt die ganze Kette aus:
Bilder aus dem Video, Kameraposen mit COLMAP, Splats mit Brush, verkleinern unter
25 MiB, Vorschaubild. Auf dem **eigenen Rechner**, ohne Server — passend zum Rest
des Vorhabens.

Am 13.08. wurde diese Kette einmal von Hand durchgerechnet. Was dabei gelernt
wurde, steckt jetzt im Werkzeug statt in einer Erinnerung:

- Die Rekonstruktion kommt fast immer **auf dem Kopf** heraus (COLMAP setzt sein
  eigenes Weltsystem) — deshalb wird standardmäßig gekippt.
- Ab 400 Bildern wird „jedes mit jedem" zäh; darüber schaltet es selbst auf den
  Reihenfolge-Abgleich um.
- Die Bilder werden **gleichmäßig über das ganze Video** verteilt genommen, nicht
  die ersten n — sonst hat man eine Sekunde Video statt einer Umrundung.
- Werden weniger als vier Fünftel der Bilder eingeordnet, sagt es das, statt ein
  lückenhaftes Ergebnis kommentarlos abzuliefern.

**[docs/aufnehmen.md](docs/aufnehmen.md)** ist der wichtigere Teil: das Filmen
entscheidet mehr als jede Einstellung. Zwei Höhen statt einer, nichts Bewegtes im
Bild, Belichtung feststellen, in höchster Auflösung — mit der Tabelle, die zeigt,
dass es die **Bildpunkte** sind und nicht die Rechenzeit.

**Zwei Fehler, beide beim ersten echten Durchlauf gefunden:**

1. Brush wird nach `brush/` entpackt, das Programm darin heißt `brush_app.exe` —
   die Suche sah nur unter `brush_app/` nach. Jetzt wird jeder Unterordner
   durchgesehen.
2. `existsSync` sagt auch zu einem **Verzeichnis** ja. Die Suche hielt deshalb
   den Ordner `colmap/` für das Programm, und Node versuchte, ein Verzeichnis
   auszuführen. Die Prüfung heißt jetzt `istDatei` und prüft auch so.

18 Tests für die prüfbaren Teile: Werkzeugsuche, Bildrate, Wahl des Abgleichs,
Lesen von COLMAPs Bericht.

## [0.12.0] — 2026-08-13

### Geändert — die Steuerung ist in drei Teile zerlegt

`controls.ts` waren 285 Zeilen, in denen Browser-Ereignisse und Kameralogik
durcheinanderliefen. Jetzt:

| Datei         | weiß                                       | weiß **nicht**     |
| ------------- | ------------------------------------------ | ------------------ |
| `bewegung.ts` | wie sich eine Kamera bewegt (rein, 163 Z.) | nichts vom Browser |
| `eingabe.ts`  | was der Besucher tut (169 Z.)              | nichts von Kameras |
| `controls.ts` | die Naht zwischen beiden (104 Z.)          | —                  |

Der Gewinn ist nicht Ordnung, sondern **Prüfbarkeit**: die Zeitschritte für
Tasten, Nachlauf und Leerlauf steckten vorher im Ereigniscode und waren ohne
Browser nicht erreichbar. Sie sind jetzt reine Funktionen mit zehn neuen Tests —
darunter, dass Pfeiltaste und Buchstabe dasselbe tun, dass sich zwei
gegensätzliche Tasten aufheben und dass die Kamera auch nach 500 gehaltenen
Schritten nicht über den Pol kippt.

### Neu — die Verdrahtung selbst wird geprüft

`test/controlsVerdrahtung.test.ts` baut eine Zeichenfläche nach und feuert echte
Ereignisfolgen: ziehen, kneifen, Rad, Taste halten, Fokus verlieren, lösen.
Vierzehn Fälle, ohne Browser.

Das ist keine Zierde: geprüft wurde die Aufteilung zuerst im Browser, und dort
bewegte sich nichts — in einem Hintergrund-Tab drosselt Chrome die
Zeichenschleife auf etwa ein Bild je Sekunde, ein funktionierender Regler sieht
dann genauso aus wie ein kaputter. Die Gegenprobe: vertauscht man Drehen und
Schieben, fallen drei der vierzehn Fälle.

## [0.11.0] — 2026-08-13

### Neu — die Szene erscheint, während sie lädt

Bisher sah der Besucher 18 MiB lang nichts. Jetzt steht nach dem ersten
Netzstück etwas auf dem Bildschirm, und die Szene füllt sich.

Möglich macht das der Kopf einer 3DGS-`.ply`: er nennt die Splat-Anzahl und die
Satzbreite, danach ist der Dateikörper eine Tabelle fester Breite. Es lässt sich
also jederzeit ausrechnen, wie viele Splats aus den bisher eingetroffenen Bytes
**vollständig** sind. Die Puffer auf der Grafikkarte haben von Anfang an ihre volle
Größe; gezeichnet wird nur, was schon da ist.

- `src/scene/strom.ts` — der Stromleser, mit fünf Tests. Darunter der Nachweis,
  dass Netzstücke exakt dieselbe Szene ergeben wie ein Lesen am Stück, und zwar
  bei 1 Byte, 7 Byte, 64 kB und der ganzen Datei am Stück.
- `parsePlyBereich` schreibt einen Bereich in vorhandene Felder, wahlweise an eine
  andere Stelle als in der Datei. Ohne diesen Versatz läge die Szene beim Laden
  zweimal im Speicher.
- Der Blickausschnitt **wächst mit**, bis der Besucher selbst dreht.

**Zwei Fehler, die dabei zuerst drin waren** — beide durch die eigenen Prüfungen
gefunden, nicht durch Nachdenken:

1. Der Leser kopierte bei jedem Aufruf den gesamten bisher empfangenen Puffer.
   Bei 18 MiB und rund 290 Netzstücken wären das über 5 GB Speicherverkehr, der
   Aufwand also quadratisch. Aufgefallen ist es, weil der Test mit 1-Byte-Stücken
   in eine Zeitüberschreitung lief. Der Parser bekommt jetzt die belegte Länge
   gesagt und liest ohne Kopie.
2. Die Kamera rahmte nur einmal, nach dem ersten Abschnitt. Eine Datei ist aber
   nicht räumlich sortiert — bei der Prüfszene steht der Torus am Anfang und der
   Boden am Ende, der Blick klebte also am Torus, während der Rest unsichtbar um
   ihn herum entstand.

Für `.splat` gibt es das nicht: ohne Kopf keine vorab bekannte Splat-Anzahl. Der
Worker meldet das als „geht nicht stufenweise" statt als Fehler, und die Datei
wird wie bisher am Stück gelesen.

## [0.10.0] — 2026-08-13

### Geändert — die Sortierung läuft auf der Grafikkarte

Die letzte bewusste Architekturschuld aus Phase 0 ist weg. Bisher lief die
Tiefensortierung in einem eigenen Thread und ihr Ergebnis hinkte ein bis zwei Bilder
nach (ADR 0002). Jetzt läuft dieselbe Zählsortierung als Compute-Shader im **selben
Befehlsblock** wie das Bild — die Reihenfolge gehört damit zu genau diesem Blickwinkel.
Siehe [ADR 0006](docs/adr/0006-sortierung-auf-der-grafikkarte.md).

Gemessen auf einer RTX 5070:

| Szene                       | vorher           | jetzt                |
| --------------------------- | ---------------- | -------------------- |
| 250.000 Splats, 1920×937    | 5,0 ms · 195 B/s | **3,6 ms · 278 B/s** |
| 2.000.000 Splats, 1920×1080 | 23,2 ms · 43 B/s | 23,3 ms · 42,9 B/s   |

Die 42 % bei 250.000 Splats kommen **nicht** vom schnelleren Sortieren, sondern davon,
dass die Reihenfolge nicht mehr je Bild als Megabyte zur Grafikkarte übertragen wird.
Bei zwei Millionen Splats bestimmt die Rasterung die Bildzeit; drei Compute-Durchgänge
über zwei Millionen Splats kosten dort weniger als eine halbe Millisekunde.

**Der Tiefenbereich kommt jetzt aus der Szenenhülle** statt aus einem eigenen
Durchgang über alle Splats: die acht Ecken des Quaders in den Kameraraum gerechnet
umschließen zwangsläufig jeden Splat. Der Bereich wird dadurch bis zu √3 weiter als
nötig — hergeleitet und in `test/tiefenbereich.test.ts` festgehalten.

### Neu

- `/pruefung/sortierung.html` rechnet das Ergebnis der Grafikkarte nach: Permutation,
  Ordnung nach Tiefe und gleiche Tiefe an gleicher Stelle wie beim Hauptprozessor, aus
  vier Blickwinkeln. **Sie hat beim ersten Lauf sofort einen Fehler gefunden**:
  `layout: 'auto'` leitet das Bindungslayout aus dem ab, was ein Durchgang tatsächlich
  anfasst — der Präfix-Durchgang bekam ein Layout mit einer einzigen Bindung. Das
  Layout wird jetzt von Hand angegeben.
- Zwei zusätzliche Shader-Prüfungen ohne Grafikkarte: die drei Compute-Einstiegspunkte
  samt Bindungen, und die Größe des Uniform-Blocks (32 Byte) — dieselbe stumme Falle,
  die dieses Projekt schon einmal ein schwarzes Bild gekostet hat.

### Entfernt

- `src/scene/sorter.ts` und `src/scene/sorter.worker.ts`. `sortByDepth` bleibt: der
  Referenz-Renderer braucht es, und es ist der Prüfstein für die neue Fassung.

## [0.9.0] — 2026-08-13

### Neu — die Kette für Phase 1 einmal ganz durchgerechnet

`npm run szene:umrundung` rendert eine Umrundung als Bildfolge **und als Video** —
und schreibt die **wahren Kameraposen** daneben. Damit lässt sich die Rekonstruktion
prüfen, ohne sie zu glauben: bei einem Handyvideo weiß niemand, wie die Kamera
wirklich stand, und jeder Fehler ließe sich auf „schlecht gefilmt" schieben.

Damit wurde die vollständige Kette gemessen —
**Szene → Video → Bilder → COLMAP → Brush → `.ply` → VOLU**:

| Schritt                                         | Ergebnis                                                  |
| ----------------------------------------------- | --------------------------------------------------------- |
| 120 Bilder, 800×600, aus dem Video zurückgeholt | alle mit Kompressionsartefakten                           |
| COLMAP 4.1.1, Posenschätzung                    | **120 von 120 registriert**, Rückprojektion 0,52 px       |
| Posen gegen die Wahrheit                        | mittlerer Fehler **0,065 %** der Kamerabahn, max 0,167 %  |
| Brush 0.3.0, 15.000 Schritte                    | 37.899 Splats, 3,3 MiB, rund 90 Sekunden auf der RTX 5070 |
| Ergebnis in VOLU                                | erkennbar, 200 Bilder/s                                   |

Die Rekonstruktion kam — wie schon die Aufnahme aus Postshot — **auf dem Kopf**
heraus, weil COLMAP sein eigenes Weltkoordinatensystem setzt. `--kippen` aus 0.8.0
hat das ohne Änderung erledigt. Die Ausrichtung ist damit kein Sonderfall, sondern
der Normalfall.

**Was der Versuch nicht zeigt:** ein gerendertes Video hat keine Bewegungsunschärfe,
keinen Rolling Shutter und perfekte Belichtung. Geprüft ist die Klempnerei, nicht die
Schwierigkeit einer echten Aufnahme.

## [0.8.0] — 2026-08-13

### Neu — eine echte Aufnahme statt einer erzeugten

`public/scene.ply` ist nicht länger eine gerechnete Kunstszene, sondern ein
**fotografierter Kaktus**: 427 Bilder einer Nikon Z7II, gerechnet mit Postshot,
veröffentlicht von steam studio / 3D SCAN STUDIO iris (Tokio) unter **CC0**. Die
Namensnennung ist nicht verlangt, sondern erbeten — sie steht jetzt an drei Stellen:
in der Seite, im README und als Kommentar im Kopf der `.ply`.

Geprüft wurde vorher, was sonst schiefgeht: SceneSplat-7K ist ausdrücklich
nichtkommerziell, Mip-NeRF 360 nennt auf der offiziellen Seite **gar keine** Lizenz,
und bei einem GitHub-Repo mit CC-BY-Aufkleber ist die Herkunft der Szenen ungeklärt —
ein Aufkleber auf fremdem Material hilft niemandem.

Aus 46,1 MiB wurden 18,0 MiB, **ohne einen einzigen Splat zu verlieren**: der Grad der
Kugelflächenfunktionen sank von 3 auf 1. Alle 204.684 Splats sind da, die Farbe ändert
sich weiterhin mit dem Blickwinkel.

### Neu — Szenen kippen, samt Beweis

Die Aufnahme kam **auf dem Kopf** aus Postshot: Topf oben, Pflanze unten. Kein
Blickwinkel hilft dagegen, die Daten müssen gedreht werden. `--kippen` dreht Lage,
Splat-Drehung **und** Kugelflächenfunktionen um 180 Grad um die x-Achse.

Die Vorzeichen der Kugelflächenfunktionen sind hergeleitet, nicht geraten — und das
steht nicht nur als Behauptung im Kommentar: **die gekippte Szene aus dem mitgekippten
Blickwinkel muss dasselbe Bild ergeben wie das Original, um 180 Grad gedreht.** Der
Test rendert beide mit dem Referenz-Renderer und vergleicht Bildpunkt für Bildpunkt.

Gegenprobe, damit der Test nicht bloß Zierde ist: lässt man ein einziges Vorzeichen
weg, steigt der größte Unterschied von 2 auf **104 von 255**. Der Test greift.

Grad 2 und 3 sind nicht hergeleitet und werden abgelehnt statt geraten.

### Neu — eine Szene ansehen, ohne Browser

`npm run szene:ansehen <datei.ply>` rendert mit dem Referenz-Renderer in ein PNG. Wer
eine Aufnahme nur an ihrer Dateigröße misst, merkt einen Farbstich oder eine falsche
Ausrichtung erst live — dieses Werkzeug hat genau die verkehrte Ausrichtung gefunden.

### Behoben — eine Falle, die noch keiner ausgelöst hatte

`npm run scene:demo` schrieb nach `public/scene.ply`. Sobald dort die echte Aufnahme
liegt, hätte der nächste Aufruf sie **wortlos überschrieben** — und sie ist nicht
wiederherstellbar, sie kam aus einer 1,4-GB-Sammlung. Erzeugte Szenen liegen jetzt
ausnahmslos unter `pruefung/szenen/`, Echtes und Erzeugtes teilen sich keinen Ordner
mehr. Der Auslieferungsstand enthält dadurch nur noch **eine** Szene: 18,0 statt
31 MiB.

## [0.7.0] — 2026-08-13

### Neu — echte Aufnahmen veröffentlichbar machen

`tools/szene-verkleinern.mjs` drückt eine echte 3DGS-`.ply` unter eine vorgegebene
Grenze. Zwei Hebel, in der Reihenfolge, die am wenigsten kostet:

1. **Grad der Kugelflächenfunktionen senken** — von Grad 3 auf Grad 1 fallen 36 der
   45 Koeffizienten weg, gut zwei Drittel der Datei. Lage, Form und Grundfarbe bleiben
   Bit für Bit gleich; verloren geht nur die Änderung der Farbe mit dem Blickwinkel.
2. **Splats ausdünnen** — erst wenn das nicht reicht, und zwar nach Deckkraft mal
   Ausdehnung statt nach Zufall. Eine Faustregel, im Code auch so benannt.

**Die Falle, gegen die ein Test steht:** `f_rest_0 … f_rest_44` sind **kanalweise**
geordnet — erst 15 Koeffizienten für Rot, dann Grün, dann Blau. Wer beim Senken auf
Grad 1 einfach `f_rest_0 … f_rest_8` behält, nimmt neun Rot-Koeffizienten und keinen
für Grün und Blau; das Ergebnis hat einen Farbstich, der wie ein Beleuchtungsfehler
aussieht. Der Test prüft mit einer Datei, in der jeder Koeffizient seinen eigenen Index
als Wert trägt, dass genau `0,1,2 | 15,16,17 | 30,31,32` überleben.

10 Tests, darunter der Durchlauf über die Kommandozeile gegen eine echte Demo-Datei.

## [0.6.1] — 2026-08-13

### Behoben — die Veröffentlichung wäre gescheitert

`npm run scene:gross` legte seine Prüfszene unter `public/` ab, und `public/` wird
beim Bau **unverändert** nach `dist/` kopiert. Im Auslieferungsstand lagen damit
184 MB `gross.ply` und 64 MB `gross.splat`. Cloudflare Pages nimmt keine Datei über
**25 MiB** an — und meldet das erst nach Minuten Hochladen. Gefunden beim Vorbereiten
der ersten Veröffentlichung, nicht bei ihr.

- Prüfszenen liegen jetzt unter `pruefung/szenen/` und sind im Auslieferungsstand nie
  dabei. Im Entwicklungsserver bleiben sie erreichbar:
  `/pruefung/last.html?szene=/pruefung/szenen/gross.ply`.
- `npm run check:grenzen` prüft `dist/` gegen die Grenzen des Anbieters (25 MiB je
  Datei, 20.000 Dateien) und läuft in `npm run verify` mit. Dazu eine Warnschwelle bei
  20 MiB: die Demo-Szene liegt bei 21,9 MiB, eine weitere Ordnung
  Kugelflächenfunktionen würde sie über die harte Grenze heben.

### Neu

- `npm run deploy` mit fest eingebautem `--branch main`. Ohne dieses Kennzeichen
  landet der Stand auf einer Vorschau-Adresse statt auf der Produktionsdomain, und die
  Ausgabe sieht in beiden Fällen nach Erfolg aus — dieselbe Falle hat bei einem
  anderen Projekt schon einmal zugeschlagen.
- `_headers` setzt Zwischenspeicher und Inhaltstyp jetzt auch für `.splat`, nicht nur
  für `.ply`.

## [0.6.0] — 2026-08-13

### Gemessen — das Abbruchkriterium der Spezifikation

Bisher unbelegt, jetzt nachgeholt. Gemessen mit der neuen Seite
`pruefung/last.html`, Median über 120 Bilder bei drehender Kamera:

| Szene                       | Auflösung       | Median  | Bilder/s |
| --------------------------- | --------------- | ------- | -------- |
| 250.000 Splats              | 1920×937        | 5,0 ms  | **195**  |
| 2.000.000 Splats, SH Grad 1 | 1920×1080       | 23,2 ms | **43**   |
| 2.000.000 Splats, SH Grad 1 | 1408×792 (73 %) | 15,1 ms | **66**   |

Bei zwei Millionen Splats und voller Auflösung werden die geforderten 60 Bilder je
Sekunde **nicht** erreicht — bei 73 % schon, und genau dorthin regelt der Regler von
selbst. Das Kriterium gilt damit als erfüllt, **unter Nutzung der Lastregelung**.
Gemessen auf einem Rechner, und der ist erkennbar kräftig; ein echter
Mittelklasse-Laptop liegt darunter.

### Behoben

- **Der Regler hat nie geregelt, wenn es wirklich langsam wurde.** Bildzeiten über
  100 ms galten als Aussetzer und wurden verworfen — eine Szene mit 8 Bildern je
  Sekunde (125 ms) verwarf damit _jeden_ Messwert, und die Auflösung blieb oben.
  Genau umgekehrt gedacht. Die Grenze liegt jetzt bei 1000 ms (ein Fensterwechsel
  dauert Sekunden), und geregelt wird über den **Median** statt den Mittelwert —
  der ist gegen einzelne Ausreißer unempfindlich und braucht keine Sonderbehandlung.
  Gefunden beim Messen mit zwei Millionen Splats.
- **Ein falscher Szenenpfad meldete das Falsche.** Ein Webserver liefert bei einer
  unbekannten Adresse gern die Startseite statt eines 404; der Parser sagte dann
  „keine .ply-Datei" — richtig, aber am Problem vorbei. Jetzt heißt es:
  „Unter … liegt keine Szene, sondern eine Webseite. Stimmt der Pfad?"

### Neu

- `pruefung/last.html` — Lastmessung, die das Zeichnen selbst antreibt und auf die
  Grafikkarte wartet, statt sich auf `requestAnimationFrame` zu verlassen. Im
  Hintergrund-Tab drosselt der Browser das sonst auf etwa ein Bild je Sekunde, und
  jede Messung von außen ist wertlos.
- `npm run scene:gross` erzeugt eine Szene mit zwei Millionen Splats.

## [0.5.1] — 2026-08-13

### Neu

- **Stand-Bildschirm** unter `/stand/` im Entwicklungsserver: Fortschritt je Phase,
  gemessene Zahlen, offene Punkte mit Zuständigkeit, die letzten Commits — und die
  **laufende Szene** gleich daneben im Rahmen. Die Seite lädt sich alle fünf
  Sekunden neu.
- `npm run stand` erzeugt die Daten dafür aus Git, `package.json` und einem echten
  Testlauf. Nur was sich nicht messen lässt (Phasen, offene Punkte), steht von Hand
  in `stand/fortschritt.json`.

Wie die Prüfseite liegt auch der Stand-Bildschirm außerhalb des Auslieferungsstandes:
`dist/` enthält acht Dateien, keine davon gehört dazu.

## [0.5.0] — 2026-08-13

### Neu

- **Gleichheitsprüfung: Shader gegen Referenz-Renderer.** `pruefung/gpu.html`
  zeichnet dieselbe Szene aus demselben Blickwinkel auf der Grafikkarte und
  vergleicht das Ergebnis mit dem Bild des Referenz-Renderers.
  **Gemessen: größter Unterschied 9 von 255** — die beiden Fassungen des
  Rechenwegs stimmen überein. Damit ist der offene Punkt aus ADR 0003 geschlossen.
  Die Seite ist nur im Entwicklungsserver erreichbar; `dist/` enthält sie nicht.
- **Bildrückgabe von der Grafikkarte** (`renderer.capture`). Nebenbei die
  Grundlage für ein späteres „Bild speichern".

### Bemerkenswert

Zwei Fallen bei der Bildrückgabe, beide im Code ausgeschrieben:

- `getCurrentTexture()` liefert bei **jedem** Aufruf eine neue Textur. Die Kopie
  muss im selben Befehlsblock stehen wie das Zeichnen — sonst kopiert man eine
  frische, leere Textur und bekommt ein schwarzes Bild.
- `requestAnimationFrame` wird in einem Tab, der nicht im Vordergrund liegt, auf
  nahezu null gedrosselt. Die Prüfung wartet deshalb auf
  `queue.onSubmittedWorkDone()` statt auf das nächste Bild.

## [0.4.1] — 2026-08-13

### Behoben

- **Auf einer echten Grafikkarte blieb das Bild schwarz.** Der Uniform-Block war
  176 Byte groß, die Struktur im Shader verlangte 192 — ein abschließendes
  `vec3u` erzwingt eine 16-Byte-Ausrichtung. WebGPU lehnt die Bindung in so einem
  Fall **stumm** ab: keine Ausnahme, kein Eintrag in der Konsole, nur ein
  schwarzes Bild. Gefunden bei der ersten Prüfung auf echter Hardware.
- **Fehler der Grafikkarte werden nicht mehr verschluckt.** `uncapturederror`
  wird abgefangen, in die Konsole geschrieben und in der Oberfläche angezeigt.
  Genau das hätte den Fehler oben sofort sichtbar gemacht.

### Neu

- **Der Shader-Test vergleicht die Blockgröße** mit `src/gpu/uniformLayout.ts`.
  Gegengeprüft: mit dem alten `vec3u` schlägt er an („expected 192 to be 176").
- Die Belegung des Blocks liegt jetzt als eigene, dokumentierte Datei vor.

### Gemessen

Erste Prüfung auf echter Hardware: **250.000 Splats bei ~195 Bildern pro Sekunde**,
5,0 ms Bildzeit, 1920×937 bei voller Güte, Kugelflächenfunktionen Grad 1 aktiv.
Das Glanzlicht wandert beim Drehen sichtbar mit.

## [0.4.0] — 2026-08-13

### Neu

- **Referenz-Renderer auf dem Hauptprozessor** (`src/render/reference.ts`). Er geht
  denselben Weg wie der Shader — Kovarianz, Projektion, Kegelschnitt, Sortierung,
  Mischen — nur langsam und in TypeScript. Damit entsteht ohne Grafikkarte ein
  vollständiges Bild.
- **Vergleichsbildprüfung.** Das erzeugte Bild wird gegen ein eingechecktes PNG
  geprüft. Weicht es ab, wird das tatsächliche Bild danebengelegt, damit man beide
  ansehen kann. Schließt den offenen Punkt aus ADR 0003.
- **Eigener PNG-Schreiber und -Leser** (`src/render/png.ts`, gut 100 Zeilen auf
  `zlib`). Eine Abhängigkeit dafür wäre ein schlechter Tausch, und ein
  Vergleichsbild soll man ansehen können, ohne ein Werkzeug zu installieren.
- Ein Test belegt, dass die blickwinkelabhängige Farbe tatsächlich wirkt: dieselbe
  Szene mit und ohne Kugelflächenfunktionen ergibt sichtbar verschiedene Bilder.

### Behoben

- **Die Demo-Szene war nicht reproduzierbar.** Sie nutzte `Math.random()`, also
  entstand bei jedem Lauf eine andere Szene — ein Vergleichsbild dagegen wäre
  wertlos gewesen. Jetzt mit festem Zufallskeim (Mulberry32); zwei Läufe liefern
  Byte für Byte dieselbe Datei.

## [0.3.0] — 2026-08-13

### Neu

- **Kugelflächenfunktionen bis Grad 3.** Die Farbe eines Splats hängt jetzt vom
  Blickwinkel ab: Glanzlichter wandern mit, statt aufgemalt zu sein. Das ist bei
  echten Aufnahmen der sichtbare Unterschied zwischen matt und lackiert.
  Der Rechenweg liegt wie die Kovarianz zweimal vor — geprüft in `src/math/sh.ts`,
  schnell in `splats.wgsl` (ADR 0003).
- **Umsortierung beim Lesen**: die Datei ordnet die Koeffizienten nach Kanal, wir
  nach Koeffizient, damit der Shader die drei Kanäle in einem Zug liest. Sieben
  Tests halten das fest — genau hier verdreht man etwas.
- **Speicherbudget für die Koeffizienten.** Grad 3 belegt 180 Byte je Splat; bei
  zwei Millionen Splats wären das 360 MB. Reicht es nicht, wird der Grad gesenkt
  statt den Ladevorgang scheitern zu lassen.
- **Die Speichergrenzen der Grafikkarte werden angehoben**, soweit das Gerät es
  zulässt. WebGPU deckelt einen Block sonst auf 128 MiB.
- Die Messwerte zeigen den Grad an, die Erklärtafel erklärt ihn.
- Die Demo-Szene hat ein wanderndes Glanzlicht auf dem Torus — sonst ließe sich
  nicht beurteilen, ob die Auswertung stimmt.
- **Die Shader werden in der Prüfkette eingelesen.** Ein Shader wird sonst erst
  beim Öffnen der Seite übersetzt; ein Tippfehler fällt also erst dem Nutzer auf.
  Der Test liest alle `.wgsl`-Dateien mit einem echten WGSL-Parser und prüft
  zusätzlich, dass die Bindungsnummern zu `renderer.ts` passen. Gegengeprüft.

### Behoben

- **Der Shader hätte sich nicht übersetzen lassen.** WGSL erlaubt kein dynamisches
  Indizieren eines mit `let` erzeugten Feldes; die Gewichte der Bänder lagen genau
  so vor. Gefunden beim erneuten Lesen, bevor es jemand gesehen hat — der neue
  Shader-Test fängt diese Art Fehler ab jetzt selbst.
- `points.wgsl` entfernt: der Punkt-Shader aus der ersten Fassung wurde seit der
  Splat-Rasterung nicht mehr benutzt.

## [0.2.1] — 2026-08-12

### Neu

- **`.splat`-Format wird gelesen** (32 Byte je Splat, Ausdehnung linear, Farbe und
  Drehung auf Bytes gestaucht). Die Oberfläche hat es vorher beworben, ohne es zu
  können — wer eine `.splat` ablegte, bekam „das ist keine .ply-Datei".
- **Formaterkennung über den Inhalt**, nicht über die Dateiendung. Eine umbenannte
  Datei funktioniert; die Endung dient nur noch der Fehlermeldung.
- **Vergleichstest beider Formate:** die Demo-Szene wird aus derselben Quelle in
  beide Formate geschrieben, und ein Test prüft, dass beide Parser dasselbe liefern.
  Das fängt genau die Fehler, die einzeln unauffällig bleiben — eine vergessene
  Exponentialfunktion, ein vertauschtes Quaternion, ein falscher Farbfaktor.
- Werden mehrere Dateien abgelegt, wird die genommen, die nach einer Szene aussieht.

### Behoben

- Der Ladebalken animierte `width` und erzwang damit bei jeder Fortschrittsmeldung eine
  neue Layout-Berechnung — ausgerechnet während geladen wird. Jetzt über `transform`.

## [0.2.0] — 2026-08-12

Aus dem Punktbetrachter wird ein echter Splat-Renderer mit Marke.

### Neu

- **Echte Gauss-Splat-Rasterung.** 3D-Kovarianz aus Skalierung und Drehung, Projektion
  in die Bildebene über eine Jacobi-Näherung, Kegelschnitt im Fragment-Shader,
  vormultipliziertes Alpha-Mischen. Der Rechenweg liegt zusätzlich als geprüfte
  TypeScript-Fassung vor (`src/math/covariance.ts`, ADR 0003).
- **Tiefensortierung** als Zählsortierung in einem eigenen Thread. Die Anzeige nutzt die
  zuletzt fertige Reihenfolge, damit die Bildrate nie an der Sortierung hängt (ADR 0002).
- **Lastregelung**: die Auflösung folgt der gemessenen Bildzeit.
- **Messwerte** in der Oberfläche: Bildrate, Bildzeit, Auflösung, Güte, Splat-Anzahl —
  und die Serverlast, die per Bauart null ist.
- **Eigene Dateien** per Ziehen-und-Ablegen oder Dateiwahl. Sie verlassen das Gerät nicht.
- **Steuerung**: Verschieben mit Umschalt, Tastatur (WASD und Pfeile), Zwei-Finger-Zoom,
  Nachlauf, langsames Umkreisen im Leerlauf (aus bei reduzierter Bewegung).
- **Startblick** passt sich der Szene an, getrennt nach Höhe und Breite.
- **Marke VOLU**: Zeichen, Farbwelt, Typografie, Oberfläche, Erklärtafel.
- **Sicherheitskopfzeilen** und eine Inhaltsrichtlinie ohne `unsafe-*`, die Verbindungen
  nach außen technisch ausschließt (ADR 0004).
- **Gehärteter Parser**: Grenzwerte gegen Speicherangriffe, Wertprüfung gegen `NaN`,
  `Infinity` und überlaufende Skalierungen. 12 Tests halten die Abwehr fest.
- **Prüfskript** `check:security`, das den Auslieferungsstand gegen das eigene
  Versprechen prüft und den Bau scheitern lässt. Gegengeprüft.
- **Handwerk**: ESLint (streng, mit Typprüfung), Prettier, GitHub-Actions-Kette,
  Größenbudget, `ARCHITECTURE.md`, `SECURITY.md`, `CONTRIBUTING.md`, vier ADRs.

### Geändert

- Splats werden nicht mehr als runde Punkte gezeichnet.
- **Der Tiefentest ist entfallen.** Bei undurchsichtigen Punkten war er richtig; bei
  durchsichtigen Splats übernimmt die Sortierung diese Aufgabe.
- Die Demo-Szene nutzt flache, gerichtete Splats — so sieht eine echte Rekonstruktion
  aus, und nur so lässt sich die Kovarianz-Projektion überhaupt beurteilen.

### Behoben

- Der Regler senkte die Auflösung nach einem einzelnen Aussetzer. Bildzeiten über 100 ms
  sind kein Messwert fürs Zeichnen, sondern ein unterbrochener Tab, und werden verworfen.

## [0.1.0] — 2026-08-12

Fundament (Plan A).

### Neu

- WebGPU-Anbindung mit benannten Fehlerfällen statt schwarzem Bild.
- Vektor- und Matrixrechnung mit WebGPU-Tiefenkonvention (0 … 1, nicht −1 … 1).
- Kamerazustand mit Umkreisen und begrenzter Neigung.
- Parser für 3D-Gauss-Splat-Dateien im `.ply`-Format.
- Darstellung als Punktwolke, Laden im Hintergrund mit Fortschritt.
