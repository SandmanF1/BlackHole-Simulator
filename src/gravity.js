// Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild. FUNCIÓN PURA (A1).
// Unidades geométricas G = c = 1. Vectores como arrays planos [x, y, z].
import { step } from './integrator.js';

// --- Álgebra vectorial mínima (sin dependencias) ---
export function vSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
export function vAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
export function vScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
export function vDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
export function vCross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function vLen(a) { return Math.sqrt(vDot(a, a)); }
export function vNorm(a) {
  const l = vLen(a);
  if (!(l > 0)) throw new Error('vNorm sobre vector nulo');
  return [a[0] / l, a[1] / l, a[2] / l];
}

function assertVec3(v, name) {
  if (!Array.isArray(v) || v.length !== 3) throw new Error(`${name} debe ser un vector 3`);
  for (let i = 0; i < 3; i++) {
    if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) {
      throw new Error(`${name}[${i}] no es finito: ${String(v[i])}`);
    }
  }
}

// --- Geodésica de fotones (null, exacta en Schwarzschild) ---
// Parámetro de impacto al infinito: b² = |r⃗ × d⃗|². Ecuación (equivalente a Binet u''+u = 3Mu²):
//   a⃗ = −3M·b²·r⃗ / r⁵
// `dir` es la dirección que define b (congelada en el estado inicial durante la integración).
export function photonAccel(r, dir, M) {
  assertVec3(r, 'r');
  assertVec3(dir, 'dir');
  if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
    throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
  }
  const r2 = vDot(r, r);
  if (r2 === 0) throw new Error('photonAccel: r = 0 (singularidad, fuera del dominio)');
  const b2 = vDot(vCross(r, dir), vCross(r, dir));
  const r5 = r2 * r2 * Math.sqrt(r2);
  const k = (-3 * M * b2) / r5;
  return [r[0] * k, r[1] * k, r[2] * k];
}

// b² congelado: misma fórmula sin recalcular el cross (la integración lo fija una sola vez).
export function photonAccelB2(r, b2, M) {
  assertVec3(r, 'r');
  if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
    throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
  }
  const r2 = vDot(r, r);
  if (r2 === 0) throw new Error('photonAccelB2: r = 0 (singularidad, fuera del dominio)');
  const r5 = r2 * r2 * Math.sqrt(r2);
  const k = (-3 * M * b2) / r5;
  return [r[0] * k, r[1] * k, r[2] * k];
}

// --- Traza de un rayo fotón con corte por horizonte ---
// Integra [r⃗, v⃗] con RK4 (b² congelado) hasta: captura (r ≤ horizonR), escape
// (r > escapeR y velocidad radial > 0), o agotar maxSteps (oscilación indeterminada
// cerca de la esfera de fotones, b ≈ b_crit). Devuelve {captured, escaped, minR, steps, samples}.
export function tracePhotonRay(state0, dir, M, opts = {}) {
  assertVec3(state0, 'state0');
  assertVec3(dir, 'dir');
  if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
    throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
  }
  const {
    dt = 0.01,
    maxSteps = 200000,
    horizonR = 2 * M,
    escapeR = null,
    recordSamples = false,
  } = opts;
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
    throw new Error(`maxSteps debe ser entero > 0, recibido: ${String(maxSteps)}`);
  }
  if (!(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
    throw new Error(`horizonR debe ser finito y > 0, recibido: ${String(horizonR)}`);
  }
  const d0 = vNorm(dir);
  const r0Len = vLen(state0);
  if (r0Len === 0) throw new Error('tracePhotonRay: state0 = 0');
  if (r0Len <= horizonR) throw new Error('tracePhotonRay: el rayo inicia dentro del horizonte');
  const rEsc = escapeR === null ? 20 * r0Len : escapeR;
  if (!(typeof rEsc === 'number' && Number.isFinite(rEsc) && rEsc > r0Len)) {
    throw new Error(`escapeR debe ser finito y > |state0|, recibido: ${String(escapeR)}`);
  }
  const b2 = vDot(vCross(state0, d0), vCross(state0, d0));
  const deriv = (s) => {
    const a = photonAccelB2([s[0], s[1], s[2]], b2, M);
    return [s[3], s[4], s[5], a[0], a[1], a[2]];
  };
  let s = [state0[0], state0[1], state0[2], d0[0], d0[1], d0[2]];
  let minR = r0Len;
  let steps = 0;
  let captured = false;
  let escaped = false;
  const samples = recordSamples ? [] : null;
  while (steps < maxSteps) {
    s = step(s, dt, deriv);
    steps++;
    const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
    if (rl < minR) minR = rl;
    if (recordSamples) samples.push([s[0], s[1], s[2]]);
    if (rl <= horizonR) { captured = true; break; }
    const vRad = (s[3] * s[0] + s[4] * s[1] + s[5] * s[2]) / rl;
    if (rl > rEsc && vRad > 0) { escaped = true; break; }
  }
  return { captured, escaped, minR, steps, samples: samples === null ? [] : samples };
}

// --- Deflexión total de un rayo en régimen débil ---
// Integra el estado [r⃗, v⃗] con RK4 (b² congelado en t=0) hasta que el rayo escapa
// (radio > K·radio inicial). Devuelve el ángulo de deflexión α entre la dirección
// inicial y la final (radianes). Precisión: colas truncadas ~ M·b/r_fín² (ver tests).
export function deflectAngle(r0, dir, M, opts = {}) {
  assertVec3(r0, 'r0');
  assertVec3(dir, 'dir');
  const d0 = vNorm(dir);
  const r0Len = vLen(r0);
  if (r0Len === 0) throw new Error('deflectAngle: r0 = 0');
  const b2 = vDot(vCross(r0, d0), vCross(r0, d0));
  const b = Math.sqrt(b2);
  const { dt = b / 16, maxSteps = 400000, escapeK = 8 } = opts;
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  // Derivada del sistema de 1er orden [r, v] -> [v, a(r; b2 congelado)].
  const deriv = (s) => {
    const a = photonAccelB2([s[0], s[1], s[2]], b2, M);
    return [s[3], s[4], s[5], a[0], a[1], a[2]];
  };
  let s = [r0[0], r0[1], r0[2], d0[0], d0[1], d0[2]];
  const rEscape = escapeK * r0Len;
  let steps = 0;
  while (steps < maxSteps) {
    s = step(s, dt, deriv);
    steps++;
    const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
    if (rl < 1e-9) throw new Error('deflectAngle: el rayo cayó al centro (b < b_crit, fuera del régimen débil)');
    if (rl > rEscape) break; // escapó: deflexión prácticamente completa
  }
  const vEnd = vNorm([s[3], s[4], s[5]]);
  // Ángulo entre d0 y vEnd (deflexión total del rayo).
  const cosA = Math.max(-1, Math.min(1, vDot(d0, vEnd)));
  return Math.acos(cosA);
}
