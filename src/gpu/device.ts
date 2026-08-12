export class WebGPUUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebGPUUnavailableError';
  }
}

export interface GpuContext {
  device: GPUDevice;
  context: GPUCanvasContext;
  format: GPUTextureFormat;
  canvas: HTMLCanvasElement;
}

export async function initGpu(
  canvas: HTMLCanvasElement,
  onError?: (message: string) => void,
): Promise<GpuContext> {
  // Die Typen von @webgpu/types geben `navigator.gpu` als immer vorhanden aus.
  // Zur Laufzeit stimmt das nicht: ältere Browser kennen die Schnittstelle gar
  // nicht. Genau dafür ist diese Prüfung da — der Umweg über `Partial` macht
  // die Wahrheit für die Typprüfung sichtbar, statt sie stumm zu schalten.
  const { gpu } = navigator as Partial<Navigator>;
  if (!gpu) {
    throw new WebGPUUnavailableError(
      'Dieser Browser kann kein WebGPU. Chrome, Edge, Firefox oder Safari in einer aktuellen Fassung öffnen.',
    );
  }

  const adapter = await gpu.requestAdapter();
  if (!adapter) {
    throw new WebGPUUnavailableError(
      'Es wurde keine passende Grafikkarte gefunden. Hardwarebeschleunigung im Browser einschalten und neu laden.',
    );
  }

  // WebGPU deckelt einen einzelnen Speicherblock standardmäßig auf 128 MiB.
  // Bei Millionen Splats mit Kugelflächenfunktionen reicht das nicht. Die
  // Grenzen werden deshalb auf das angehoben, was die Grafikkarte hergibt —
  // mehr als das Gerät kann, lässt sich ohnehin nicht anfordern.
  const device = await adapter.requestDevice({
    requiredLimits: {
      maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize,
      maxBufferSize: adapter.limits.maxBufferSize,
    },
  });
  const context = canvas.getContext('webgpu');
  if (!context) {
    throw new WebGPUUnavailableError('Die Zeichenfläche gibt keinen WebGPU-Kontext her.');
  }

  // Ohne diesen Griff bleiben Fehler der Grafikkarte stumm: WebGPU wirft nicht,
  // sondern meldet über dieses Ereignis. Ein falsch bemessener Uniform-Block
  // führte so zu einem schwarzen Bild ganz ohne Hinweis.
  device.addEventListener('uncapturederror', (event) => {
    console.error('[WebGPU]', event.error.message);
    onError?.(event.error.message);
  });

  const format = gpu.getPreferredCanvasFormat();
  context.configure({
    device,
    format,
    alphaMode: 'opaque',
    // COPY_SRC erlaubt, das fertige Bild zurückzulesen. Das braucht die
    // Gleichheitsprüfung gegen den Referenz-Renderer — und später die
    // Funktion „Bild speichern".
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC,
  });
  return { device, context, format, canvas };
}
