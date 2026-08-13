/** Typen für `kette.mjs` — siehe `szene-verkleinern.d.mts` zum Warum. */

export interface Werkzeug {
  zweck: string;
  woher: string;
}

export const WERKZEUGE: Record<string, Werkzeug>;

export interface SucheOptionen {
  umgebung?: Record<string, string | undefined>;
  ordner?: string | null;
  /** Muss **Datei** prüfen, nicht bloß Vorhandensein — sonst wird ein
   *  gleichnamiges Verzeichnis für das Programm gehalten. */
  istDatei: (pfad: string) => boolean;
  imPfad: (name: string) => string | null;
  /** Unterordner des Werkzeugordners — entpackte Programme heißen anders. */
  unterordner?: (ordner: string) => string[];
}

export function findeWerkzeug(name: string, optionen: SucheOptionen): string | null;

export function bilderRate(dauerSekunden: number, anzahl: number): number;

export function waehleAbgleich(anzahlBilder: number, grenze?: number): string;

export interface ModellBericht {
  bilder: number | null;
  punkte: number | null;
  beobachtungen: number | null;
  rueckprojektionPx: number | null;
}

export function leseModellBericht(text: string): ModellBericht;

export function bildpunkte(anzahl: number, breite: number, hoehe: number): number;
