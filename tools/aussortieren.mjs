/**
 * Warnt, wenn die kamerabasierten Regeln zu viel wegnehmen.
 *
 * **Der Fall, gegen den das steht:** die Regeln sind alle an **einer**
 * Außenaufnahme gemessen. Drinnen steht die Kamera nah an der Wand, und eine
 * echte Wandfläche kann das Größenverhältnis erreichen, ohne Nebel zu sein.
 * Beim Leuchtturm fielen zusammen rund 2,4 % — wird daraus ein Fünftel, stimmt
 * die Annahme für diese Szene nicht, und das soll dastehen, bevor jemand
 * ratlos auf ein löchriges Ergebnis schaut.
 *
 * Gibt eine leere Zeichenkette zurück, wenn alles im Rahmen ist.
 */
export function warnungWennZuViel(entfernt, anzahl, grenze = 0.1) {
  if (anzahl === 0 || entfernt / anzahl < grenze) return '';
  return (
    `  ! ${((entfernt / anzahl) * 100).toFixed(1)} % der Splats fallen den ` +
    `Kamera-Regeln zum Opfer.\n` +
    `    Bei einer Aufnahme im Freien sind es rund 2 %. Drinnen kann die\n` +
    `    Nebel-Regel echte Wandflächen treffen — dann --nebel 0.2 oder ganz\n` +
    `    --himmel-behalten versuchen. Siehe docs/aufnehmen.md.`
  );
}

/**
 * Die Regeln, nach denen Splats **aussortiert** werden.
 *
 * Getrennt von `szene-verkleinern.mjs`, weil die dort über die eigene
 * 300-Zeilen-Grenze gewachsen ist — und weil die drei Regeln zusammengehören:
 * jede beantwortet auf ihre Art „ist dieser Splat durch die Aufnahme gedeckt".
 *
 * - **innerhalb** — liegt er überhaupt bei der Szene, oder am Horizont?
 * - **nadeln** — ist er eine Fläche oder ein Spieß?
 * - **striche** — ist er im Verhältnis zur Szene absurd lang?
 *
 * Alle drei bekommen dieselbe Form herein: den rohen Datenblock und den
 * gelesenen Kopf. Keine liest eine Datei, alle sind reine Rechnung.
 */

/**
 * Wirft weg, was weiter als das `perzentil` vom Mittelpunkt entfernt liegt.
 *
 * **Wozu:** eine Rekonstruktion im Freien erzeugt am Horizont und im Himmel
 * Splats, die nichts zeigen, aber alles verderben — sie blähen den
 * umschließenden Quader auf, und der Blickausschnitt richtet sich danach. Beim
 * Leuchtturm lag der halbe Abstand bei 6,7 Einheiten und der größte bei 182:
 * ein Prozent der Splats hat das Bild unbrauchbar gemacht.
 *
 * Der Mittelpunkt ist der **Median**, nicht der Mittelwert — sonst zögen die
 * Ausreißer genau die Mitte weg, gegen die man sie messen will.
 */
export function innerhalb(roh, { anzahl, props, datenAb }, perzentil) {
  const stride = props.length;
  const [ix, iy, iz] = ['x', 'y', 'z'].map((n) => props.indexOf(n));
  const lies = (i, slot) => roh.getFloat32(datenAb + (i * stride + slot) * 4, true);

  const median = (werte) => {
    const s = Float64Array.from(werte).sort();
    return s[Math.floor(s.length / 2)];
  };
  const mitte = [ix, iy, iz].map((slot) =>
    median(Array.from({ length: anzahl }, (_, i) => lies(i, slot))),
  );

  const abstand = new Float64Array(anzahl);
  for (let i = 0; i < anzahl; i++) {
    abstand[i] = Math.hypot(lies(i, ix) - mitte[0], lies(i, iy) - mitte[1], lies(i, iz) - mitte[2]);
  }
  // Der Index muss den **letzten** Splat treffen, der noch drinbleibt. Nimmt
  // man `floor(anzahl * perzentil / 100)`, ist das bereits der erste Ausreißer,
  // und der rutscht dann mit durch.
  const sortiert = Float64Array.from(abstand).sort();
  const index = Math.max(0, Math.ceil((anzahl * perzentil) / 100) - 1);
  const grenze = sortiert[Math.min(anzahl - 1, index)];

  const behalten = [];
  for (let i = 0; i < anzahl; i++) if (abstand[i] <= grenze) behalten.push(i);
  return { behalten, grenze, mitte };
}
/**
 * Findet die **Nadeln**: Splats, deren längster Halbmesser den mittleren um mehr
 * als `verhaeltnis` übertrifft.
 *
 * Zu unterscheiden von einer **Scheibe** — die ist flach (ein Halbmesser winzig,
 * die anderen beiden ähnlich) und genau richtig für eine Oberfläche. Eine Nadel
 * hat dagegen **einen** langen und zwei kurze Halbmesser und zeigt nichts an;
 * sie entsteht dort, wo die Tiefe schlecht bestimmt ist, und schießt als heller
 * Strich quer durchs Bild. Beim Leuchtturm waren es die weißen Striche über dem
 * Dschungel.
 *
 * Gemessen wird also `groesster / mittlerer` — nicht `groesster / kleinster`,
 * denn das trifft die Scheiben mit.
 */
export function nadeln(roh, { anzahl, props, datenAb }, verhaeltnis) {
  const stride = props.length;
  const is = ['scale_0', 'scale_1', 'scale_2'].map((n) => props.indexOf(n));
  if (is.some((i) => i < 0)) return new Set();

  const raus = new Set();
  for (let i = 0; i < anzahl; i++) {
    const basis = datenAb + i * stride * 4;
    const s = is
      .map((slot) => Math.exp(roh.getFloat32(basis + slot * 4, true)))
      .sort((a, b) => a - b);
    if (s[2] > s[1] * verhaeltnis) raus.add(i);
  }
  return raus;
}
/**
 * Findet die **Striche**: papierdünne, fast durchsichtige Bänder, die als
 * heller Strich quer durchs Bild schießen.
 *
 * Zu unterscheiden von den **Nadeln**, die `nadeln()` fängt. Der Unterschied
 * ist am 14.08. gemessen worden, nachdem Samet die Striche im Browser gesehen
 * hatte, obwohl `--nadeln 8` bereits gelaufen war — die Regel traf **null**
 * Splats, weil diese hier ein Achsverhältnis von nur 4,3 haben. Ihre Form:
 *
 * | | die 2000 längsten | alle |
 * | --- | --- | --- |
 * | längste Halbachse | 1,081 | 0,051 |
 * | längste/mittlere | 4,3 | 3,4 |
 * | Deckkraft | 0,094 | – |
 *
 * **Die Form trennt sie nicht, die Länge schon.** Der Median der längsten
 * Halbachse liegt bei 0,020, das 99. Perzentil bei 0,475, der größte bei 2,43 —
 * das Hundertzwanzigfache. Gemessen wird deshalb gegen den **Median der Szene
 * selbst**: eine Rekonstruktion kennt keine Meter, und was in einem Zimmer lang
 * ist, ist über einer Insel kurz.
 *
 * | Grenze | trifft | Anteil an der Fläche |
 * | --- | --- | --- |
 * | 50× Median | 0,12 % | 7,1 % |
 * | **20× Median** | **1,47 %** | **32,1 %** |
 * | 8× Median | 6,98 % | 65,3 % |
 */
export function striche(roh, { anzahl, props, datenAb }, faktor) {
  const stride = props.length;
  const is = ['scale_0', 'scale_1', 'scale_2'].map((n) => props.indexOf(n));
  if (is.some((i) => i < 0) || !faktor) return new Set();

  const laengen = new Float64Array(anzahl);
  for (let i = 0; i < anzahl; i++) {
    const basis = datenAb + i * stride * 4;
    laengen[i] = Math.max(...is.map((slot) => Math.exp(roh.getFloat32(basis + slot * 4, true))));
  }
  const median = Float64Array.from(laengen).sort()[Math.floor(anzahl / 2)];
  const grenze = median * faktor;

  const raus = new Set();
  for (let i = 0; i < anzahl; i++) if (laengen[i] >= grenze) raus.add(i);
  return raus;
}
