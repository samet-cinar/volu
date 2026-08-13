import type { GpuContext } from './device';
import type { SplatScene } from '../scene/types';
import { type CameraState, viewProjection, viewMatrix, eyeOf, boundsOf } from '../camera/camera';
import { createGpuSortierung, type GpuSortierung } from './sortierung';
import { createGovernor, type Governor } from './governor';
import splatsWGSL from './shaders/splats.wgsl?raw';
import { UNIFORM_FLOATS } from './uniformLayout';
import { erzeugeRueckgabe, haengeKopieAn, leseRueckgabe } from './capture';
import type { Bild } from '../render/reference';

export interface RenderStats {
  /** Gemittelte Bildrate. */
  fps: number;
  /** Gemittelte Bildzeit in Millisekunden. */
  frameMs: number;
  /** Aktuelle Auflösungsskalierung, 0,5 … 1. */
  scale: number;
  /** Tatsächliche Größe des gezeichneten Bildes in Bildpunkten. */
  width: number;
  height: number;
  /** Anzahl der Splats in der Szene. */
  splats: number;
  /** Grad der Kugelflächenfunktionen, 0 … 3. */
  shDegree: number;
}

export interface Renderer {
  render(camera: CameraState, frameMs: number): void;
  /**
   * Zeichnet ein Bild und gibt es zurück. Die Kopie hängt am selben
   * Befehlsblock wie das Zeichnen — anders ginge es nicht, siehe `capture.ts`.
   */
  capture(camera: CameraState): Promise<Bild>;
  /** Maße in CSS-Punkten; die tatsächliche Bildgröße bestimmt der Regler. */
  resize(cssWidth: number, cssHeight: number, devicePixelRatio: number): void;
  readonly stats: RenderStats;
  destroy(): void;
}

const CLEAR = { r: 0.043, g: 0.051, b: 0.071, a: 1 } as const;

function storageBuffer(
  device: GPUDevice,
  data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
  label: string,
): GPUBuffer {
  const buffer = device.createBuffer({
    label,
    size: Math.max(4, data.byteLength),
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  device.queue.writeBuffer(buffer, 0, data);
  return buffer;
}

export function createRenderer(gpu: GpuContext, scene: SplatScene): Renderer {
  const { device, context, format, canvas } = gpu;

  const uniformBytes = new ArrayBuffer(UNIFORM_FLOATS * 4);
  const uniformData = new Float32Array(uniformBytes);
  // shDegree ist eine Ganzzahl. Zwei Sichten auf denselben Speicher sparen
  // eine zweite Übertragung je Bild.
  const uniformInts = new Uint32Array(uniformBytes);
  const uniformBuffer = device.createBuffer({
    label: 'kamera',
    size: uniformData.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  // Anfangsreihenfolge: wie in der Datei. Wird ab dem ersten fertigen
  // Sortierlauf ersetzt.
  const initialOrder: Uint32Array<ArrayBuffer> = new Uint32Array(scene.count);
  for (let i = 0; i < scene.count; i++) initialOrder[i] = i;

  const buffers = {
    positions: storageBuffer(device, scene.positions, 'positionen'),
    scales: storageBuffer(device, scene.scales, 'skalierungen'),
    rotations: storageBuffer(device, scene.rotations, 'drehungen'),
    opacities: storageBuffer(device, scene.opacities, 'deckkraft'),
    colors: storageBuffer(device, scene.colors, 'farben'),
    order: storageBuffer(device, initialOrder, 'reihenfolge'),
    // Auch bei Grad 0 braucht die Bindegruppe einen Block. Ein einzelner
    // Wert genügt und kostet nichts.
    sh: storageBuffer(
      device,
      scene.sh.length > 0 ? scene.sh : new Float32Array(1),
      'kugelflaechen',
    ),
  };

  const module = device.createShaderModule({ label: 'splats', code: splatsWGSL });
  const pipeline = device.createRenderPipeline({
    label: 'splats',
    layout: 'auto',
    vertex: { module, entryPoint: 'vs' },
    fragment: {
      module,
      entryPoint: 'fs',
      targets: [
        {
          format,
          // Vormultipliziertes „over". Die Reihenfolge liefert der Sortierer;
          // ein Tiefentest wäre hier falsch, weil Splats durchsichtig sind.
          blend: {
            color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
          },
        },
      ],
    },
    primitive: { topology: 'triangle-strip' },
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: buffers.positions } },
      { binding: 2, resource: { buffer: buffers.scales } },
      { binding: 3, resource: { buffer: buffers.rotations } },
      { binding: 4, resource: { buffer: buffers.opacities } },
      { binding: 5, resource: { buffer: buffers.colors } },
      { binding: 6, resource: { buffer: buffers.order } },
      { binding: 7, resource: { buffer: buffers.sh } },
    ],
  });

  // Einmal exakt, nicht als Stichprobe: aus diesem Quader leitet die Sortierung
  // je Bild ihren Tiefenbereich ab. Eine zu enge Hülle würde alle Ausreißer in
  // die Randfächer drücken und dort die Ordnung verlieren.
  const huelle = boundsOf(scene.positions, scene.count, scene.count);
  const sortierung: GpuSortierung = createGpuSortierung(
    device,
    buffers.positions,
    buffers.order,
    scene.count,
    huelle,
  );
  const governor: Governor = createGovernor();

  let cssWidth = Math.max(1, canvas.clientWidth || canvas.width);
  let cssHeight = Math.max(1, canvas.clientHeight || canvas.height);
  let dpr = 1;
  let width = canvas.width;
  let height = canvas.height;
  let destroyed = false;

  function applySize(): void {
    const target = Math.min(dpr, 2) * governor.scale;
    const w = Math.max(1, Math.round(cssWidth * target));
    const h = Math.max(1, Math.round(cssHeight * target));
    if (w === width && h === height) return;
    width = w;
    height = h;
    canvas.width = w;
    canvas.height = h;
  }

  /**
   * Ein Bild zeichnen. `nachher` kann an denselben Befehlsblock noch etwas
   * anhängen, bevor er abgeschickt wird — genau das braucht die Bildrückgabe.
   */
  function zeichne(
    camera: CameraState,
    frameMs: number,
    nachher?: (encoder: GPUCommandEncoder, texture: GPUTexture) => void,
  ): void {
    if (destroyed) return;

    governor.sample(frameMs);
    applySize();

    const view = viewMatrix(camera);

    // Brennweite in Bildpunkten. Bildpunkte sind quadratisch, deshalb
    // ist fx gleich fy.
    const focal = height / 2 / Math.tan(camera.fovY / 2);

    uniformData.set(view, 0);
    uniformData.set(viewProjection(camera, width / height), 16);
    uniformData[32] = focal;
    uniformData[33] = focal;
    uniformData[34] = width;
    uniformData[35] = height;
    const eye = eyeOf(camera);
    uniformData[36] = eye[0];
    uniformData[37] = eye[1];
    uniformData[38] = eye[2];
    uniformData[39] = 1; // splatScale
    uniformInts[40] = scene.shDegree;
    device.queue.writeBuffer(uniformBuffer, 0, uniformBytes);

    const texture = context.getCurrentTexture();
    const encoder = device.createCommandEncoder();

    // Erst sortieren, dann zeichnen — im selben Block. Dadurch gehört die
    // Reihenfolge zu genau diesem Blickwinkel.
    sortierung.sortiere(encoder, view);

    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: texture.createView(),
          clearValue: CLEAR,
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });
    pass.setPipeline(pipeline);
    pass.setBindGroup(0, bindGroup);
    pass.draw(4, scene.count);
    pass.end();

    nachher?.(encoder, texture);
    device.queue.submit([encoder.finish()]);
  }

  return {
    resize(nextCssWidth: number, nextCssHeight: number, devicePixelRatio: number): void {
      cssWidth = Math.max(1, nextCssWidth);
      cssHeight = Math.max(1, nextCssHeight);
      dpr = devicePixelRatio;
      applySize();
    },

    render(camera: CameraState, frameMs: number): void {
      zeichne(camera, frameMs);
    },

    async capture(camera: CameraState): Promise<Bild> {
      const ziel = erzeugeRueckgabe(device, width, height);
      zeichne(camera, 16.7, (encoder, texture) => {
        haengeKopieAn(encoder, texture, ziel, width, height);
      });
      await device.queue.onSubmittedWorkDone();
      return leseRueckgabe(ziel, format, width, height);
    },

    get stats(): RenderStats {
      return {
        fps: governor.fps,
        frameMs: governor.frameMs,
        scale: governor.scale,
        width,
        height,
        splats: scene.count,
        shDegree: scene.shDegree,
      };
    },

    destroy(): void {
      destroyed = true;
      sortierung.destroy();
      for (const buffer of Object.values(buffers)) buffer.destroy();
      uniformBuffer.destroy();
    },
  };
}
