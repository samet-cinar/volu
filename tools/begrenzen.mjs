import { readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync } from 'node:fs';
import { join, basename } from 'node:path';

/**
 * Begrenzt COLMAPs Punktwolke auf einen Umkreis um das Motiv.
 *
 * **Der Gedanke dahinter hat sich nicht bestätigt — dieser Schalter wird nicht
 * mehr empfohlen.** Er sollte verhindern, dass Splats für Himmel und Horizont
 * verbraucht werden, bevor das Motiv sie bekommt. Gemessen am 14.08. wurde es
 * dadurch schlechter (338.778 Splats und 31,9 % gefüllte Fläche gegen 449.379
 * und 51,1 % ohne), und eine Zählung ergab, dass der Himmel überhaupt nur
 * **1 %** der Splats hält. Splats wachsen dort, wo die Bilder es verlangen,
 * nicht dort, wo Startpunkte liegen.
 *
 * Der Code bleibt, weil die Messung nachvollziehbar bleiben soll und weil eine
 * Szene denkbar ist, die tatsächlich zu weit reicht. Siehe docs/aufnehmen.md.
 *
 * **Zur Einheit:** eine Rekonstruktion aus Bildern kennt keine Meter. Der
 * Maßstab ist frei, und erst ein bekannter Abstand in der Szene würde ihn
 * festlegen. Der Umkreis wird deshalb als **Vielfaches des halben Abstands**
 * angegeben: `--radius 3` behält, was höchstens dreimal so weit vom Mittelpunkt
 * weg ist wie die Hälfte aller Punkte. Das ist unabhängig von der Größe der
 * Szene und funktioniert für einen Kaktus wie für eine Insel.
 */

/** Liest `points3D.bin`. Das Format steht in COLMAPs Quelltext, hier nachgebaut. */
export function lesePunkte(bytes) {
  const sicht = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 0;
  const anzahl = Number(sicht.getBigUint64(at, true));
  at += 8;

  const punkte = [];
  for (let i = 0; i < anzahl; i++) {
    const start = at;
    const id = Number(sicht.getBigUint64(at, true));
    at += 8;
    const x = sicht.getFloat64(at, true);
    const y = sicht.getFloat64(at + 8, true);
    const z = sicht.getFloat64(at + 16, true);
    at += 24;
    at += 3; // Farbe
    at += 8; // Fehler
    const spur = Number(sicht.getBigUint64(at, true));
    at += 8 + spur * 8;
    punkte.push({ id, x, y, z, von: start, bis: at });
  }
  return punkte;
}

/** Der Mittelpunkt als Median — der Mittelwert würde von Ausreißern weggezogen. */
export function mittelpunkt(punkte) {
  const median = (werte) => {
    const s = Float64Array.from(werte).sort();
    return s[Math.floor(s.length / 2)];
  };
  return {
    x: median(punkte.map((p) => p.x)),
    y: median(punkte.map((p) => p.y)),
    z: median(punkte.map((p) => p.z)),
  };
}

/** Welche Punkte liegen innerhalb des Umkreises? */
export function imUmkreis(punkte, faktor) {
  const m = mittelpunkt(punkte);
  const abstand = punkte.map((p) => Math.hypot(p.x - m.x, p.y - m.y, p.z - m.z));
  const sortiert = Float64Array.from(abstand).sort();
  const halber = sortiert[Math.floor(sortiert.length / 2)];
  const grenze = halber * faktor;
  const drin = [];
  for (let i = 0; i < punkte.length; i++) if (abstand[i] <= grenze) drin.push(i);
  return { drin, grenze, halber, mitte: m };
}

/** Schreibt eine `points3D.bin` mit nur diesen Punkten. */
export function schreibePunkte(bytes, punkte, drin) {
  const stuecke = drin.map((i) => bytes.subarray(punkte[i].von, punkte[i].bis));
  const laenge = stuecke.reduce((s, t) => s + t.byteLength, 8);
  const out = Buffer.alloc(laenge);
  out.writeBigUInt64LE(BigInt(drin.length), 0);
  let at = 8;
  for (const t of stuecke) {
    out.set(t, at);
    at += t.byteLength;
  }
  return out;
}

/**
 * Legt neben dem Modell eine begrenzte Fassung an und gibt deren Pfad zurück.
 * Die Kameras bleiben unangetastet — begrenzt wird nur, was gebaut werden soll.
 */
export function begrenzeModell(modell, ziel, faktor) {
  mkdirSync(ziel, { recursive: true });
  for (const name of readdirSync(modell)) {
    if (basename(name) !== 'points3D.bin') copyFileSync(join(modell, name), join(ziel, name));
  }

  const bytes = readFileSync(join(modell, 'points3D.bin'));
  const punkte = lesePunkte(bytes);
  const { drin, grenze, halber } = imUmkreis(punkte, faktor);
  writeFileSync(join(ziel, 'points3D.bin'), schreibePunkte(bytes, punkte, drin));

  return {
    ziel,
    vorher: punkte.length,
    nachher: drin.length,
    grenze,
    halber,
  };
}
