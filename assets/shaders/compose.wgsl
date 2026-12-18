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

struct ComposeUniforms {
  uStrength: f32,
  uExposure: f32,
  uSceneTexel: vec2<f32>,
  uAA: f32,
  uTonemap: f32, // 0.0 = ACES, 1.0 = AgX
  uContrast: f32,
  uSaturation: f32,
  uRcasSharpness: f32, // AMD FidelityFX RCAS (0.0 = off, 0.0..1.0 = nitidez adaptativa anti-ringing)
  uFfxDenoise: f32,    // 1.0 si el denoiser AMD FFX está activo
  _pad0: f32,
  _pad1: f32,
}
@group(0) @binding(0) var<uniform> C: ComposeUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uBloom: texture_2d<f32>;
@group(0) @binding(3) var uSamp: sampler;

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

fn aces(x: vec3<f32>) -> vec3<f32> {
  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), vec3<f32>(0.0), vec3<f32>(1.0));
}

// Hecho por Favián M. Ramírez E. - 201810309
fn agxContrastApprox(x: vec3<f32>) -> vec3<f32> {
  let x2 = x * x;
  let x4 = x2 * x2;
  return 15.5 * x4 * x2
    - 40.14 * x4 * x
    + 31.96 * x4
    - 6.868 * x2 * x
    + 0.4298 * x2
    + 0.1191 * x
    - 0.00232;
}

// Curva AgX (matriz inset -> log2 -> sigmoide HDR -> matriz outset) para evitar viraje a cian
// en picos azules de alto beaming g^4 y preservar detalle en las hebras tenues del ala que se aleja.
fn agx(valIn: vec3<f32>) -> vec3<f32> {
  let agxMat = mat3x3<f32>(
    vec3<f32>(0.842479062253094, 0.0423282422610123, 0.0423756549057051),
    vec3<f32>(0.0784335999999992, 0.878468636469772, 0.0784336),
    vec3<f32>(0.0792237451477643, 0.0791661274605434, 0.879142973793104),
  );
  let agxMatInv = mat3x3<f32>(
    vec3<f32>(1.19687900512017, -0.0528968517574562, -0.0529716355144438),
    vec3<f32>(-0.0980208811401368, 1.15190312990417, -0.0980434501171241),
    vec3<f32>(-0.0990297440797205, -0.0989611768448433, 1.15107367264116),
  );
  let minEv = -12.47393;
  let maxEv = 5.25;
  var val = agxMat * max(valIn, vec3<f32>(1e-10));
  val = clamp(log2(val), vec3<f32>(minEv), vec3<f32>(maxEv));
  val = (val - minEv) / (maxEv - minEv);
  val = agxContrastApprox(val);
  val = agxMatInv * val;
  return clamp(val, vec3<f32>(0.0), vec3<f32>(1.0));
}

fn tonemapHdr(hdrIn: vec3<f32>) -> vec3<f32> {
  let exposed = hdrIn * C.uExposure;
  let mapped = select(aces(exposed), agx(exposed), C.uTonemap > 0.5);
  let contrast = clamp(select(C.uContrast, 1.0, C.uContrast <= 0.01), 0.5, 1.8);
  let sat = clamp(select(C.uSaturation, 1.0, C.uSaturation < 0.0), 0.0, 2.0);
  let contrasted = clamp((mapped - vec3<f32>(0.5)) * contrast + vec3<f32>(0.5), vec3<f32>(0.0), vec3<f32>(1.0));
  let luma = dot(contrasted, vec3<f32>(0.2126, 0.7152, 0.0722));
  return clamp(mix(vec3<f32>(luma), contrasted, sat), vec3<f32>(0.0), vec3<f32>(1.0));
}

fn sampleTonemappedTap(uv: vec2<f32>) -> vec3<f32> {
  let sc = textureSample(uScene, uSamp, uv);
  let bl = textureSample(uBloom, uSamp, uv).rgb;
  let scSafe = clamp(select(vec3<f32>(0.0), sc.rgb, sc.rgb == sc.rgb), vec3<f32>(0.0), vec3<f32>(65000.0));
  let blSafe = clamp(select(vec3<f32>(0.0), bl, bl == bl), vec3<f32>(0.0), vec3<f32>(65000.0));
  return tonemapHdr(scSafe + C.uStrength * blSafe * sc.a);
}

@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let scene = textureSample(uScene, uSamp, in.uv);
  let bloom = textureSample(uBloom, uSamp, in.uv).rgb;
  var sc = scene.rgb;
  var sa = scene.a;
  if (C.uAA > 1.5) {
    let o = C.uSceneTexel * 0.5;
    let s00 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, -o.y));
    let s10 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, -o.y));
    let s01 = textureSample(uScene, uSamp, in.uv + vec2<f32>(-o.x, o.y));
    let s11 = textureSample(uScene, uSamp, in.uv + vec2<f32>(o.x, o.y));
    sc = 0.25 * (s00.rgb + s10.rgb + s01.rgb + s11.rgb);
    sa = 0.25 * (s00.a + s10.a + s01.a + s11.a);
  }
  let scSafe = clamp(select(vec3<f32>(0.0), sc, sc == sc), vec3<f32>(0.0), vec3<f32>(65000.0));
  let blSafe = clamp(select(vec3<f32>(0.0), bloom, bloom == bloom), vec3<f32>(0.0), vec3<f32>(65000.0));
  let hdr = scSafe + C.uStrength * blSafe * sa;
  var c = tonemapHdr(hdr);

  // AMD FidelityFX™ RCAS (5-tap consistente, denominador positivo y cota conservadora min(hitMin, hitMax))
  let rcas = clamp(C.uRcasSharpness, 0.0, 1.0);
  if (rcas > 0.001) {
    let tx = C.uSceneTexel;
    let b = sampleTonemappedTap(in.uv + vec2<f32>(0.0, -tx.y));
    let d = sampleTonemappedTap(in.uv + vec2<f32>(-tx.x, 0.0));
    let f = sampleTonemappedTap(in.uv + vec2<f32>(tx.x, 0.0));
    let h = sampleTonemappedTap(in.uv + vec2<f32>(0.0, tx.y));
    let mn = min(min(b, d), min(min(f, h), c));
    let mx = max(max(b, d), max(max(f, h), c));
    let hitMin = mn / (4.0 * mx + vec3<f32>(1e-5));
    let hitMax = (vec3<f32>(1.0) - mx) / (4.0 * (vec3<f32>(1.0) - mn) + vec3<f32>(1e-5));
    let lobeRgb = clamp(-min(hitMin, hitMax), vec3<f32>(-0.1875), vec3<f32>(0.0));
    let lobe = max(lobeRgb.r, max(lobeRgb.g, lobeRgb.b)) * rcas;
    c = clamp((c + lobe * (b + d + f + h)) / (1.0 + 4.0 * lobe), mn, mx);
  }

  let dith = fract(52.9829189 * fract(0.06711056 * in.pos.x + 0.00583715 * in.pos.y));
  return vec4<f32>(c + (dith - 0.5) * (0.5 / 255.0), 1.0);
}
