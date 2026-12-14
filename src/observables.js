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