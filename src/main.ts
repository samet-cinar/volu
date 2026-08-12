import { initGpu } from './gpu/device';
import { createRenderer } from './gpu/renderer';
import { loadScene } from './scene/loader';
import { defaultCamera } from './camera/camera';
import { attachControls } from './camera/controls';
import { createShell } from './ui/shell';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const shell = createShell(document.getElementById('status') as HTMLParagraphElement);

function resizeCanvas(): void {
  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
}

async function start(): Promise<void> {
  resizeCanvas();
  const gpu = await initGpu(canvas);

  void gpu.device.lost.then((info) => {
    shell.set({
      kind: 'fehler',
      message: `Die Verbindung zur Grafikkarte ist abgebrochen (${info.reason}). Bitte die Seite neu laden.`,
    });
  });

  shell.set({ kind: 'laden', fraction: 0 });
  const scene = await loadScene('scene.ply', (fraction) => {
    shell.set({ kind: 'laden', fraction });
  });
  shell.set({ kind: 'bereit', count: scene.count });

  const renderer = createRenderer(gpu, scene);
  renderer.resize(canvas.width, canvas.height);

  let camera = defaultCamera();
  const controls = attachControls(
    canvas,
    () => camera,
    (s) => {
      camera = s;
    },
  );

  window.addEventListener('resize', () => {
    resizeCanvas();
    renderer.resize(canvas.width, canvas.height);
  });

  let last = performance.now();
  const frame = (now: number): void => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    controls.glide(dt);
    renderer.render(camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((err: unknown) => {
  shell.set({
    kind: 'fehler',
    message: err instanceof Error ? err.message : `Unerwarteter Fehler: ${String(err)}`,
  });
});
