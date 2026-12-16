// Observables gravitacionales (T1.8): redshift, dilatación estática, mareas y dominios — función pura (A1), G=c=1.
import { HUD_Z_CLAMP, TIDAL_WARN_R, TIDAL_DESTROY_R } from './config.js';
import { assertFinite, assertPositiveM } from './checks.js';

// Predicados de dominio locales (fuera del alcance B4): message propio
// (`finito y > 0` / `no puede ser negativa`) sobre el finite compartido.
function assertRadius(r, name) {
  assertFinite(r, name);
  if (r <= 0) throw new Error(`${name} debe ser finito y > 0, recibido: ${String(r)}`);
}

// Dominio de los predicados de dominio: r ≥ 0 (r = 0 admisible: dentro de todo).
function assertNonNegativeRadius(r, name) {
  assertFinite(r, name);
  if (r < 0) throw new Error(`${name} no puede ser negativa, recibido: ${String(r)}`);
}

// Redshift gravitacional z de una emisora estática en r observada en el infinito: z = 1/√(1−r_s/r) − 1.
export function gravRedshift(r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  const rs = 2 * M;
  if (r <= rs) return HUD_Z_CLAMP;
  const z = 1 / Math.sqrt(1 - rs / r) - 1;
  return Math.min(z, HUD_Z_CLAMP);
}

// Dilatación temporal estática dτ/dt = √(1−r_s/r) (exacta; dominio estático r ≥ r_s).
export function timeDilation(r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  const rs = 2 * M;
  if (r < rs) {
    throw new Error(`timeDilation: dominio estático exige r ≥ r_s = ${rs}, recibido r = ${r}`);
  }
  return Math.sqrt(1 - rs / r);
}

// Magnitud de referencia de la marea (gradient de espaguetización): 2M/r³.
export function tidalMagnitude(r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  return (2 * M) / (r * r * r);
}

// Warning progresivo de marea (T2.4) ∈ [0,1]: lineal en la magnitud de marea entre destroyR y warnR.
export function tidalWarning(r, M, opts = {}) {
  assertNonNegativeRadius(r, 'r');
  assertPositiveM(M);
  if (opts === null || typeof opts !== 'object') {
    throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
  }
  const { warnR = TIDAL_WARN_R, destroyR = TIDAL_DESTROY_R } = opts;
  for (const [name, value] of [['warnR', warnR], ['destroyR', destroyR]]) {
    if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
      throw new Error(`${name} debe ser finito y > 0, recibido: ${String(value)}`);
    }
  }
  if (destroyR >= warnR) {
    throw new Error(`umbrales de marea exigen destroyR < warnR, recibido destroyR = ${destroyR}, warnR = ${warnR}`);
  }
  if (r >= warnR) return 0;
  if (r <= destroyR) return 1;
  const tWarn = tidalMagnitude(warnR, M);
  const tDest = tidalMagnitude(destroyR, M);
  return (tidalMagnitude(r, M) - tWarn) / (tDest - tWarn);
}

// Verdadero si r está estrictamente dentro del horizonte de sucesos (r < r_s = 2M).
export function isInsideHorizon(r, M) {
  assertNonNegativeRadius(r, 'r');
  assertPositiveM(M);
  return r < 2 * M;
}

// Verdadero si r está estrictamente dentro de la esfera de fotones (r < 3M).
export function isInsidePhotonSphere(r, M) {
  assertNonNegativeRadius(r, 'r');
  assertPositiveM(M);
  return r < 3 * M;
}

// Dominio de órbitas circulares: r > 3M (esfera de fotones). Dentro no existen circulares.
function assertCircularDomain(r, M, name) {
  assertPositiveM(M);
  assertRadius(r, name);
  if (r <= 3 * M) {
    throw new Error(`${name}: órbitas circulares exigen r > 3M = ${3 * M} (esfera de fotones), recibido r = ${r}`);
  }
}

// Velocidad de escape local medida por observador estático: v_esc = √(r_s/r) (exacta en
// Schwarzschild; ≥ 1 en el horizonte = no escapable).
export function escapeSpeedLocal(r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  return Math.sqrt((2 * M) / r);
}

// Momento angular específico de una circular: L_circ = √(M r²/(r−3M)). Ancla: L_circ(6M) = 2√3 M.
export function circAngMom(r, M) {
  assertCircularDomain(r, M, 'r');
  return Math.sqrt((M * r * r) / (r - 3 * M));
}

// Energía específica de una circular: Ẽ_circ = (r−2M)/√(r(r−3M)).
// Anclas: Ẽ(4M) = 1 (marginalmente ligada), Ẽ(6M) = 2√2/3 = √(8/9) (ISCO); Ẽ > 1 para 3M < r < 4M.
export function circEnergy(r, M) {
  assertCircularDomain(r, M, 'r');
  return (r - 2 * M) / Math.sqrt(r * (r - 3 * M));
}

// Velocidad local de un observador estático en r dada Ẽ: v_loc = √(1 − f/Ẽ²) (exacta).
// Dominio: r > 2M (observador estático existe fuera del horizonte) y Ẽ² > f (órbita no evanescente).
export function localSpeed(E, r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  if (!(typeof E === 'number' && Number.isFinite(E) && E > 0)) {
    throw new Error(`localSpeed: Ẽ debe ser finito > 0, recibido: ${String(E)}`);
  }
  if (r <= 2 * M) {
    throw new Error(`localSpeed: observador estático exige r > r_s = ${2 * M}, recibido r = ${r}`);
  }
  const f = 1 - (2 * M) / r;
  const e2 = E * E;
  if (e2 <= f) {
    throw new Error(`localSpeed: Ẽ² ≤ f (trayectoria evanescente en r), recibido Ẽ = ${E}, f = ${f}`);
  }
  return Math.sqrt(1 - f / e2);
}