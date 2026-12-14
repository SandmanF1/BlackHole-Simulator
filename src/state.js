// Estado del simulador como dato puro (T1.9) — capa pura (A1); createState/transition devuelven objetos congelados; comando inaplicable = no-op.
import { streamState } from './rng.js';
import { assertUint32 } from './checks.js';

export const PHASE_BOOT = 'boot';
export const PHASE_FLYING = 'flying';
export const PHASE_CAPTURED = 'captured';
const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);

// Predicado de fase conocida (B1/T6.2a): fuente única de verdad; el Set nunca se exporta (inmutabilidad real).
export function isKnownPhase(phase) {
  return PHASES.has(phase);
}

// Máquina de estados: boot --start--> flying --capture--> captured; capture lo dispara la física (T2.3), nunca la entrada.
const TRANSITIONS = new Map([
  ['start', { from: PHASE_BOOT, to: PHASE_FLYING }],
  ['capture', { from: PHASE_FLYING, to: PHASE_CAPTURED }],
]);

// Vector de nave: 6 números finitos [x, y, z, vx, vy, vz] (la forma que consume propagateShip).
function assertShip(ship) {
  if (!Array.isArray(ship) || ship.length !== 6) {
    throw new Error(`ship debe ser un array de 6 números, recibido: ${String(ship)}`);
  }
  for (let i = 0; i < 6; i++) {
    if (typeof ship[i] !== 'number' || !Number.isFinite(ship[i])) {
      throw new Error(`ship[${i}] debe ser un número finito, recibido: ${String(ship[i])}`);
    }
  }
}

// Validación completa del estado (la usan transition y canonicalState); claves extra de futuras fases admitidas.
function assertState(state) {
  if (state === null || typeof state !== 'object' || Array.isArray(state)) {
    throw new Error(`state debe ser un objeto, recibido: ${String(state)}`);
  }
  assertUint32(state.seed, 'seed');
  assertUint32(state.rngState, 'rngState');
  if (!Number.isInteger(state.tick) || state.tick < 0) {
    throw new Error(`tick debe ser un entero >= 0, recibido: ${String(state.tick)}`);
  }
  if (typeof state.simTime !== 'number' || !Number.isFinite(state.simTime) || state.simTime < 0) {
    throw new Error(`simTime debe ser finito y >= 0, recibido: ${String(state.simTime)}`);
  }
  if (!PHASES.has(state.phase)) {
    throw new Error(`phase desconocida: ${String(state.phase)} (válidas: boot, flying, captured)`);
  }
  assertShip(state.ship);
}

// Estado inicial en fase boot; rngState derivado de la semilla vía streamState (A3); ship se copia.
export function createState(seed, ship) {
  assertUint32(seed, 'seed');
  assertShip(ship);
  return Object.freeze({
    seed,
    rngState: streamState(seed, 'sim'),
    tick: 0,
    simTime: 0,
    phase: PHASE_BOOT,
    ship: Object.freeze(ship.slice()),
  });
}

// Transición de fase pura: comando inexistente o inaplicable => no-op (identidad estricta del objeto).
export function transition(state, command) {
  assertState(state);
  const t = TRANSITIONS.get(command);
  if (t === undefined || state.phase !== t.from) return state;
  return Object.freeze({ ...state, phase: t.to });
}

// Serialización canónica recursiva: claves ordenadas, números exactos, -0 -> 0; NaN/Infinity y no serializables abortan.
function canonicalize(value, path) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (typeof value === 'number') {
    if (Number.isNaN(value)) throw new Error(`NaN en ${path}`);
    if (!Number.isFinite(value)) throw new Error(`Infinity en ${path}`);
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v, i) => canonicalize(v, `${path}[${i}]`)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k], `${path}.${k}`)}`).join(',')}}`;
  }
  throw new Error(`tipo no serializable (${typeof value}) en ${path}`);
}

// String canónico del estado completo: valida la forma antes de serializar (estado corrupto aborta).
export function canonicalState(state) {
  assertState(state);
  return canonicalize(state, '$');
}