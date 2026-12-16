// Campo gravitatorio y geodésicas (fotones y nave) en Schwarzschild — capa pura (A1), unidades geométricas G=c=1.
import { step } from './integrator.js';
import { assertVec3, assertPositiveM } from './checks.js';
import { SHIP_COORD_T_FLOOR, KERR_EQ_TOL } from './config.js';
import { aOf, horizonR as kerrHorizonR } from './kerr.js';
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

// --- Kerr ecuatorial (T20.2): geodésica nula exacta con arrastre de marcos ---

// Geodésica nula ecuatorial exacta en Kerr (BL, E=1, Carter Q=0). Sistema de
// primer orden en (r, φ, ṙ) con constantes congeladas λ = L/E y C = ṙ² − R̃/r⁴:
//   Δ = r² − 2Mr + a²,  P = r² + a² − aλ,  R̃ = P² − Δ(λ−a)²
//   φ̇ = [λ + (2M/r)(a−λ)]/Δ,  r̈ = R̃'/(2r⁴) − 2R̃/r⁵,  R̃' = 4rP − 2(r−M)(λ−a)²
// a* = 0: Δ = r², P = r², R̃ = r⁴ − λ²r², φ̇ = λ/r², r̈ = λ²/r³ − 3Mλ²/r⁴ —
// geodésica de Schwarzschild; la rama canónica se traza con tracePhotonRay
// (tracePhotonRayKerr delega bit-idénticamente cuando a* = 0).
// Fuera del plano ecuatorial: aproximación etiquetada D1 — tracePhotonRayKerr
// exige entrada ecuatorial (|z|, |v_z| ≤ KERR_EQ_TOL·max(1,|r0|)); el render 3D
// usa la rama Schwarzschild + uSpin (T20.3), no esta función.
export function photonStateKerr(r, phi, rdot, lam, aStar, M) {
  const a = aOf(aStar, M); // valida a* ∈ [0, KERR_A_STAR_MAX] y M > 0
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  if (!(typeof phi === 'number' && Number.isFinite(phi))) {
    throw new Error(`phi debe ser finito, recibido: ${String(phi)}`);
  }
  if (!(typeof rdot === 'number' && Number.isFinite(rdot))) {
    throw new Error(`rdot debe ser finito, recibido: ${String(rdot)}`);
  }
  if (!(typeof lam === 'number' && Number.isFinite(lam))) {
    throw new Error(`lambda debe ser finito, recibido: ${String(lam)}`);
  }
  const r2 = r * r;
  const delta = r2 - 2 * M * r + a * a;
  if (delta <= 0) throw new Error(`photonStateKerr: Δ ≤ 0 en r=${r} (dentro del horizonte)`);
  const lamA = lam - a;
  const P = r2 + a * a - a * lam;
  const R3 = P * P - delta * lamA * lamA;
  const Rp = 4 * r * P - 2 * (r - M) * lamA * lamA;
  const r4 = r2 * r2;
  // φ̇ = [λ + (2M/r)(a−λ)]/Δ (solución algebraica del par Killing (E, L)).
  const phid = (lam - (2 * M * lamA) / r) / delta;
  // r̈ = R̃'/(2r⁴) − 2R̃/r⁵ (derivada de la primera integral ṙ² = R̃/r⁴).
  const rdd = Rp / (2 * r4) - (2 * R3) / (r4 * r);
  return [rdot, phid, rdd];
}

// Traza de un rayo fotón en Kerr ecuatorial (T20.2). Contrato:
// - a* = 0 ⇒ delegación bit-idéntica en tracePhotonRay (rama Schwarzschild).
// - a* > 0 ⇒ RK4 de paso fijo sobre (r, φ, ṙ) con λ y la condición nula
//   v0² = R̃(r0)/r0⁴ exactos en el inicio (C = ṙ² − R̃/r⁴ conservado por la
//   dinámica; verificado en tests). Captura: r ≤ r_h(a*); escape: r > escapeR
//   con ṙ > 0. Entrada: state0/dir en el plano ecuatorial (|z|,|v_z| ≤ tolerancia).
export function tracePhotonRayKerr(state0, dir, M, aStar, opts = {}) {
  assertVec3('state0', state0);
  assertVec3('dir', dir);
  aOf(aStar, M); // valida dominio de a* y M
  const {
    dt = 0.01,
    maxSteps = 200000,
    horizonR = null,
    escapeR = null,
    recordSamples = false,
  } = opts;
  const hR = horizonR === null ? kerrHorizonR(aStar, M) : horizonR;
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  if (!Number.isInteger(maxSteps) || maxSteps <= 0) {
    throw new Error(`maxSteps debe ser entero > 0, recibido: ${String(maxSteps)}`);
  }
  if (!(typeof hR === 'number' && Number.isFinite(hR) && hR > 0)) {
    throw new Error(`horizonR debe ser finito y > 0, recibido: ${String(hR)}`);
  }
  if (aStar === 0) {
    return tracePhotonRay(state0, dir, M, { ...opts, horizonR: hR });
  }
  // Entrada ecuatorial (D1): z y v_z deben ser ≤ tolerancia.
  const eqTol = KERR_EQ_TOL * Math.max(1, vLen(state0));
  if (Math.abs(state0[2]) > eqTol || Math.abs(dir[2]) > eqTol) {
    throw new Error('tracePhotonRayKerr: entrada fuera del plano ecuatorial (D1: usar rama Schwarzschild + uSpin)');
  }
  const d0 = vNorm([dir[0], dir[1], 0]);
  const r0 = Math.sqrt(state0[0] * state0[0] + state0[1] * state0[1]);
  if (r0 === 0) throw new Error('tracePhotonRayKerr: state0 = 0');
  if (r0 <= hR) throw new Error('tracePhotonRayKerr: el rayo inicia dentro del horizonte');
  const rEsc = escapeR === null ? 20 * r0 : escapeR;
  if (!(typeof rEsc === 'number' && Number.isFinite(rEsc) && rEsc > r0)) {
    throw new Error(`escapeR debe ser finito y > |state0|, recibido: ${String(escapeR)}`);
  }
  const a = aOf(aStar, M);
  const lam = state0[0] * d0[1] - state0[1] * d0[0]; // λ = (r×d̂)·ẑ (E = 1)
  // Condición nula exacta en el inicio: ṙ0² = R̃(r0)/r0⁴; el signo lo fija la
  // proyección radial de la dirección (entrante/saliente).
  const delta0 = r0 * r0 - 2 * M * r0 + a * a;
  const lamA0 = lam - a;
  const P0 = r0 * r0 + a * a - a * lam;
  const R30 = P0 * P0 - delta0 * lamA0 * lamA0;
  if (R30 < 0) {
    throw new Error(`tracePhotonRayKerr: R̃(r0) < 0 — el rayo con λ=${lam} no alcanza r0=${r0} (dominio)`);
  }
  const radial = state0[0] * d0[0] + state0[1] * d0[1];
  if (radial === 0) {
    throw new Error('tracePhotonRayKerr: dirección puramente tangencial — sin geodésica nula en r0 (dominio)');
  }
  const v0 = Math.sign(radial) * Math.sqrt(R30) / (r0 * r0);
  const phi0 = Math.atan2(state0[1], state0[0]);
  const deriv = (s) => {
    // Etapa RK4 dentro del horizonte (Δ ≤ 0): el desenlace (captura) ya está
    // decidido; campo acotado para no contaminar el paso final con 1/Δ → ∞.
    const rr = s[0];
    if (rr * rr - 2 * M * rr + a * a <= 0) return [s[2], 0, 0];
    return photonStateKerr(rr, s[1], s[2], lam, aStar, M);
  };
  let s = [r0, phi0, v0];
  let minR = r0;
  let steps = 0;
  let captured = false;
  let escaped = false;
  const samples = recordSamples ? [] : null;
  while (steps < maxSteps) {
    s = step(s, dt, deriv);
    steps++;
    const [r, phi, rdot] = s;
    if (r < minR) minR = r;
    if (recordSamples) samples.push([r * Math.cos(phi), r * Math.sin(phi), 0]);
    if (r <= hR) { captured = true; break; }
    if (r > rEsc && rdot > 0) { escaped = true; break; }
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
  // Forma 3M(L/r²)² (equivalente a 3ML²/r⁴): evita desborde de L² en r extremos (T14.7).
  const w2 = (L / r2) * (L / r2);
  const aRad = -(M / r2 + 3 * M * w2);
  const k = aRad / rLen;
  return [r[0] * k, r[1] * k, r[2] * k];
}

// Momento angular específico L = |r⃗×v⃗| recalculado del estado (conservado sin empuje).
// Hipotenusa escalada por el componente máximo: idéntica a vLen(c), sin desborde en r·v
// extremos (T14.7: empuje sostenido puede llevar r·v más allá de 1e308).
export function shipAngMom(r, v) {
  assertVec3('r', r);
  assertVec3('v', v);
  const c = vCross(r, v);
  const m = Math.max(Math.abs(c[0]), Math.abs(c[1]), Math.abs(c[2]));
  if (m === 0) return 0;
  return m * Math.sqrt((c[0] / m) * (c[0] / m) + (c[1] / m) * (c[1] / m) + (c[2] / m) * (c[2] / m));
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
  // Forma (L/r)² (equivalente a L²/r²): evita desborde de L² en r extremos (T14.7).
  const Lr = L / rLen;
  const e2 = vRad * vRad + f * (1 + Lr * Lr);
  if (e2 < 0) throw new Error('shipEnergy: Ẽ² < 0 (fuera del dominio físico)');
  return Math.sqrt(e2);
}

// --- Empuje como 4-aceleración (T14.7) ---
// Empuje propio (vector espacial en el marco de reposo de la nave) -> contribución al ODE
// coordenado d²x⃗/dτ². Boost lorentz al marco estático local: A⃗ = T + (γ_w−1)(T·ŵ)ŵ con
// γ_w = Ẽ/√f (factor de Lorentz local U^t̂) y ŵ el UNITARIO de la velocidad estática local
// w⃗ = (v_r/Ẽ)r̂ + (√f|v⃗_t|/Ẽ)ŝ. Conversión ortonormal→cartesiana del modelo: radial ×√f,
// tangencial tal cual (métrica espacial f⁻¹dr² + r²dΩ²). A·U = 0 exacto por construcción.
// Regularización de frontera: f ≤ SHIP_COORD_T_FLOOR (no hay marco estático) => T sin boostear.
export function shipThrustBoost(r, v, T, M) {
  assertVec3('r', r);
  assertVec3('v', v);
  assertVec3('T', T);
  assertPositiveM(M);
  const rLen = vLen(r);
  if (rLen === 0) throw new Error('shipThrustBoost: r = 0 (singularidad, fuera del dominio)');
  const f = 1 - (2 * M) / rLen;
  if (f <= SHIP_COORD_T_FLOOR) return [T[0], T[1], T[2]];
  const L = shipAngMom(r, v);
  const E = shipEnergy(r, v, L, M); // en este dominio Ẽ² ≥ f > 0 (no lanza)
  const rhat = [r[0] / rLen, r[1] / rLen, r[2] / rLen];
  const vRad = vDot(rhat, v);
  const vTan = [v[0] - vRad * rhat[0], v[1] - vRad * rhat[1], v[2] - vRad * rhat[2]];
  const vTanLen = vLen(vTan);
  const wRad = vRad / E;
  const wTanK = (Math.sqrt(f) * vTanLen) / E;
  const wLen = Math.sqrt(wRad * wRad + wTanK * wTanK);
  let A;
  if (wLen === 0) {
    A = [T[0], T[1], T[2]]; // en reposo γ_w = 1: sin corrección de boost
  } else {
    const gw = E / Math.sqrt(f);
    const tx = vTanLen > 0 ? 1 / vTanLen : 0;
    const inv = 1 / wLen; // ŵ unitario: dirección de la velocidad estática local
    const what = [
      (wRad * rhat[0] + wTanK * vTan[0] * tx) * inv,
      (wRad * rhat[1] + wTanK * vTan[1] * tx) * inv,
      (wRad * rhat[2] + wTanK * vTan[2] * tx) * inv,
    ];
    const ndotw = T[0] * what[0] + T[1] * what[1] + T[2] * what[2];
    const k = (gw - 1) * ndotw;
    A = [T[0] + k * what[0], T[1] + k * what[1], T[2] + k * what[2]];
  }
  const aRad = vDot(A, rhat);
  return [
    Math.sqrt(f) * aRad * rhat[0] + (A[0] - aRad * rhat[0]),
    Math.sqrt(f) * aRad * rhat[1] + (A[1] - aRad * rhat[1]),
    Math.sqrt(f) * aRad * rhat[2] + (A[2] - aRad * rhat[2]),
  ];
}

// --- Propagación RK4 de la nave ---
// state: [x, y, z, vx, vy, vz] o [x, y, z, vx, vy, vz, t] (t = tiempo coordenado de
// Schwarzschild; ausente => 0). La salida SIEMPRE trae t en la posición 6. thrustAccel es
// el empuje propio en el marco de reposo (lo boostea shipThrustBoost por etapa). L se
// recalcula por etapa RK4 (con empuje no se conserva). El reloj coordinado integra
// dt/dτ = Ẽ/f y se congela bajo f ≤ SHIP_COORD_T_FLOOR (divergencia en el horizonte).
export function propagateShip(state, dt, thrustAccel, M, opts = {}) {
  if (!Array.isArray(state) || (state.length !== 6 && state.length !== 7)) {
    throw new Error('propagateShip: state debe ser [x, y, z, vx, vy, vz] o [x, y, z, vx, vy, vz, t]');
  }
  for (let i = 0; i < state.length; i++) {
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
  const t0 = state.length === 7 ? state[6] : 0;
  const state7 = [state[0], state[1], state[2], state[3], state[4], state[5], t0];
  const deriv = (s) => {
    const r = [s[0], s[1], s[2]];
    const v = [s[3], s[4], s[5]];
    const Ls = shipAngMom(r, v); // L por etapa (T14.7: ya no se congela)
    const a = shipAccel(r, v, Ls, M);
    const Tb = shipThrustBoost(r, v, thrust, M);
    const rLen = vLen(r);
    const f = 1 - (2 * M) / rLen;
    const clock = f > SHIP_COORD_T_FLOOR ? shipEnergy(r, v, Ls, M) / f : 0;
    return [v[0], v[1], v[2], a[0] + Tb[0], a[1] + Tb[1], a[2] + Tb[2], clock];
  };
  const s = step(state7, dt, deriv);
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
