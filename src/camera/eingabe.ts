import { ALLE_TASTEN } from './bewegung';
import { ALLE_FLUGTASTEN } from './fliegen';

/**
 * Alle Tasten, die irgendein Betriebsmodus braucht — mitsamt `f` zum
 * Umschalten. Beide Mengen zusammen, weil die Eingabeseite nicht wissen soll,
 * welcher Modus gerade läuft; das entscheidet `controls.ts`.
 */
const BEOBACHTETE_TASTEN: ReadonlySet<string> = new Set([...ALLE_TASTEN, ...ALLE_FLUGTASTEN, 'f']);

/**
 * Was der Besucher gerade tut — abgelesen aus Browser-Ereignissen.
 *
 * Diese Datei kennt **keine Kamera**. Sie beantwortet nur: welche Zeiger liegen
 * auf, wie weit haben sie sich bewegt, welche Tasten sind gedrückt, wie lange
 * ist nichts passiert. Was daraus für den Blickwinkel folgt, entscheidet
 * `controls.ts` mit den reinen Funktionen aus `bewegung.ts`.
 *
 * Die Trennung ist nicht kosmetisch: die Ereignisseite steckt voller
 * Browser-Eigenheiten (Zeiger einfangen, Kontextmenü, Fokusverlust,
 * Tasten in Eingabefeldern), die mit der Frage, wie sich eine Kamera bewegen
 * soll, nichts zu tun haben — und die man beim Lesen der Kameralogik nicht
 * sehen will.
 */

/** Eine Zeigerbewegung, umgerechnet in etwas, das die Kamera versteht. */
export type Geste =
  | { art: 'drehen'; dx: number; dy: number }
  | { art: 'schieben'; dx: number; dy: number }
  | { art: 'zoomen'; delta: number };

export interface EingabeAnschluss {
  /** Wird bei jeder Zeigerbewegung mit der daraus folgenden Geste gerufen. */
  onGeste: (geste: Geste) => void;
  /** Wird beim Aufsetzen eines Zeigers gerufen — der Nachlauf endet dann. */
  onGriff: () => void;
  /**
   * Wird **einmal** beim Drücken einer Taste gerufen, nicht laufend.
   *
   * Nötig für Schalter wie „Modus wechseln": die gehaltenen Tasten werden je
   * Bild ausgewertet, und ein Wechsel bei jedem Bild wäre unbrauchbar.
   */
  onTaste?: (taste: string) => void;
}

export interface Eingabe {
  /** Gehaltene Tasten, kleingeschrieben. */
  readonly gehalten: ReadonlySet<string>;
  /** Wie viele Zeiger gerade aufliegen. */
  readonly zeiger: number;
  /** Sekunden seit der letzten Eingabe. */
  readonly ruhe: number;
  /** Zeit weiterlaufen lassen; einmal je Bild aufrufen. */
  tick(dtSeconds: number): void;
  /** Ruhezeit zurücksetzen, etwa nach einem Klick auf einen Knopf. */
  wecken(): void;
  loese(): void;
}

export function createEingabe(canvas: HTMLCanvasElement, anschluss: EingabeAnschluss): Eingabe {
  const liegen = new Map<number, { x: number; y: number }>();
  const gehalten = new Set<string>();
  let kneifAbstand = 0;
  let schiebt = false;
  let ruhe = 0;

  const wecken = (): void => {
    ruhe = 0;
  };

  const down = (e: PointerEvent): void => {
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* ohne Einfangen weitermachen */
    }
    liegen.set(e.pointerId, { x: e.clientX, y: e.clientY });
    // Mittlere Taste, rechte Taste oder Umschalt bedeuten verschieben.
    schiebt = e.button === 1 || e.button === 2 || e.shiftKey;
    anschluss.onGriff();
    wecken();
  };

  const move = (e: PointerEvent): void => {
    const vorher = liegen.get(e.pointerId);
    if (!vorher) return;
    liegen.set(e.pointerId, { x: e.clientX, y: e.clientY });
    wecken();

    const dx = e.clientX - vorher.x;
    const dy = e.clientY - vorher.y;

    if (liegen.size === 1) {
      anschluss.onGeste({ art: schiebt ? 'schieben' : 'drehen', dx, dy });
      return;
    }

    // Zwei Finger: der Abstand zwischen ihnen steuert den Zoom.
    const punkte = [...liegen.values()];
    const abstand = Math.hypot(punkte[0].x - punkte[1].x, punkte[0].y - punkte[1].y);
    if (kneifAbstand > 0) {
      anschluss.onGeste({ art: 'zoomen', delta: (kneifAbstand - abstand) * 3 });
    }
    kneifAbstand = abstand;
  };

  const up = (e: PointerEvent): void => {
    liegen.delete(e.pointerId);
    if (liegen.size < 2) kneifAbstand = 0;
    if (liegen.size === 0) schiebt = false;
  };

  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    wecken();
    anschluss.onGeste({ art: 'zoomen', delta: e.deltaY });
  };

  const contextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  const keyDown = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // Wer in ein Feld tippt, will nicht die Kamera drehen.
    const ziel = e.target as HTMLElement | null;
    if (ziel && (ziel.tagName === 'INPUT' || ziel.isContentEditable)) return;
    const taste = e.key.toLowerCase();
    if (!BEOBACHTETE_TASTEN.has(taste)) return;
    e.preventDefault();
    const schonGehalten = gehalten.has(taste);
    gehalten.add(taste);
    wecken();
    if (!schonGehalten) anschluss.onTaste?.(taste);
  };

  const keyUp = (e: KeyboardEvent): void => {
    gehalten.delete(e.key.toLowerCase());
  };

  // Ohne das bleibt eine Taste „gedrückt", wenn das Fenster während des
  // Drückens den Fokus verliert — die Kamera dreht dann für immer weiter.
  const blur = (): void => {
    gehalten.clear();
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('contextmenu', contextMenu);
  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  window.addEventListener('blur', blur);

  return {
    get gehalten() {
      return gehalten;
    },
    get zeiger() {
      return liegen.size;
    },
    get ruhe() {
      return ruhe;
    },

    tick(dtSeconds: number): void {
      ruhe += dtSeconds;
    },

    wecken,

    loese(): void {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('contextmenu', contextMenu);
      window.removeEventListener('keydown', keyDown);
      window.removeEventListener('keyup', keyUp);
      window.removeEventListener('blur', blur);
    },
  };
}
