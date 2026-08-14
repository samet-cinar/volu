/** Typen für `himmel-splats.mjs` — siehe `szene-verkleinern.d.mts` zum Warum. */
import type { Pose } from './posen.d.mts';

export interface Kamera {
  breite: number;
  hoehe: number;
  fx: number;
  fy: number;
  cx: number;
  cy: number;
}

/** Liest `cameras.bin`, nur PINHOLE. Wirft bei anderen Modellen. */
export function leseKamera(bytes: Uint8Array): Kamera;

/** Drehmatrix zu einem Quaternion (w,x,y,z), zeilenweise. */
export function drehung(q: number[]): number[][];

/** Bildstelle eines Weltpunktes, oder null. */
export function projiziere(
  p: number[],
  r: number[][],
  t: number[],
  kamera: Kamera,
): { u: number; v: number; tiefe: number } | null;

/** Welche Splats liegen in mindestens `anteil` ihrer Ansichten im Himmel? */
export function himmelSplats(argumente: {
  punkte: (i: number) => number[];
  anzahl: number;
  posen: Pose[];
  kamera: Kamera;
  hole: (pose: Pose) => Uint8Array | null;
  anteil?: number;
}): Set<number>;

/** Derselbe Vorgang für ein ganzes COLMAP-Modell samt Bildern. */
export function findeHimmelSplats(argumente: {
  punkte: (i: number) => number[];
  anzahl: number;
  modell: string;
  bilderOrdner: string;
  jede?: number;
  anteil?: number;
}): { weg: Set<number>; ansichten: number };

/** Dreht „0 ist Himmel" in „1 ist Himmel". */
export function alsHimmelEins(maske: Uint8Array): Uint8Array;
