import type { GpuContext } from './device';
import type { SplatScene } from '../scene/types';
import { type CameraState, viewProjection } from '../camera/camera';
import pointsWGSL from './shaders/points.wgsl?raw';

export interface Renderer {
  render(camera: CameraState): void;
  resize(width: number, height: number): void;
  destroy(): void;
}

/** mat4x4f (16) + vec2f (2) + f32 + Fuellwert = 20 Gleitkommazahlen. */
const UNIFORM_FLOATS = 20;

function storageBuffer(
  device: GPUDevice,
  data: Float32Array<ArrayBuffer>,
  label: string,
): GPUBuffer {
  const buffer = device.createBuffer({
    label,
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(buffer, 0, data);
  return buffer;
}

export function createRenderer(gpu: GpuContext, scene: SplatScene): Renderer {
  const { device, context, format } = gpu;

  const uniformData = new Float32Array(UNIFORM_FLOATS);
  const uniformBuffer = device.createBuffer({
    label: 'kamera',
    size: uniformData.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const positionBuffer = storageBuffer(device, scene.positions, 'positionen');
  const colorBuffer = storageBuffer(device, scene.colors, 'farben');

  const module = device.createShaderModule({ label: 'punkte', code: pointsWGSL });
  const pipeline = device.createRenderPipeline({
    label: 'punkte',
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: { module, entryPoint: 'fs', targets: [{ format }] },
    primitive: { topology: 'triangle-strip' },
    // Punkte sind undurchsichtig, deshalb entscheidet hier die Tiefe, was
    // vorne liegt — nicht die Zeichenreihenfolge. In Plan B uebernimmt der
    // Sortierer diese Aufgabe, weil Splats durchsichtig sind.
    depthStencil: {
      format: 'depth24plus',
      depthWriteEnabled: true,
      depthCompare: 'less',
    },
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: positionBuffer } },
      { binding: 2, resource: { buffer: colorBuffer } },
    ],
  });

  let width = Math.max(1, gpu.canvas.width);
  let height = Math.max(1, gpu.canvas.height);
  let depthTexture: GPUTexture | null = null;

  function depthView(): GPUTextureView {
    if (!depthTexture || depthTexture.width !== width || depthTexture.height !== height) {
      depthTexture?.destroy();
      depthTexture = device.createTexture({
        label: 'tiefe',
        size: { width, height },
        format: 'depth24plus',
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      });
    }
    return depthTexture.createView();
  }

  return {
    resize(w: number, h: number): void {
      width = Math.max(1, w);
      height = Math.max(1, h);
    },

    render(camera: CameraState): void {
      uniformData.set(viewProjection(camera, width / height), 0);
      uniformData[16] = width;
      uniformData[17] = height;
      uniformData[18] = 3; // Punktgroesse in Bildpunkten
      device.queue.writeBuffer(uniformBuffer, 0, uniformData);

      const encoder = device.createCommandEncoder();
      const pass = encoder.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            clearValue: { r: 0.051, g: 0.063, b: 0.09, a: 1 },
            loadOp: 'clear',
            storeOp: 'store',
          },
        ],
        depthStencilAttachment: {
          view: depthView(),
          depthClearValue: 1,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        },
      });
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, bindGroup);
      pass.draw(4, scene.count);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },

    destroy(): void {
      uniformBuffer.destroy();
      positionBuffer.destroy();
      colorBuffer.destroy();
      depthTexture?.destroy();
      depthTexture = null;
    },
  };
}
