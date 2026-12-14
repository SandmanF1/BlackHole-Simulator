// Álgebra vectorial 3D del proyecto (B5/T6.2d): módulo PURO (A1: sin DOM),
// fuente única de verdad para los módulos puros de física y cámara.
// Convenciones (pin-eadas por tests/vec.test.mjs — regresión ante "simplificaciones"):
//   - Vectores como arrays planos [x, y, z]; sin clases ni estado.
//   - Dos normalizaciones, ambas explícitas:
//       vNorm(a)       lanza en vector nulo/norma no finita (fail-fast físico;
//                      la usa gravity.js — un dir nulo en photonStep debe abortar,
//                      no propagar NaN ni colgar el integrador);
//       vNormOrZero(a) guarda a [0,0,0] (la usan camera.js/render.js, cuyos
//                      chequeos de degeneración producen los mismos mensajes
//                      'base degenerada' que antes de la unificación).
//   - La canonización -0 → 0 (nz, convención del oráculo) NO vive aquí: es
//      canonización escalar de salida (camera.js/render.js), fuera del alcance B5.
export function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
export function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function vCross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}
export function vLen(a) { return Math.sqrt(vDot(a, a)); }

// Normalización con fail-fast: lanza si la norma no es finita o es cero.
// (El guard original de gravity solo cubría l <= 0/NaN; Infinity se colaba y
// devolvía NaN. Dominio inalcanzable tras assertVec3, pero el contrato
// fijado en la cabecera exige abortar.)
export function vNorm(a) {
  const l = vLen(a);
  if (!Number.isFinite(l)) throw new Error('vNorm: norma no finita');
  if (!(l > 0)) throw new Error('vNorm sobre vector nulo');
  return [a[0] / l, a[1] / l, a[2] / l];
}

// Normalización con guarda de cero: vector nulo → [0,0,0] (sin NaN, sin throw).
export function vNormOrZero(a) {
  const l = vLen(a);
  if (!(l > 0)) return [0, 0, 0];
  return [a[0] / l, a[1] / l, a[2] / l];
}