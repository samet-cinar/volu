import type { SplatScene } from './types';
import { PlyFormatError, plyBauplan, leereSzene, parsePlyBereich, type PlyBauplan } from './ply';
import { MAX_HEADER_BYTES } from './limits';

/**
 * Wertet eine `.ply` aus, **während** sie noch geladen wird.
 *
 * Der Kopf einer 3DGS-`.ply` verrät bereits, wie viele Splats kommen und wie
 * breit ein Eintrag ist. Danach ist der Dateikörper eine Tabelle fester
 * Satzbreite — es lässt sich also jederzeit ausrechnen, wie viele Splats aus
 * den bisher eingetroffenen Bytes bereits vollständig sind.
 *
 * Ohne das sieht der Besucher 18 MiB lang nichts. Mit ihm steht nach dem
 * ersten Netzstück etwas auf dem Bildschirm, und die Szene füllt sich.
 *
 * Bewusst **kein** Zustand außerhalb dieses Objekts: eine kaputte Datei kann
 * nichts hinterlassen, was den nächsten Vorgang stört.
 */
export interface Stromleser {
  /** Nimmt das nächste Netzstück an. */
  nimm(stueck: Uint8Array): void;
  /**
   * Was seit dem letzten Aufruf vollständig geworden ist, oder `null`.
   * Der Bereich ist `[von, bis)`; die Werte stehen ab Index 0 in `teil`.
   */
  hole(): { von: number; bis: number; teil: SplatScene } | null;
  /** Kopfdaten, sobald sie gelesen werden konnten. */
  readonly bauplan: PlyBauplan | null;
  /** Wie viele Splats bereits vollständig sind. */
  readonly fertig: number;
  /** Alle Bytes, die bisher angekommen sind. */
  readonly bytes: number;
}

const ANFANG = 64 * 1024;

export function createStromleser(): Stromleser {
  /**
   * Ein einziger Speicher, der bei Bedarf **verdoppelt** wird — nicht je
   * Netzstück neu angelegt. Der Unterschied ist nicht kosmetisch: bei 18 MiB
   * und rund 290 Stücken wäre das Anlegen je Stück Hunderte Megabyte
   * Speicherverkehr.
   */
  let speicher = new ArrayBuffer(ANFANG);
  let laenge = 0;
  let bauplan: PlyBauplan | null = null;
  let ausgeliefert = 0;
  let fertig = 0;

  function erweitere(noetig: number): void {
    if (speicher.byteLength >= noetig) return;
    let groesse = speicher.byteLength;
    while (groesse < noetig) groesse *= 2;
    const neu = new ArrayBuffer(groesse);
    new Uint8Array(neu).set(new Uint8Array(speicher, 0, laenge));
    speicher = neu;
  }

  /**
   * Der Kopf ist erst lesbar, wenn `end_header` angekommen ist. Bis dahin
   * meldet der Parser einen unvollständigen Kopf — das ist hier **kein**
   * Fehler, sondern der Normalfall. Andere Beanstandungen (kein `ply` am
   * Anfang, Textformat, fehlende Eigenschaft) sind echte Fehler und werden
   * durchgereicht.
   */
  function versucheKopf(): void {
    if (bauplan) return;
    // Die Kennung ist drei Zeichen lang. Wer vorher urteilt, wirft eine Datei
    // weg, weil das erste Netzstück klein war.
    if (laenge < 3) return;
    // Nur der Kopfbereich wird kopiert, nicht die ganze Ablage: der Kopf ist
    // höchstens ein paar Kilobyte, der Rest womöglich Hunderte Megabyte.
    const sicht = speicher.slice(0, Math.min(laenge, MAX_HEADER_BYTES));
    try {
      bauplan = plyBauplan(sicht);
    } catch (err: unknown) {
      const unvollstaendig =
        err instanceof PlyFormatError && err.message.includes('Der Dateikopf ist unvollständig');
      if (!unvollstaendig) throw err;
    }
  }

  return {
    nimm(stueck: Uint8Array): void {
      erweitere(laenge + stueck.byteLength);
      new Uint8Array(speicher).set(stueck, laenge);
      laenge += stueck.byteLength;

      versucheKopf();
      if (!bauplan) return;

      const koerper = laenge - bauplan.dataOffset;
      if (koerper <= 0) return;
      fertig = Math.min(bauplan.count, Math.floor(koerper / bauplan.satzBytes));
    },

    hole() {
      if (!bauplan || fertig <= ausgeliefert) return null;
      const von = ausgeliefert;
      const bis = fertig;
      const teil = leereSzene({ ...bauplan, count: bis - von });
      // Ohne Kopie: der Parser liest den Speicher unmittelbar, `laenge` sagt
      // ihm, wie weit er belegt ist.
      parsePlyBereich(speicher, bauplan, teil, von, bis, 0, laenge);
      ausgeliefert = bis;
      return { von, bis, teil };
    },

    get bauplan() {
      return bauplan;
    },
    get fertig() {
      return fertig;
    },
    get bytes() {
      return laenge;
    },
  };
}
