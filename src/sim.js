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
import { M, DT_SIM, RS, TIDAL_WARN_R, TIDAL_DESTROY_R, MAX_TICKS_PER_FRAME, CAPTURE_FLASH_TICKS } from './config.js';
import {
  createState,
  transition,
  PHASE_BOOT,
  PHASE_FLYING,
  PHASE_CAPTURED,
} from './state.js';
import { createShip, stepShip, shipConsumedEvent } from './ship.js';
import { gravRedshift, timeDilation, tidalMagnitude } from './observables.js';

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
    // captureTick: tick de la transición (una sola vez; el estado es inmutable y
    // el reinicio crea un sim nuevo). Lo consumen el decaimiento del flash
    // (captureFlashLevel, T5.3a) y el HUD (T5.3c).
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
// Campos (CA T2.6): r, v, z_grav, dilation, tidal, fuel, phase, missionTime, properTime.
// Anclas (órbita circular r = 10M, M = 1): z_grav = 1/√(1−r_s/r)−1, dilation = √(1−r_s/r)
// (observables estáticos de T1.8 evaluados en r de la nave), tidal = 2M/r³, v = L_circ/r.
// Convención de tiempos: el integrador parametriza por TIEMPO PROPIO (ancla: la captura
// radial de T2.3 coincide con la cicloidal de freeFallTau, τ propio, rel 2.2e-4), así que
// ship.time ES el tiempo propio de la nave y missionTime = state.simTime es el reloj de
// misión. En vuelo ambos acumulan el mismo dt (idénticos bit a bit); en el tick de muerte
// el reloj de misión se congela (convención del oráculo) mientras el tiempo propio cuenta
// el tick final: properTime = missionTime + dt.
// Dominio del horizonte: z_grav satura en HUD_Z_CLAMP (gravRedshift) y la dilatación
// estática se extiende por continuidad a 0 para r < r_s (timeDilation exige r ≥ r_s):
// la telemetría de una nave capturada nunca lanza ni produce NaN (T5.3 la mostrará).
export function telemetry(sim) {
  assertSimShape(sim, 'telemetry');
  const r = sim.obs.r;
  const v = Math.hypot(sim.ship.vel[0], sim.ship.vel[1], sim.ship.vel[2]);
  const dilation = r >= RS ? timeDilation(r, M) : 0;
  return Object.freeze({
    r,
    v,
    z_grav: gravRedshift(r, M),
    dilation,
    tidal: tidalMagnitude(r, M),
    fuel: sim.ship.fuel,
    phase: sim.state.phase,
    missionTime: sim.state.simTime,
    properTime: sim.ship.time,
  });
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
    telemetry: telemetry(sim),
    // captureTick: tick de la captura (-1 = nunca capturada; sentinel entero,
    // canonical-safe). El estado final vive aquí para HUD/render (T5.3).
    captureTick: sim.state.captureTick === undefined ? -1 : sim.state.captureTick,
  });
}

// Nivel del flash de captura (T5.3a): decaimiento lineal 1 → 0 en
// CAPTURE_FLASH_TICKS frames desde la captura, clamp [0,1]. Puro y determinista
// (frames = frames renderizados desde la captura, los cuenta main.js).
export function captureFlashLevel(frames) {
  if (!Number.isInteger(frames) || frames < 0) {
    throw new Error(`captureFlashLevel: frames debe ser entero >= 0, recibido: ${String(frames)}`);
  }
  const level = 1 - frames / CAPTURE_FLASH_TICKS;
  return level < 0 ? 0 : level > 1 ? 1 : level;
}

// --- Acumulador de timestep fijo (T4.2, capa pura) ---
// Frame pacing (A2): el runtime inyecta elapsed real; el acumulador lo trocea
// en ticks de DT_SIM. Estado {carry} en segundos; advanceAccumulator es PURO:
// devuelve un objeto NUEVO congelado {ticks, carry} y nunca muta la entrada.
// Semántica:
//   - elapsed no finito o negativo => 0 ticks (carry se conserva; frontera).
//   - ticks = floor((carry + elapsed) / DT_SIM + TICK_TOL), acotado a
//     [0, maxTicks]. TICK_TOL (segundos) absorbe la representación binaria de
//     múltiplos exactos de DT_SIM: sin él, p. ej. 3·(1/120)/(1/120) puede dar
//     2.999… y floor caería a 2.
//   - tope alcanzado con backlog restante => backlog descartado (carry = 0):
//     un frame largo no genera catch-up en slow-motion en frames posteriores.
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