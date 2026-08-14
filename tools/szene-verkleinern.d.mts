/**
 * Typen für `szene-verkleinern.mjs`.
 *
 * Das Werkzeug bleibt bewusst reines JavaScript — es läuft ohne Bauschritt aus der
 * Kommandozeile. Der Test importiert es aber, und die typbewussten Linter-Regeln
 * lehnen einen untypisierten Import zu Recht ab. Diese Datei ist die Brücke.
 */

/** Koeffizienten je Kanal für einen Grad: 0 → 0, 1 → 3, 2 → 8, 3 → 15. */
export function koeffizienten(grad: number): number;

/** Aus der Anzahl der f_rest-Eigenschaften den Grad ableiten. */
export function gradAusAnzahl(anzahl: number): number;

export class PlyFehler extends Error {}

export interface PlyKopf {
  anzahl: number;
  props: string[];
  datenAb: number;
}

export function liesKopf(buffer: ArrayBuffer | Uint8Array): PlyKopf;

export interface VerkleinernOptionen {
  /** Zielgrad der Kugelflächenfunktionen. Nie höher als der in der Datei. */
  shGrad?: number;
  /** Obergrenze der Ausgabedatei in Byte. Darüber wird ausgedünnt. */
  maxBytes?: number;
  /** Zeilen, die als `comment` in den Dateikopf wandern (Herkunft, Lizenz). */
  kommentare?: string[];
  /** Szene um 180 Grad um die x-Achse kippen. */
  kippen?: boolean;
  /** Splats jenseits dieses Perzentils vom Median-Mittelpunkt wegwerfen. */
  beschneiden?: number;
  /** Nadeln entfernen: längster Halbmesser über diesem Vielfachen des mittleren. */
  nadeln?: number;
  /** Striche entfernen: länger als dieses Vielfache des Szenen-Medians. */
  striche?: number;
  /** Splats, die der Aufrufer aus eigener Kenntnis wegnehmen will. */
  entferne?: Set<number> | Iterable<number>;
}

export interface VerkleinernBericht {
  vorher: { bytes: number; splats: number };
  nachher: { bytes: number; splats: number };
  gradVorher: number;
  gradNachher: number;
  ausgeduennt: number;
  beschnitten: number;
  nadeln: number;
}

export function verkleinere(
  buffer: ArrayBuffer | Uint8Array,
  optionen?: VerkleinernOptionen,
): { datei: Buffer; bericht: VerkleinernBericht };

/** Der Startblick als Kommentarzeile, oder eine leere Liste. */
export function blickKommentar(roh: unknown): string[];

/** Splats, die der Aufrufer als überflüssig erkannt hat, fallen mit weg. */
