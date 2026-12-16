// Referencia física de color de cuerpo negro por banda visible (T16.1): integra B_λ(T)
// contra las funciones de matching CIE (aprox. Wyman et al. 2013) → XYZ → sRGB lineal.
// Módulo puro (A1/A3); ancla numérica de la versión GLSL barata (shaders.js, T16.2).
import { H_PLANCK, C_LIGHT, K_BOLTZ, VIS_BAND_MIN_NM, VIS_BAND_MAX_NM } from './config.js';

// B_λ(T) [W·sr⁻¹·m⁻³]; λ entrada en nm (práctica), exp clampeado contra desborda.
export function planckSpectralRadiance(lambdaNm, T) {
  const l = lambdaNm * 1e-9;
  const x = (H_PLANCK * C_LIGHT) / (l * K_BOLTZ * Math.max(T, 1));
  return (2 * H_PLANCK * C_LIGHT * C_LIGHT) / (l * l * l * l * l) / (Math.exp(Math.min(x, 700)) - 1);
}

// Gaussiana troceada de Wyman et al. (2013): σ distinto a izquierda/derecha de μ.
function wg(x, mu, s1, s2) {
  const s = x < mu ? s1 : s2;
  const t = (x - mu) / s;
  return Math.exp(-0.5 * t * t);
}

// Funciones de matching CIE 1931 (aprox. Wyman), λ en nm.
export function cieX(lambdaNm) {
  return 1.056 * wg(lambdaNm, 599.8, 37.9, 31.0)
    + 0.362 * wg(lambdaNm, 442.0, 16.0, 26.7)
    - 0.065 * wg(lambdaNm, 501.1, 20.4, 26.2);
}
export function cieY(lambdaNm) {
  return 0.821 * wg(lambdaNm, 568.8, 46.9, 40.5)
    + 0.286 * wg(lambdaNm, 530.9, 16.3, 31.1);
}
export function cieZ(lambdaNm) {
  return 1.217 * wg(lambdaNm, 437.0, 11.8, 36.0)
    + 0.681 * wg(lambdaNm, 459.0, 26.0, 13.8);
}

// XYZ = ∫ B_λ(T)·cmf(λ) dλ sobre la banda visible (Simpson, N intervalo par). Ancla de T16.1.
export function planckBandXYZ(T, N = 400) {
  const a = VIS_BAND_MIN_NM;
  const b = VIS_BAND_MAX_NM;
  const step = (b - a) / N;
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let i = 0; i <= N; i += 1) {
    const l = a + i * step;
    const w = i === 0 || i === N ? 1 : (i % 2 ? 4 : 2);
    const B = planckSpectralRadiance(l, T);
    X += w * B * cieX(l);
    Y += w * B * cieY(l);
    Z += w * B * cieZ(l);
  }
  const s = step / 3;
  return [X * s, Y * s, Z * s];
}

// Matriz XYZ → sRGB lineal (D65 estándar); fuente única consumida también por
// la generación GLSL de shaders.js (T16.2).
export const SRGB_MATRIX_D65 = Object.freeze([
  Object.freeze([3.2404542, -1.5371385, -0.4985314]),
  Object.freeze([-0.9692660, 1.8760108, 0.0415560]),
  Object.freeze([0.0556434, -0.2040259, 1.0572252]),
]);

// XYZ → sRGB lineal.
export function xyzToLinearSRGB(xyz) {
  const X = xyz[0];
  const Y = xyz[1];
  const Z = xyz[2];
  const m = SRGB_MATRIX_D65;
  return [
    m[0][0] * X + m[0][1] * Y + m[0][2] * Z,
    m[1][0] * X + m[1][1] * Y + m[1][2] * Z,
    m[2][0] * X + m[2][1] * Y + m[2][2] * Z,
  ];
}

// sRGB lineal normalizado por el máximo (contrato de hue; la intensidad se escala fuera).
export function planckBandRGB(T, N = 400) {
  const rgb = xyzToLinearSRGB(planckBandXYZ(T, N));
  const m = Math.max(rgb[0], rgb[1], rgb[2], 1e-12);
  return [rgb[0] / m, rgb[1] / m, rgb[2] / m];
}