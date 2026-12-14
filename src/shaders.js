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
