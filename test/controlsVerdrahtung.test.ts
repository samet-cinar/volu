import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { attachControls } from '../src/camera/controls';
import { defaultCamera, type CameraState } from '../src/camera/camera';

/**
 * Prüft die **Naht** zwischen Eingabe und Kamerabewegung.
 *
 * Die beiden Hälften sind einzeln geprüft: die reinen Funktionen in
 * `controls.test.ts`, die Ereignisseite ist reines Browser-Handwerk. Was bisher
 * niemand prüfte, ist die Verdrahtung dazwischen — und genau die ist beim
 * Umbauen still kaputtzumachen: ein Ereignis, das nicht mehr angemeldet wird,
 * eine Geste, die im falschen Zweig landet.
 *
 * Ein Browser ist dafür nicht nötig. Die Zeichenfläche wird nachgebaut: sie muss
 * nur Ereignisse annehmen und wieder ausliefern. Der Vorteil gegenüber einer
 * Prüfung im Browser ist Verlässlichkeit — in einem Hintergrund-Tab drosselt
 * Chrome die Zeichenschleife auf etwa ein Bild je Sekunde, und dann sieht ein
 * funktionierender Regler genauso aus wie ein kaputter.
 */

type Horcher = (e: unknown) => void;

interface FalscheFlaeche {
  clientHeight: number;
  setPointerCapture: (id: number) => void;
  addEventListener: (art: string, fn: Horcher) => void;
  removeEventListener: (art: string, fn: Horcher) => void;
  feuere: (art: string, e: Record<string, unknown>) => void;
  angemeldet: () => string[];
}

function macheFlaeche(): FalscheFlaeche {
  const horcher = new Map<string, Set<Horcher>>();
  return {
    clientHeight: 800,
    setPointerCapture: () => undefined,
    addEventListener(art, fn) {
      (horcher.get(art) ?? horcher.set(art, new Set()).get(art)!).add(fn);
    },
    removeEventListener(art, fn) {
      horcher.get(art)?.delete(fn);
    },
    feuere(art, e) {
      for (const fn of horcher.get(art) ?? []) fn({ preventDefault: () => undefined, ...e });
    },
    angemeldet: () => [...horcher.keys()].filter((k) => (horcher.get(k)?.size ?? 0) > 0),
  };
}

let flaeche: FalscheFlaeche;
let kamera: CameraState;
let steuerung: ReturnType<typeof attachControls>;
const fensterHorcher = new Map<string, Set<Horcher>>();

function baue(optionen = {}): void {
  flaeche = macheFlaeche();
  kamera = defaultCamera();
  steuerung = attachControls(
    flaeche as unknown as HTMLCanvasElement,
    () => kamera,
    (s) => {
      kamera = s;
    },
    optionen,
  );
}

const fenster = (art: string, e: Record<string, unknown>): void => {
  for (const fn of fensterHorcher.get(art) ?? []) fn({ preventDefault: () => undefined, ...e });
};

beforeEach(() => {
  fensterHorcher.clear();
  vi.stubGlobal('window', {
    addEventListener(art: string, fn: Horcher) {
      (fensterHorcher.get(art) ?? fensterHorcher.set(art, new Set()).get(art)!).add(fn);
    },
    removeEventListener(art: string, fn: Horcher) {
      fensterHorcher.get(art)?.delete(fn);
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('attachControls — Verdrahtung', () => {
  it('meldet sich für alle Ereignisse an, die die Steuerung braucht', () => {
    baue();
    expect(flaeche.angemeldet().sort()).toEqual(
      ['contextmenu', 'pointercancel', 'pointerdown', 'pointermove', 'pointerup', 'wheel'].sort(),
    );
    expect([...fensterHorcher.keys()].sort()).toEqual(['blur', 'keydown', 'keyup']);
  });

  it('dreht beim Ziehen mit einem Zeiger', () => {
    baue();
    const vorher = kamera.yaw;
    flaeche.feuere('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    flaeche.feuere('pointermove', { pointerId: 1, clientX: 200, clientY: 100 });
    expect(kamera.yaw).not.toBeCloseTo(vorher, 6);
  });

  it('verschiebt statt zu drehen, wenn Umschalt gehalten wird', () => {
    baue();
    const yaw = kamera.yaw;
    const ziel = [...kamera.target];
    flaeche.feuere('pointerdown', {
      pointerId: 1,
      clientX: 100,
      clientY: 100,
      button: 0,
      shiftKey: true,
    });
    flaeche.feuere('pointermove', { pointerId: 1, clientX: 200, clientY: 100 });
    expect(kamera.yaw).toBeCloseTo(yaw, 10);
    expect([...kamera.target]).not.toEqual(ziel);
  });

  it('zoomt am Rad', () => {
    baue();
    const vorher = kamera.distance;
    flaeche.feuere('wheel', { deltaY: -300 });
    expect(kamera.distance).toBeLessThan(vorher);
  });

  it('zoomt beim Kneifen mit zwei Fingern', () => {
    baue();
    const vorher = kamera.distance;
    flaeche.feuere('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    flaeche.feuere('pointerdown', { pointerId: 2, clientX: 200, clientY: 100, button: 0 });
    // Erste Bewegung setzt nur den Bezugsabstand.
    flaeche.feuere('pointermove', { pointerId: 2, clientX: 200, clientY: 100 });
    flaeche.feuere('pointermove', { pointerId: 2, clientX: 400, clientY: 100 });
    expect(kamera.distance).toBeLessThan(vorher);
  });

  it('dreht, solange eine Taste gehalten wird — und hört beim Loslassen auf', () => {
    baue();
    fenster('keydown', { key: 'ArrowRight', target: null });
    const vorher = kamera.yaw;
    steuerung.step(0.1);
    expect(kamera.yaw).toBeGreaterThan(vorher);

    const stand = kamera.yaw;
    fenster('keyup', { key: 'ArrowRight' });
    steuerung.step(0.1);
    expect(kamera.yaw).toBeCloseTo(stand, 10);
  });

  it('lässt eine Taste nicht hängen, wenn das Fenster den Fokus verliert', () => {
    baue();
    fenster('keydown', { key: 'ArrowRight', target: null });
    fenster('blur', {});
    const stand = kamera.yaw;
    steuerung.step(0.1);
    expect(kamera.yaw).toBeCloseTo(stand, 10);
  });

  it('rührt sich nicht durch Tasten in einem Eingabefeld', () => {
    baue();
    const vorher = kamera.yaw;
    fenster('keydown', { key: 'ArrowRight', target: { tagName: 'INPUT' } });
    steuerung.step(0.1);
    expect(kamera.yaw).toBeCloseTo(vorher, 10);
  });

  it('läuft nach dem Loslassen nach und kommt zur Ruhe', () => {
    baue();
    flaeche.feuere('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    flaeche.feuere('pointermove', { pointerId: 1, clientX: 200, clientY: 100 });
    flaeche.feuere('pointerup', { pointerId: 1 });

    const nachLoslassen = kamera.yaw;
    steuerung.step(0.016);
    expect(kamera.yaw).not.toBeCloseTo(nachLoslassen, 8);

    for (let i = 0; i < 300; i++) steuerung.step(0.016);
    const still = kamera.yaw;
    steuerung.step(0.016);
    // Jetzt darf nur noch der Leerlauf wirken, und der beginnt erst spät.
    expect(kamera.yaw).toBeCloseTo(still, 10);
  });

  it('bewegt nichts, solange ein Zeiger aufliegt', () => {
    baue();
    flaeche.feuere('pointerdown', { pointerId: 1, clientX: 100, clientY: 100, button: 0 });
    const stand = kamera.yaw;
    for (let i = 0; i < 100; i++) steuerung.step(0.1);
    expect(kamera.yaw).toBeCloseTo(stand, 10);
  });

  it('beginnt nach langer Ruhe von selbst zu kreisen', () => {
    baue();
    const vorher = kamera.yaw;
    for (let i = 0; i < 400; i++) steuerung.step(0.05);
    expect(kamera.yaw).toBeGreaterThan(vorher);
  });

  it('kreist nicht von selbst, wenn weniger Bewegung gewünscht ist', () => {
    baue({ idleOrbit: () => false });
    const vorher = kamera.yaw;
    for (let i = 0; i < 400; i++) steuerung.step(0.05);
    expect(kamera.yaw).toBeCloseTo(vorher, 10);
  });

  it('setzt die Ruhezeit zurück, wenn jemand anstupst', () => {
    baue();
    for (let i = 0; i < 400; i++) steuerung.step(0.05);
    const gekreist = kamera.yaw;
    steuerung.poke();
    steuerung.step(0.05);
    expect(kamera.yaw).toBeCloseTo(gekreist, 10);
  });

  it('meldet beim Lösen jedes Ereignis wieder ab', () => {
    baue();
    steuerung.detach();
    expect(flaeche.angemeldet()).toEqual([]);
    expect([...fensterHorcher.values()].every((s) => s.size === 0)).toBe(true);
  });
});
