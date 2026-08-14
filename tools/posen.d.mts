/** Typen für `posen.mjs` — siehe `szene-verkleinern.d.mts` zum Warum. */

export type Punkt3 = [number, number, number];

export interface Pose {
  id: number;
  name: string;
  /** Quaternion in COLMAPs Reihenfolge (w, x, y, z). */
  q: number[];
  t: number[];
}

/** Alle Posen aus einer COLMAP-`images.bin`. */
export function lesePosen(pfad: string): Pose[];

/** Wo die Kamera stand: C = −Rᵀ·t. */
export function kameraZentrum(q: number[], t: number[]): number[];

/** Median je Achse. Wirft, wenn nichts übergeben wurde. */
export function medianPunkt(punkte: number[][]): number[];

/** Eine wirklich gefilmte Stelle, gerichtet auf `ziel`. */
export function blickpunkt(
  posen: Pose[],
  ziel: number[],
  optionen?: { kippen?: boolean },
): { auge: number[]; ziel: number[] };

/** Der Startblick eines COLMAP-Modells als sechs Zahlen, oder null. */
export function startblickAusModell(modell: string, kippen?: boolean): string | null;
