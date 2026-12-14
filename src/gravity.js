// Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild — capa pura (A1), unidades geométricas G=c=1.
import { step } from './integrator.js';
import { assertVec3, assertPositiveM } from './checks.js';
import { vDot, vCross, vLen, vNorm } from './vec.js';


// --- Geodésica de fotones (null, exacta en Schwarzschild) ---
export function photonAccel(r, dir, M) {
  assertVec3('r', r);
  assertVec3('dir', dir);
  assertPositiveM(M);
  const r2 = vDot(r, r);
  if (r2 === 0) throw new Error('photonAccel: r = 0 (singularidad, fuera del dominio)');
  const b2 = vDot(vCross(r, dir), vCross(r, dir));
  const r5 = r2 * r2 * Math.sqrt(r2);
  const k = (-3 * M * b2) / r5;
  return [r[0] * k, r[1] * k, r[2] * k];
}

// b² congelado: misma fórmula sin recalcular el cross (la integración lo fija una sola vez).
export function photonAccelB2(r, b2, M) {
  assertVec3('r', r);
  assertPositiveM(M);
  const r2 = vDot(r, r);
  if (r2 === 0) throw new Error('photonAccelB2: r = 0 (singularidad, fuera del dominio)');
  const r5 = r2 * r2 * Math.sqrt(r2);
  const k = (-3 * M * b2) / r5;
  return [r[0] * k, r[1] * k, r[2] * k];
}

// --- Traza de un rayo fotón (captura / escape / maxSteps) ---
export function tracePhotonRay(state0, dir, M, opts = {}) {
  assertVec3('state0', state0);
  assertVec3('dir', dir);
  assertPositiveM(M);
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

// --- Deflexión total de un rayo (régimen débil) ---
export function deflectAngle(r0, dir, M, opts = {}) {
  assertVec3('r0', r0);
  assertVec3('dir', dir);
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

// --- Geodésica temporal de la nave (ecuación exacta, plano ecuatorial) ---
export function shipAccel(r, v, L, M) {
  assertVec3('r', r);
  assertVec3('v', v);
  assertPositiveM(M);
  if (!(typeof L === 'number' && Number.isFinite(L))) {
    throw new Error(`L debe ser finito, recibido: ${String(L)}`);
  }
  const r2 = vDot(r, r);
  if (r2 === 0) throw new Error('shipAccel: r = 0 (singularidad, fuera del dominio)');
  const rLen = Math.sqrt(r2);
  const r4 = r2 * r2;
  const aRad = -(M / r2 + (3 * M * L * L) / r4);
  const k = aRad / rLen;
  return [r[0] * k, r[1] * k, r[2] * k];
}

// Momento angular específico L = |r⃗×v⃗| recalculado del estado (conservado sin empuje).
export function shipAngMom(r, v) {
  assertVec3('r', r);
  assertVec3('v', v);
  return vLen(vCross(r, v));
}

// Energía específica Ẽ (constante del movimiento sin empuje; forma radial).
export function shipEnergy(r, v, L, M) {
  assertVec3('r', r);
  assertVec3('v', v);
  assertPositiveM(M);
  const r2 = vDot(r, r);
  if (r2 === 0) throw new Error('shipEnergy: r = 0 (singularidad, fuera del dominio)');
  const rLen = Math.sqrt(r2);
  const vRad = vDot(r, v) / rLen; // ṙ (componente radial de la velocidad)
  const f = 1 - (2 * M) / rLen;
  const e2 = vRad * vRad + f * (1 + (L * L) / r2);
  if (e2 < 0) throw new Error('shipEnergy: Ẽ² < 0 (fuera del dominio físico)');
  return Math.sqrt(e2);
}

// --- Propagación RK4 de la nave ---
export function propagateShip(state, dt, thrustAccel, M, opts = {}) {
  if (!Array.isArray(state) || state.length !== 6) {
    throw new Error('propagateShip: state debe ser [x, y, z, vx, vy, vz]');
  }
  for (let i = 0; i < 6; i++) {
    if (typeof state[i] !== 'number' || !Number.isFinite(state[i])) {
      throw new Error(`propagateShip: state[${i}] no es finito: ${String(state[i])}`);
    }
  }
  assertPositiveM(M);
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  let thrust = [0, 0, 0];
  if (thrustAccel !== undefined && thrustAccel !== null) {
    assertVec3('thrustAccel', thrustAccel);
    thrust = thrustAccel;
  }
  const { horizonR = null } = opts;
  if (horizonR !== null && !(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
    throw new Error(`horizonR debe ser finito y > 0 o null, recibido: ${String(horizonR)}`);
  }
  // L se recalcula del estado al inicio de cada paso (conservado sin empuje).
  const L = shipAngMom([state[0], state[1], state[2]], [state[3], state[4], state[5]]);
  const deriv = (s) => {
    const r = [s[0], s[1], s[2]];
    const v = [s[3], s[4], s[5]];
    const a = shipAccel(r, v, L, M);
    return [v[0], v[1], v[2], a[0] + thrust[0], a[1] + thrust[1], a[2] + thrust[2]];
  };
  const s = step(state, dt, deriv);
  const out = { state: s, captured: false };
  if (horizonR !== null) {
    const rl = Math.sqrt(s[0] * s[0] + s[1] * s[1] + s[2] * s[2]);
    if (rl <= horizonR) out.captured = true;
  }
  return out;
}
// --- Anclas orbitales (T1.7) ---

// Momento angular de órbita circular temporal: L_circ² = M·r²/(r−3M), r > 3M.
export function shipCircularL(radius, M) {
  assertPositiveM(M);
  if (!(typeof radius === 'number' && Number.isFinite(radius) && radius > 0)) {
    throw new Error(`radius debe ser finito y > 0, recibido: ${String(radius)}`);
  }
  if (radius <= 3 * M) {
    throw new Error(`shipCircularL: órbitas circulares temporales exigen r > 3M (esfera de fotones), recibido r = ${radius}`);
  }
  return Math.sqrt((M * radius * radius) / (radius - 3 * M));
}

// Tiempo propio de caída radial desde reposo (cicloidal cerrada; referencia analítica).
export function freeFallTau(r0, r, M) {
  assertPositiveM(M);
  if (!(typeof r0 === 'number' && Number.isFinite(r0) && r0 > 0)) {
    throw new Error(`r0 debe ser finito y > 0, recibido: ${String(r0)}`);
  }
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  if (r > r0) {
    throw new Error(`freeFallTau: r = ${r} > r0 = ${r0} (la caída parte del reposo en r0)`);
  }
  const eta = Math.acos(Math.max(-1, Math.min(1, (2 * r) / r0 - 1)));
  return Math.sqrt((r0 * r0 * r0) / (8 * M)) * (eta + Math.sin(eta));
}
