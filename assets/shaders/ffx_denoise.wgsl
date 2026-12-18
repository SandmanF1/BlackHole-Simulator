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

// AMD FidelityFX™ Spatio-Temporal Ray Denoiser (FFX Denoiser / SVGF + À-Trous Wavelet)
// - Temporal Accumulation con YCoCg 3×3 Variance Clipping (cero ghosting al mover cámara o evolucionar disco).
// - Reconstrucción espacial À-Trous Wavelet 5×5 edge-stopping guiada por luminancia y máscara de horizonte (scene.a),
//   preservando estrellas puntuales de 1 px y el contorno nítido de la sombra.
// - 100% compatible con Vulkan nativo (AMD RX 7600) y WebGPU/wasm32.

struct FfxDenoiseUniforms {
  uTexel: vec2<f32>,
  uEnable: f32,         // 0.0 = passthrough exacto, 1.0 = AMD FFX Denoiser activo
  uTemporalAlpha: f32,  // 0.0 = sin historial (cámara en movimiento/reset), ~0.12..0.22 = acumulación estable
}
@group(0) @binding(0) var<uniform> D: FfxDenoiseUniforms;
@group(0) @binding(1) var uScene: texture_2d<f32>;
@group(0) @binding(2) var uHistory: texture_2d<f32>;
@group(0) @binding(3) var uSamp: sampler;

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

fn rgbToYCoCg(c: vec3<f32>) -> vec3<f32> {
  let y = 0.25 * c.r + 0.5 * c.g + 0.25 * c.b;
  let co = 0.5 * c.r - 0.5 * c.b;
  let cg = -0.25 * c.r + 0.5 * c.g - 0.25 * c.b;
  return vec3<f32>(y, co, cg);
}

fn yCoCgToRgb(c: vec3<f32>) -> vec3<f32> {
  let tmp = c.x - c.z;
  return max(vec3<f32>(tmp + c.y, c.x + c.z, tmp - c.y), vec3<f32>(0.0));
}

fn luma(c: vec3<f32>) -> f32 {
  return dot(c, vec3<f32>(0.2126, 0.7152, 0.0722));
}

@fragment fn fs(in: PostVSOut) -> @location(0) vec4<f32> {
  let center = textureSample(uScene, uSamp, in.uv);
  if (D.uEnable < 0.5) {
    return center;
  }
  let c0 = clamp(select(vec3<f32>(0.0), center.rgb, center.rgb == center.rgb), vec3<f32>(0.0), vec3<f32>(65000.0));
  let a0 = center.a;

  // 1. Momentos 3×3 en espacio YCoCg para Variance Clipping (AMD FFX Denoiser)
  var m1 = vec3<f32>(0.0);
  var m2 = vec3<f32>(0.0);
  var maxLum = 0.0;
  var minLum = 1e6;
  for (var dy: i32 = -1; dy <= 1; dy = dy + 1) {
    for (var dx: i32 = -1; dx <= 1; dx = dx + 1) {
      let s = textureSample(uScene, uSamp, in.uv + vec2<f32>(f32(dx), f32(dy)) * D.uTexel).rgb;
      let sc = clamp(select(vec3<f32>(0.0), s, s == s), vec3<f32>(0.0), vec3<f32>(65000.0));
      let ycc = rgbToYCoCg(sc);
      m1 += ycc;
      m2 += ycc * ycc;
      let l = luma(sc);
      maxLum = max(maxLum, l);
      minLum = min(minLum, l);
    }
  }
  let mean = m1 * (1.0 / 9.0);
  let varYcc = max(m2 * (1.0 / 9.0) - mean * mean, vec3<f32>(0.0));
  let sigma = sqrt(varYcc);

  // Detectar estrellas puntuales aisladas (pico estrecho sobre fondo oscuro) para no suavizarlas
  let l0 = luma(c0);
  let isPinpointStar = (l0 > 0.08) && (minLum < 0.006) && (l0 > 3.2 * max(mean.x, 0.004));

  // 2. Filtro espacial À-Trous Wavelet 5×5 edge-stopping (paso 1, kernel B3-spline)
  var spatial = c0;
  if (!isPinpointStar && a0 > 0.05) {
    let kW = array<f32, 5>(0.0625, 0.25, 0.375, 0.25, 0.0625);
    var acc = vec3<f32>(0.0);
    var wSum = 0.0;
    let sigmaL = max(0.38 * l0 + 0.03, sigma.x * 1.4);
    for (var ky: i32 = -2; ky <= 2; ky = ky + 1) {
      let wy = kW[ky + 2];
      for (var kx: i32 = -2; kx <= 2; kx = kx + 1) {
        let tap = textureSample(uScene, uSamp, in.uv + vec2<f32>(f32(kx), f32(ky)) * D.uTexel);
        // Edge-stopping estricto por frontera de horizonte/sombra (alpha)
        let alphaMatch = 1.0 - smoothstep(0.05, 0.35, abs(tap.a - a0));
        let tc = clamp(select(vec3<f32>(0.0), tap.rgb, tap.rgb == tap.rgb), vec3<f32>(0.0), vec3<f32>(65000.0));
        let dl = abs(luma(tc) - l0) / max(sigmaL, 1e-4);
        let wEdge = exp(-dl * dl * 0.85) * alphaMatch;
        let wTot = kW[kx + 2] * wy * wEdge;
        acc += tc * wTot;
        wSum += wTot;
      }
    }
    if (wSum > 1e-4) {
      spatial = acc / wSum;
    }
  }

  // 3. Acumulación temporal con YCoCg Variance Clipping (suprime ruido sin ghosting)
  let tAlpha = clamp(D.uTemporalAlpha, 0.0, 0.92);
  if (tAlpha > 0.001 && !isPinpointStar) {
    let hist = textureSample(uHistory, uSamp, in.uv);
    let hc = clamp(select(spatial, hist.rgb, hist.rgb == hist.rgb), vec3<f32>(0.0), vec3<f32>(65000.0));
    let hYcc = rgbToYCoCg(hc);
    let gamma = 1.35;
    let clampedYcc = clamp(hYcc, mean - gamma * sigma, mean + gamma * sigma);
    let clampedHist = yCoCgToRgb(clampedYcc);
    // Rechazo por desoclusión de horizonte
    let disocc = 1.0 - smoothstep(0.05, 0.35, abs(hist.a - a0));
    let blend = tAlpha * disocc;
    let outRgb = mix(spatial, clampedHist, blend);
    return vec4<f32>(outRgb, a0);
  }

  return vec4<f32>(spatial, a0);
}
