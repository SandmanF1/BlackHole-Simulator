// Simulación de vuelo (T2.5): composición PURA del tick con orden canónico de fases.
import { M, DT_SIM, RS, TIDAL_WARN_R, TIDAL_DESTROY_R, MAX_TICKS_PER_FRAME, CAPTURE_FLASH_TICKS } from './config.js';
import {
  createState,
  transition,
  PHASE_FLYING,
  PHASE_CAPTURED,
  isKnownPhase,
} from './state.js';
import { createShip, stepShip, shipConsumedEvent } from './ship.js';
import { shipAngMom, shipEnergy } from './gravity.js';
import { gravRedshift, timeDilation, tidalMagnitude } from './observables.js';

const EMPTY_EVENTS = Object.freeze([]);

function assertSimShape(sim, where) {
  if (sim === null || typeof sim !== 'object' || Array.isArray(sim)) {
    throw new Error(`${where}: sim debe ser un objeto, recibido: ${String(sim)}`);
  }
  if (sim.state === null || typeof sim.state !== 'object') {
    throw new Error(`${where}: sim.state debe ser un objeto`);
  }
  if (!isKnownPhase(sim.state.phase)) {
    throw new Error(`${where}: sim.state.phase desconocida: ${String(sim.state.phase)}`);
  }
  if (sim.ship === null || typeof sim.ship !== 'object') {
    throw new Error(`${where}: sim.ship debe ser un objeto`);
  }
  if (sim.hullOpts === null || typeof sim.hullOpts !== 'object') {
    throw new Error(`${where}: sim.hullOpts debe ser un objeto`);
  }
}

// Opciones de casco para stepShip (captura + mareas, T2.3/T2.4): se validan una sola vez en createSim.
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

// Valida la forma contenedora del frame; los NIVELES los valida shipThrustAccel cuando la física corre.
function resolveFrame(frame) {
  if (frame === null || typeof frame !== 'object' || Array.isArray(frame)) {
    throw new Error(`frame debe ser un objeto, recibido: ${String(frame)}`);
  }
  const { commands = {}, dt = DT_SIM, phaseCommand = null, orient = null } = frame;
  if (commands === null || typeof commands !== 'object' || Array.isArray(commands)) {
    throw new Error(`frame.commands debe ser un objeto, recibido: ${String(commands)}`);
  }
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`frame.dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  if (phaseCommand !== null && phaseCommand !== 'start') {
    throw new Error(`frame.phaseCommand solo admite null o 'start' (la captura la dispara la física), recibido: ${String(phaseCommand)}`);
  }
  // T15.8b: orient opcional (mat3 3x3 finita) = base de empuje externa (mirada de cámara).
  if (orient !== null) {
    if (!Array.isArray(orient) || orient.length !== 3) {
      throw new Error(`frame.orient debe ser una matriz 3x3 o null, recibido: ${String(orient)}`);
    }
    for (let i = 0; i < 3; i++) {
      if (!Array.isArray(orient[i]) || orient[i].length !== 3) {
        throw new Error(`frame.orient[${i}] debe ser un vector de 3 números`);
      }
      for (let j = 0; j < 3; j++) {
        if (typeof orient[i][j] !== 'number' || !Number.isFinite(orient[i][j])) {
          throw new Error(`frame.orient[${i}][${j}] no es finito: ${String(orient[i][j])}`);
        }
      }
    }
  }
  return { commands, dt, phaseCommand, orient };
}

// Sim inicial: nave spawn + estado en fase boot + observables/eventos vacíos.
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

// Un tick canónico: devuelve un sim NUEVO congelado; frame {commands?, dt?, phaseCommand?, orient?} opcionales.
export function stepSim(sim, frame = {}) {
  assertSimShape(sim, 'stepSim');
  const { commands, dt, phaseCommand, orient } = resolveFrame(frame);

  // 1. COMANDOS: transición de fase ('start': boot -> flying; no-op en cualquier otra).
  let state = sim.state;
  if (phaseCommand !== null) {
    state = transition(state, phaseCommand);
  }

  // 2. FÍSICA NAVE: solo en fase 'flying'. En boot/captured la nave se conserva.
  const flying = state.phase === PHASE_FLYING;
  const ship = flying ? stepShip(sim.ship, dt, commands, M, sim.hullOpts, orient) : sim.ship;

  // 3. OBSERVABLES: magnitudes derivadas del tick (mínimas en T2.5; T2.6 las amplía).
  const obs = Object.freeze({ r: Math.hypot(ship.pos[0], ship.pos[1], ship.pos[2]) });

  // 4. EVENTOS: cola derivada de la transición de la nave (shipConsumedEvent), ANTES de compactar (1x por vida).
  const consumed = shipConsumedEvent(sim.ship, ship);
  const events = consumed === null ? EMPTY_EVENTS : Object.freeze([consumed]);

  // 5. COMPACTAR: sincroniza state.ship, materializa fase/contadores; el tick de muerte NO avanza tick/simTime (convención del oráculo).
  const shipVec = Object.freeze([...ship.pos, ...ship.vel]);
  if (!ship.alive && state.phase !== PHASE_CAPTURED) {
    // captureTick: tick de la transición (una sola vez); lo consumen el flash (T5.3a) y el HUD (T5.3c).
    state = transition({ ...state, ship: shipVec, captureTick: state.tick }, 'capture');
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

// Telemetría pura (T2.6): proyección serializable y congelada del sim para HUD/render.
export function telemetry(sim) {
  assertSimShape(sim, 'telemetry');
  const r = sim.obs.r;
  const v = Math.hypot(sim.ship.vel[0], sim.ship.vel[1], sim.ship.vel[2]);
  const dilation = r >= RS ? timeDilation(r, M) : 0;
  // Constantes del movimiento (T12.3b): L y Ẽ recalculadas del estado; en on-shell
  // (salida del integrador) Ẽ² = ṙ²+f(1+L²/r²) vale también dentro del horizonte.
  const L = shipAngMom(sim.ship.pos, sim.ship.vel);
  const energy = shipEnergy(sim.ship.pos, sim.ship.vel, L, M);
  return Object.freeze({
    r,
    v,
    z_grav: gravRedshift(r, M),
    dilation,
    tidal: tidalMagnitude(r, M),
    fuel: sim.ship.fuel,
    phase: sim.state.phase,
    missionTime: sim.ship.coordTime, // tiempo coordenado t (dt/dτ = Ẽ/f); properTime = τ (T14.7)
    properTime: sim.ship.time,
    L,
    energy,
  });
}

// DTO de solo lectura para render/HUD/telemetría (T3.6/T2.6): composición congelada del último tick.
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
    telemetry: telemetry(sim),
    // captureTick: tick de la captura (-1 = nunca; sentinel entero canonical-safe). El estado final viaja congelado.
    captureTick: sim.state.captureTick === undefined ? -1 : sim.state.captureTick,
  });
}

// Nivel del flash de captura (T5.3a): decaimiento lineal 1 -> 0 en CAPTURE_FLASH_TICKS frames, clamp [0,1].
export function captureFlashLevel(frames) {
  if (!Number.isInteger(frames) || frames < 0) {
    throw new Error(`captureFlashLevel: frames debe ser entero >= 0, recibido: ${String(frames)}`);
  }
  const level = 1 - frames / CAPTURE_FLASH_TICKS;
  return level < 0 ? 0 : level > 1 ? 1 : level;
}

// --- Acumulador de timestep fijo (T4.2, capa pura): frame pacing (A2); advanceAccumulator es PURO ---
const TICK_TOL = 1e-9;

export function createAccumulator() {
  return Object.freeze({ carry: 0 });
}

export function advanceAccumulator(state, elapsed, maxTicks = MAX_TICKS_PER_FRAME) {
  if (state === null || typeof state !== 'object' || !Number.isFinite(state.carry)) {
    throw new Error(`advanceAccumulator: estado inválido: ${String(state)}`);
  }
  if (!Number.isInteger(maxTicks) || maxTicks < 1) {
    throw new RangeError(`advanceAccumulator: maxTicks debe ser entero >= 1 (recibido: ${String(maxTicks)})`);
  }
  const e = Number.isFinite(elapsed) && elapsed > 0 ? elapsed : 0;
  const total = state.carry + e;
  const exact = total / DT_SIM;
  const ticks = Math.min(Math.floor(exact + TICK_TOL), maxTicks);
  const carry = exact + TICK_TOL > maxTicks ? 0 : Math.max(0, total - ticks * DT_SIM);
  return Object.freeze({ ticks, carry });
}