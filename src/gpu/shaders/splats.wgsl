// Rasterung von 3D-Gauss-Splats.
//
// Je Splat wird ein bildschirmparalleles Viereck gezeichnet, das die
// projizierte Ellipse gerade umschliesst. Der Fragment-Shader wertet darin
// die Gauss-Funktion aus und erzeugt daraus die Deckkraft.
//
// Der Rechenweg entspricht Zeile fuer Zeile `src/math/covariance.ts` —
// dort ist er in Tests festgehalten, hier laeuft er auf der Grafikkarte.

struct Camera {
  view : mat4x4f,
  viewProj : mat4x4f,
  focal : vec2f,
  viewport : vec2f,
  camPos : vec3f,
  splatScale : f32,
  shDegree : u32,
  // Drei einzelne Füllwerte statt eines vec3u: ein vec3u verlangt eine
  // 16-Byte-Ausrichtung und würde die Struktur auf 192 Byte aufblähen,
  // während der Puffer 176 Byte hat. Genau das war ein stiller Fehler.
  _pad0 : u32,
  _pad1 : u32,
  _pad2 : u32,
};

@group(0) @binding(0) var<uniform> cam : Camera;
@group(0) @binding(1) var<storage, read> positions : array<f32>;
@group(0) @binding(2) var<storage, read> scales : array<f32>;
@group(0) @binding(3) var<storage, read> rotations : array<f32>;
@group(0) @binding(4) var<storage, read> opacities : array<f32>;
@group(0) @binding(5) var<storage, read> colors : array<f32>;
@group(0) @binding(6) var<storage, read> order : array<u32>;
@group(0) @binding(7) var<storage, read> sh : array<f32>;

// Gewichte der Kugelflächenfunktionen. Gleiche Werte wie in src/math/sh.ts.
const C1 : f32 = 0.4886025119029199;
const C2_0 : f32 = 1.0925484305920792;
const C2_1 : f32 = -1.0925484305920792;
const C2_2 : f32 = 0.31539156525252005;
const C2_3 : f32 = -1.0925484305920792;
const C2_4 : f32 = 0.5462742152960396;
const C3_0 : f32 = -0.5900435899266435;
const C3_1 : f32 = 2.890611442640554;
const C3_2 : f32 = -0.4570457994644658;
const C3_3 : f32 = 0.3731763325901154;
const C3_4 : f32 = -0.4570457994644658;
const C3_5 : f32 = 1.445305721320277;
const C3_6 : f32 = -0.5900435899266435;

/** Koeffizienten je Kanal ohne den Gleichanteil. */
fn restCount(degree : u32) -> u32 {
  return (degree + 1u) * (degree + 1u) - 1u;
}

/** Die drei Kanäle des Koeffizienten `i` eines Splats. */
fn koeff(base : u32, i : u32) -> vec3f {
  let at = base + i * 3u;
  return vec3f(sh[at], sh[at + 1u], sh[at + 2u]);
}

/**
 * Zuschlag der Bänder ab Grad 1 — der Teil der Farbe, der vom Blickwinkel
 * abhängt. Der Gleichanteil steckt bereits in `colors`.
 *
 * Spiegelbild von `shDelta` in src/math/sh.ts. Wer hier etwas ändert,
 * ändert es dort mit (ADR 0003).
 */
fn shDelta(base : u32, dir : vec3f) -> vec3f {
  if (cam.shDegree < 1u) {
    return vec3f(0.0);
  }

  let x = dir.x;
  let y = dir.y;
  let z = dir.z;
  var out = vec3f(0.0);

  // Koeffizient `i` (ab 0 für das erste Band nach dem Gleichanteil).
  out = out + (-C1 * y) * koeff(base, 0u);
  out = out + (C1 * z) * koeff(base, 1u);
  out = out + (-C1 * x) * koeff(base, 2u);

  if (cam.shDegree >= 2u) {
    let xx = x * x;
    let yy = y * y;
    let zz = z * z;

    out = out + (C2_0 * x * y) * koeff(base, 3u);
    out = out + (C2_1 * y * z) * koeff(base, 4u);
    out = out + (C2_2 * (2.0 * zz - xx - yy)) * koeff(base, 5u);
    out = out + (C2_3 * x * z) * koeff(base, 6u);
    out = out + (C2_4 * (xx - yy)) * koeff(base, 7u);

    if (cam.shDegree >= 3u) {
      out = out + (C3_0 * y * (3.0 * xx - yy)) * koeff(base, 8u);
      out = out + (C3_1 * x * y * z) * koeff(base, 9u);
      out = out + (C3_2 * y * (4.0 * zz - xx - yy)) * koeff(base, 10u);
      out = out + (C3_3 * z * (2.0 * zz - 3.0 * xx - 3.0 * yy)) * koeff(base, 11u);
      out = out + (C3_4 * x * (4.0 * zz - xx - yy)) * koeff(base, 12u);
      out = out + (C3_5 * z * (xx - yy)) * koeff(base, 13u);
      out = out + (C3_6 * x * (xx - 3.0 * yy)) * koeff(base, 14u);
    }
  }

  return out;
}

struct VSOut {
  @builtin(position) pos : vec4f,
  @location(0) color : vec3f,
  @location(1) offset : vec2f,   // Abstand zur Splat-Mitte, in Bildpunkten
  @location(2) conic : vec3f,    // Umkehrung der 2D-Kovarianz
  @location(3) opacity : f32,
};

/** Untergrenze der Ausdehnung; verhindert Flackern bei fernen Splats. */
const DILATION : f32 = 0.3;
/** Wie viele Standardabweichungen das Viereck umfasst. */
const CUTOFF : f32 = 3.0;
/** Groesstes zugelassenes Viereck in Bildpunkten — Schutz vor Ausreissern. */
const MAX_RADIUS : f32 = 1024.0;

fn quatToMat3(q : vec4f) -> mat3x3f {
  let x = q.x; let y = q.y; let z = q.z; let w = q.w;
  return mat3x3f(
    vec3f(1.0 - 2.0 * (y * y + z * z), 2.0 * (x * y + w * z), 2.0 * (x * z - w * y)),
    vec3f(2.0 * (x * y - w * z), 1.0 - 2.0 * (x * x + z * z), 2.0 * (y * z + w * x)),
    vec3f(2.0 * (x * z + w * y), 2.0 * (y * z - w * x), 1.0 - 2.0 * (x * x + y * y)),
  );
}

@vertex
fn vs(@builtin(vertex_index) vi : u32, @builtin(instance_index) ii : u32) -> VSOut {
  var out : VSOut;

  let id = order[ii];
  let p3 = id * 3u;

  let world = vec4f(positions[p3], positions[p3 + 1u], positions[p3 + 2u], 1.0);
  let t = (cam.view * world).xyz;
  let depth = -t.z;

  // Hinter der Kamera oder zu nah: Viereck auf null ziehen, damit nichts
  // gezeichnet wird. Ein `discard` gibt es im Vertex-Shader nicht.
  if (depth <= 0.2) {
    out.pos = vec4f(0.0, 0.0, 2.0, 1.0);
    return out;
  }

  // Sigma = R * S * S^T * R^T
  let rot = quatToMat3(vec4f(
    rotations[id * 4u], rotations[id * 4u + 1u],
    rotations[id * 4u + 2u], rotations[id * 4u + 3u]));
  let s = vec3f(scales[p3], scales[p3 + 1u], scales[p3 + 2u]) * cam.splatScale;
  let m = mat3x3f(rot[0] * s.x, rot[1] * s.y, rot[2] * s.z);
  let sigma = m * transpose(m);

  // Perspektive am Ort des Splats linear annaehern.
  let invZ = 1.0 / depth;
  let invZ2 = invZ * invZ;
  let j = mat3x3f(
    vec3f(cam.focal.x * invZ, 0.0, 0.0),
    vec3f(0.0, cam.focal.y * invZ, 0.0),
    vec3f(cam.focal.x * t.x * invZ2, cam.focal.y * t.y * invZ2, 0.0),
  );
  let w = mat3x3f(cam.view[0].xyz, cam.view[1].xyz, cam.view[2].xyz);
  let tm = j * w;
  let cov = tm * sigma * transpose(tm);

  let a = cov[0][0] + DILATION;
  let b = cov[1][0];
  let c = cov[1][1] + DILATION;

  let det = a * c - b * b;
  if (det <= 0.0) {
    out.pos = vec4f(0.0, 0.0, 2.0, 1.0);
    return out;
  }

  // Groessere Halbachse ueber die Eigenwerte der 2x2-Matrix.
  let mid = 0.5 * (a + c);
  let spread = sqrt(max(0.01, mid * mid - det));
  let radius = min(MAX_RADIUS, CUTOFF * sqrt(mid + spread));

  var corners = array<vec2f, 4>(
    vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(1.0, 1.0),
  );
  let corner = corners[vi];
  let offsetPx = corner * radius;

  let clip = cam.viewProj * world;
  out.pos = vec4f(clip.xy + offsetPx / cam.viewport * 2.0 * clip.w, clip.z, clip.w);

  var color = vec3f(colors[p3], colors[p3 + 1u], colors[p3 + 2u]);
  if (cam.shDegree > 0u) {
    let dir = normalize(world.xyz - cam.camPos);
    color = max(color + shDelta(id * restCount(cam.shDegree) * 3u, dir), vec3f(0.0));
  }
  out.color = color;
  out.offset = offsetPx;
  out.conic = vec3f(c, -b, a) / det;
  out.opacity = opacities[id];
  return out;
}

@fragment
fn fs(in : VSOut) -> @location(0) vec4f {
  let d = in.offset;
  let power = -0.5 * (in.conic.x * d.x * d.x + in.conic.z * d.y * d.y)
              - in.conic.y * d.x * d.y;
  if (power > 0.0) {
    discard;
  }

  let alpha = min(0.99, in.opacity * exp(power));
  if (alpha < 0.00392) {   // unter 1/255 — traegt nichts mehr bei
    discard;
  }

  // Vormultipliziert: das Mischen erwartet Farbe * Deckkraft.
  return vec4f(in.color * alpha, alpha);
}
