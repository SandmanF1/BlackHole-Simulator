// Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS; módulo puro (A1), GLSL como TEXTO.
import { STAR_VIS_MIN, STAR_SIZE_MIN, STAR_SIZE_MAX, STAR_AMP_MIN, PARTICLE_SCALE, PARTICLE_OCC, PARTICLE_RADIUS, PARTICLE_AMP } from './config.js';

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

// Emisión del disco (T11.3): ruido valor suave + fbm + diskEmit con advección kepleriana.
// T15.9: grumos discretos en rejilla hash co-rotante (constantes inyectadas de config).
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

// Planck→RGB aproximado (determinista): muestreo de B_lambda(T) en 3 longitudes
// (constante de Wien c2 = 14387 µm·K); hue normalizado, la intensidad la escala fuera.
vec3 planckRGB(float T) {
  vec3 lam = vec3(0.65, 0.55, 0.47);
  vec3 x = 14387.0 / (lam * max(T, 200.0));
  vec3 v = pow(lam, vec3(-5.0)) / (exp(min(x, vec3(60.0))) - 1.0);
  return v / max(max(v.r, max(v.g, v.b)), 1e-12);
}

// Densidad vertical del slab (T15.2a): gaussiana exp(−2(z/H)²) con H flaring
// H(r) = hScale·sqrt(r/rIn) — densidad → 0 en los bordes (corte suave vertical).
float slabDensity(float z, float r, float rIn, float hScale) {
  float H = hScale * sqrt(max(r / rIn, 1.0));
  float x = z / H;
  return exp(-2.0 * x * x);
}

// Emisión del disco en el cruce del plano ecuatorial (T14.4): perfil Novikov-Thorne
// T^4 ∝ r^-3 (1 - sqrt(rIn/r)) — cero en ISCO, pico en (49/36)·rIn; factor
// relativista completo g = sqrt(1-3M/r)/(1-Om·b) con b = h_z/E el parámetro de
// impacto firmado (b>0 lado aproximante) desde la condición nula E^2 = v_r^2 + f (h_z/r)^2;
// I_obs = g^4 I_em con I_em ∝ T(r)^4 y T_obs = g·T(r) (el espectro Planck se conserva).
// Textura de flujo (advección kepleriana + estiramiento anisotrópico) se conserva como modulación.
vec3 diskEmit(vec3 p, vec3 vel, float hz, float M, float rIn, float rOut, float time, float tPeak, float gain) {
  float r = length(p.xy);
  if (r < rIn || r > rOut) return vec3(0.0);
  float f = 1.0 - 2.0 * M / r;
  vec3 rhat = p / max(length(p), 1e-6);
  float vr = dot(vel, rhat);
  float vt = hz / r;
  float E2 = max(vr * vr + f * vt * vt, 1e-12);
  // El rayo se integra cámara→disco: h = x×v_shader = −L_fotón => b = −h_z/E.
  float b = -hz / sqrt(E2);
  float Om = sqrt(M / (r * r * r)); // Ω kepleriana exacta (Schwarzschild)
  float g = sqrt(max(1.0 - 3.0 * M / r, 0.0)) / max(1.0 - Om * b, 0.2);
  float shape = pow(rIn / r, 3.0) * (1.0 - sqrt(rIn / r));
  float shapePeak = pow(36.0 / 49.0, 3.0) * (1.0 / 7.0); // valor de shape en r = (49/36) rIn
  float temp = tPeak * pow(shape / shapePeak, 0.25);     // T(r) efectiva
  float ang = 6.0 * pow(r, -1.5) * time; // Ω kepleriana × escala visual de advección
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
  float spir = 0.5 + 0.5 * sin(2.0 * phi - 12.0 * pow(r, -1.5) * time + 5.0 * log(r));
  float bands = 0.85 + 0.15 * sin(3.0 * log(r) + 2.5 * swirl);
  float turb = (0.35 + 1.15 * fil) * bands * (0.72 + 0.56 * spir);
  float t = (r - rIn) / (rOut - rIn);
  float outer = 1.0 - smoothstep(0.72, 1.0, t); // cutoff suave del borde exterior
  float I = g * g * g * g * (shape / shapePeak) * (turb + ${PARTICLE_AMP.toFixed(2)} * pk) * outer * gain; // I_obs = g^4 I_em
  vec3 em = planckRGB(g * temp) * I; // T_obs = g·T(r)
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
