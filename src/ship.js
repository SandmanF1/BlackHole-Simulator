// Estado de la nave (T2.1, parte 1): objeto dato puro + spawn en órbita configurable.
// CAPA PURA (A1): sin DOM; la propagación vive en propagateShip (T1.6) y los propulsores
// llegan en T2.2. Este módulo solo CREA y valida la nave.
//
// Spawn: punto de periastro a radio r con excentricidad e e inclinación orbital i,
// fase azimutal φ0 derivada de la semilla (stream 'ship', A3). Forma unificada de
// Darwin para el momento angular específico (M general):
//   p = r·(1+e),  L² = p²·M / (p − M·(3+e²))
// que en e=0 reduce exactamente a la circular temporal L_circ² = M·r²/(r−3M).
// Dominio físico: r > 0, e ≥ 0, i ∈ [0, π] y p > M·(3+e²) (garantiza L² > 0; incluye
// circulares, elípticas e hiperbólicas ligadas/no ligadas con periastro válido).
import { M, FUEL_MAX_KG, SHIP_SPAWN_R } from './config.js';
import { rngNext, streamState } from './rng.js';

const UINT32_MAX = 0xFFFFFFFF;

// Orientación inicial: matriz de rotación identidad 3x3 (sin ambigüedad de sign,
// a diferencia de un cuaternión). T2.2 la rota con los comandos de actitud.
const IDENTITY_ORIENT = Object.freeze([
  Object.freeze([1, 0, 0]),
  Object.freeze([0, 1, 0]),
  Object.freeze([0, 0, 1]),
]);

function assertUint32(value, name) {
  if (!Number.isInteger(value) || value < 0 || value > UINT32_MAX) {
    throw new Error(`${name} debe ser un entero uint32, recibido: ${String(value)}`);
  }
}

function assertFinite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`${name} debe ser un número finito, recibido: ${String(value)}`);
  }
}

// Rotación alrededor del eje x por el ángulo i (inclinación del plano orbital).
function rotX(v, i) {
  const c = Math.cos(i);
  const s = Math.sin(i);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

// Crea la nave en órbita con periastro r, excentricidad e e inclinación i.
// Determinista por semilla: mismo (seed, opts) => nave idéntica (deep-equal).
export function createShip(seed, opts = {}) {
  assertUint32(seed, 'seed');
  if (opts === null || typeof opts !== 'object') {
    throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
  }
  const { r = SHIP_SPAWN_R, e = 0, inclination = 0 } = opts;
  assertFinite(r, 'r');
  assertFinite(e, 'e');
  assertFinite(inclination, 'inclination');
  if (r <= 0) throw new Error(`r debe ser > 0, recibido: ${r}`);
  if (e < 0) throw new Error(`e debe ser >= 0, recibido: ${e}`);
  if (inclination < 0 || inclination > Math.PI) {
    throw new Error(`inclination debe estar en [0, π], recibido: ${inclination}`);
  }
  // Dominio de Darwin: p > M(3+e²) ⇔ L² > 0. En e=0 equivale a r > 3M.
  const p = r * (1 + e);
  const denom = p - M * (3 + e * e);
  if (denom <= 0) {
    throw new Error(`spawn sin geodésica: p = ${p} debe ser > M(3+e²) = ${M * (3 + e * e)} (L² <= 0)`);
  }
  const L2 = (p * p * M) / denom;
  const L = Math.sqrt(L2);
  // Fase azimutal del spawn: primer valor del stream 'ship' de la semilla.
  const { value: u } = rngNext(streamState(seed, 'ship'));
  const phi0 = 2 * Math.PI * u;
  const radial = [Math.cos(phi0), Math.sin(phi0), 0];
  const tangential = [-Math.sin(phi0), Math.cos(phi0), 0]; // sentido antihorario
  const pos = rotX([r * radial[0], r * radial[1], 0], inclination);
  const vTan = L / r; // en el periastro ṙ = 0: toda la velocidad es tangencial
  const vel = rotX([vTan * tangential[0], vTan * tangential[1], 0], inclination);
  return Object.freeze({
    pos: Object.freeze(pos),
    vel: Object.freeze(vel),
    orient: IDENTITY_ORIENT,
    fuel: FUEL_MAX_KG,
    thrust: 0,
    alive: true,
  });
}