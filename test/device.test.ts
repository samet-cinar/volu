import { describe, it, expect, vi, afterEach } from 'vitest';
import { initGpu, WebGPUUnavailableError } from '../src/gpu/device';

afterEach(() => vi.unstubAllGlobals());

describe('initGpu', () => {
  it('meldet klar, wenn der Browser kein WebGPU kennt', async () => {
    vi.stubGlobal('navigator', {});
    await expect(initGpu({} as HTMLCanvasElement)).rejects.toBeInstanceOf(
      WebGPUUnavailableError,
    );
  });

  it('meldet klar, wenn keine Grafikkarte gefunden wird', async () => {
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => null } });
    await expect(initGpu({} as HTMLCanvasElement)).rejects.toThrow(/Grafikkarte/);
  });
});
