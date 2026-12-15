// Fuente canónica GLSL del fondo estelar procedural (T3.4) + referencia JS; módulo puro (A1), GLSL como TEXTO.

export const HASH_GLSL = `
float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
`;

// Capa de estrellas por celda: una candidata por celda de la rejilla esférica; devolución lineal.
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
  // Scintillation sutil (T11.4): fase y frecuencia por celda, modulación ±18% sobre uTime.
  float phase = 6.2831 * hash13(cell + 91.0);
  float tw = 0.82 + 0.18 * sin(uTime * (1.2 + 2.4 * hash13(cell + 53.0)) + phase);
  return on * core * core * tint * (0.6 + 0.8 * mag) * tw;
}

// Variante con parallax (T5.2): la rejilla de celdas se desplaza por
// camPos/depth — la traslación de cámara deriva las estrellas (parallax de
// profundidad); la rotación solo cambia dir. depth ~ distancia del sky sphere.
vec3 starLayerPar(vec3 dir, float density, vec3 camPos, float depth) {
  return starLayer(dir + camPos / depth, density);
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

// Emisión del disco en el cruce del plano ecuatorial (T11.3): annulus suave con
// advección kepleriana diferencial (marco co-rotante q = rot(-Ω·t)·p.xy, Ω ∝ r^-3/2),
// estiramiento anisotrópico local (tangencial/radial) => filamentos; rampa
// crema→ámbar→cobre; beaming doppler con shift de color (lado aproximante más
// frío/blanco). Ancla física conservada: T ∝ r^-3/4 y beaming sobre phiHat·rayDir.
vec3 diskEmit(vec3 p, vec3 rayDir, float M, float rIn, float rOut, float beamK, float time) {
  float r = length(p.xy);
  if (r < rIn || r > rOut) return vec3(0.0);
  float t = (r - rIn) / (rOut - rIn);
  float temp = pow(rIn / r, 0.75);
  float ang = 6.0 * pow(r, -1.5) * time; // Ω kepleriana × escala visual de advección
  float ca = cos(ang);
  float sa = sin(ang);
  vec2 q = vec2(p.x * ca + p.y * sa, -p.x * sa + p.y * ca);
  // Ruido cartesiano co-rotante (sin costura en φ): remolino grande + detalle fino;
  // bandas concéntricas suaves ligadas al remolino (nada de estrías regulares).
  float swirl = fbm2(q * 0.35);
  float fine = fbm2(q * 1.6 + 4.7);
  float fil = smoothstep(0.25, 0.75, 0.6 * swirl + 0.4 * fine);
  float bands = 0.85 + 0.15 * sin(3.0 * log(r) + 2.5 * swirl);
  float turb = (0.35 + 1.15 * fil) * bands;
  float edge = smoothstep(0.0, 0.10, t) * (1.0 - smoothstep(0.72, 1.0, t));
  vec3 hot = vec3(1.00, 0.95, 0.86);
  vec3 mid = vec3(0.95, 0.60, 0.26);
  vec3 cool = vec3(0.40, 0.15, 0.07);
  vec3 col = mix(mix(hot, mid, smoothstep(0.0, 0.5, t)), cool, smoothstep(0.5, 1.0, t));
  vec3 phiHat = vec3(-p.y, p.x, 0.0) / r;
  float beam = 1.0 - beamK * dot(phiHat, rayDir);
  float shift = clamp((beam - 1.0) * 1.5 + 0.5, 0.0, 1.0);
  vec3 beamTint = mix(vec3(1.00, 0.78, 0.60), vec3(0.92, 0.96, 1.05), shift);
  float inner = 1.0 + 0.5 * (1.0 - smoothstep(0.0, 0.30, t)); // núcleo crema brillante
  vec3 em = col * (temp * temp) * turb * edge * beam * beamTint * 0.80 * inner;
  return min(em, vec3(0.96));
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
