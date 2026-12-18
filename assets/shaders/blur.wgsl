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

// Pirámide Dual-Kawase multi-escala (PSF de lente HDR, R9.2).
// uMode < 0.5: downsample (5 taps bilineales)
// uMode >= 0.5: upsample aditivo (8 taps tent filter escalados por uWeight)

// Hecho por Favián M. Ramírez E. - 201810309
struct BlurUniforms {
  uStep: vec2<f32>,
  uMode: f32,
  uWeight: f32,
}
@group(0) @binding(0) var<uniform> B: BlurUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uSamp: sampler;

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

fn safeSample(uv: vec2<f32>) -> vec3<f32> {
  let c = textureSample(uScene, uSamp, uv).rgb;
  return clamp(select(vec3<f32>(0.0), c, c == c), vec3<f32>(0.0), vec3<f32>(65000.0));
}

@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let hp = B.uStep;
  if (B.uMode < 0.5) {
    // Dual-Kawase Downsample (5 taps: centro x4 + 4 diagonales x1)
    var sum = safeSample(in.uv) * 4.0;
    sum += safeSample(in.uv + vec2<f32>(-hp.x, -hp.y));
    sum += safeSample(in.uv + vec2<f32>(hp.x, -hp.y));
    sum += safeSample(in.uv + vec2<f32>(-hp.x, hp.y));
    sum += safeSample(in.uv + vec2<f32>(hp.x, hp.y));
    return vec4<f32>(sum * 0.125, 1.0);
  }
  // Dual-Kawase Upsample (8 taps tent filter: 4 cardinales x1 + 4 diagonales x2)
  var sum = safeSample(in.uv + vec2<f32>(-2.0 * hp.x, 0.0));
  sum += safeSample(in.uv + vec2<f32>(2.0 * hp.x, 0.0));
  sum += safeSample(in.uv + vec2<f32>(0.0, -2.0 * hp.y));
  sum += safeSample(in.uv + vec2<f32>(0.0, 2.0 * hp.y));
  sum += safeSample(in.uv + vec2<f32>(-hp.x, -hp.y)) * 2.0;
  sum += safeSample(in.uv + vec2<f32>(hp.x, -hp.y)) * 2.0;
  sum += safeSample(in.uv + vec2<f32>(-hp.x, hp.y)) * 2.0;
  sum += safeSample(in.uv + vec2<f32>(hp.x, hp.y)) * 2.0;
  return vec4<f32>((sum / 12.0) * B.uWeight, 1.0);
}
