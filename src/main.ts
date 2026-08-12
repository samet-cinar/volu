import { initGpu } from './gpu/device';
import { createRenderer, type Renderer } from './gpu/renderer';
import { loadScene, readSceneFile } from './scene/loader';
import { boundsOf, frameScene, type CameraState } from './camera/camera';
import { attachControls } from './camera/controls';
import { createShell } from './ui/shell';
import { attachDropZone } from './ui/dropZone';
import type { SplatScene } from './scene/types';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const shell = createShell(document.body);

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
  let camera: CameraState = frameScene({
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

  function show(scene: SplatScene, quelle: string): void {
    renderer?.destroy();
    renderer = createRenderer(gpu, scene);
    camera = frameScene(scene);
    home = camera;
    sceneRadius = boundsOf(scene.positions, scene.count).radius;
    resize();
    shell.set({ kind: 'bereit', splats: scene.count, quelle });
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

  const controls = attachControls(
    canvas,
    () => camera,
    (next) => {
      camera = next;
    },
    {
      sceneRadius: () => sceneRadius,
      idleOrbit: () => !reducedMotion.matches,
    },
  );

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
  show(
    await loadScene(quelle, (anteil) => {
      shell.set({ kind: 'laden', anteil, quelle });
    }),
    quelle,
  );
}

start().catch((err: unknown) => {
  shell.set({
    kind: 'fehler',
    titel: 'Start nicht möglich',
    text: err instanceof Error ? err.message : String(err),
  });
});
