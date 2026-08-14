import type { CameraState } from './camera';
import { createEingabe, type Geste } from './eingabe';
import { fliegeMitTasten, schaueUm } from './fliegen';
import {
  applyDrag,
  applyIdle,
  applyKeys,
  applyMomentum,
  applyPan,
  applyZoom,
  type Momentum,
} from './bewegung';

/**
 * Verbindet Eingabe und Kamerabewegung — mehr nicht.
 *
 * Die beiden Hälften stehen bewusst woanders: `eingabe.ts` weiß, was der
 * Besucher tut, und nichts über Kameras; `bewegung.ts` weiß, wie sich eine
 * Kamera bewegt, und nichts über Browser. Diese Datei ist die Naht dazwischen
 * und soll klein bleiben — wächst sie wieder, ist etwas an der falschen Stelle
 * gelandet.
 */

export type Modus = 'umkreisen' | 'fliegen';

export interface Controls {
  /** Einmal je Bild aufrufen. Lässt den Schwung auslaufen und dreht im Leerlauf weiter. */
  step(dtSeconds: number): void;
  /** Welcher Betriebsmodus gerade läuft. */
  modus(): Modus;
  /** Umschalten; ohne Angabe wird gewechselt. */
  setzeModus(neu?: Modus): void;
  /** Setzt die Leerlaufzeit zurück, etwa nach einem Klick auf einen Knopf. */
  poke(): void;
  detach(): void;
}

export interface ControlOptions {
  /** Halber Durchmesser der Szene; begrenzt das Zoomen sinnvoll. */
  sceneRadius?: () => number;
  /**
   * Ob im Leerlauf langsam weitergedreht werden darf. Wird auf `false`
   * gesetzt, wenn im Betriebssystem weniger Bewegung gewünscht ist.
   */
  idleOrbit?: () => boolean;
  /**
   * Womit begonnen wird. Eine Szene, die einen gefilmten Standort mitbringt,
   * ist ein **Ort** — dort will man hindurch. Eine ohne ist ein **Ding** —
   * dort will man herum.
   */
  startModus?: Modus;
  /** Wird gerufen, wenn der Besucher den Modus wechselt. */
  onModus?: (modus: Modus) => void;
}

export function attachControls(
  canvas: HTMLCanvasElement,
  getState: () => CameraState,
  setState: (s: CameraState) => void,
  options: ControlOptions = {},
): Controls {
  const radius = (): number => options.sceneRadius?.() ?? 1;
  let momentum: Momentum = { yaw: 0, pitch: 0 };
  let modus: Modus = options.startModus ?? 'umkreisen';

  function fuehreAus(geste: Geste): void {
    const state = getState();
    const hoehe = canvas.clientHeight;

    if (geste.art === 'drehen') {
      // Beim Fliegen dreht sich der Blick um das Auge, beim Umkreisen das Auge
      // um das Ziel. Derselbe Zug der Maus, zwei verschiedene Bedeutungen.
      const ergebnis = applyDrag(state, geste.dx, geste.dy, hoehe);
      if (modus === 'fliegen') {
        setState(schaueUm(state, ergebnis.momentum.yaw, ergebnis.momentum.pitch));
        momentum = { yaw: 0, pitch: 0 };
        return;
      }
      setState(ergebnis.state);
      momentum = ergebnis.momentum;
      return;
    }
    if (geste.art === 'schieben') {
      setState(applyPan(state, geste.dx, geste.dy, hoehe));
      return;
    }
    setState(applyZoom(state, geste.delta, radius()));
  }

  const eingabe = createEingabe(canvas, {
    onGeste: fuehreAus,
    onGriff: () => {
      momentum = { yaw: 0, pitch: 0 };
    },
    onTaste: (taste) => {
      if (taste === 'f') steuerung.setzeModus();
    },
  });

  const steuerung: Controls = {
    /**
     * Genau eine Sache je Bild, in dieser Rangfolge: gehaltene Tasten schlagen
     * alles, ein aufliegender Zeiger führt selbst, sonst läuft der Schwung aus,
     * und erst wenn auch der zu Ende ist, beginnt die Leerlaufzeit zu zählen.
     */
    step(dtSeconds: number): void {
      const state = getState();

      if (eingabe.gehalten.size > 0) {
        setState(
          modus === 'fliegen'
            ? fliegeMitTasten(state, eingabe.gehalten, dtSeconds, radius())
            : applyKeys(state, eingabe.gehalten, dtSeconds, radius()),
        );
        return;
      }
      if (eingabe.zeiger > 0) return;

      if (momentum.yaw !== 0 || momentum.pitch !== 0) {
        const ergebnis = applyMomentum(state, momentum, dtSeconds);
        setState(ergebnis.state);
        momentum = ergebnis.momentum;
        return;
      }

      eingabe.tick(dtSeconds);
      // Im Flugbetrieb kein Eigenleben: eine Kamera, die von selbst wegdriftet,
      // während man dasteht, fühlt sich kaputt an.
      if (modus === 'fliegen') return;
      if (options.idleOrbit && !options.idleOrbit()) return;
      setState(applyIdle(state, eingabe.ruhe, dtSeconds));
    },

    modus: () => modus,
    setzeModus(neu?: Modus): void {
      modus = neu ?? (modus === 'fliegen' ? 'umkreisen' : 'fliegen');
      momentum = { yaw: 0, pitch: 0 };
      options.onModus?.(modus);
    },

    poke(): void {
      eingabe.wecken();
    },
    detach(): void {
      eingabe.loese();
    },
  };
  return steuerung;
}
