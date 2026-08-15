import { initGpu } from './gpu/device';
import { createRenderer, type Renderer } from './gpu/renderer';
import { loadScene, readSceneFile, type Fortschritt } from './scene/loader';
import { boundsOf, clampPitch, startblickFuer, type CameraState } from './camera/camera';
import { attachControls } from './camera/controls';
import { createShell } from './ui/shell';
import { attachDropZone } from './ui/dropZone';
import { istEingebettet, inFremdemFenster } from './ui/einbetten';
import { vorschauAdresse } from './ui/ersatzbild';
import type { SplatScene } from './scene/types';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const shell = createShell(document.body);

// Beides muss zutreffen: der Schalter in der Adresse **und** ein fremdes
// Fenster. Sonst verstümmelt ein versehentlich mitkopierter Parameter die
// Vollansicht.
const eingebettet =
  istEingebettet(window.location.search) &&
  inFremdemFenster({ self: window.self, top: window.top });
if (eingebettet) shell.alsFenster();

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

async function start(): Promise<void> {
  const gpu = await initGpu(canvas, (message) => {
    shell.set({
      kind: 'fehler',
      titel: 'Die Grafikkarte hat einen Fehler gemeldet',
      text: message,
    });
  });

  void gpu.device.lost.then((info) => {
    shell.set({
      kind: 'fehler',
      titel: 'Verbindung zur Grafikkarte verloren',
      text: `Der Treiber hat die Sitzung beendet (${info.reason}). Ein Neuladen stellt sie wieder her.`,
    });
  });

  let renderer: Renderer | null = null;
  let camera: CameraState = startblickFuer({
    count: 0,
    positions: new Float32Array(0),
    scales: new Float32Array(0),
    rotations: new Float32Array(0),
    opacities: new Float32Array(0),
    colors: new Float32Array(0),
    shDegree: 0,
    sh: new Float32Array(0),
  });
  let home: CameraState = camera;
  let sceneRadius = 1;

  function resize(): void {
    renderer?.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
  }

  /**
   * Ein Blickwinkel lässt sich in der Adresse mitgeben: `?yaw=&pitch=&abstand=`.
   *
   * `abstand` ist ein Faktor auf den selbst gewählten Ausschnitt, kein absoluter
   * Wert — der hinge sonst von der Größe der Szene ab, und die ist bei jeder
   * Aufnahme anders. Damit lässt sich ein Blick weitergeben, ohne die Szene zu
   * kennen.
   */
  function ausAdresse(basis: CameraState): CameraState {
    const p = new URL(window.location.href).searchParams;
    const zahl = (name: string, standard: number): number => {
      const roh = p.get(name);
      const wert = roh === null ? Number.NaN : Number(roh);
      return Number.isFinite(wert) ? wert : standard;
    };
    return {
      ...basis,
      yaw: zahl('yaw', basis.yaw),
      pitch: clampPitch(zahl('pitch', basis.pitch)),
      distance: basis.distance * Math.max(0.01, zahl('abstand', 1)),
    };
  }

  function show(scene: SplatScene, quelle: string, sichtbar = scene.count): void {
    renderer?.destroy();
    renderer = createRenderer(gpu, scene, sichtbar);
    camera = ausAdresse(startblickFuer({ ...scene, count: sichtbar }));
    home = camera;
    // Eine Szene mit gefilmtem Standort ist ein **Ort** — dort will man
    // hindurch. Eine ohne ist ein **Ding** — dort will man herum.
    controls.setzeModus(scene.blick ? 'fliegen' : 'umkreisen');
    sceneRadius = boundsOf(scene.positions, sichtbar).radius;
    resize();
    shell.set({ kind: 'bereit', splats: sichtbar, quelle });
  }

  /**
   * Der erste Abschnitt legt den Renderer an, jeder weitere schiebt nur nach.
   *
   * **Der Blickausschnitt wächst mit.** Das ist nicht nebensächlich: eine
   * Datei ist nicht räumlich sortiert. Bei der Prüfszene steht der Torus am
   * Anfang und der Boden am Ende — rahmt man nur einmal nach dem ersten
   * Abschnitt, klebt der Blick am Torus, während der Rest unsichtbar um ihn
   * herum entsteht. Sobald der Besucher selbst dreht, hört das Nachrahmen auf;
   * ihm die Kamera aus der Hand zu nehmen wäre schlimmer als ein knapper
   * Ausschnitt.
   */
  function nachschieben(fortschritt: Fortschritt, quelle: string): void {
    if (!renderer) {
      show(fortschritt.scene, quelle, fortschritt.bereit);
      return;
    }
    renderer.ergaenze(fortschritt.scene, fortschritt.von, fortschritt.bis);
    if (!eingriff.geschehen) {
      const ausschnitt = { ...fortschritt.scene, count: fortschritt.bereit };
      home = ausAdresse(startblickFuer(ausschnitt));
      camera = { ...home, yaw: camera.yaw, pitch: camera.pitch };
      sceneRadius = boundsOf(fortschritt.scene.positions, fortschritt.bereit).radius;
    }
    shell.set({ kind: 'bereit', splats: fortschritt.bereit, quelle });
  }

  async function openFile(file: File): Promise<void> {
    shell.setDropActive(false);
    shell.set({ kind: 'laden', anteil: 0, quelle: file.name });
    try {
      show(await readSceneFile(file), file.name);
    } catch (err: unknown) {
      shell.set({
        kind: 'fehler',
        titel: 'Diese Datei lässt sich nicht lesen',
        text: err instanceof Error ? err.message : String(err),
      });
    }
  }

  /**
   * Ab der ersten eigenen Bewegung gehört die Kamera dem Besucher.
   * `pointerdown` fängt Maus und Finger, die anderen beiden Tastatur und Rad.
   */
  const eingriff = { geschehen: false };
  for (const art of ['pointerdown', 'wheel', 'keydown'] as const) {
    canvas.addEventListener(
      art,
      () => {
        eingriff.geschehen = true;
      },
      { once: true, passive: true },
    );
  }

  const controls = attachControls(
    canvas,
    () => camera,
    (next) => {
      camera = next;
    },
    {
      sceneRadius: () => sceneRadius,
      idleOrbit: () => !reducedMotion.matches,
      onModus: (modus) => {
        shell.setModus(modus);
      },
    },
  );
  shell.setModus(controls.modus());
  shell.onModusWechsel(() => {
    controls.setzeModus();
    controls.poke();
  });

  shell.onResetView(() => {
    camera = home;
    controls.poke();
  });
  shell.onOpenFile((file) => void openFile(file));

  attachDropZone(document.body, {
    onEnter: () => {
      shell.setDropActive(true);
    },
    onLeave: () => {
      shell.setDropActive(false);
    },
    onFile: (file) => void openFile(file),
  });

  window.addEventListener('resize', resize);

  let last = performance.now();
  const frame = (now: number): void => {
    const frameMs = now - last;
    last = now;

    controls.step(Math.min(0.1, frameMs / 1000));
    if (renderer) {
      renderer.render(camera, frameMs);
      shell.setStats(renderer.stats);
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  const quelle = new URL(window.location.href).searchParams.get('szene') ?? 'scene.ply';
  shell.set({ kind: 'laden', anteil: 0, quelle });
  // Ein Objekt statt einer Variablen: sonst hält die Typprüfung den Wert für
  // unveränderlich `false` — sie sieht die Zuweisung im Rückruf nicht.
  const stand = { etwasGezeigt: false };
  const scene = await loadScene(
    quelle,
    (anteil) => {
      if (!stand.etwasGezeigt) shell.set({ kind: 'laden', anteil, quelle });
    },
    (fortschritt) => {
      stand.etwasGezeigt = true;
      nachschieben(fortschritt, quelle);
    },
  );
  // Nur nötig, wenn es keine .ply war und deshalb nie ein Teil kam.
  if (!stand.etwasGezeigt) show(scene, quelle);
}

start().catch((err: unknown) => {
  const melde = (): void => {
    shell.set({
      kind: 'fehler',
      titel: 'Start nicht möglich',
      text: err instanceof Error ? err.message : String(err),
    });
  };

  // Erst das Vorschaubild versuchen. Auf der Seite eines Kunden ist ein
  // unbewegtes Bild des Raumes unendlich viel besser als eine Fehlermeldung
  // über eine Technik, von der der Besucher noch nie gehört hat.
  const bild = vorschauAdresse(new URLSearchParams(window.location.search).get('szene'));
  if (!bild) {
    melde();
    return;
  }
  shell.set({
    kind: 'fehler',
    titel: 'Nur als Bild',
    text: 'Dieser Browser kann den Raum nicht begehbar zeigen.',
  });
  shell.zeigeErsatzbild(bild, melde);
});
