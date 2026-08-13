import type { Mat4 } from '../math/mat4';
import type { Vec3 } from '../math/vec3';
import { FAECHER, fachFaktor, tiefenBereich } from '../scene/tiefenbereich';
import sortierungWGSL from './shaders/sortierung.wgsl?raw';

export interface GpuSortierung {
  /**
   * Hängt die drei Sortierdurchgänge an einen Befehlsblock. Die Reihenfolge
   * steht danach im übergebenen Puffer — im selben Block, vor dem Zeichnen.
   */
  /**
   * @param anzahl Wie viele Splats sortiert werden sollen. Beim stufenweisen
   *               Laden wächst diese Zahl von Bild zu Bild.
   * @param huelle Quader der bisher bekannten Splats — wächst beim Laden mit.
   */
  sortiere(
    encoder: GPUCommandEncoder,
    view: Mat4,
    anzahl: number,
    huelle: { center: Vec3; half: Vec3 },
  ): void;
  destroy(): void;
}

/** 256 Fäden je Arbeitsgruppe, wie im Shader festgelegt. */
const GRUPPE = 256;

/**
 * Sortiert die Splats auf der Grafikkarte, im selben Befehlsblock wie das Bild.
 *
 * Löst die nachhinkende Sortierung im Thread ab (ADR 0002). Der Unterschied ist
 * nicht nur Geschwindigkeit: die Reihenfolge gehört jetzt **zu diesem Bild** und
 * nicht zum vorletzten. Beim schnellen Drehen war die alte Fassung ein bis zwei
 * Bilder alt — sichtbar wurde das erst bei harten Schnitten, aber es war ein
 * bekannter Fehler und ist jetzt keiner mehr.
 *
 * Die Anzahl und die Hülle kommen je Aufruf herein, nicht beim Anlegen: beim
 * stufenweisen Laden wachsen beide, während schon gezeichnet wird.
 */
export function createGpuSortierung(
  device: GPUDevice,
  positionen: GPUBuffer,
  reihenfolge: GPUBuffer,
): GpuSortierung {
  const parBytes = new ArrayBuffer(32);
  const parFloat = new Float32Array(parBytes);
  const parUint = new Uint32Array(parBytes);
  const parBuffer = device.createBuffer({
    label: 'sortierung-par',
    size: parBytes.byteLength,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });

  const faecher = device.createBuffer({
    label: 'sortierung-faecher',
    size: FAECHER * 4,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });

  const module = device.createShaderModule({ label: 'sortierung', code: sortierungWGSL });

  /**
   * Das Bindungslayout wird **von Hand** angegeben, nicht mit `layout: 'auto'`.
   *
   * Der Grund kostete einen Durchlauf: `auto` leitet das Layout aus dem ab, was
   * ein Durchgang tatsächlich anfasst. `praefix` liest nur die Fächer, bekommt
   * also ein Layout mit genau einer Bindung — und eine Bindegruppe mit allen
   * vieren wird abgelehnt. Die drei Durchgänge sollen sich aber **eine**
   * Bindegruppe teilen, also braucht es ein gemeinsames Layout.
   */
  const bindungsLayout = device.createBindGroupLayout({
    label: 'sortierung',
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
      { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
    ],
  });
  const pipelineLayout = device.createPipelineLayout({ bindGroupLayouts: [bindungsLayout] });

  const pipeline = (entryPoint: string): GPUComputePipeline =>
    device.createComputePipeline({
      label: entryPoint,
      layout: pipelineLayout,
      compute: { module, entryPoint },
    });

  const pipelines = {
    zaehlen: pipeline('zaehlen'),
    praefix: pipeline('praefix'),
    streuen: pipeline('streuen'),
  };

  const gruppe = device.createBindGroup({
    label: 'sortierung',
    layout: bindungsLayout,
    entries: [
      { binding: 0, resource: { buffer: parBuffer } },
      { binding: 1, resource: { buffer: positionen } },
      { binding: 2, resource: { buffer: faecher } },
      { binding: 3, resource: { buffer: reihenfolge } },
    ],
  });

  return {
    sortiere(
      encoder: GPUCommandEncoder,
      view: Mat4,
      anzahl: number,
      huelle: { center: Vec3; half: Vec3 },
    ): void {
      if (anzahl === 0) return;
      const gruppenAnzahl = Math.ceil(anzahl / GRUPPE);

      const bereich = tiefenBereich(view, huelle.center, huelle.half);
      // Dritte Zeile der Blickmatrix — dieselben vier Werte, die
      // `cameraDepth` verwendet.
      parFloat[0] = view[2];
      parFloat[1] = view[6];
      parFloat[2] = view[10];
      parFloat[3] = view[14];
      parFloat[4] = bereich.min;
      parFloat[5] = fachFaktor(bereich);
      parUint[6] = anzahl;
      device.queue.writeBuffer(parBuffer, 0, parBytes);

      // Die Zähler müssen bei null anfangen. `clearBuffer` ist dafür der
      // billigste Weg — kein eigener Durchgang, keine Übertragung.
      encoder.clearBuffer(faecher);

      const pass = encoder.beginComputePass({ label: 'sortierung' });
      pass.setBindGroup(0, gruppe);

      pass.setPipeline(pipelines.zaehlen);
      pass.dispatchWorkgroups(gruppenAnzahl);

      pass.setPipeline(pipelines.praefix);
      pass.dispatchWorkgroups(1);

      pass.setPipeline(pipelines.streuen);
      pass.dispatchWorkgroups(gruppenAnzahl);
      pass.end();
    },

    destroy(): void {
      parBuffer.destroy();
      faecher.destroy();
    },
  };
}
