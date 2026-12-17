// Mirrors JS de referencia de los shaders WGSL (W2.4): mismas fórmulas en
// float64 para anclas numéricas de tests; NO bit-exactos con float32. Módulo puro.
import { VIS_BAND_MIN_NM, VIS_BAND_MAX_NM, PLANCK_QUAD_N, PLANCK_T_FLOOR, PLANCK_X_CLAMP, PLANCK_NORM_FLOOR, CLOUD_FREQ, CLOUD_WARP, CLOUD_LO, CLOUD_HI, DISK_ADV_RC, DISK_ADV_WCAP, HOTSPOT_N, HOTSPOT_AMP, HOTSPOT_SIGMA, HOTSPOT_SEED, H_PLANCK, C_LIGHT, K_BOLTZ } from '../physics/config.js';
import { cieX, cieY, cieZ, SRGB_MATRIX_D65 } from '../physics/spectrum.js';

// --- T16.2: cuadratura de la banda visible de Planck (Simpson, cmf plegada) ---

// 2hc² por nm (λ en nm) y hc/k en nm·K: derivados de las CODATA de config.js.
const PLANCK_C1_PER_NM = 2 * H_PLANCK * C_LIGHT * C_LIGHT * 1e36;
const PLANCK_C2_NM_K = (H_PLANCK * C_LIGHT) / K_BOLTZ * 1e9;

// Nodos λ_i de Simpson sobre la banda visible y coeficientes plegados
// K[c][i] = w_i·cmf_c(λ_i)·2hc²/λ_i⁵ (float64 en carga; cmf y matriz desde
// spectrum.js — fuente única). C2L[i] = (hc/k)/λ_i para el argumento de Planck.
const PLANCK_QUAD = (() => {
  const N = PLANCK_QUAD_N;
  const step = (VIS_BAND_MAX_NM - VIS_BAND_MIN_NM) / N;
  const lam = [];
  const c2l = [];
  const K = [[], [], []];
  const cmfs = [cieX, cieY, cieZ];
  for (let i = 0; i <= N; i += 1) {
    const l = VIS_BAND_MIN_NM + i * step;
    const w = (i === 0 || i === N ? 1 : (i % 2 ? 4 : 2)) * step / 3;
    lam.push(l);
    c2l.push(PLANCK_C2_NM_K / l);
    for (let c = 0; c < 3; c += 1) K[c].push(w * cmfs[c](l) * PLANCK_C1_PER_NM / l ** 5);
  }
  return Object.freeze({
    lam: Object.freeze(lam),
    c2l: Object.freeze(c2l),
    K: Object.freeze(K.map((row) => Object.freeze(row))),
  });
})();

// Mirror JS de planckBand (float64; NO bit-exacto con float32): misma cuadratura
// horneada y mismos guards (piso T, clamp x, piso de normalización). Ancla de tests.
export function planckBandJS(T) {
  const t = Math.max(T, PLANCK_T_FLOOR);
  const invT = 1 / t;
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let i = 0; i < PLANCK_QUAD.c2l.length; i += 1) {
    const x = Math.min(PLANCK_QUAD.c2l[i] * invT, PLANCK_X_CLAMP);
    const b = 1 / (Math.exp(x) - 1);
    X += PLANCK_QUAD.K[0][i] * b;
    Y += PLANCK_QUAD.K[1][i] * b;
    Z += PLANCK_QUAD.K[2][i] * b;
  }
  const m = SRGB_MATRIX_D65;
  const rgb = [
    m[0][0] * X + m[0][1] * Y + m[0][2] * Z,
    m[1][0] * X + m[1][1] * Y + m[1][2] * Z,
    m[2][0] * X + m[2][1] * Y + m[2][2] * Z,
  ];
  const mx = Math.max(rgb[0], rgb[1], rgb[2], PLANCK_NORM_FLOOR);
  return [rgb[0] / mx, rgb[1] / mx, rgb[2] / mx];
}

// Mirror JS del stencil Doppler (T19.3): mezcla simétrica de 2 puntos en ln T
// (nodos T·e^{±σ}, peso ½) sobre planckBandJS. Ancla de tests; NO bit-exacto
// con float32. σ=0 ⇒ devuelve planckBandJS(T) bit-idéntico (0.5·(a+a) = a).
export function dopplerMixJS(T, sigma) {
  const em = Math.exp(-sigma);
  const ep = Math.exp(sigma);
  const a = planckBandJS(T * em);
  const b = planckBandJS(T * ep);
  return [0.5 * (a[0] + b[0]), 0.5 * (a[1] + b[1]), 0.5 * (a[2] + b[2])];
}

// Mirror JS de vnoise3 (T17.1): ruido valor 3D trilineal en float64; NO bit-exacto.
function vnoise3JS(x, y, z) {
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const cz = Math.floor(z);
  let fx = x - cx;
  let fy = y - cy;
  let fz = z - cz;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  fz = fz * fz * (3 - 2 * fz);
  const mix = (a, b, t) => a + (b - a) * t;
  const n0 = mix(mix(hashStarJS(cx, cy, cz), hashStarJS(cx + 1, cy, cz), fx),
    mix(hashStarJS(cx, cy + 1, cz), hashStarJS(cx + 1, cy + 1, cz), fx), fy);
  const n1 = mix(mix(hashStarJS(cx, cy, cz + 1), hashStarJS(cx + 1, cy, cz + 1), fx),
    mix(hashStarJS(cx, cy + 1, cz + 1), hashStarJS(cx + 1, cy + 1, cz + 1), fx), fy);
  return mix(n0, n1, fz);
}

// Mirror JS de cloudDensity (T17.1): domain-warp + ridged fbm 3 octavas +
// smoothstep de umbral, en float64; NO bit-exacto con float32. Devuelve [0,1].
export function cloudDensityJS(x, y, z) {
  const wx = x * CLOUD_FREQ;
  const wy = y * CLOUD_FREQ;
  const wz = z * CLOUD_FREQ;
  const px0 = wx + CLOUD_WARP * (vnoise3JS(wx + 31.7, wy + 31.7, wz + 31.7) - 0.5);
  const py0 = wy + CLOUD_WARP * (vnoise3JS(wx + 57.3, wy + 57.3, wz + 57.3) - 0.5);
  const pz0 = wz + CLOUD_WARP * (vnoise3JS(wz * 1.31 + 91.1, wy * 1.31 + 91.1, wx * 1.31 + 91.1) - 0.5);
  let px = px0;
  let py = py0;
  let pz = pz0;
  let sum = 0;
  let amp = 1;
  let norm = 0;
  for (let o = 0; o < 3; o += 1) {
    const n = vnoise3JS(px, py, pz);
    const ridge = 1 - Math.abs(2 * n - 1);
    sum += amp * ridge * ridge;
    norm += amp;
    px = px * 2.07 + 13.5;
    py = py * 2.07 + 13.5;
    pz = pz * 2.07 + 13.5;
    amp *= 0.5;
  }
  const t = Math.min(1, Math.max(0, (sum / norm - CLOUD_LO) / (CLOUD_HI - CLOUD_LO)));
  return t * t * (3 - 2 * t);
}

// Fase de advección co-rotante (mirror de diskAdvPhase, T19.1): float64, NO bit-exacto.
function advPhaseJS(r, rIn, time) {
  const rc = DISK_ADV_RC * rIn;
  const rigid = 6 * Math.pow(rc, -1.5) * time;
  const diff = 6 * (Math.pow(r, -1.5) - Math.pow(rc, -1.5)) * time;
  return rigid + DISK_ADV_WCAP * Math.tanh(diff / DISK_ADV_WCAP);
}

// Mirror JS de hotspotField (T19.1): misma estructura con hashStarJS (réplica
// float64 de hash13) y advPhaseJS; NO bit-exacto con float32. Devuelve [0, AMP].
export function hotspotFieldJS(x, y, z, rIn, rOut, time) {
  const r = Math.hypot(x, y);
  if (r < rIn || r > rOut) return 0;
  const width = rOut - rIn;
  let sum = 0;
  for (let i = 0; i < HOTSPOT_N; i += 1) {
    const h0 = hashStarJS(i, HOTSPOT_SEED, 1.7);
    const h1 = hashStarJS(i, HOTSPOT_SEED, 5.3);
    const h2 = hashStarJS(i, HOTSPOT_SEED, 9.1);
    const h3 = hashStarJS(i, HOTSPOT_SEED, 3.9);
    const ri = rIn + 0.10 * width + h0 * 0.80 * width;
    const ph = 2 * Math.PI * h1;
    const amp = HOTSPOT_AMP * (0.45 + 0.55 * h2);
    const sig = HOTSPOT_SIGMA * (0.7 + 0.6 * h3);
    const ang = ph + advPhaseJS(ri, rIn, time);
    const dx = x - ri * Math.cos(ang);
    const dy = y - ri * Math.sin(ang);
    sum += amp * Math.exp(-(dx * dx + dy * dy) / (sig * sig));
  }
  return Math.min(sum, HOTSPOT_AMP);
}

// Mirror JS de hash13: referencia de comportamiento (determinismo/rango), NO bit-exacto con float32.
export function hashStarJS(x, y, z) {
  let px = x * 0.1031;
  let py = y * 0.1031;
  let pz = z * 0.1031;
  px -= Math.floor(px);
  py -= Math.floor(py);
  pz -= Math.floor(pz);
  // dot(p, p.zyx + 31.32) = px*(pz+31.32) + py*(py+31.32) + pz*(px+31.32)
  const d = px * (pz + 31.32) + py * (py + 31.32) + pz * (px + 31.32);
  px += d;
  py += d;
  pz += d;
  const r = (px + py) * pz;
  return r - Math.floor(r);
}

// Mirror JS de nebula (T5.2): misma matemática en float64; NO bit-exacto con float32. Devuelve [r,g,b] en [0,1].
export function nebulaJS(x, y, z) {
  let amp = 1.0;
  let freq = 2.0;
  let norm = 0.0;
  let r = 0;
  let g = 0;
  let b = 0;
  const mix = (a, c, t) => a + (c - a) * t;
  for (let i = 0; i < 3; i += 1) {
    const px = x * freq;
    const py = y * freq;
    const pz = z * freq;
    const cx = Math.floor(px);
    const cy = Math.floor(py);
    const cz = Math.floor(pz);
    let fx = px - cx;
    let fy = py - cy;
    let fz = pz - cz;
    fx = fx * fx * (3 - 2 * fx);
    fy = fy * fy * (3 - 2 * fy);
    fz = fz * fz * (3 - 2 * fz);
    const corner = (ox, oy, oz) => hashStarJS(cx + ox + 71, cy + oy + 71, cz + oz + 71);
    const n000 = corner(0, 0, 0);
    const n100 = corner(1, 0, 0);
    const n010 = corner(0, 1, 0);
    const n110 = corner(1, 1, 0);
    const n001 = corner(0, 0, 1);
    const n101 = corner(1, 0, 1);
    const n011 = corner(0, 1, 1);
    const n111 = corner(1, 1, 1);
    const n = mix(mix(mix(n000, n100, fx), mix(n010, n110, fx), fy),
      mix(mix(n001, n101, fx), mix(n011, n111, fx), fy), fz);
    // Tinte mix(frio, violeta, n) canal por canal (idéntico al GLSL).
    r += amp * n * mix(0.30, 0.75, n);
    g += amp * n * mix(0.40, 0.35, n);
    b += amp * n * mix(0.85, 0.70, n);
    norm += amp;
    amp *= 0.5;
    freq *= 2.0;
  }
  return [r / norm, g / norm, b / norm];
}
