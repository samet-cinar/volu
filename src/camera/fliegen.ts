import { type CameraState, clampPitch, eyeOf } from './camera';
import type { Vec3 } from '../math/vec3';

/**
 * Fliegen statt Umkreisen.
 *
 * **Warum es das braucht:** die Kamera umkreist einen festen Punkt. Für einen
 * Kaktus auf einem Tisch ist das genau richtig — man will ihn von allen Seiten
 * sehen. Für eine Insel, einen Raum oder eine Straße ist es falsch: dort will
 * man **hindurch**, nicht **herum**. Am 14.08. hat Samet es so gesagt: „die
 * Bewegung ist scheisse", und er hatte recht — WASD hat bis dahin nur gedreht,
 * nie bewegt.
 *
 * **Der Trick, der beides zusammenhält:** die Kamera bleibt derselbe Zustand
 * (Ziel, Abstand, Gierung, Neigung). Nur die Bedeutung ändert sich:
 *
 * - **Umkreisen** dreht die Kamera **um das Ziel** — das Ziel steht still.
 * - **Fliegen** dreht die Kamera **um sich selbst** — das Auge steht still,
 *   und das Ziel wandert mit dem Blick.
 *
 * Dadurch bleibt der Rest des Programms unverändert: derselbe Zustand, dieselbe
 * Blickmatrix, derselbe Sortierer. Nur zwei Funktionen kommen dazu.
 */

/** Die drei Achsen des Blicks: wohin, nach rechts, nach oben. */
export function blickAchsen(s: CameraState): { vor: Vec3; rechts: Vec3; hoch: Vec3 } {
  const cp = Math.cos(s.pitch);
  // Vom Auge zum Ziel — die Gegenrichtung des Versatzes in `eyeOf`.
  const vor: Vec3 = [-cp * Math.sin(s.yaw), -Math.sin(s.pitch), -cp * Math.cos(s.yaw)];
  const rechts: Vec3 = [Math.cos(s.yaw), 0, -Math.sin(s.yaw)];
  const hoch: Vec3 = [
    rechts[1] * vor[2] - rechts[2] * vor[1],
    rechts[2] * vor[0] - rechts[0] * vor[2],
    rechts[0] * vor[1] - rechts[1] * vor[0],
  ];
  return { vor, rechts, hoch };
}

/**
 * Umsehen, ohne die Stelle zu verlassen.
 *
 * Das Auge bleibt, wo es ist, und das Ziel wandert um es herum. Genau
 * andersherum als beim Umkreisen — deshalb steht hier eine eigene Funktion und
 * kein Schalter in `applyDrag`.
 */
export function schaueUm(s: CameraState, dYaw: number, dPitch: number): CameraState {
  const auge = eyeOf(s);
  const yaw = s.yaw + dYaw;
  const pitch = clampPitch(s.pitch + dPitch);
  const cp = Math.cos(pitch);
  // Ziel so setzen, dass `eyeOf` wieder dieselbe Stelle ergibt.
  const target: Vec3 = [
    auge[0] - s.distance * cp * Math.sin(yaw),
    auge[1] - s.distance * Math.sin(pitch),
    auge[2] - s.distance * cp * Math.cos(yaw),
  ];
  return { ...s, yaw, pitch, target };
}

/**
 * Einen Schritt in Blickrichtung, zur Seite oder nach oben.
 *
 * Bewegt wird das **Ziel**; das Auge folgt, weil es am Ziel hängt. Der Abstand
 * bleibt gleich, also ändert sich nichts an dem, was man sieht — man ist nur
 * woanders.
 *
 * `hoch` steht bewusst auf der **Welt**-Hochachse und nicht auf der des Blicks:
 * wer nach unten schaut und „aufwärts" drückt, will steigen, nicht rückwärts
 * fliegen. Das ist bei jeder Flugsteuerung so und fällt nur auf, wenn es fehlt.
 */
export function fliege(s: CameraState, richtung: Vec3, strecke: number): CameraState {
  const { vor, rechts } = blickAchsen(s);
  const [seit, auf, vorwaerts] = richtung;
  const schritt: Vec3 = [
    (rechts[0] * seit + vor[0] * vorwaerts) * strecke,
    (rechts[1] * seit + vor[1] * vorwaerts + auf) * strecke,
    (rechts[2] * seit + vor[2] * vorwaerts) * strecke,
  ];
  return {
    ...s,
    target: [s.target[0] + schritt[0], s.target[1] + schritt[1], s.target[2] + schritt[2]],
  };
}

/** Anteil der Szenengröße, den man in einer Sekunde zurücklegt. */
export const FLUGTEMPO = 0.35;
/** Mit gedrückter Umschalttaste. */
export const FLUGTEMPO_SCHNELL = 1.2;

/** Welche Tasten wohin fliegen. */
export const FLUGTASTEN = {
  vor: ['w', 'arrowup'],
  zurueck: ['s', 'arrowdown'],
  links: ['a', 'arrowleft'],
  rechts: ['d', 'arrowright'],
  hoch: [' ', 'e'],
  runter: ['shift', 'q'],
} as const;

export const ALLE_FLUGTASTEN: ReadonlySet<string> = new Set(Object.values(FLUGTASTEN).flat());

/**
 * Ein Zeitschritt mit gehaltenen Tasten im Flugbetrieb.
 *
 * Die Strecke hängt an der Szenengröße, nicht an einer festen Zahl: eine
 * Rekonstruktion kennt keine Meter, und dieselbe Taste muss in einem Zimmer
 * wie über einer Insel brauchbar sein.
 */
export function fliegeMitTasten(
  s: CameraState,
  gehalten: ReadonlySet<string>,
  dtSeconds: number,
  sceneRadius = 1,
): CameraState {
  const irgendeine = (keys: readonly string[]): boolean => keys.some((k) => gehalten.has(k));
  const schnell = gehalten.has('shift') && !gehalten.has('q');
  const tempo = schnell ? FLUGTEMPO_SCHNELL : FLUGTEMPO;

  let seit = 0;
  let auf = 0;
  let vorwaerts = 0;
  if (irgendeine(FLUGTASTEN.vor)) vorwaerts += 1;
  if (irgendeine(FLUGTASTEN.zurueck)) vorwaerts -= 1;
  if (irgendeine(FLUGTASTEN.rechts)) seit += 1;
  if (irgendeine(FLUGTASTEN.links)) seit -= 1;
  if (gehalten.has('e') || gehalten.has(' ')) auf += 1;
  if (gehalten.has('q')) auf -= 1;
  if (seit === 0 && auf === 0 && vorwaerts === 0) return s;

  // Schräg laufen darf nicht schneller sein als geradeaus.
  const laenge = Math.hypot(seit, auf, vorwaerts);
  const strecke = sceneRadius * tempo * dtSeconds;
  return fliege(s, [seit / laenge, auf / laenge, vorwaerts / laenge], strecke);
}
