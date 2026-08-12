# Sicherheit

VOLU verspricht einen Satz: **was du hier hineingibst, verlässt dein Gerät nicht.**
Dieses Dokument sagt, wie das durchgesetzt wird, wo die Grenzen liegen und was
ausdrücklich _nicht_ geschützt ist.

Ein Versprechen, das nur in der Werbung steht, ist keines. Deshalb ist jede Zusage
unten entweder technisch erzwungen oder als Annahme gekennzeichnet.

---

## 1. Was zu schützen ist

| Gut                          | Warum es zählt                                                                                                                                           |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Die Aufnahme des Nutzers** | Eine Szene zeigt eine Wohnung, eine Werkstatt, ein Firmengelände. Das ist mit die persönlichste Datei, die jemand hat.                                   |
| **Das Gerät des Nutzers**    | Die Anwendung liest fremde Dateien und schiebt daraus Daten auf die Grafikkarte. Fehler hier bringen den Tab, im schlechtesten Fall den Treiber zu Fall. |
| **Die Glaubwürdigkeit**      | Ein einziger stiller Netzaufruf würde das ganze Versprechen entwerten.                                                                                   |

## 2. Gegen wen

| Angreifer                                   | Weg hinein                                              | Was ihn stoppt                                                               |
| ------------------------------------------- | ------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **Bösartige `.ply`-Datei**                  | jemand schickt eine Datei zum Öffnen                    | Grenzwerte und Wertprüfung im Parser (§ 3.2)                                 |
| **Bösartige Szenen-Adresse**                | `?szene=` in der Adresszeile                            | `connect-src 'self'` — fremde Adressen sind nicht abrufbar                   |
| **Eingeschleuster Code**                    | eine Abhängigkeit oder ein Bauschritt schleust Code ein | keine Laufzeit-Abhängigkeiten (§ 3.4), Inhaltsrichtlinie ohne `unsafe-*`     |
| **Neugieriger Betreiber** (auch wir selbst) | eine später eingebaute Auswertung                       | die Inhaltsrichtlinie verbietet uns die Verbindung genauso wie jedem anderen |

## 3. Was dagegen getan wird

### 3.1 Die Seite kann nicht nach außen sprechen

`public/_headers` setzt:

```
default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:;
connect-src 'self'; worker-src 'self' blob:; base-uri 'none'; form-action 'none';
object-src 'none'; frame-ancestors 'self'
```

`connect-src 'self'` heißt: **es gibt keinen Weg, Daten an eine fremde Adresse zu
senden** — kein `fetch`, kein Bild-Pixel, kein WebSocket. Das gilt auch für uns.
Wollten wir später doch etwas messen, müssten wir diese Zeile ändern, und das steht
sichtbar in der Versionsgeschichte.

Es gibt kein `unsafe-inline` und kein `unsafe-eval`. Deshalb liegt die Gestaltung in
einer eigenen Datei (`src/ui/shell.css`) statt in einem `<style>`-Block.

**Erzwungen, nicht gehofft:** `scripts/check-security.mjs` prüft den fertigen
Auslieferungsstand auf eingebettete Skripte, eingebettete Gestaltung,
`style=`-Attribute, `onclick`-Attribute, aufgeweichte Richtlinien und Verweise auf
fremde Adressen. Der Bau schlägt fehl, wenn etwas davon auftaucht. Die Prüfung ist
gegengeprüft: mit einem eingeschleusten `<style>` schlägt sie an.

### 3.2 Fremde Dateien werden misstrauisch gelesen

Eine `.ply` ist Eingabe von außen. `src/scene/limits.ts` setzt die Grenzen, sie sind
in `test/plyHardening.test.ts` festgehalten:

| Schutz                                          | Wogegen                                                                                                                    |
| ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Höchstens 16 Mio. Splats                        | Ein Kopf mit `element vertex 4000000000` würde sonst mehrere Gigabyte anfordern und den Tab beenden — ganz ohne Schadcode. |
| Höchstens 2 GB Datei                            | dasselbe, eine Stufe früher                                                                                                |
| Kopf höchstens 64 kB                            | Ein Kopf ohne `end_header` würde sonst endlos durchsucht                                                                   |
| Höchstens 256 Eigenschaften                     | aufgeblähte Kopfzeilen                                                                                                     |
| Rohwert der Skalierung ≤ 20                     | `exp(710)` ist unendlich; ein einziger solcher Splat würde die gesamte Bildfläche überdecken                               |
| `NaN`/`Infinity` werden ersetzt                 | verhindert unendliche Kovarianzen und damit unbrauchbare Bilder                                                            |
| Deckkraft und Farbe auf 0…1 begrenzt            | dasselbe                                                                                                                   |
| Quaternion der Länge 0 wird zur Einheitsdrehung | verhindert eine Division durch null                                                                                        |

Die Größenangabe im Kopf wird **nie** blind geglaubt: vor dem Auslesen wird geprüft,
ob die Datei überhaupt so viele Bytes hat.

### 3.3 Auswertung in einem eigenen Rechenweg

Jede Datei wird in einem eigens erzeugten Hintergrund-Thread ausgewertet, der danach
sofort beendet wird. Eine kaputte Datei kann keinen dauerhaften Zustand hinterlassen,
und der Speicher ist danach sicher frei.

### 3.4 Keine Laufzeit-Abhängigkeiten

`dependencies` in der `package.json` ist **leer**. Alles, was ausgeliefert wird, steht
in diesem Repository. Es gibt keine fremde Bibliothek, über die ein Angriff auf die
Lieferkette hereinkommen könnte, und nichts wird von einem fremden Server nachgeladen.

### 3.5 Weitere Kopfzeilen

`X-Content-Type-Options: nosniff` · `Referrer-Policy: no-referrer` ·
`Strict-Transport-Security` · `Cross-Origin-Opener-Policy: same-origin` ·
`Permissions-Policy` schaltet Kamera, Mikrofon, Standort und 15 weitere
Schnittstellen ab, die diese Anwendung nicht braucht.

---

## 4. Was ausdrücklich **nicht** geschützt ist

Ehrlichkeit ist hier wichtiger als eine lange Liste:

- **Der Rechner des Nutzers, wenn er bereits übernommen ist.** Läuft dort Schadsoftware, hilft keine Kopfzeile.
- **Fehler in Browser oder Grafiktreiber.** Wir schieben Daten an WebGPU. Eine Lücke dort können wir nicht schließen — nur nichts Unsinniges hineingeben, siehe § 3.2.
- **Verkehrsanalyse.** Dass jemand VOLU aufruft, sieht der Netzbetreiber. Nur _was_ er sich ansieht, bleibt verborgen.
- **Der Auslieferungsweg.** Wer die veröffentlichten Dateien austauschen kann, kann alles. Dagegen hilft nur der Zugangsschutz beim Anbieter.
- **Denial of Service.** Eine gültige, aber riesige Datei kann das Gerät des Nutzers langsam machen. Die Grenzen aus § 3.2 mildern das; sie verhindern es nicht.

## 5. Wenn Phase 1 kommt

Sobald Aufnahmen tatsächlich veröffentlicht werden können, ändert sich das
Bedrohungsmodell grundlegend, und diese Punkte müssen **vor** der ersten Zeile Code
entschieden sein:

1. `frame-ancestors` muss geöffnet werden, damit das Einbetten funktioniert — mit Bedacht, nicht auf `*`.
2. Einwilligung zur Weiterverwendung muss freiwillig, verständlich und widerrufbar sein.
3. Aufnahmen zeigen fremde Menschen, Kennzeichen, Firmenschilder. Wer veröffentlicht, muss das wissen.

## 6. Eine Lücke melden

Bis es eine eigene Adresse gibt: über GitHub Issues, oder unmittelbar an den Betreiber
des Repositories. Bitte keine Einzelheiten öffentlich, bevor ein Gegenmittel steht.
