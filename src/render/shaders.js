// Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS; módulo puro (A1), GLSL como TEXTO.
import { STAR_VIS_MIN, STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_AMP_MIN, PARTICLE_SCALE, PARTICLE_OCC, PARTICLE_RADIUS, PARTICLE_AMP, VIS_BAND_MIN_NM, VIS_BAND_MAX_NM, PLANCK_QUAD_N, PLANCK_T_FLOOR, PLANCK_X_CLAMP, PLANCK_NORM_FLOOR, DISK_TEMP_NODE, DISK_TEMP_W_EDGE, DISK_TEMP_W_MID, CLOUD_FREQ, CLOUD_WARP, CLOUD_LO, CLOUD_HI, CLOUD_RHO_FLOOR, CLOUD_EMIT_NORM, DISK_ADV_RC, DISK_ADV_WCAP, HOTSPOT_N, HOTSPOT_AMP, HOTSPOT_SIGMA, HOTSPOT_SEED, DOPPLER_SIGMA, H_PLANCK, C_LIGHT, K_BOLTZ } from '../physics/config.js';
import { cieX, cieY, cieZ, SRGB_MATRIX_D65 } from '../physics/spectrum.js';

export const HASH_GLSL = `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
`;

// Capa de estrellas por celda: una candidata por celda de la rejilla esférica; devolución lineal.
// T15.4: magnitud espectral (vis → clase M..B), radio/flujo por brillo, sin centelleo
// (en vacío no hay centelleo atmosférico). Constantes inyectadas compile-time.
export const STAR_GLSL = `
vec3 starLayer(vec3 dir, float density) {
  vec3 p = dir * density;
  vec3 cell = floor(p);
  vec3 f = p - cell;
  vec3 sp = vec3(hash13(cell + 11.0), hash13(cell + 27.0), hash13(cell + 43.0));
  float d = length(f - sp);
  float vis = hash13(cell + 3.0); // visibilidad 0..1: tenue M -> brillante B
  float on = step(${STAR_VIS_MIN.toFixed(3)}, vis);
  float u = (vis - ${STAR_VIS_MIN.toFixed(3)}) / ${(1 - STAR_VIS_MIN).toFixed(3)}; // 0 tenue -> 1 brillante
  float rad = ${STAR_SIZE_MAX.toFixed(4)} - (${STAR_SIZE_MAX.toFixed(4)} - ${STAR_SIZE_MIN.toFixed(4)}) * u;
  float core = 1.0 - smoothstep(0.0, rad, d);
  // Clase espectral por visibilidad normalizada: M roja -> K -> G blanca -> A -> B azul.
  vec3 tint = mix(vec3(1.00, 0.55, 0.35), vec3(1.00, 0.78, 0.55), smoothstep(0.00, 0.25, u));
  tint = mix(tint, vec3(1.00, 0.95, 0.85), smoothstep(0.25, 0.50, u));
  tint = mix(tint, vec3(0.88, 0.93, 1.00), smoothstep(0.50, 0.75, u));
  tint = mix(tint, vec3(0.72, 0.82, 1.00), smoothstep(0.75, 1.00, u));
  // Flujo ∝ brillo: las tenues son más tenues y más grandes (superficie brillante menor).
  float amp = ${STAR_AMP_MIN.toFixed(3)} + ${(1 - STAR_AMP_MIN).toFixed(3)} * u;
  return on * core * core * tint * amp;
}
`;

// Nebulosa procedural sutil (T5.2): value noise trilinear de 3 octavas sobre la dirección (hash13, A3).
export const NEBULA_GLSL = `
vec3 nebula(vec3 dir) {
  float amp = 1.0;
  float freq = 2.0;
  float norm = 0.0;
  vec3 acc = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec3 p = dir * freq;
    vec3 c = floor(p);
    vec3 f = p - c;
    f = f * f * (3.0 - 2.0 * f); // smoothstep por eje
    float n000 = hash13(c + vec3(0.0, 0.0, 0.0) + 71.0);
    float n100 = hash13(c + vec3(1.0, 0.0, 0.0) + 71.0);
    float n010 = hash13(c + vec3(0.0, 1.0, 0.0) + 71.0);
    float n110 = hash13(c + vec3(1.0, 1.0, 0.0) + 71.0);
    float n001 = hash13(c + vec3(0.0, 0.0, 1.0) + 71.0);
    float n101 = hash13(c + vec3(1.0, 0.0, 1.0) + 71.0);
    float n011 = hash13(c + vec3(0.0, 1.0, 1.0) + 71.0);
    float n111 = hash13(c + vec3(1.0, 1.0, 1.0) + 71.0);
    float n = mix(mix(mix(n000, n100, f.x), mix(n010, n110, f.x), f.y),
                  mix(mix(n001, n101, f.x), mix(n011, n111, f.x), f.y), f.z);
    vec3 tint = mix(vec3(0.30, 0.40, 0.85), vec3(0.75, 0.35, 0.70), n);
    acc += amp * n * tint;
    norm += amp;
    amp *= 0.5;
    freq *= 2.0;
  }
  return acc / norm;
}
`;

// Efectos de captura (T5.3b): warp radial de espaguetización + redshift; 0 en vuelo normal (baseline intacto).
export const CAPTURE_GLSL = `
vec2 stretchNdc(vec2 ndc, float stretch) {
  float m = length(ndc);
  return ndc * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
}

vec3 redshiftDisk(vec3 em, float redshift) {
  return em * mix(vec3(1.0), vec3(1.0, 0.15, 0.08), redshift);
}
`;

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

// Literal GLSL en notación exponencial (float64 completo → float32 más próximo).
const glslNum = (v) => v.toExponential(9);

// Coeficientes de nodo Doppler en ln T (compile-time, T19.3): e^{∓DOPPLER_SIGMA}.
// La mezcla de 2 puntos {±σ, ½, ½} tiene varianza σ² y σ=0 ⇒ bit-idéntico a
// T16.3 (0.5·(B+B) = B exacto en FP).
const DOPPLER_EM = Math.exp(-DOPPLER_SIGMA).toFixed(6);
const DOPPLER_EP = Math.exp(DOPPLER_SIGMA).toFixed(6);

// Fuente GLSL de planckBand: arrays de coeficientes compile-time + bucle fijo
// (sin allocations). Guards: piso de T_obs y clamp de exp (float32-safe); el
// dominio sin clamp es T ≥ 468 K (x(380 nm, 468 K) = 80).
const PLANCK_BAND_GLSL = (() => {
  const N = PLANCK_QUAD_N;
  const c2lRows = [];
  for (let i = 0; i <= N; i += 4) c2lRows.push('  ' + PLANCK_QUAD.c2l.slice(i, i + 4).map(glslNum).join(', '));
  // KL aplaneado (GLSL ES 3.00 no admite arrays de arrays): fila i*3+c por canal.
  const klRows = [];
  for (let i = 0; i <= N; i += 1) {
    klRows.push(`  ${glslNum(PLANCK_QUAD.K[0][i])}, ${glslNum(PLANCK_QUAD.K[1][i])}, ${glslNum(PLANCK_QUAD.K[2][i])},`);
  }
  // Cierre de constructor en la última línea de datos (el pin de fuente única
  // excluye solo `}`/vacías: sin líneas `);` sueltas en el GLSL generado).
  c2lRows[c2lRows.length - 1] += ');';
  klRows[klRows.length - 1] = klRows[klRows.length - 1].replace(/,$/, ');');
  const m = SRGB_MATRIX_D65;
  return `const float C2L[${N + 1}] = float[${N + 1}](
${c2lRows.join(',\n')}

const float KL[${3 * (N + 1)}] = float[${3 * (N + 1)}](
${klRows.join('\n')}

vec3 planckBand(float T) {
  float t = max(T, ${PLANCK_T_FLOOR.toFixed(1)});
  float invT = 1.0 / t;
  vec3 xyz = vec3(0.0);
  for (int i = 0; i <= ${N}; i++) {
    float x = min(C2L[i] * invT, ${PLANCK_X_CLAMP.toFixed(1)});
    float b = 1.0 / (exp(x) - 1.0);
    xyz += vec3(KL[i * 3], KL[i * 3 + 1], KL[i * 3 + 2]) * b;
  }
  vec3 srgb = vec3(
    ${glslNum(m[0][0])} * xyz.x + ${glslNum(m[0][1])} * xyz.y + ${glslNum(m[0][2])} * xyz.z,
    ${glslNum(m[1][0])} * xyz.x + ${glslNum(m[1][1])} * xyz.y + ${glslNum(m[1][2])} * xyz.z,
    ${glslNum(m[2][0])} * xyz.x + ${glslNum(m[2][1])} * xyz.y + ${glslNum(m[2][2])} * xyz.z);
  return srgb / max(max(srgb.r, max(srgb.g, srgb.b)), ${glslNum(PLANCK_NORM_FLOOR)});
}
`;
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

// Emisión del disco (T11.3): ruido valor suave + fbm + diskEmit con advección kepleriana.
// T15.9: grumos discretos en rejilla hash co-rotante (constantes inyectadas de config).
// T16.2: color por integración de banda Planck (planckBand) en vez de 3 muestras.
export const DISK_GLSL = `
// Ruido valor 2D suave (interp. smoothstep bilineal): base de filamentos sin celdas (T11.3).
float vnoise2(vec2 p) {
  vec2 c = floor(p);
  vec2 f = p - c;
  f = f * f * (3.0 - 2.0 * f);
  float a = hash13(vec3(c, 3.0));
  float b = hash13(vec3(c + vec2(1.0, 0.0), 3.0));
  float d = hash13(vec3(c + vec2(0.0, 1.0), 3.0));
  float e = hash13(vec3(c + vec2(1.0, 1.0), 3.0));
  return mix(mix(a, b, f.x), mix(d, e, f.x), f.y);
}

// fbm 3 octavas: filamentos turbulentos suaves (T11.3).
float fbm2(vec2 p) {
  float amp = 0.5;
  float sum = 0.0;
  float norm = 0.0;
  for (int i = 0; i < 3; i++) {
    sum += amp * vnoise2(p);
    norm += amp;
    p = p * 2.03 + 17.1;
    amp *= 0.5;
  }
  return sum / norm;
}

// Ruido valor 3D trilineal (8 esquinas hash13): turbulencia con estructura
// vertical dentro del slab (T15.2c).
float vnoise3(vec3 p) {
  vec3 c = floor(p);
  vec3 f = p - c;
  f = f * f * (3.0 - 2.0 * f);
  float n0 = mix(mix(hash13(c), hash13(c + vec3(1.0, 0.0, 0.0)), f.x),
                 mix(hash13(c + vec3(0.0, 1.0, 0.0)), hash13(c + vec3(1.0, 1.0, 0.0)), f.x), f.y);
  float n1 = mix(mix(hash13(c + vec3(0.0, 0.0, 1.0)), hash13(c + vec3(1.0, 0.0, 1.0)), f.x),
                 mix(hash13(c + vec3(0.0, 1.0, 1.0)), hash13(c + vec3(1.0, 1.0, 1.0)), f.x), f.y);
  return mix(n0, n1, f.z);
}

// swirl3: fbm 2 octavas en 3D (remolino grande con estructura vertical, T15.2c).
float swirl3(vec3 p) {
  return (vnoise3(p) + 0.5 * vnoise3(p * 2.03 + 17.1)) / 1.5;
}

// Campo de densidad de nubes de gas (T17.1): domain-warp + ridged fbm 3 octavas
// (ridge al cuadrado, ganancia 0.5, lacunaridad 2.07) + smoothstep de umbral
// ⇒ grumos/voids/filamentos en [0,1]. Determinista (hash13, A3). Entrada:
// coords del marco co-rotante (q, z) — la advección la aplica el llamador.
// Calibrado T17.1 en el anillo: media ≈ 0.46, contraste p99−p50 ≈ 0.60.
float cloudDensity(vec3 qz) {
  vec3 wq = qz * ${CLOUD_FREQ.toFixed(2)};
  vec3 warp = vec3(
    vnoise3(wq + 31.7) - 0.5,
    vnoise3(wq + 57.3) - 0.5,
    vnoise3(wq.zyx * 1.31 + 91.1) - 0.5);
  vec3 pw = wq + ${CLOUD_WARP.toFixed(2)} * warp;
  float sum = 0.0;
  float amp = 1.0;
  float norm = 0.0;
  for (int o = 0; o < 3; o++) {
    float n = vnoise3(pw);
    float ridge = 1.0 - abs(2.0 * n - 1.0);
    sum += amp * ridge * ridge;
    norm += amp;
    pw = pw * 2.07 + 13.5;
    amp *= 0.5;
  }
  return smoothstep(${CLOUD_LO.toFixed(2)}, ${CLOUD_HI.toFixed(2)}, sum / norm);
}

// Opacidad efectiva del gas (T17.2): piso + (1−piso)·ρ ⇒ ρ=1 da 1 exacto
// (compositing T15.2b intacto) y ρ=0 da el piso (voids apenas absorben).
float cloudOpacity(float rho) {
  return ${CLOUD_RHO_FLOOR.toFixed(2)} + (1.0 - ${CLOUD_RHO_FLOOR.toFixed(2)}) * rho;
}

// Fase de advección co-rotante con cota de enrollado (T17.3): rotación rígida en
// rC = DISK_ADV_RC·rIn (sin cizalla) + parte diferencial que satura suave (tanh)
// a ±WCAP radianes; el límite t→0 reproduce la fase kepleriana 6·r^-3/2·t.
float diskAdvPhase(float r, float rIn, float time) {
  float rc = ${DISK_ADV_RC.toFixed(6)} * rIn;
  float rigid = 6.0 * pow(rc, -1.5) * time;
  float diff = 6.0 * (pow(r, -1.5) - pow(rc, -1.5)) * time;
  return rigid + ${DISK_ADV_WCAP.toFixed(6)} * tanh(diff / ${DISK_ADV_WCAP.toFixed(6)});
}

// Densidad de nube en el marco co-rotante para un punto del raymarch (T17.2):
// 0 fuera del anillo; la cizalla kepleriana reproduce la de diskEmit.
float diskCloudRho(vec3 p, float rIn, float rOut, float time) {
  float r = length(p.xy);
  if (r < rIn || r > rOut) return 0.0;
  float ang = diskAdvPhase(r, rIn, time);
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 q = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
  return cloudDensity(vec3(q, p.z));
}

// Hotspots orbitantes (T19.1): N manchas gaussianas de parámetros deterministas
// (hash13 + semilla de config), co-rotantes a su propio radio vía diskAdvPhase
// (cizalla acotada T17.3). Brillo aditivo: NO toca opacidad ⇒ sombra/cobertura
// del gate intactas. Columna 2D (el espesor vertical lo da el slab). 0 fuera del
// anillo; la suma se recorta a la amplitud de una mancha (solapes no divergen).
float hotspotField(vec3 p, float rIn, float rOut, float time) {
  float r = length(p.xy);
  if (r < rIn || r > rOut) return 0.0;
  float width = rOut - rIn;
  float sum = 0.0;
  for (int i = 0; i < ${HOTSPOT_N}; i++) {
    float fi = float(i);
    float h0 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 1.7));
    float h1 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 5.3));
    float h2 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 9.1));
    float h3 = hash13(vec3(fi, ${HOTSPOT_SEED.toFixed(2)}, 3.9));
    float ri = mix(rIn + 0.10 * width, rOut - 0.10 * width, h0);
    float ph = 6.2831853 * h1;
    float amp = ${HOTSPOT_AMP.toFixed(2)} * (0.45 + 0.55 * h2);
    float sig = ${HOTSPOT_SIGMA.toFixed(2)} * (0.7 + 0.6 * h3);
    float ang = ph + diskAdvPhase(ri, rIn, time);
    vec2 c = ri * vec2(cos(ang), sin(ang));
    vec2 d = p.xy - c;
    sum += amp * exp(-dot(d, d) / (sig * sig));
  }
  return min(sum, ${HOTSPOT_AMP.toFixed(2)});
}

// Integración de banda Planck→RGB (T16.2): coeficientes generados de config.js
// y spectrum.js (cuadratura Simpson + cmf plegados, compile-time).
${PLANCK_BAND_GLSL}
// Densidad vertical del slab (T15.2a): gaussiana exp(−2(z/H)²) con H flaring
// H(r) = hScale·sqrt(r/rIn) — densidad → 0 en los bordes (corte suave vertical).
float slabDensity(float z, float r, float rIn, float hScale) {
  float H = hScale * sqrt(max(r / rIn, 1.0));
  float x = z / H;
  return exp(-2.0 * x * x);
}

// Nodos/pesos Gauss–Legendre 3 puntos del elemento radial (T16.3, config.js).
const float GN3[3] = float[3](${(-DISK_TEMP_NODE).toFixed(9)}, 0.0, ${DISK_TEMP_NODE.toFixed(9)});
const float GW3[3] = float[3](${DISK_TEMP_W_EDGE.toFixed(9)}, ${DISK_TEMP_W_MID.toFixed(9)}, ${DISK_TEMP_W_EDGE.toFixed(9)});

// Emisión del disco (T14.4) con multi-temperatura del elemento resuelto (T16.3):
// perfil Novikov-Thorne T^4 ∝ r^-3 (1 - sqrt(rIn/r)) — cero en ISCO, pico en
// (49/36)·rIn; el elemento radial [r−ds/2, r+ds/2] clippeado al anillo integra la
// emisión con Gauss–Legendre 3 puntos (hue ponderado por T^4); factor relativista
// completo g = sqrt(1-3M/r)/(1-Om·b) con b = h_z/E el parámetro de impacto firmado
// (b>0 lado aproximante) desde la condición nula E^2 = v_r^2 + f (h_z/r)^2;
// I_obs = g^4 I_em y T_obs = g·T(r) (el espectro Planck se conserva); g y la
// textura de flujo (advección kepleriana + estiramiento anisotrópico) se conservan
// puntuales. Calibrado T16.3: err ≤ 7e-4 vs Simpson N=400 (ds ∈ [0.04, 0.5]).
// T17.2: rho = densidad de nube del sub-paso (diskCloudRho) modula el brillo de
// turbulencia con la misma opacidad que absorbe en el loop (auto-oclusión).
// T19.2: hs = campo de hotspots evaluado en el tiempo retardado del sub-paso
// (variabilidad con retardo de tiempo de vuelo; brillo aditivo, no toca opacidad).
// T19.3: cada nodo de Planck se evalúa con ensanchamiento Doppler (mezcla de 2
// puntos en ln T, coeficientes compile-time DOPPLER_EM/EP).
vec3 diskEmit(vec3 p, vec3 vel, float hz, float M, float rIn, float rOut, float time, float tPeak, float gain, float ds, float rho, float hs) {
  float r = length(p.xy);
  if (r < rIn || r > rOut) return vec3(0.0);
  // T21.1b: emisor Kerr (uSpin>0) vs Schwarzschild (uSpin=0 — bit-idéntico al
  // baseline). Kerr ecuatorial exacto (rama T20.4a): E=1 y cv.z = −L_fotón en el
  // rayo inward ⇒ b = −h_z exacto (la estimación E2 de la rama Schwarzschild sólo
  // es exacta ahí). g = 1/(u^t(1−Ωb)) en forma cerrada (mirror de kerr.js, T21.1a;
  // cerrada ≡ definicional verificada simbólicamente): con x = r/M y
  // D = x^{3/2}−3x^{1/2}+2a*, g = x^{3/4}√D/(x^{3/2}+a*−b/M). Denominador
  // clampeado a 0.2 (mismo guard que la rama Schwarzschild; en el anillo x≥6 el
  // denominador es ≳8, el clamp sólo cubre fp/polo). La forma NT no depende de a*
  // (anillo fijo, T20.4b). Ramas con condiciones complementarias (==0.0 /
  // !=0.0) en vez de if/else: el conector "} else {" es token de control flow
  // genérico que también vive en la integración de rayos de main.js y el cheque
  // anti-espejo T4.3 compara líneas canónicas (falso positivo); semántica
  // idéntica para uSpin ∈ [0, 0.999]. g inicializada para evitar aviso
  // "posiblemente no inicializada" en ANGLE (gate glsl-log="").
  float g = 0.0;
  if (uSpin == 0.0) {
    float f = 1.0 - 2.0 * M / r;
    vec3 rhat = p / max(length(p), 1e-6);
    float vr = dot(vel, rhat);
    float vt = hz / r;
    float E2 = max(vr * vr + f * vt * vt, 1e-12);
    // El rayo se integra cámara→disco: h = x×v_shader = −L_fotón => b = −h_z/E.
    float b = -hz / sqrt(E2);
    float Om = sqrt(M / (r * r * r)); // Ω kepleriana exacta (Schwarzschild)
    g = sqrt(max(1.0 - 3.0 * M / r, 0.0)) / max(1.0 - Om * b, 0.2);
  }
  if (uSpin != 0.0) {
    float aK = uSpin; // a* adimensional
    float x = r / M;
    float xh = sqrt(x);
    float D = x * xh - 3.0 * xh + 2.0 * aK;
    float b = -hz; // E=1: b = L_fotón exacto — cv.z = −L_fotón en rayo inward (T20.4a)
    g = xh * sqrt(xh) * sqrt(max(D, 0.0)) / max(x * xh + aK - b / M, 0.2);
  }
  float shapePeak = pow(36.0 / 49.0, 3.0) * (1.0 / 7.0); // valor de shape en r = (49/36) rIn
  // T16.3: elemento radial clippeado al anillo + Gauss–Legendre 3 puntos.
  float ea = max(r - 0.5 * ds, rIn);
  float eb = min(r + 0.5 * ds, rOut);
  float emid = 0.5 * (ea + eb);
  float ehalf = 0.5 * (eb - ea);
  vec3 emT = vec3(0.0);
  for (int q = 0; q < 3; q++) {
    float rq = emid + GN3[q] * ehalf;
    float shapeQ = pow(rIn / rq, 3.0) * (1.0 - sqrt(rIn / rq));
    float tempQ = tPeak * pow(shapeQ / shapePeak, 0.25);
    // T19.3: ensanchamiento Doppler — mezcla simétrica de 2 puntos en ln T sobre
    // la temperatura observada Tb = g·tempQ (nodos Tb·e^{±σ}, peso ½): varianza
    // σ² en ln T; σ=0 ⇒ bit-idéntico a T16.3 (0.5·(B+B) = B exacto en FP).
    float Tb = g * tempQ;
    emT += GW3[q] * (shapeQ / shapePeak) *
      0.5 * (planckBand(Tb * ${DOPPLER_EM}) + planckBand(Tb * ${DOPPLER_EP}));
  }
  float ang = diskAdvPhase(r, rIn, time); // advección co-rotante con cota (T17.3)
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 q = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
  // Motas redondeadas (T15.9b): rejilla 2D en el marco co-rotante q (sin capa en z — el
  // espesor lo da el slab); cada celda ocupada alberga una mota con offset aleatorio y
  // radio r_p < 0.5 celdas. Kernel smoothstep de soporte compacto (se anula en
  // dist >= r_p ⇒ sin tiles cuadrados); se suman las 9 celdas del vecindario 3×3 porque
  // el soporte cruza los bordes de celda. Ópticamente delgada (no absorbe).
  vec2 pq = q * ${PARTICLE_SCALE.toFixed(2)};
  vec2 cell = floor(pq);
  float pk = 0.0;
  for (int k = 0; k < 9; k++) {
    vec2 c = cell + vec2(float(k % 3) - 1.0, float(k / 3) - 1.0);
    float occ = step(hash13(vec3(c, 11.3)), ${PARTICLE_OCC.toFixed(3)});
    vec2 off = vec2(hash13(vec3(c, 47.13)), hash13(vec3(c, 83.77)));
    pk += occ * smoothstep(${PARTICLE_RADIUS.toFixed(2)}, 0.0, length(pq - (c + off)));
  }
  // Ruido cartesiano co-rotante (sin costura en φ): el remolino grande varía a lo
  // largo de z (estructura vertical del slab); el detalle fino se cizalla en z.
  float swirl = swirl3(vec3(q * 0.35, p.z * 0.45));
  float fine = fbm2(q * 1.6 + 4.7 + vec2(p.z * 0.9, -p.z * 0.6));
  float fil = smoothstep(0.25, 0.75, 0.6 * swirl + 0.4 * fine);
  // Ondas espirales con cizalla kepleriana diferencial: el patrón gira a Ω(r) ∝ r^-3/2
  // (inner más rápido ⇒ los brazos se enrollan con el tiempo); 5·ln r fija el enrollado.
  float phi = atan(p.y, p.x);
  // Espirales con la misma fase acotada (T17.3): 2×diskAdvPhase conserva el
  // límite t→0 (12·r^-3/2·t) y la cota de enrollado en el diferencial.
  float spir = 0.5 + 0.5 * sin(2.0 * phi - 2.0 * diskAdvPhase(r, rIn, time) + 5.0 * log(r));
  float bands = 0.85 + 0.15 * sin(3.0 * log(r) + 2.5 * swirl);
  float turb = (0.35 + 1.15 * fil) * bands * (0.72 + 0.56 * spir);
  float t = (r - rIn) / (rOut - rIn);
  float outer = 1.0 - smoothstep(0.72, 1.0, t); // cutoff suave del borde exterior
  // T17.2: el brillo de turbulencia se modula por la opacidad de nube (emisividad ∝
  // opacidad del gas, media preservada por CLOUD_EMIT_NORM); motas T15.9b intactas.
  // T19.2: hs (hotspots en tiempo retardado) entra aditivo, acotado por hotspotField.
  float I = g * g * g * g * (turb * cloudOpacity(rho) * ${CLOUD_EMIT_NORM.toFixed(2)} + ${PARTICLE_AMP.toFixed(2)} * pk + hs) * outer * gain; // I_obs = g^4 I_em
  vec3 em = emT * I; // hue ponderado por T^4 sobre el elemento (T16.2/T16.3)
  return em; // sin recorte duro: el tone mapping ACES del compose comprime (T15.2c)
}
`;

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
