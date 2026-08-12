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
  let clip = cam.viewProj * world;

  // Der Eckversatz wird in Bildpunkten gedacht und in Clip-Koordinaten
  // umgerechnet: die sichtbare Breite entspricht 2 Einheiten, daher * 2.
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
  if (dot(in.offset, in.offset) > 1.0) {
    discard;
  }
  return vec4f(in.color, 1.0);
}
