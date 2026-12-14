// Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS.
// Módulo puro (A1: sin DOM/plataforma); el GLSL se consume como TEXTO.
// main.js espeja estas funciones inline hasta el bundler de T4.5 (que
// importará este módulo y eliminará la duplicación). tests/shaders.test.mjs
// verifica el mirror por deriva de constantes.
//
// hash13 (Dave Hoskins): hash 3D determinista sin texturas ni estado —
// compatible con A3 (sin RNG global ni estado oculto; el campo estelar es
// función pura de la dirección). GLSL ES 1.0: smoothstep exige edge0 < edge1
// (usar 1.0 - smoothstep(...) en vez de edge0 > edge1).

export const HASH_GLSL = `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
`;

// Capa de estrellas por celda: una candidata por celda de la rejilla
// esferica dir*density; nucleo suave + temperatura de color variable.
// Devolucion lineal (puede exceder 1; el framebuffer recorta).
export const STAR_GLSL = `
vec3 starLayer(vec3 dir, float density) {
  vec3 p = dir * density;
  vec3 cell = floor(p);
  vec3 f = p - cell;
  vec3 sp = vec3(hash13(cell + 11.0), hash13(cell + 27.0), hash13(cell + 43.0));
  float d = length(f - sp);
  float rad = 0.06 + 0.06 * hash13(cell + 7.0);
  float core = 1.0 - smoothstep(0.0, rad, d);
  float mag = hash13(cell + 3.0);
  float on = step(0.65, mag);
  vec3 tint = mix(vec3(0.75, 0.82, 1.0), vec3(1.0, 0.88, 0.72), hash13(cell + 5.0));
  return on * core * core * tint * (0.6 + 0.8 * mag);
}

// Variante con parallax (T5.2): la rejilla de celdas se desplaza por
// camPos/depth — la traslación de cámara deriva las estrellas (parallax de
// profundidad); la rotación solo cambia dir. depth ~ distancia del sky sphere.
vec3 starLayerPar(vec3 dir, float density, vec3 camPos, float depth) {
  return starLayer(dir + camPos / depth, density);
}
`;

// Nebulosa procedural sutil (T5.2): value noise trilinear de 3 octavas sobre
// la dirección (hash13 con offset 71.0, sin textura ni estado — A3). Tinte
// frío→violeta según la densidad local; normalizado por la suma de amplitudes
// (componentes en [0,1]). Loop con bound compile-time (GLSL ES 1.0).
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

// Efectos de captura (T5.3b): warp radial de espaguetización + redshift del
// disco. uStretch/uRedshift = 0 en vuelo normal (el baseline del gate no
// cambia: la máscara solo cuenta rayos capturados y el warp se aplica al ndc
// antes del raymarching, sin alterar la captura en vuelo libre).
export const CAPTURE_GLSL = `
vec2 stretchNdc(vec2 ndc, float stretch) {
  float m = length(ndc);
  return ndc * (1.0 + stretch * 0.8 * (1.0 - min(m, 1.0)));
}

vec3 redshiftDisk(vec3 em, float redshift) {
  return em * mix(vec3(1.0), vec3(1.0, 0.15, 0.08), redshift);
}
`;

// Emision del disco en el cruce del plano ecuatorial p (p.z ~ 0), con
// direccion de rayo rayDir (unitaria). Annulus [rIn, rOut]; temperatura
// T ~ r^-3/4 mapeada a rampa caliente->fría; rachas deterministas con
// hash13 en coordenadas polares (espiral phi + 5 ln r); beaming doppler
// lineal beam = 1 - beamK * dot(phiHat, rayDir) con phiHat tangente a la
// órbita progradada. Optically thin: quien llama acumula con descuento
// de transmitancia (ver main.js / bundler T4.5).
export const DISK_GLSL = `
vec3 diskEmit(vec3 p, vec3 rayDir, float M, float rIn, float rOut, float beamK) {
  float r = length(p.xy);
  if (r < rIn || r > rOut) return vec3(0.0);
  float t = (r - rIn) / (rOut - rIn);
  float temp = pow(rIn / r, 0.75);
  float phi = atan(p.y, p.x) + 2.0 * log(r);
  float streak = 0.70 + 0.50 * hash13(vec3(floor(r * 1.5), floor(phi * 4.0), 7.0));
  float edge = smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.88, 1.0, t));
  vec3 hot = vec3(1.0, 0.92, 0.80);
  vec3 mid = vec3(1.0, 0.52, 0.14);
  vec3 cool = vec3(0.45, 0.10, 0.04);
  vec3 col = t < 0.5 ? mix(hot, mid, t * 2.0) : mix(mid, cool, (t - 0.5) * 2.0);
  vec3 phiHat = vec3(-p.y, p.x, 0.0) / r;
  float beam = 1.0 - beamK * dot(phiHat, rayDir);
  return col * (temp * temp) * streak * edge * beam * 0.8;
}
`;

// Mirror JS de hash13: fract(x) = x - floor(x). Referencia de comportamiento
// (determinismo/rango), NO bit-exacto con el float32 de la GPU.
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

// Mirror JS de nebula (T5.2): misma matemática del value noise trilinear de
// 3 octavas en float64. Referencia de comportamiento (determinismo/rango),
// NO bit-exacto con el float32 de la GPU. Devuelve [r, g, b] en [0,1].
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
