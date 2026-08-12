# SPLAT Plan A — Fundament Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eine veröffentlichte Seite, die eine echte `.ply`-Splat-Datei lädt und als Punktwolke darstellt, durch die man mit Maus und Finger fliegen kann.

**Architecture:** TypeScript ohne UI-Framework. Reine, testbare Kerne (Mathematik, Kamera, Dateiparser) sind vom GPU-Code getrennt, damit sie ohne Grafikkarte in Node geprüft werden können. Der Zeichner nutzt von Anfang an **instanzierte Vierecke** statt echter Punkte — dieselbe Pipeline-Form, die Plan B für die Splat-Rasterung braucht, damit nichts weggeworfen wird.

**Tech Stack:** TypeScript 5, Vite 6, Vitest 3, WebGPU, WGSL. Keine Laufzeit-Abhängigkeiten.

## Global Constraints

- Ablage: `C:\Users\Samet\SPLAT`, Branch `main`, Commit nach jedem Task.
- Kein UI-Framework, keine Laufzeit-Abhängigkeiten (`dependencies` bleibt leer).
- Matrizen sind `Float32Array(16)` in **Spaltenreihenfolge** (`m[spalte*4 + zeile]`).
- Tiefenbereich ist **WebGPU-Konvention: NDC-z in [0, 1]** — nicht OpenGL [-1, 1].
- Quaternionen werden intern als `(x, y, z, w)` gespeichert. Die `.ply`-Datei liefert sie als `(w, x, y, z)` — die Umsortierung passiert im Parser, nirgends sonst.
- Szenendaten sind _structure of arrays_ (ein `Float32Array` je Eigenschaft), niemals Objektlisten.
- Fehlermeldungen sind deutsch und sagen, **was fehlt und was hilft**.
- Alle Dateipfade unten sind relativ zu `C:\Users\Samet\SPLAT`.

---

## Dateistruktur

| Datei                             | Verantwortung                                                  |
| --------------------------------- | -------------------------------------------------------------- |
| `index.html`                      | Einstiegsseite, Canvas, Statusbereich                          |
| `src/main.ts`                     | Verdrahtung: lädt Szene, startet Renderer, verbindet Steuerung |
| `src/gpu/device.ts`               | WebGPU-Gerät anfordern, Fehlerfälle benennen                   |
| `src/gpu/renderer.ts`             | Pipeline, GPU-Puffer, Zeichenschleife                          |
| `src/gpu/shaders/triangle.wgsl`   | Erstes Lebenszeichen (Task 1)                                  |
| `src/gpu/shaders/points.wgsl`     | Instanzierte Vierecke je Splat                                 |
| `src/math/vec3.ts`                | Vektorrechnung, rein                                           |
| `src/math/mat4.ts`                | Matrixrechnung, rein                                           |
| `src/camera/camera.ts`            | Kamerazustand → Matrizen, rein                                 |
| `src/camera/controls.ts`          | Zeigergesten → Kamerazustand, Dämpfung                         |
| `src/scene/types.ts`              | `SplatScene`, das interne Format                               |
| `src/scene/ply.ts`                | `.ply`-Parser, rein                                            |
| `src/scene/loader.worker.ts`      | Parser im Hintergrund-Thread                                   |
| `src/scene/loader.ts`             | Anbindung an den Worker                                        |
| `src/ui/shell.ts`                 | Ladezustand und Fehlerzustände auf der Seite                   |
| `test/fixtures/make-tiny-ply.mjs` | erzeugt die Prüfdatei deterministisch                          |

---

## Task 1: Projektgerüst, erstes Bild, Veröffentlichung

**Files:**

- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `.gitignore`, `index.html`
- Create: `src/vite-env.d.ts`, `src/gpu/device.ts`, `src/gpu/shaders/triangle.wgsl`, `src/main.ts`
- Test: `test/device.test.ts`

**Interfaces:**

- Consumes: nichts
- Produces: `initGpu(canvas: HTMLCanvasElement): Promise<GpuContext>`, `GpuContext { device, context, format, canvas }`, `class WebGPUUnavailableError extends Error`

- [ ] **Step 1: Projektdateien anlegen**

`package.json`:

```json
{
  "name": "splat",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "devDependencies": {
    "@webgpu/types": "^0.1.60",
    "typescript": "^5.7.0",
    "vite": "^6.0.0",
    "vitest": "^3.0.0"
  }
}
```

`tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "types": ["@webgpu/types", "vite/client"],
    "strict": true,
    "noUncheckedIndexedAccess": false,
    "noEmit": true,
    "skipLibCheck": true,
    "isolatedModules": true
  },
  "include": ["src", "test"]
}
```

`vite.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  build: { target: 'esnext' },
  test: { environment: 'node', include: ['test/**/*.test.ts'] },
});
```

**Wichtig:** Der Import kommt aus `vitest/config`, nicht aus `vite`. Vites eigenes `defineConfig` kennt den `test`-Abschnitt nicht und meldet einen Typfehler.

`.gitignore`:

```
node_modules/
dist/
.wrangler/
test/fixtures/*.ply
```

`src/vite-env.d.ts`:

```ts
/// <reference types="vite/client" />
declare module '*.wgsl?raw' {
  const src: string;
  export default src;
}
```

- [ ] **Step 2: Den fehlschlagenden Test schreiben**

`test/device.test.ts`:

```ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import { initGpu, WebGPUUnavailableError } from '../src/gpu/device';

afterEach(() => vi.unstubAllGlobals());

describe('initGpu', () => {
  it('meldet klar, wenn der Browser kein WebGPU kennt', async () => {
    vi.stubGlobal('navigator', {});
    await expect(initGpu({} as HTMLCanvasElement)).rejects.toBeInstanceOf(WebGPUUnavailableError);
  });

  it('meldet klar, wenn keine Grafikkarte gefunden wird', async () => {
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => null } });
    await expect(initGpu({} as HTMLCanvasElement)).rejects.toThrow(/Grafikkarte/);
  });
});
```

- [ ] **Step 3: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm install && npm test`
Expected: FAIL — `Cannot find module '../src/gpu/device'`

- [ ] **Step 4: Gerät-Anbindung schreiben**

`src/gpu/device.ts`:

```ts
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

export async function initGpu(canvas: HTMLCanvasElement): Promise<GpuContext> {
  const gpu = (navigator as Navigator).gpu;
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
  const device = await adapter.requestDevice();
  const context = canvas.getContext('webgpu');
  if (!context) {
    throw new WebGPUUnavailableError('Die Zeichenfläche gibt keinen WebGPU-Kontext her.');
  }
  const format = gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode: 'opaque' });
  return { device, context, format, canvas };
}
```

- [ ] **Step 5: Test laufen lassen, Erfolg bestätigen**

Run: `npm test`
Expected: PASS — 2 Tests grün

- [ ] **Step 6: Dreieck zeichnen**

`src/gpu/shaders/triangle.wgsl`:

```wgsl
@vertex
fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(0.0, 0.6), vec2f(-0.6, -0.5), vec2f(0.6, -0.5));
  return vec4f(p[i], 0.0, 1.0);
}

@fragment
fn fs() -> @location(0) vec4f {
  return vec4f(0.90, 0.55, 0.20, 1.0);
}
```

`index.html`:

```html
<!doctype html>
<html lang="de">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <title>SPLAT</title>
    <style>
      html,
      body {
        margin: 0;
        height: 100%;
        background: #0d1017;
        color: #e7eaf0;
        font-family: system-ui, sans-serif;
        overscroll-behavior: none;
      }
      canvas {
        display: block;
        width: 100%;
        height: 100%;
        touch-action: none;
      }
      #status {
        position: fixed;
        inset: auto 1rem 1rem 1rem;
        max-width: 34rem;
        font-size: 0.9rem;
        line-height: 1.5;
      }
      #status:empty {
        display: none;
      }
    </style>
  </head>
  <body>
    <canvas id="view"></canvas>
    <p id="status"></p>
    <script type="module" src="/src/main.ts"></script>
  </body>
</html>
```

`src/main.ts`:

```ts
import { initGpu, WebGPUUnavailableError } from './gpu/device';
import triangleWGSL from './gpu/shaders/triangle.wgsl?raw';

const canvas = document.getElementById('view') as HTMLCanvasElement;
const status = document.getElementById('status') as HTMLParagraphElement;

function resize(canvas: HTMLCanvasElement): void {
  const dpr = Math.min(window.devicePixelRatio, 2);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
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
  status.textContent =
    err instanceof WebGPUUnavailableError ? err.message : `Unerwarteter Fehler: ${String(err)}`;
});
```

- [ ] **Step 7: Im Browser ansehen**

Run: `npm run dev`
Expected: Ein oranges Dreieck auf dunklem Grund unter `http://localhost:5173`

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "feat: Projektgeruest, WebGPU-Anbindung und erstes Dreieck"
```

- [ ] **Step 9: Veröffentlichen (macht Samet selbst, braucht Anmeldung)**

Run: `npm run build`, dann im Terminal mit `!`-Präfix: `npx wrangler pages deploy dist --project-name splat`
Expected: eine öffentliche URL. Diese URL kommt in `README.md` und wird hier vermerkt.

---

## Task 2: Vektor- und Matrixrechnung

**Files:**

- Create: `src/math/vec3.ts`, `src/math/mat4.ts`
- Test: `test/mat4.test.ts`

**Interfaces:**

- Consumes: nichts
- Produces:
  - `type Vec3 = [number, number, number]`
  - `sub(a: Vec3, b: Vec3): Vec3`, `add`, `cross`, `dot(a: Vec3, b: Vec3): number`, `normalize(a: Vec3): Vec3`, `scale(a: Vec3, s: number): Vec3`
  - `type Mat4 = Float32Array` (Länge 16, Spaltenreihenfolge)
  - `identity(): Mat4`, `perspective(fovY: number, aspect: number, near: number, far: number): Mat4`, `lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4`, `multiply(a: Mat4, b: Mat4): Mat4`, `transformPoint(m: Mat4, p: Vec3): [number, number, number, number]`

- [ ] **Step 1: Den fehlschlagenden Test schreiben**

`test/mat4.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { perspective, lookAt, multiply, identity, transformPoint } from '../src/math/mat4';

const near = 0.1;
const far = 100;

describe('perspective', () => {
  it('bildet die nahe Ebene auf Tiefe 0 und die ferne auf 1 ab (WebGPU-Konvention)', () => {
    const p = perspective(Math.PI / 3, 16 / 9, near, far);
    const atNear = transformPoint(p, [0, 0, -near]);
    const atFar = transformPoint(p, [0, 0, -far]);
    expect(atNear[2] / atNear[3]).toBeCloseTo(0, 5);
    expect(atFar[2] / atFar[3]).toBeCloseTo(1, 5);
  });
});

describe('lookAt', () => {
  it('legt die Kamera so, dass das Ziel geradeaus vor ihr liegt', () => {
    const v = lookAt([0, 0, 5], [0, 0, 0], [0, 1, 0]);
    const origin = transformPoint(v, [0, 0, 0]);
    expect(origin[0]).toBeCloseTo(0, 5);
    expect(origin[1]).toBeCloseTo(0, 5);
    expect(origin[2]).toBeCloseTo(-5, 5);
  });

  it('legt einen Punkt rechts von der Kamera auf positives x', () => {
    const v = lookAt([0, 0, 5], [0, 0, 0], [0, 1, 0]);
    const right = transformPoint(v, [2, 0, 0]);
    expect(right[0]).toBeCloseTo(2, 5);
  });
});

describe('multiply', () => {
  it('laesst eine Matrix durch die Einheitsmatrix unveraendert', () => {
    const p = perspective(Math.PI / 4, 1, near, far);
    const r = multiply(p, identity());
    for (let i = 0; i < 16; i++) expect(r[i]).toBeCloseTo(p[i], 6);
  });
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test -- mat4`
Expected: FAIL — `Cannot find module '../src/math/mat4'`

- [ ] **Step 3: Vektorrechnung schreiben**

`src/math/vec3.ts`:

```ts
export type Vec3 = [number, number, number];

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

export function normalize(a: Vec3): Vec3 {
  const len = Math.hypot(a[0], a[1], a[2]);
  return len === 0 ? [0, 0, 0] : [a[0] / len, a[1] / len, a[2] / len];
}
```

- [ ] **Step 4: Matrixrechnung schreiben**

`src/math/mat4.ts`:

```ts
import { type Vec3, cross, dot, normalize, sub } from './vec3';

export type Mat4 = Float32Array;

export function identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

/** Rechtshaendig, Tiefe nach WebGPU-Konvention auf [0, 1]. */
export function perspective(fovY: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1 / Math.tan(fovY / 2);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = far * nf;
  m[11] = -1;
  m[14] = far * near * nf;
  return m;
}

export function lookAt(eye: Vec3, target: Vec3, up: Vec3): Mat4 {
  const z = normalize(sub(eye, target));
  const x = normalize(cross(up, z));
  const y = cross(z, x);
  const m = new Float32Array(16);
  m[0] = x[0];
  m[1] = y[0];
  m[2] = z[0];
  m[3] = 0;
  m[4] = x[1];
  m[5] = y[1];
  m[6] = z[1];
  m[7] = 0;
  m[8] = x[2];
  m[9] = y[2];
  m[10] = z[2];
  m[11] = 0;
  m[12] = -dot(x, eye);
  m[13] = -dot(y, eye);
  m[14] = -dot(z, eye);
  m[15] = 1;
  return m;
}

/** Ergebnis entspricht a * b: erst b anwenden, dann a. */
export function multiply(a: Mat4, b: Mat4): Mat4 {
  const m = new Float32Array(16);
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + row] * b[col * 4 + k];
      m[col * 4 + row] = sum;
    }
  }
  return m;
}

export function transformPoint(m: Mat4, p: Vec3): [number, number, number, number] {
  const out: [number, number, number, number] = [0, 0, 0, 0];
  for (let row = 0; row < 4; row++) {
    out[row] = m[row] * p[0] + m[4 + row] * p[1] + m[8 + row] * p[2] + m[12 + row];
  }
  return out;
}
```

- [ ] **Step 5: Test laufen lassen, Erfolg bestätigen**

Run: `npm test -- mat4`
Expected: PASS — 4 Tests grün

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: Vektor- und Matrixrechnung mit WebGPU-Tiefenkonvention"
```

---

## Task 3: Kamerazustand und Matrizen

**Files:**

- Create: `src/camera/camera.ts`
- Test: `test/camera.test.ts`

**Interfaces:**

- Consumes: `Vec3`, `perspective`, `lookAt`, `multiply` aus Task 2
- Produces:
  - `interface CameraState { target: Vec3; distance: number; yaw: number; pitch: number; fovY: number; near: number; far: number }`
  - `defaultCamera(): CameraState`
  - `clampPitch(pitch: number): number`
  - `eyeOf(s: CameraState): Vec3`
  - `viewProjection(s: CameraState, aspect: number): Mat4`

- [ ] **Step 1: Den fehlschlagenden Test schreiben**

`test/camera.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { defaultCamera, eyeOf, clampPitch, viewProjection } from '../src/camera/camera';
import { transformPoint } from '../src/math/mat4';

describe('eyeOf', () => {
  it('setzt die Kamera bei yaw=0 und pitch=0 auf die positive z-Achse', () => {
    const s = {
      ...defaultCamera(),
      target: [0, 0, 0] as [number, number, number],
      distance: 5,
      yaw: 0,
      pitch: 0,
    };
    const eye = eyeOf(s);
    expect(eye[0]).toBeCloseTo(0, 5);
    expect(eye[1]).toBeCloseTo(0, 5);
    expect(eye[2]).toBeCloseTo(5, 5);
  });

  it('dreht bei yaw = 90 Grad auf die positive x-Achse', () => {
    const s = {
      ...defaultCamera(),
      target: [0, 0, 0] as [number, number, number],
      distance: 5,
      yaw: Math.PI / 2,
      pitch: 0,
    };
    const eye = eyeOf(s);
    expect(eye[0]).toBeCloseTo(5, 5);
    expect(eye[2]).toBeCloseTo(0, 5);
  });

  it('haelt den Abstand zum Ziel bei beliebigen Winkeln ein', () => {
    const s = {
      ...defaultCamera(),
      target: [1, 2, 3] as [number, number, number],
      distance: 7,
      yaw: 1.1,
      pitch: -0.4,
    };
    const eye = eyeOf(s);
    expect(Math.hypot(eye[0] - 1, eye[1] - 2, eye[2] - 3)).toBeCloseTo(7, 5);
  });
});

describe('clampPitch', () => {
  it('laesst die Kamera nicht ueber den Pol kippen', () => {
    expect(clampPitch(99)).toBeLessThan(Math.PI / 2);
    expect(clampPitch(-99)).toBeGreaterThan(-Math.PI / 2);
    expect(clampPitch(0.3)).toBeCloseTo(0.3, 6);
  });
});

describe('viewProjection', () => {
  it('legt das Ziel in die Bildmitte', () => {
    const s = { ...defaultCamera(), target: [0, 0, 0] as [number, number, number], distance: 5 };
    const clip = transformPoint(viewProjection(s, 16 / 9), [0, 0, 0]);
    expect(clip[0] / clip[3]).toBeCloseTo(0, 5);
    expect(clip[1] / clip[3]).toBeCloseTo(0, 5);
  });
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test -- camera`
Expected: FAIL — `Cannot find module '../src/camera/camera'`

- [ ] **Step 3: Kamera schreiben**

`src/camera/camera.ts`:

```ts
import { type Vec3, add } from '../math/vec3';
import { type Mat4, lookAt, multiply, perspective } from '../math/mat4';

export interface CameraState {
  target: Vec3;
  distance: number;
  yaw: number;
  pitch: number;
  fovY: number;
  near: number;
  far: number;
}

const PITCH_LIMIT = Math.PI / 2 - 0.01;

export function defaultCamera(): CameraState {
  return {
    target: [0, 0, 0],
    distance: 5,
    yaw: 0,
    pitch: 0,
    fovY: Math.PI / 3,
    near: 0.05,
    far: 500,
  };
}

export function clampPitch(pitch: number): number {
  return Math.min(PITCH_LIMIT, Math.max(-PITCH_LIMIT, pitch));
}

export function eyeOf(s: CameraState): Vec3 {
  const cp = Math.cos(s.pitch);
  const offset: Vec3 = [
    s.distance * cp * Math.sin(s.yaw),
    s.distance * Math.sin(s.pitch),
    s.distance * cp * Math.cos(s.yaw),
  ];
  return add(s.target, offset);
}

export function viewProjection(s: CameraState, aspect: number): Mat4 {
  const view = lookAt(eyeOf(s), s.target, [0, 1, 0]);
  const proj = perspective(s.fovY, aspect, s.near, s.far);
  return multiply(proj, view);
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test -- camera`
Expected: PASS — 5 Tests grün

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: Kamerazustand mit Umkreisen und Blickmatrix"
```

---

## Task 4: `.ply`-Parser

**Files:**

- Create: `src/scene/types.ts`, `src/scene/ply.ts`, `test/fixtures/make-tiny-ply.mjs`
- Test: `test/ply.test.ts`

**Interfaces:**

- Consumes: nichts
- Produces:
  - `interface SplatScene { count: number; positions: Float32Array; scales: Float32Array; rotations: Float32Array; opacities: Float32Array; colors: Float32Array }`
  - `class PlyFormatError extends Error`
  - `parsePly(buffer: ArrayBuffer): SplatScene`

**Hinweise zum Format** (gelten für alle 3DGS-`.ply`-Dateien):

- Kopf ist ASCII bis einschließlich `end_header\n`, danach folgen die Rohdaten.
- Alle Eigenschaften sind `float` (4 Byte, little endian).
- Farbe: `rgb = 0.5 + 0.28209479177387814 * f_dc_i`, auf 0…1 begrenzt.
- Deckkraft: `sigmoid(opacity)`.
- Skalierung: `exp(scale_i)`.
- Drehung: `rot_0..rot_3` ist `(w, x, y, z)` und wird als `(x, y, z, w)` normalisiert abgelegt.

- [ ] **Step 1: Prüfdatei-Erzeuger schreiben**

`test/fixtures/make-tiny-ply.mjs`:

```js
import { writeFileSync } from 'node:fs';

const props = [
  'x',
  'y',
  'z',
  'f_dc_0',
  'f_dc_1',
  'f_dc_2',
  'opacity',
  'scale_0',
  'scale_1',
  'scale_2',
  'rot_0',
  'rot_1',
  'rot_2',
  'rot_3',
];

// Drei Splats mit bewusst einfachen Werten:
// f_dc = 0 -> Farbe 0.5 | opacity = 0 -> Deckkraft 0.5 | scale = 0 -> Skalierung 1
// Drehung (w,x,y,z) = (1,0,0,0) -> Einheitsdrehung
const rows = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  [1, 2, 3, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
  [-1, -2, -3, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0],
];

const header =
  `ply\nformat binary_little_endian 1.0\nelement vertex ${rows.length}\n` +
  props.map((p) => `property float ${p}\n`).join('') +
  `end_header\n`;

const body = new Float32Array(rows.flat());
const out = Buffer.concat([Buffer.from(header, 'ascii'), Buffer.from(body.buffer)]);
writeFileSync(new URL('./tiny.ply', import.meta.url), out);
console.log(`tiny.ply geschrieben: ${rows.length} Splats`);
```

- [ ] **Step 2: Den fehlschlagenden Test schreiben**

`test/ply.test.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parsePly, PlyFormatError } from '../src/scene/ply';

let buffer: ArrayBuffer;

beforeAll(() => {
  const script = fileURLToPath(new URL('./fixtures/make-tiny-ply.mjs', import.meta.url));
  execFileSync(process.execPath, [script]);
  const file = readFileSync(fileURLToPath(new URL('./fixtures/tiny.ply', import.meta.url)));
  buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer;
});

describe('parsePly', () => {
  it('liest die richtige Anzahl Splats', () => {
    expect(parsePly(buffer).count).toBe(3);
  });

  it('uebernimmt die Positionen unveraendert', () => {
    const s = parsePly(buffer);
    expect(Array.from(s.positions.slice(3, 6))).toEqual([1, 2, 3]);
  });

  it('rechnet f_dc = 0 in die Farbe 0.5 um', () => {
    const s = parsePly(buffer);
    expect(s.colors[0]).toBeCloseTo(0.5, 5);
  });

  it('rechnet opacity = 0 in die Deckkraft 0.5 um', () => {
    expect(parsePly(buffer).opacities[0]).toBeCloseTo(0.5, 5);
  });

  it('rechnet scale = 0 in die Skalierung 1 um', () => {
    expect(parsePly(buffer).scales[0]).toBeCloseTo(1, 5);
  });

  it('legt die Drehung als (x, y, z, w) ab', () => {
    const s = parsePly(buffer);
    expect(Array.from(s.rotations.slice(0, 4))).toEqual([0, 0, 0, 1]);
  });

  it('lehnt eine Datei ohne ply-Kennung mit klarem Fehler ab', () => {
    const junk = new TextEncoder().encode('das ist keine ply-datei\n').buffer;
    expect(() => parsePly(junk)).toThrow(PlyFormatError);
  });
});
```

- [ ] **Step 3: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test -- ply`
Expected: FAIL — `Cannot find module '../src/scene/ply'`

- [ ] **Step 4: Szenentyp schreiben**

`src/scene/types.ts`:

```ts
/**
 * Das interne Szenenformat. Bewusst vom Dateiformat entkoppelt:
 * in Phase 1 liefert die Rekonstruktion genau diese Struktur.
 * Ein Feld je Eigenschaft (structure of arrays), damit die Daten
 * ohne Umkopieren auf die Grafikkarte gehen.
 */
export interface SplatScene {
  count: number;
  /** 3 Werte je Splat: x, y, z */
  positions: Float32Array;
  /** 3 Werte je Splat, bereits exponiert */
  scales: Float32Array;
  /** 4 Werte je Splat: x, y, z, w — normalisiert */
  rotations: Float32Array;
  /** 1 Wert je Splat, bereits durch die Sigmoidfunktion */
  opacities: Float32Array;
  /** 3 Werte je Splat: r, g, b in 0…1 */
  colors: Float32Array;
}
```

- [ ] **Step 5: Parser schreiben**

`src/scene/ply.ts`:

```ts
import type { SplatScene } from './types';

export class PlyFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PlyFormatError';
  }
}

const SH_C0 = 0.28209479177387814;
const HEADER_END = 'end_header\n';

interface Header {
  count: number;
  props: string[];
  dataOffset: number;
}

function readHeader(buffer: ArrayBuffer): Header {
  const probe = new TextDecoder('ascii').decode(
    new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 65536)),
  );
  if (!probe.startsWith('ply')) {
    throw new PlyFormatError('Das ist keine .ply-Datei — der Kopf fehlt.');
  }
  const end = probe.indexOf(HEADER_END);
  if (end < 0) {
    throw new PlyFormatError('Der Dateikopf ist unvollstaendig (kein end_header gefunden).');
  }
  const text = probe.slice(0, end);
  if (!text.includes('binary_little_endian')) {
    throw new PlyFormatError('Nur binary_little_endian wird unterstuetzt.');
  }
  const countMatch = /element vertex (\d+)/.exec(text);
  if (!countMatch) {
    throw new PlyFormatError('Im Kopf steht keine Splat-Anzahl (element vertex).');
  }
  const props: string[] = [];
  for (const line of text.split('\n')) {
    const m = /^property\s+(\S+)\s+(\S+)$/.exec(line.trim());
    if (!m) continue;
    if (m[1] !== 'float' && m[1] !== 'float32') {
      throw new PlyFormatError(
        `Eigenschaft "${m[2]}" ist vom Typ ${m[1]}; nur float wird unterstuetzt.`,
      );
    }
    props.push(m[2]);
  }
  return { count: Number(countMatch[1]), props, dataOffset: end + HEADER_END.length };
}

function requireIndex(props: string[], name: string): number {
  const i = props.indexOf(name);
  if (i < 0) throw new PlyFormatError(`Der Datei fehlt die Eigenschaft "${name}".`);
  return i;
}

const sigmoid = (x: number): number => 1 / (1 + Math.exp(-x));
const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);

export function parsePly(buffer: ArrayBuffer): SplatScene {
  const { count, props, dataOffset } = readHeader(buffer);
  const stride = props.length;
  const expected = dataOffset + count * stride * 4;
  if (buffer.byteLength < expected) {
    throw new PlyFormatError(
      `Die Datei ist zu kurz: erwartet ${expected} Byte, vorhanden ${buffer.byteLength}.`,
    );
  }

  const ix = requireIndex(props, 'x');
  const iy = requireIndex(props, 'y');
  const iz = requireIndex(props, 'z');
  const ic = [
    requireIndex(props, 'f_dc_0'),
    requireIndex(props, 'f_dc_1'),
    requireIndex(props, 'f_dc_2'),
  ];
  const io = requireIndex(props, 'opacity');
  const is = [
    requireIndex(props, 'scale_0'),
    requireIndex(props, 'scale_1'),
    requireIndex(props, 'scale_2'),
  ];
  const ir = [
    requireIndex(props, 'rot_0'),
    requireIndex(props, 'rot_1'),
    requireIndex(props, 'rot_2'),
    requireIndex(props, 'rot_3'),
  ];

  const raw = new DataView(buffer, dataOffset);
  const positions = new Float32Array(count * 3);
  const scales = new Float32Array(count * 3);
  const rotations = new Float32Array(count * 4);
  const opacities = new Float32Array(count);
  const colors = new Float32Array(count * 3);

  for (let i = 0; i < count; i++) {
    const base = i * stride * 4;
    const at = (slot: number): number => raw.getFloat32(base + slot * 4, true);

    positions[i * 3] = at(ix);
    positions[i * 3 + 1] = at(iy);
    positions[i * 3 + 2] = at(iz);

    for (let k = 0; k < 3; k++) {
      colors[i * 3 + k] = clamp01(0.5 + SH_C0 * at(ic[k]));
      scales[i * 3 + k] = Math.exp(at(is[k]));
    }

    opacities[i] = sigmoid(at(io));

    const w = at(ir[0]);
    const x = at(ir[1]);
    const y = at(ir[2]);
    const z = at(ir[3]);
    const len = Math.hypot(x, y, z, w) || 1;
    rotations[i * 4] = x / len;
    rotations[i * 4 + 1] = y / len;
    rotations[i * 4 + 2] = z / len;
    rotations[i * 4 + 3] = w / len;
  }

  return { count, positions, scales, rotations, opacities, colors };
}
```

- [ ] **Step 6: Test laufen lassen, Erfolg bestätigen**

Run: `node test/fixtures/make-tiny-ply.mjs && npm test -- ply`
Expected: PASS — 7 Tests grün

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: .ply-Parser mit Farb-, Deckkraft- und Skalierungsumrechnung"
```

---

## Task 5: Szene auf die Grafikkarte, Darstellung als Vierecke

**Files:**

- Create: `src/gpu/shaders/points.wgsl`, `src/gpu/renderer.ts`
- Modify: `src/main.ts` (Dreieck ersetzen)
- Test: keine Einheitstests — Prüfung erfolgt im Browser (siehe Step 5). Der GPU-Pfad wird in Plan C durch den Vergleichsbildtest abgesichert.

**Interfaces:**

- Consumes: `GpuContext` (Task 1), `SplatScene` (Task 4), `viewProjection`, `CameraState` (Task 3)
- Produces:
  - `interface Renderer { render(camera: CameraState): void; resize(width: number, height: number): void; destroy(): void }`
  - `createRenderer(gpu: GpuContext, scene: SplatScene): Renderer`

- [ ] **Step 1: Shader schreiben**

`src/gpu/shaders/points.wgsl`:

```wgsl
struct Camera {
  viewProj : mat4x4f,
  viewport : vec2f,
  pointSize : f32,
  _pad : f32,
};

@group(0) @binding(0) var<uniform> cam : Camera;
@group(0) @binding(1) var<storage, read> positions : array<f32>;
@group(0) @binding(2) var<storage, read> colors : array<f32>;

struct VSOut {
  @builtin(position) pos : vec4f,
  @location(0) color : vec3f,
  @location(1) offset : vec2f,
};

@vertex
fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VSOut {
  var corners = array<vec2f, 4>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(1.0, 1.0)
  );
  let base = ii * 3u;
  let world = vec4f(positions[base], positions[base + 1u], positions[base + 2u], 1.0);
  var clip = cam.viewProj * world;

  let corner = corners[vi];
  let px = corner * cam.pointSize / cam.viewport * clip.w * 2.0;

  var out : VSOut;
  out.pos = vec4f(clip.xy + px, clip.z, clip.w);
  out.color = vec3f(colors[base], colors[base + 1u], colors[base + 2u]);
  out.offset = corner;
  return out;
}

@fragment
fn fs(in : VSOut) -> @location(0) vec4f {
  // Runde Punkte: alles ausserhalb des Einheitskreises verwerfen.
  if (dot(in.offset, in.offset) > 1.0) { discard; }
  return vec4f(in.color, 1.0);
}
```

- [ ] **Step 2: Renderer schreiben**

`src/gpu/renderer.ts`:

```ts
import type { GpuContext } from './device';
import type { SplatScene } from '../scene/types';
import { type CameraState, viewProjection } from '../camera/camera';
import pointsWGSL from './shaders/points.wgsl?raw';

export interface Renderer {
  render(camera: CameraState): void;
  resize(width: number, height: number): void;
  destroy(): void;
}

const UNIFORM_FLOATS = 20; // mat4x4f (16) + vec2f (2) + f32 + Fuellwert

function storageBuffer(device: GPUDevice, data: Float32Array, label: string): GPUBuffer {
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
  });

  const bindGroup = device.createBindGroup({
    layout: pipeline.getBindGroupLayout(0),
    entries: [
      { binding: 0, resource: { buffer: uniformBuffer } },
      { binding: 1, resource: { buffer: positionBuffer } },
      { binding: 2, resource: { buffer: colorBuffer } },
    ],
  });

  let width = gpu.canvas.width;
  let height = gpu.canvas.height;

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
    },
  };
}
```

- [ ] **Step 3: `src/main.ts` auf den Renderer umstellen**

`src/main.ts` (vollständig ersetzen):

```ts
import { initGpu, WebGPUUnavailableError } from './gpu/device';
import { createRenderer } from './gpu/renderer';
import { parsePly } from './scene/ply';
import { defaultCamera } from './camera/camera';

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

  status.textContent = 'Szene wird geladen …';
  const response = await fetch('/scene.ply');
  if (!response.ok) {
    throw new Error(`Die Szene konnte nicht geladen werden (HTTP ${response.status}).`);
  }
  const scene = parsePly(await response.arrayBuffer());
  status.textContent = `${scene.count.toLocaleString('de-AT')} Splats geladen.`;

  const renderer = createRenderer(gpu, scene);
  const camera = defaultCamera();

  window.addEventListener('resize', () => {
    resize(canvas);
    renderer.resize(canvas.width, canvas.height);
  });
  renderer.resize(canvas.width, canvas.height);

  const frame = (): void => {
    renderer.render(camera);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

start().catch((err: unknown) => {
  status.textContent =
    err instanceof WebGPUUnavailableError || err instanceof Error
      ? err.message
      : `Unerwarteter Fehler: ${String(err)}`;
});
```

- [ ] **Step 4: Beispielszene ablegen**

Eine `.ply`-Datei einer echten 3DGS-Szene nach `public/scene.ply` legen. Herkunft und Lizenz in `README.md` vermerken — das ist einer der offenen Punkte aus der Spezifikation (Abschnitt 7). Für den ersten Durchlauf genügt auch `test/fixtures/tiny.ply` (3 Splats).

- [ ] **Step 5: Im Browser prüfen**

Run: `npm run dev`
Expected: Die Form der Szene ist als Punktwolke erkennbar, der Statustext nennt die Splat-Anzahl. Die Ansicht ist noch starr — Steuerung kommt in Task 6.

- [ ] **Step 6: Commit**

```bash
git add -A
git commit -m "feat: Szene auf die Grafikkarte laden und als Punkte zeichnen"
```

---

## Task 6: Steuerung mit Maus und Finger

**Files:**

- Create: `src/camera/controls.ts`
- Modify: `src/main.ts` (Steuerung anschließen, Zeitschritt in die Schleife)
- Test: `test/controls.test.ts`

**Interfaces:**

- Consumes: `CameraState`, `clampPitch` (Task 3)
- Produces:
  - `interface Momentum { yaw: number; pitch: number }`
  - `applyDrag(state: CameraState, dxPixels: number, dyPixels: number, viewportHeight: number): { state: CameraState; momentum: Momentum }`
  - `applyZoom(state: CameraState, wheelDelta: number): CameraState`
  - `dampen(momentum: Momentum, dtSeconds: number): Momentum`
  - `interface Controls { glide(dtSeconds: number): void; detach(): void }`
  - `attachControls(canvas: HTMLCanvasElement, getState: () => CameraState, setState: (s: CameraState) => void): Controls` — `glide` wird einmal je Bild aufgerufen und lässt den Schwung auslaufen, `detach` löst alle Ereignisse wieder.

- [ ] **Step 1: Den fehlschlagenden Test schreiben**

`test/controls.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { applyDrag, applyZoom, dampen } from '../src/camera/controls';
import { defaultCamera } from '../src/camera/camera';

describe('applyDrag', () => {
  it('dreht horizontal proportional zur Mausbewegung', () => {
    const before = defaultCamera();
    const { state } = applyDrag(before, 100, 0, 800);
    expect(state.yaw).not.toBeCloseTo(before.yaw, 6);
    expect(state.pitch).toBeCloseTo(before.pitch, 6);
  });

  it('kippt nie ueber den Pol, egal wie weit gezogen wird', () => {
    const { state } = applyDrag(defaultCamera(), 0, -100000, 800);
    expect(Math.abs(state.pitch)).toBeLessThan(Math.PI / 2);
  });

  it('gibt einen Schwung zurueck, der zur Bewegung passt', () => {
    const { momentum } = applyDrag(defaultCamera(), 50, 0, 800);
    expect(momentum.yaw).not.toBe(0);
  });
});

describe('applyZoom', () => {
  it('verringert den Abstand beim Heranzoomen', () => {
    const before = defaultCamera();
    expect(applyZoom(before, -100).distance).toBeLessThan(before.distance);
  });

  it('laesst den Abstand nie auf null oder darunter fallen', () => {
    let s = defaultCamera();
    for (let i = 0; i < 200; i++) s = applyZoom(s, -500);
    expect(s.distance).toBeGreaterThan(0);
  });
});

describe('dampen', () => {
  it('laesst den Schwung mit der Zeit auslaufen', () => {
    const after = dampen({ yaw: 1, pitch: 1 }, 0.016);
    expect(Math.abs(after.yaw)).toBeLessThan(1);
  });

  it('kommt nach kurzer Zeit praktisch zum Stillstand', () => {
    let m = { yaw: 1, pitch: 1 };
    for (let i = 0; i < 120; i++) m = dampen(m, 0.016);
    expect(Math.abs(m.yaw)).toBeLessThan(0.01);
  });
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test -- controls`
Expected: FAIL — `Cannot find module '../src/camera/controls'`

- [ ] **Step 3: Steuerung schreiben**

`src/camera/controls.ts`:

```ts
import { type CameraState, clampPitch } from './camera';

export interface Momentum {
  yaw: number;
  pitch: number;
}

/** Eine volle Bildhoehe ziehen entspricht einer halben Umdrehung. */
const DRAG_TO_RADIANS = Math.PI;
const MIN_DISTANCE = 0.05;
const MAX_DISTANCE = 5000;
/** Anteil des Schwungs, der nach einer Sekunde uebrig ist. */
const MOMENTUM_PER_SECOND = 0.0005;

export function applyDrag(
  state: CameraState,
  dxPixels: number,
  dyPixels: number,
  viewportHeight: number,
): { state: CameraState; momentum: Momentum } {
  const scale = DRAG_TO_RADIANS / Math.max(1, viewportHeight);
  const dYaw = -dxPixels * scale;
  const dPitch = -dyPixels * scale;
  return {
    state: { ...state, yaw: state.yaw + dYaw, pitch: clampPitch(state.pitch + dPitch) },
    momentum: { yaw: dYaw, pitch: dPitch },
  };
}

export function applyZoom(state: CameraState, wheelDelta: number): CameraState {
  const factor = Math.exp(wheelDelta * 0.0015);
  const distance = Math.min(MAX_DISTANCE, Math.max(MIN_DISTANCE, state.distance * factor));
  return { ...state, distance };
}

export function dampen(momentum: Momentum, dtSeconds: number): Momentum {
  const keep = Math.pow(MOMENTUM_PER_SECOND, dtSeconds);
  const yaw = momentum.yaw * keep;
  const pitch = momentum.pitch * keep;
  const dead = 1e-5;
  return {
    yaw: Math.abs(yaw) < dead ? 0 : yaw,
    pitch: Math.abs(pitch) < dead ? 0 : pitch,
  };
}

export interface Controls {
  /** Einmal je Bild aufrufen: laesst den Schwung nach dem Loslassen auslaufen. */
  glide(dtSeconds: number): void;
  detach(): void;
}

export function attachControls(
  canvas: HTMLCanvasElement,
  getState: () => CameraState,
  setState: (s: CameraState) => void,
): Controls {
  const active = new Map<number, { x: number; y: number }>();
  let momentum: Momentum = { yaw: 0, pitch: 0 };
  let pinchDistance = 0;

  const down = (e: PointerEvent): void => {
    canvas.setPointerCapture(e.pointerId);
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });
    momentum = { yaw: 0, pitch: 0 };
  };

  const move = (e: PointerEvent): void => {
    const prev = active.get(e.pointerId);
    if (!prev) return;
    active.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (active.size === 1) {
      const result = applyDrag(
        getState(),
        e.clientX - prev.x,
        e.clientY - prev.y,
        canvas.clientHeight,
      );
      setState(result.state);
      momentum = result.momentum;
      return;
    }

    const points = [...active.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    if (pinchDistance > 0) setState(applyZoom(getState(), (pinchDistance - distance) * 3));
    pinchDistance = distance;
  };

  const up = (e: PointerEvent): void => {
    active.delete(e.pointerId);
    if (active.size < 2) pinchDistance = 0;
  };

  const wheel = (e: WheelEvent): void => {
    e.preventDefault();
    setState(applyZoom(getState(), e.deltaY));
  };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', wheel, { passive: false });

  return {
    glide(dtSeconds: number): void {
      if (active.size > 0 || (momentum.yaw === 0 && momentum.pitch === 0)) return;
      const s = getState();
      setState({ ...s, yaw: s.yaw + momentum.yaw, pitch: clampPitch(s.pitch + momentum.pitch) });
      momentum = dampen(momentum, dtSeconds);
    },

    detach(): void {
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.removeEventListener('wheel', wheel);
    },
  };
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test -- controls`
Expected: PASS — 7 Tests grün

- [ ] **Step 5: Steuerung in `src/main.ts` anschließen**

In `src/main.ts` den Import ergänzen und die Zeichenschleife ersetzen:

```ts
import { attachControls } from './camera/controls';
```

```ts
let camera = defaultCamera();
const controls = attachControls(
  canvas,
  () => camera,
  (s) => {
    camera = s;
  },
);

let last = performance.now();
const frame = (now: number): void => {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  controls.glide(dt);
  renderer.render(camera);
  requestAnimationFrame(frame);
};
requestAnimationFrame(frame);
```

(Die Zeile `const camera = defaultCamera();` aus Task 5 entfällt.)

- [ ] **Step 6: Im Browser prüfen**

Run: `npm run dev`
Expected: Ziehen dreht die Szene und läuft nach dem Loslassen weich aus. Mausrad zoomt. Am Handy funktionieren Ziehen und Zwei-Finger-Zoom.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: Kamerasteuerung mit Maus, Finger und Nachlauf"
```

---

## Task 7: Laden im Hintergrund und ehrliche Zustände

**Files:**

- Create: `src/scene/loader.worker.ts`, `src/scene/loader.ts`, `src/ui/shell.ts`
- Modify: `src/main.ts` (Laden über den Worker, Zustände über die Hülle)
- Modify: `index.html` (Statusbereich um eine Fehlerdarstellung erweitern)
- Test: `test/shell.test.ts`

**Interfaces:**

- Consumes: `parsePly` (Task 4), `SplatScene` (Task 4)
- Produces:
  - `loadScene(url: string, onProgress: (fraction: number) => void): Promise<SplatScene>`
  - `type ShellState = { kind: 'laden'; fraction: number } | { kind: 'bereit'; count: number } | { kind: 'fehler'; message: string }`
  - `describeState(state: ShellState): string`
  - `createShell(element: HTMLElement): { set(state: ShellState): void }`

- [ ] **Step 1: Den fehlschlagenden Test schreiben**

`test/shell.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { describeState } from '../src/ui/shell';

describe('describeState', () => {
  it('zeigt den Fortschritt beim Laden in Prozent', () => {
    expect(describeState({ kind: 'laden', fraction: 0.42 })).toContain('42');
  });

  it('nennt die Anzahl der Splats, wenn die Szene bereit ist', () => {
    expect(describeState({ kind: 'bereit', count: 1234567 })).toMatch(/1\.234\.567/);
  });

  it('gibt die Fehlermeldung unveraendert weiter', () => {
    const message = 'Dieser Browser kann kein WebGPU.';
    expect(describeState({ kind: 'fehler', message })).toContain(message);
  });
});
```

- [ ] **Step 2: Test laufen lassen, Fehlschlag bestätigen**

Run: `npm test -- shell`
Expected: FAIL — `Cannot find module '../src/ui/shell'`

- [ ] **Step 3: Hülle schreiben**

`src/ui/shell.ts`:

```ts
export type ShellState =
  | { kind: 'laden'; fraction: number }
  | { kind: 'bereit'; count: number }
  | { kind: 'fehler'; message: string };

export function describeState(state: ShellState): string {
  switch (state.kind) {
    case 'laden':
      return `Szene wird geladen … ${Math.round(state.fraction * 100)} %`;
    case 'bereit':
      return `${state.count.toLocaleString('de-AT')} Splats geladen.`;
    case 'fehler':
      return state.message;
  }
}

export function createShell(element: HTMLElement): { set(state: ShellState): void } {
  return {
    set(state: ShellState): void {
      element.textContent = describeState(state);
      element.dataset.kind = state.kind;
    },
  };
}
```

- [ ] **Step 4: Test laufen lassen, Erfolg bestätigen**

Run: `npm test -- shell`
Expected: PASS — 3 Tests grün

- [ ] **Step 5: Worker und Anbindung schreiben**

`src/scene/loader.worker.ts`:

```ts
import { parsePly } from './ply';

self.onmessage = (event: MessageEvent<ArrayBuffer>): void => {
  try {
    const scene = parsePly(event.data);
    self.postMessage({ ok: true, scene }, [
      scene.positions.buffer,
      scene.scales.buffer,
      scene.rotations.buffer,
      scene.opacities.buffer,
      scene.colors.buffer,
    ]);
  } catch (err: unknown) {
    self.postMessage({ ok: false, message: err instanceof Error ? err.message : String(err) });
  }
};
```

`src/scene/loader.ts`:

```ts
import type { SplatScene } from './types';

type WorkerReply = { ok: true; scene: SplatScene } | { ok: false; message: string };

export async function loadScene(
  url: string,
  onProgress: (fraction: number) => void,
): Promise<SplatScene> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Die Szene konnte nicht geladen werden (HTTP ${response.status}).`);
  }

  const total = Number(response.headers.get('content-length') ?? 0);
  const reader = response.body?.getReader();
  let buffer: ArrayBuffer;

  if (reader && total > 0) {
    const chunks: Uint8Array[] = [];
    let received = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      received += value.byteLength;
      onProgress(Math.min(1, received / total));
    }
    const merged = new Uint8Array(received);
    let at = 0;
    for (const chunk of chunks) {
      merged.set(chunk, at);
      at += chunk.byteLength;
    }
    buffer = merged.buffer;
  } else {
    buffer = await response.arrayBuffer();
    onProgress(1);
  }

  const worker = new Worker(new URL('./loader.worker.ts', import.meta.url), { type: 'module' });
  try {
    return await new Promise<SplatScene>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<WorkerReply>): void => {
        if (event.data.ok) resolve(event.data.scene);
        else reject(new Error(event.data.message));
      };
      worker.onerror = (): void =>
        reject(new Error('Der Lade-Vorgang im Hintergrund ist abgebrochen.'));
      worker.postMessage(buffer, [buffer]);
    });
  } finally {
    worker.terminate();
  }
}
```

- [ ] **Step 6: `src/main.ts` auf Hülle und Worker umstellen**

In `src/main.ts` ersetzen: den `fetch`-Block aus Task 5 durch

```ts
const shell = createShell(status);
shell.set({ kind: 'laden', fraction: 0 });
const scene = await loadScene('/scene.ply', (f) => shell.set({ kind: 'laden', fraction: f }));
shell.set({ kind: 'bereit', count: scene.count });
```

sowie die Importe ergänzen:

```ts
import { loadScene } from './scene/loader';
import { createShell } from './ui/shell';
```

und den Abschluss ersetzen durch:

```ts
const shellForErrors = createShell(status);
start().catch((err: unknown) => {
  shellForErrors.set({
    kind: 'fehler',
    message: err instanceof Error ? err.message : `Unerwarteter Fehler: ${String(err)}`,
  });
});
```

- [ ] **Step 7: Verlust der Grafikkarte abfangen**

In `src/main.ts` direkt nach `const gpu = await initGpu(canvas);` einfügen:

```ts
void gpu.device.lost.then((info) => {
  shellForErrors.set({
    kind: 'fehler',
    message: `Die Verbindung zur Grafikkarte ist abgebrochen (${info.reason}). Bitte die Seite neu laden.`,
  });
});
```

- [ ] **Step 8: Fehlerdarstellung in `index.html` ergänzen**

Im `<style>`-Block ergänzen:

```css
#status[data-kind='fehler'] {
  color: #ffb4a2;
}
```

- [ ] **Step 9: Alles prüfen**

Run: `npm test && npm run build && npm run dev`
Expected: alle Tests grün, Bau ohne Typfehler, im Browser läuft der Ladefortschritt hoch und die Punktwolke erscheint. Zum Gegentest die Datei `public/scene.ply` umbenennen — es muss eine lesbare Fehlermeldung erscheinen, kein schwarzes Bild.

- [ ] **Step 10: Commit und veröffentlichen**

```bash
git add -A
git commit -m "feat: Laden im Hintergrund, Ladefortschritt und Fehlerzustaende"
npm run build
```

Danach im Terminal mit `!`-Präfix: `npx wrangler pages deploy dist --project-name splat`

---

## Abweichungen während der Umsetzung

Drei Dinge kamen dazu, die nicht im Plan standen. Alle drei waren nötig, keine erweitert
den Zuschnitt aus Abschnitt 1 der Spezifikation.

1. **Tiefenpuffer im Renderer** (`depth24plus`, `depthCompare: 'less'`).
   Ohne ihn entscheidet allein die Zeichenreihenfolge, was vorne liegt — sichtbar falsch,
   sobald man die Kamera dreht. Punkte sind undurchsichtig, also ist der Tiefentest hier
   das richtige Mittel. **In Plan B fällt er wieder weg**, weil Splats durchsichtig sind
   und dort der Sortierer diese Aufgabe übernimmt.
2. **`@types/node` und `"node"` in den `types`** der `tsconfig.json`. Ohne sie kennt die
   Typprüfung die Node-Bausteine im Parser-Test nicht.
3. **`Float32Array<ArrayBuffer>` statt `Float32Array`** in `SplatScene`. WebGPU nimmt
   keine geteilten Puffer entgegen, und zum Übergeben an den Hintergrund-Thread müssen
   die Felder übertragbar sein. Ohne die Festlegung schlägt die Typprüfung fehl.

Zusätzlich eine bewusste Abweichung vom Plantext: `describeState` formatiert mit `de-DE`
statt `de-AT`. Node trennt bei `de-AT` mit einem schmalen geschützten Leerzeichen
(`1 234 567`), das je nach Schrift unsauber bricht; der Punkt ist überall eindeutig.

## Abschluss von Plan A

**Erreicht:** Schritte 1–3 der Spezifikation. Eine veröffentlichte Seite lädt eine echte `.ply`-Szene im Hintergrund, zeigt sie als Punktwolke und lässt sich mit Maus und Finger umkreisen, zoomen und ausrollen. Alle vier Fehlerfälle aus Abschnitt 3 der Spezifikation sind abgedeckt.

**Noch nicht erreicht:** Splats sind Punkte, keine gerichteten Flecken. Es gibt keine Sortierung, also keine korrekte Durchsichtigkeit. Beides ist Plan B.

**Offene Punkte, die vor Plan B geklärt sein müssen:**

- Herkunft und Lizenz der Beispielszene (`public/scene.ply`) in `README.md` vermerkt
- Referenzgerät für die Tempomessung festgelegt (wird erst in Plan C gebraucht, sollte aber früh feststehen)
