# Produktfläche — Seiten, Funktionen, Knöpfe

**Stand:** 2026-08-12 · **Status:** Planungsdokument, **nicht** Teil von Phase 0
**Anlass:** Samet wollte pump.fun als Anschauungsmaterial, aber ausdrücklich nicht 1:1.

> [!wichtig]
> Phase 0 baut **keine** dieser Seiten. Der Zuschnitt aus der Spezifikation bleibt unangetastet:
> ein Renderer, kein Konto, kein Server. Dieses Dokument hält fest, **worauf wir hinbauen**,
> damit die Entscheidungen in Phase 0 nicht später im Weg stehen.

---

## 1. Was pump.fun gut macht (und was davon für uns taugt)

pump.fun ist eine Startrampe für Memecoins. Der Inhalt ist für uns völlig irrelevant —
die **Bauform** ist es nicht. Sie lösen ein Problem, das wir auch haben: wie bringt man
fremde Leute dazu, etwas zu erschaffen und es weiterzuschicken.

| Was sie tun                                                                       | Warum es wirkt                           | Für uns brauchbar?                         |
| --------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------ |
| **Eine einzige dominante Aktion** („start a new coin", oben mittig, unübersehbar) | Kein Nachdenken, was man hier soll       | ✅ **Ja** — bei uns: _Szene aufnehmen_     |
| **Lebendige Anzeige oben** („Now Trending"-Laufband)                              | Beweist, dass die Seite lebt             | ⚠️ **Form ja, Zweck nein** (siehe 2)       |
| **Raster aus dem, was andere gemacht haben**                                      | Das Erzeugnis _ist_ der Inhalt           | ✅ **Ja** — Szenen statt Münzen            |
| **Wenig Felder beim Erstellen, Rest hinter „mehr Optionen"**                      | Senkt die Hürde auf Sekunden             | ✅ **Ja**, direkt übernehmen               |
| **Eigene Seite je Erzeugnis mit teilbarer Adresse**                               | Das ist die Einheit, die verschickt wird | ✅ **Ja** — das ist bei uns sogar der Kern |
| **Leichtes Profil, kein schwerer Anmeldevorgang**                                 | Niemand bricht wegen eines Formulars ab  | ✅ **Ja**, aber anders (siehe 2)           |
| **Filter nach Themen**                                                            | Ordnung im Wildwuchs                     | ✅ **Ja**, später                          |
| **Merkliste**                                                                     | Wiederkommen                             | ➖ **Später**, kein früher Bedarf          |

## 2. Was wir bewusst **nicht** übernehmen

Das ist der wichtigere Teil des Dokuments. Jede Zeile hier ist eine Entscheidung über
die Marke, nicht über die Technik.

| Bei pump.fun                                             | Warum wir es weglassen                                                                                                                                                                                                                                |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Handel, Kurven, Marktkapitalisierung**                 | Wir verkaufen kein Glücksspiel. Wer eine Werkstatt aufnimmt, will sie zeigen, nicht handeln.                                                                                                                                                          |
| **Bestenlisten nach Geld**                               | Zahlen als Rangordnung erzeugen genau die Sorte Aufmerksamkeit, die Samet _nicht_ will. Er will Respekt für Können.                                                                                                                                   |
| **Druck erzeugende Laufbänder**                          | Das Laufband bei ihnen soll Angst machen, etwas zu verpassen. Wir behalten die Form, drehen den Zweck (siehe 3.1).                                                                                                                                    |
| **Anonymität als Voreinstellung**                        | Bei ihnen sinnvoll, bei uns falsch: wer etwas Schönes aufgenommen hat, soll seinen Namen drunter haben können. **Optional**, nicht erzwungen.                                                                                                         |
| **Der Feuerwehrschlauch** — Tausende belanglose Einträge | Das ist der größte Unterschied. Samets ganzes Handwerk beruht darauf, **nur abzugeben, was gemessen über der Latte liegt**. Eine Wand aus verwackelten Szenen widerspricht der Marke frontal. Unsere Schauseite ist **kuratiert**, nicht vollständig. |

> **Der Leitsatz daraus:** pump.fun ist auf _Menge_ gebaut. Wir bauen auf _Güte_.
> Alles, was aus dem Vorbild übernommen wird, muss diesen Filter passieren.

---

## 3. Die Seiten

### 3.1 Startseite — „die Halle"

Kein Textblock über uns. **Eine echte Szene, die von selbst fliegt**, formatfüllend. Das
Erzeugnis erklärt sich selbst.

- **Ein Hauptknopf:** _Szene aufnehmen_ — unübersehbar, sonst nichts Konkurrierendes.
- **Ein Nebenknopf:** _Ansehen, was andere gemacht haben_
- **Die lebendige Zeile** (unsere Fassung des Laufbands, ehrlich statt drängend):

  > _Heute 412 Szenen gerechnet — alle auf den Geräten der Leute. Serverkosten: 0 €._

  Diese Zeile ist keine Verzierung. Sie **ist unsere These**, in einem Satz, live belegt.
  Bei pump.fun soll das Laufband Gier auslösen; bei uns soll es die Frage auslösen,
  die wir wollen: _wie geht das?_

- Darunter ein **kuratierter Streifen** der besten Szenen — nicht die neuesten.

### 3.2 Aufnehmen — der Erschaffungsweg

Der wichtigste Ablauf im ganzen Produkt. Vier Schritte, kein Konto nötig, bis man
veröffentlichen will.

1. **Filmen** — Kamera an, Führungshilfe („langsam einmal herumgehen"), ~20 Sekunden
2. **Rechnen** — _auf dem Gerät._ Fortschritt sichtbar, mit der Zeile, die den Unterschied macht:
   > _Dein Video verlässt dieses Gerät nicht._
3. **Ansehen** — sofort durchfliegen, bevor irgendetwas gespeichert wird
4. **Behalten** — Titel eingeben, veröffentlichen **oder** nur herunterladen

Nach dem Vorbild: **wenig Felder sichtbar** (nur Titel), alles Weitere hinter
_mehr Angaben_ (Beschreibung, Ort, Verknüpfungen, Sichtbarkeit).

**Wichtig für unseren Weg:** Schritt 4 muss auch ohne Veröffentlichen funktionieren.
Wer nur die Datei will, bekommt sie. Das ist genau der Unterschied zu einer Plattform,
die einen einsperrt — und es ist glaubwürdig, weil ohnehin alles lokal gerechnet wurde.

### 3.3 Szenenseite — die Einheit, die verschickt wird

Die eigentliche Adresse, die im Chat landet. Formatfüllende Szene, fast keine Bedienelemente.

| Knopf             | Zweck                                                                         |
| ----------------- | ----------------------------------------------------------------------------- |
| **Teilen**        | Adresse kopieren, Vorschaubild für Messenger und soziale Netze                |
| **Einbetten**     | `<iframe>`-Schnipsel für die eigene Webseite — **das ist das HELIO-Geschäft** |
| **Herunterladen** | die Szenendatei, weil sie dem Aufnehmenden gehört                             |
| **Aufnahmeort**   | optional, nur wenn selbst angegeben                                           |
| **Melden**        | ab dem Tag, an dem Fremde veröffentlichen können                              |

Dazu unauffällig: Titel, wer es aufgenommen hat, wann — und **wie lange das Rechnen
auf welchem Gerät gedauert hat.** Letzteres ist unser stiller Angeber-Hinweis und
zugleich ein ehrlicher Messwert.

### 3.4 Wie es funktioniert — die Seite, die pump.fun nicht hat

Bei einer Handelsplattform wäre so eine Seite eine Fußnote. **Bei uns ist sie eine
Hauptseite**, weil unser ganzes Versprechen technisch ist und Samet den Respekt der
Leute will, die es beurteilen können.

Inhalt: was ein Splat ist · warum es im Browser läuft und nicht auf einem Server ·
wie groß das Modell ist · wie lange es auf welchem Gerät braucht · was **nicht**
übertragen wird. Mit echten Zahlen, nachprüfbar, und einem Verweis auf den Quelltext.

Diese Seite ist die Antwort auf _„boah, wie hat er das gemacht"_ — schriftlich.

### 3.5 Entdecken

Raster aus Szenen, Filter nach Art (Werkstatt · Raum · Gegenstand · draußen), Sortierung
nach _ausgewählt_ und _neu_. **Nicht** nach Beliebtheit — das würde die Jagd nach Zahlen
starten, die wir nicht wollen.

### 3.6 Sammlung — leichtes Profil

Name (frei wählbar), die eigenen Szenen, eine Adresse zum Weitergeben. Anmelden per
Verknüpfung in einer E-Mail, kein Passwort. Erst nötig, **wenn** man veröffentlichen will —
nicht davor.

### 3.7 Für Betriebe

Die einzige Seite, die es bei pump.fun so nicht gibt, weil sie zu unserem Weg gehört und
nicht zu deren. Für die HELIO-Liste: _Ihr Betrieb zum Durchfliegen, auf Ihrer eigenen
Webseite._ Beispiele, Preis, Kontakt. Führt zur Einbetten-Funktion aus 3.3.

---

## 4. Knöpfe, vollständig

**Immer sichtbar:** Szene aufnehmen · Entdecken · Wie es funktioniert · Sammlung
**Beim Aufnehmen:** Kamera starten · Aufnahme beenden · Nochmal · Ansehen · Titel · mehr Angaben · Veröffentlichen · Nur herunterladen
**Auf der Szenenseite:** Teilen · Einbetten · Herunterladen · Vollbild · Melden
**In der Szene:** Ziehen zum Drehen · Zwei Finger zum Zoomen · Ansicht zurücksetzen · Automatisch fliegen

Die letzte Zeile ist bereits Phase 0 — Ziehen, Zoomen und der Nachlauf entstehen in
Plan A, Aufgabe 6.

---

## 5. Was daraus für Phase 0 folgt

Nur zwei Dinge, und beide stehen schon in der Spezifikation:

1. **Das interne Szenenformat bleibt vom Dateiformat entkoppelt** — sonst lässt sich der
   Aufnahmeweg (3.2) später nicht andocken.
2. **Herunterladen muss immer möglich bleiben.** Das ist keine spätere Funktion, sondern
   ein Versprechen, das die Bauweise stützt: es wird lokal gerechnet, also gehört das
   Ergebnis dem Nutzer. Wer das später einschränkt, macht die Marke kaputt.

Alles andere in diesem Dokument wird **nach** Phase 0 entschieden.
