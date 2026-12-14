// Simulación de vuelo (T2.5): composición PURA del tick con orden canónico de fases.
// CAPA PURA (A1): sin DOM; importable por Node. Decide de diseño (2026-12-13,
// opción a con el usuario): `state.ship` (state.js, T1.9) SIGUE siendo el vector de
// 6 números [x,y,z,vx,vy,vz] que consume propagateShip y serializa el oráculo; el
// objeto de nave completo de ship.js (T2.1–T2.4) vive en `sim.ship`. El puente entre
// ambas representaciones se sincroniza en la fase de compactación: [...pos, ...vel].
//
// ORDEN CANÓNICO DEL TICK (contrato de referencia; CA de T2.5):
//   1. comandos     — valida el frame y aplica transiciones de fase ('start');
//                     los comandos de empuje solo tienen efecto en fase 'flying'.
//   2. física nave  — stepShip (RK4 + empuje + combustible + captura/mareas) si la
//                     fase es 'flying'; si no, la nave se conserva (congelada).
//   3. observables  — magnitudes derivadas del tick (por ahora r; T2.6 amplía a
//                     telemetría completa z/dilatación/marea).
//   4. eventos      — cola de eventos del tick, derivada de la TRANSICIÓN de la nave
//                     (shipConsumedEvent), ANTES de compactar el estado: el evento
//                     de captura existe en la cola en el mismo tick en que la fase
//                     del estado pasa a 'captured' (la compactación lo materializa).
//   5. compactar    — sincroniza state.ship (vector), aplica la transición 'capture'
//                     si la nave murió este tick y avanza tick/simTime. Convención
//                     del oráculo (tests/harness.mjs): el tick de muerte NO avanza
//                     tick/simTime (es el tick terminal).
//
// Inmutabilidad: createSim/stepSim devuelven objetos congelados (mismo patrón que
// state.js/ship.js). Las allocations por tick (nave nueva, arrays congelados) son el
// contrato established de la capa pura; el pooling de A5 aplica a la capa DOM
// (main.js/render.js, T4.x/T5.4), que consume estos datos de solo lectura.
import { M, DT_SIM, RS, TIDAL_WARN_R, TIDAL_DESTROY_R } from './config.js';
import {
  createState,
  transition,
  PHASE_BOOT,
  PHASE_FLYING,
  PHASE_CAPTURED,
} from './state.js';
import { createShip, stepShip, shipConsumedEvent } from './ship.js';

const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED]);
const EMPTY_EVENTS = Object.freeze([]);

function assertSimShape(sim, where) {
  if (sim === null || typeof sim !== 'object' || Array.isArray(sim)) {
    throw new Error(`${where}: sim debe ser un objeto, recibido: ${String(sim)}`);
  }
  if (sim.state === null || typeof sim.state !== 'object') {
    throw new Error(`${where}: sim.state debe ser un objeto`);
  }
  if (!PHASES.has(sim.state.phase)) {
    throw new Error(`${where}: sim.state.phase desconocida: ${String(sim.state.phase)}`);
  }
  if (sim.ship === null || typeof sim.ship !== 'object') {
    throw new Error(`${where}: sim.ship debe ser un objeto`);
  }
  if (sim.hullOpts === null || typeof sim.hullOpts !== 'object') {
    throw new Error(`${where}: sim.hullOpts debe ser un objeto`);
  }
}

// Opciones de casco que stepShip recibe en cada tick (captura + mareas, T2.3/T2.4).
// Se validan una sola vez, en createSim (fail-fast temprano, sin coste por tick).
function resolveHullOpts(opts) {
  const { horizonR = RS, tidal = false, warnR = TIDAL_WARN_R, destroyR = TIDAL_DESTROY_R } = opts;
  if (horizonR !== null && !(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
    throw new Error(`horizonR debe ser finito y > 0 o null, recibido: ${String(horizonR)}`);
  }
  if (typeof tidal !== 'boolean') {
    throw new Error(`tidal debe ser booleano, recibido: ${String(tidal)}`);
  }
  if (tidal) {
    for (const [name, value] of [['warnR', warnR], ['destroyR', destroyR]]) {
      if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
        throw new Error(`${name} debe ser finito y > 0, recibido: ${String(value)}`);
      }
    }
    if (destroyR >= warnR) {
      throw new Error(`opts de marea exigen destroyR < warnR, recibido destroyR = ${destroyR}, warnR = ${warnR}`);
    }
  }
  return Object.freeze({ horizonR, tidal, warnR, destroyR });
}

// Valida el frame de un tick. Los NIVELES de los comandos los valida shipThrustAccel
// (vía stepShip) cuando la física corre; aquí solo se comprueba la forma contenedora,
// porque en fases boot/captured los comandos de empuje se ignoran por diseño.
function resolveFrame(frame) {
  if (frame === null || typeof frame !== 'object' || Array.isArray(frame)) {
    throw new Error(`frame debe ser un objeto, recibido: ${String(frame)}`);
  }
  const { commands = {}, dt = DT_SIM, phaseCommand = null } = frame;
  if (commands === null || typeof commands !== 'object' || Array.isArray(commands)) {
    throw new Error(`frame.commands debe ser un objeto, recibido: ${String(commands)}`);
  }
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`frame.dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  if (phaseCommand !== null && phaseCommand !== 'start') {
    throw new Error(`frame.phaseCommand solo admite null o 'start' (la captura la dispara la física), recibido: ${String(phaseCommand)}`);
  }
  return { commands, dt, phaseCommand };
}

// Sim inicial: nave spawn (ship.js) + estado en fase boot (state.js) + obs/eventos vacíos.
// opts: {r, e, inclination} -> createShip; {horizonR, tidal, warnR, destroyR} -> hullOpts.
export function createSim(seed, opts = {}) {
  if (opts === null || typeof opts !== 'object' || Array.isArray(opts)) {
    throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
  }
  const ship = createShip(seed, opts); // valida seed y parámetros de spawn
  const hullOpts = resolveHullOpts(opts);
  const state = createState(seed, [...ship.pos, ...ship.vel]); // fase boot
  const obs = Object.freeze({ r: Math.hypot(ship.pos[0], ship.pos[1], ship.pos[2]) });
  return Object.freeze({ state, ship, obs, events: EMPTY_EVENTS, hullOpts });
}

// Un tick canónico (ver orden arriba). Devuelve un sim NUEVO congelado.
// frame: {commands?, dt?, phaseCommand?} — todos opcionales (defaults: {}, DT_SIM, null).
export function stepSim(sim, frame = {}) {
  assertSimShape(sim, 'stepSim');
  const { commands, dt, phaseCommand } = resolveFrame(frame);

  // 1. COMANDOS: transición de fase ('start': boot -> flying; no-op en cualquier otra).
  let state = sim.state;
  if (phaseCommand !== null) {
    state = transition(state, phaseCommand);
  }

  // 2. FÍSICA NAVE: solo en fase 'flying'. En boot/captured la nave se conserva.
  const flying = state.phase === PHASE_FLYING;
  const ship = flying ? stepShip(sim.ship, dt, commands, M, sim.hullOpts) : sim.ship;

  // 3. OBSERVABLES: magnitudes derivadas del tick (mínimas en T2.5; T2.6 las amplía).
  const obs = Object.freeze({ r: Math.hypot(ship.pos[0], ship.pos[1], ship.pos[2]) });

  // 4. EVENTOS: cola del tick derivada de la transición de la nave (prev -> next),
  //    ANTES de compactar. shipConsumedEvent emite 'ship_consumed' solo en alive
  //    true->false (1x por vida: la nave muerta es un no-op de identidad).
  const consumed = shipConsumedEvent(sim.ship, ship);
  const events = consumed === null ? EMPTY_EVENTS : Object.freeze([consumed]);

  // 5. COMPACTAR: sincroniza el vector state.ship con la nave y materializa fase/
  //    contadores. Tick de muerte: transición 'capture' y tick/simTime CONGELADOS
  //    (convención del oráculo, tests/harness.mjs). Tick sin física (boot/captured
  //    con nave muerta): el estado conserva identidad (mismo referencia).
  const shipVec = Object.freeze([...ship.pos, ...ship.vel]);
  if (!ship.alive && state.phase !== PHASE_CAPTURED) {
    state = transition({ ...state, ship: shipVec }, 'capture');
  } else if (flying) {
    state = Object.freeze({
      ...state,
      ship: shipVec,
      tick: state.tick + 1,
      simTime: state.simTime + dt,
    });
  }

  return Object.freeze({ state, ship, obs, events, hullOpts: sim.hullOpts });
}

// DTO de solo lectura para render/HUD/telemetría (T3.6/T2.6): composición congelada
// de los artefactos del último tick. No copia la nave (ya es inmutable por contrato).
export function simSnapshot(sim) {
  assertSimShape(sim, 'simSnapshot');
  return Object.freeze({
    seed: sim.state.seed,
    tick: sim.state.tick,
    simTime: sim.state.simTime,
    phase: sim.state.phase,
    ship: sim.ship,
    r: sim.obs.r,
    events: sim.events,
  });
}