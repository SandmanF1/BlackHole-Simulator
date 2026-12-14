// Estado del simulador como dato puro (T1.9): forma, máquina de estados y
// serialización canónica. CAPA PURA (A1): sin DOM. Inmutabilidad: createState/transition
// devuelven objetos congelados; un comando inaplicable devuelve el MISMO estado (no-op).
// La serialización canónica sigue el contrato del oráculo (AGENTS.md): claves ordenadas,
// números exactos (JSON.stringify es round-trip shortest), -0 -> 0, NaN/Infinity abortan.
import { streamState } from './rng.js';

export const PHASE_BOOT = 'boot';
export const PHASE_FLYING = 'flying';
export const PHASE_CAPTURED = 'captured';
const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);

// Predicado de fase conocida (B1/T6.2a): fuente única de verdad — sim.js y
// hud.js lo importan en vez de duplicar el Set. El Set nunca se exporta
// (inmutabilidad real: los consumidores no pueden mutarlo).
export function isKnownPhase(phase) {
  return PHASES.has(phase);
}

const UINT32_MAX = 0xFFFFFFFF;

// Máquina de estados: boot --start--> flying --capture--> captured.
// 'capture' lo dispara la física al cruzar el horizonte (T2.3), nunca la entrada.
const TRANSITIONS = new Map([
  ['start', { from: PHASE_BOOT, to: PHASE_FLYING }],
  ['capture', { from: PHASE_FLYING, to: PHASE_CAPTURED }],
]);

function assertUint32(value, name) {
  if (!Number.isInteger(value) || value < 0 || value > UINT32_MAX) {
    throw new Error(`${name} debe ser un entero uint32, recibido: ${String(value)}`);
  }
}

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

// Validación completa del estado: la usan transition y canonicalState (fail-fast sobre
// datos corruptos). Las claves extra de futuras fases (T2.x) son admitidas: el validador
// solo comprueba las seis canónicas; la serialización generaliza sobre lo que exista.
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

// Estado inicial en fase boot. rngState se deriva de la semilla vía streamState (A3:
// toda aleatoriedad nace de una semilla inyectada; el estado lleva su PRNG explícito).
// ship se copia: el array del llamador puede mutar después sin tocar el estado.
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

// Transición de fase pura. Comando inexistente o inaplicable en la fase actual => no-op:
// se devuelve el MISMO objeto congelado (identidad estricta, CA de T1.9). Map.get con
// comandos arbitrarios ('constructor', '__proto__') devuelve undefined => no-op seguro.
export function transition(state, command) {
  assertState(state);
  const t = TRANSITIONS.get(command);
  if (t === undefined || state.phase !== t.from) return state;
  return Object.freeze({ ...state, phase: t.to });
}

// Serialización canónica recursiva: claves ordenadas, números exactos, -0 -> 0,
// NaN/Infinity abortan, tipos no serializables (undefined, function, bigint, symbol) abortan.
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

// String canónico del estado completo. Valida la forma antes de serializar: un estado
// corrupto aborta aquí (mismo criterio que el oráculo, T1.10).
export function canonicalState(state) {
  assertState(state);
  return canonicalize(state, '$');
}