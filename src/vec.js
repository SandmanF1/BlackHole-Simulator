// Álgebra vectorial 3D (B5/T6.2d): módulo PURO (A1), fuente única de verdad; vNorm fail-fast, vNormOrZero guarda a [0,0,0].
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

// Normalización con fail-fast: lanza si la norma no es finita o es cero (contrato de la cabecera).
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