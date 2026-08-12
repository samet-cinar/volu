import { initGpu, WebGPUUnavailableError } from './gpu/device';
import triangleWGSL from './gpu/shaders/triangle.wgsl?raw';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const status = document.getElementById('status') as HTMLParagraphElement;

function resize(canvas: HTMLCanvasElement): void {
  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
  canvas.height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
}

async function start(): Promise<void> {
  resize(canvas);
  const gpu = await initGpu(canvas);

  const module = gpu.device.createShaderModule({ code: triangleWGSL });
  const pipeline = gpu.device.createRenderPipeline({
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format: gpu.format }] },
    primitive: { topology: 'triangle-list' },
  });

  const frame = (): void => {
    const encoder = gpu.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: gpu.context.getCurrentTexture().createView(),
          clearValue: { r: 0.051, g: 0.063, b: 0.09, a: 1 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.draw(3);
    pass.end();
    gpu.device.queue.submit([encoder.finish()]);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((err: unknown) => {
  status.dataset.kind = 'fehler';
  status.textContent =
    err instanceof WebGPUUnavailableError || err instanceof Error
      ? err.message
      : `Unerwarteter Fehler: ${String(err)}`;
});
