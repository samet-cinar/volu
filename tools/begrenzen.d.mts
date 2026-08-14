/** Typen für `begrenzen.mjs`. */

export interface Punkt {
  x: number;
  y: number;
  z: number;
  /** Byte-Bereich dieses Punktes in der Ursprungsdatei. */
  von: number;
  bis: number;
}

export function lesePunkte(bytes: Uint8Array): Punkt[];

export function mittelpunkt(punkte: Punkt[]): { x: number; y: number; z: number };

export function imUmkreis(
  punkte: Punkt[],
  faktor: number,
): {
  drin: number[];
  grenze: number;
  halber: number;
  mitte: { x: number; y: number; z: number };
};

export function schreibePunkte(bytes: Uint8Array, punkte: Punkt[], drin: number[]): Buffer;

export function begrenzeModell(
  modell: string,
  ziel: string,
  faktor: number,
): { ziel: string; vorher: number; nachher: number; grenze: number; halber: number };
