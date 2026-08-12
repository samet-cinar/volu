/** Untergrenze der Auflösungsskalierung. Darunter wird das Bild sichtbar matschig. */
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 1;

/** Zielbildzeit: 60 Bilder je Sekunde. */
export const TARGET_FRAME_MS = 1000 / 60;

/** Wie viele Bilder in den gleitenden Mittelwert eingehen. */
const WINDOW = 30;
/** Erst nach so vielen Bildern wird geregelt — vorher ist der Mittelwert nicht belastbar. */
const WARMUP = 30;
/** Wie oft frühestens nachgeregelt wird, in Bildern. */
const COOLDOWN = 45;

const STEP_DOWN = 0.9;
const STEP_UP = 1.04;
/** Erst ab dieser Überschreitung wird gegengesteuert. */
const TOO_SLOW = 1.15;
/** Erst ab so viel Luft wird wieder angehoben. */
const ENOUGH_ROOM = 0.7;
/**
 * Bildzeiten darüber sind kein Messwert fürs Zeichnen, sondern ein
 * unterbrochener Tab (Fensterwechsel, Auslagern, Haltepunkt im Debugger).
 * Sie werden verworfen statt eingemittelt — sonst senkt ein einziger
 * Aussetzer die Auflösung, obwohl nichts zu langsam ist.
 */
const STALL_MS = 100;

/**
 * Entscheidet über die nächste Auflösungsskalierung.
 *
 * Absichtlich träge: schnelles Hin und Her zwischen zwei Auflösungen fällt
 * mehr auf als eine dauerhaft etwas niedrigere.
 */
export function nextScale(current: number, averageFrameMs: number, targetMs: number): number {
  if (averageFrameMs > targetMs * TOO_SLOW) {
    return Math.max(MIN_SCALE, current * STEP_DOWN);
  }
  if (averageFrameMs < targetMs * ENOUGH_ROOM) {
    return Math.min(MAX_SCALE, current * STEP_UP);
  }
  return current;
}

export interface Governor {
  /** Eine gemessene Bildzeit in Millisekunden einspeisen. */
  sample(frameMs: number): void;
  /** Aktuelle Auflösungsskalierung, 0,5 … 1. */
  readonly scale: number;
  /** Gemittelte Bildrate, 0 solange noch nicht genug gemessen wurde. */
  readonly fps: number;
  /** Gemittelte Bildzeit in Millisekunden. */
  readonly frameMs: number;
}

export function createGovernor(targetMs = TARGET_FRAME_MS): Governor {
  const window = new Float32Array(WINDOW);
  let filled = 0;
  let cursor = 0;
  let total = 0;
  let scale = MAX_SCALE;
  let sinceChange = 0;

  return {
    sample(frameMs: number): void {
      if (!(frameMs > 0) || frameMs > STALL_MS) return;

      total -= window[cursor];
      window[cursor] = frameMs;
      total += frameMs;
      cursor = (cursor + 1) % WINDOW;
      if (filled < WINDOW) filled++;

      sinceChange++;
      if (filled < WARMUP || sinceChange < COOLDOWN) return;

      const updated = nextScale(scale, total / filled, targetMs);
      if (updated !== scale) {
        scale = updated;
        sinceChange = 0;
      }
    },

    get scale(): number {
      return scale;
    },

    get frameMs(): number {
      return filled < WARMUP ? 0 : total / filled;
    },

    get fps(): number {
      const average = filled < WARMUP ? 0 : total / filled;
      return average > 0 ? 1000 / average : 0;
    },
  };
}
