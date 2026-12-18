// BlackHole Simulator — Relativistic black hole and accretion disk simulator
// Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1)
//
// This program is free software: you can redistribute it and/or modify
// it under the terms of the GNU General Public License as published by
// the Free Software Foundation, either version 3 of the License, or
// (at your option) any later version.
//
// This program is distributed in the hope that it will be useful,
// but WITHOUT ANY WARRANTY; without even the implied warranty of
// MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
// GNU General Public License for more details.
//
// You should have received a copy of the GNU General Public License
// along with this program. If not, see <https://www.gnu.org/licenses/>.

struct BrightUniforms {
  uThreshold: f32,
  uKnee: f32,
}
@group(0) @binding(0) var<uniform> B: BrightUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uSamp: sampler;

// Hecho por Favián M. Ramírez E. - 201810309
struct PostVSOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex fn vs(@builtin(vertex_index) vi: u32) -> PostVSOut {
  var p = array<vec2<f32>, 3>(vec2<f32>(-1.0, -1.0), vec2<f32>(3.0, -1.0), vec2<f32>(-1.0, 3.0));
  let xy = p[vi];
  var out: PostVSOut;
  out.pos = vec4<f32>(xy, 0.0, 1.0);
  out.uv = vec2<f32>(xy.x * 0.5 + 0.5, 0.5 - xy.y * 0.5);
  return out;
}

@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let cRaw = textureSample(uScene, uSamp, in.uv).rgb;
  let c = clamp(select(vec3<f32>(0.0), cRaw, cRaw == cRaw), vec3<f32>(0.0), vec3<f32>(65000.0));
  let br = max(c.r, max(c.g, c.b));
  let w = smoothstep(B.uThreshold, B.uThreshold + B.uKnee, br);
  return vec4<f32>(c * w, 1.0);
}
