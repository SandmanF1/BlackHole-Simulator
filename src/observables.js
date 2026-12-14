// Observables gravitacionales (T1.8): redshift, dilatación estática, mareas y dominios.
// FUNCIÓN PURA (A1), sin DOM. Unidades geométricas G = c = 1 (r en unidades de M).
// Anclas (PLAN §especificación física / AGENTS.md):
//   redshift emisora estática → observador en el infinito: 1 + z = 1/√(1 − r_s/r_emit)
//   dilatación estática: dτ/dt = √(1 − r_s/r)
//   marea de referencia (espaguetización): ~2M/r³  (límite newtoniano de la tensor Riemann)
// Nota de firma (bugs.md #S4): el PLAN escribía `gravRedshift(zEmitter)` / `timeDilation(state)`,
// no implementables antes de la forma de estado de T1.9; el CA ancla comportamiento estático
// como función de r, por lo que las cinco funciones toman (r, M) escalares. La capa T2.x
// extrae r del estado de la nave.
// r_s = 2M y la esfera de fotones 3M se calculan desde la M del llamador (misma convención
// que gravity.js); los clones de config.js (RS, PHOTON_SPHERE) reflejan la M por defecto.
import { HUD_Z_CLAMP, TIDAL_WARN_R, TIDAL_DESTROY_R } from './config.js';

function assertFiniteNumber(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
  }
}

function assertPositiveM(M) {
  if (!(typeof M === 'number' && Number.isFinite(M) && M > 0)) {
    throw new Error(`M debe ser finita y > 0, recibido: ${String(M)}`);
  }
}

function assertRadius(r, name) {
  assertFiniteNumber(r, name);
  if (r <= 0) throw new Error(`${name} debe ser finito y > 0, recibido: ${String(r)}`);
}

// Dominio de los predicados de dominio: r ≥ 0 (r = 0 admisible: dentro de todo).
function assertNonNegativeRadius(r, name) {
  assertFiniteNumber(r, name);
  if (r < 0) throw new Error(`${name} no puede ser negativa, recibido: ${String(r)}`);
}

// Redshift gravitacional z de una emisora estática en radio r observada en el infinito:
//   z = 1/√(1 − r_s/r) − 1,  r_s = 2M.  Monótono decreciente en r; para r ≫ r_s vale z ≈ M/r.
// En r ≤ r_s no existen emisoras estáticas: el observable satura en HUD_Z_CLAMP
// (nunca Infinity/NaN — robustez del HUD, CA de T1.8). Fail-fast en r ≤ 0.
export function gravRedshift(r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  const rs = 2 * M;
  if (r <= rs) return HUD_Z_CLAMP;
  const z = 1 / Math.sqrt(1 - rs / r) - 1;
  return Math.min(z, HUD_Z_CLAMP);
}

// Dilatación temporal estática dτ/dt = √(1 − r_s/r) de una emisora estática en r (exacta).
// Dominio estático r ≥ r_s: en r = r_s vale 0 (frontera, fórmula finita) y crece hacia 1
// cuando r → ∞. Para 0 < r < r_s la coordenada t ya no es temporal: fail-fast (no se
// satura aquí porque el CA exige el valor exacto √(1−r_s/r), y r = 0 tampoco es admisible).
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
// Escala exactamente ∝ 1/r³ (CA) y lineal en M. Alimenta el tidalWarning de T2.4.
export function tidalMagnitude(r, M) {
  assertRadius(r, 'r');
  assertPositiveM(M);
  return (2 * M) / (r * r * r);
}

// Warning progresivo de marea (T2.4) ∈ [0,1]: 0 para r >= warnR, 1 para r <= destroyR,
// y entre ambos umbral lineal en la magnitud de marea:
//   w(r) = (T(r) − T(warnR)) / (T(destroyR) − T(warnR)),  T = 2M/r³.
// Monótono estrictamente creciente al acercarse (T ∝ 1/r³). La M se cancela en el
// cociente: w es independiente de M para umbrales fijos (w = ((warnR/r)³−1)/((warnR/destroyR)³−1)).
// Umbrales configurables por opts (CA T2.4); deben cumplir 0 < destroyR < warnR.
// Dominio r >= 0: r = 0 (frontera admisible de los predicados) satura en 1 sin evaluar T(0).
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
// En r = r_s la partícula está SOBRE el horizonte (falso), no dentro.
// Dominio r ≥ 0: la frontera r = 0 es admisible y devuelve verdadero (CA de T1.8).
export function isInsideHorizon(r, M) {
  assertNonNegativeRadius(r, 'r');
  assertPositiveM(M);
  return r < 2 * M;
}

// Verdadero si r está estrictamente dentro de la esfera de fotones (r < 3M),
// la órbita circular de fotones inestable. En r = 3M: sobre la esfera (falso).
// Dominio r ≥ 0 (frontera r = 0 admisible, verdadero).
export function isInsidePhotonSphere(r, M) {
  assertNonNegativeRadius(r, 'r');
  assertPositiveM(M);
  return r < 3 * M;
}