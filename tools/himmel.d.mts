/** Typen für `himmel.mjs` — siehe `szene-verkleinern.d.mts` zum Warum. */

/** Ist diese Farbe für sich genommen himmelverdächtig? */
export function himmelFarbe(r: number, g: number, b: number, streng?: number): boolean;

export interface HimmelOptionen {
  /** Über 1 wird die Regel strenger, darunter großzügiger. */
  streng?: number;
  /** Wie viele Zeilen am oberen Rand als Ansatzpunkt dienen. */
  randTiefe?: number;
}

/** Maske: 0 wo Himmel ist, 255 sonst. */
export function himmelMaske(
  rgb: Uint8Array,
  breite: number,
  hoehe: number,
  optionen?: HimmelOptionen,
): Uint8Array;

/** Welcher Anteil des Bildes ist maskiert, 0 … 1. */
export function anteilHimmel(maske: Uint8Array): number;
