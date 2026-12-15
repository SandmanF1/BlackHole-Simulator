// Estado de la nave: objeto dato puro + dinámica (capa pura A1); spawn con forma unificada de Darwin.
import { M, RS, FUEL_MAX_KG, THRUST_MAX, FUEL_BURN_RATE, SHIP_SPAWN_R, HULL_DAMAGE_RATE, TIDAL_WARN_R, TIDAL_DESTROY_R } from './config.js';
import { rngNext, streamState } from './rng.js';
import { propagateShip } from './gravity.js';
import { tidalWarning } from './observables.js';
import { assertUint32, assertPositiveM, assertFinite } from './checks.js';

// Orientación inicial: identidad 3x3 (la rota la capa de actitud, T4.x).
const IDENTITY_ORIENT = Object.freeze([
  Object.freeze([1, 0, 0]),
  Object.freeze([0, 1, 0]),
  Object.freeze([0, 0, 1]),
]);

// Rotación alrededor del eje x por el ángulo i (inclinación del plano orbital).
function rotX(v, i) {
  const c = Math.cos(i);
  const s = Math.sin(i);
  return [v[0], v[1] * c - v[2] * s, v[1] * s + v[2] * c];
}

// Crea la nave en órbita (periastro r, excentricidad e, inclinación i); determinista por semilla.
export function createShip(seed, opts = {}) {
  assertUint32(seed, 'seed');
  if (opts === null || typeof opts !== 'object') {
    throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
  }
  const { r = SHIP_SPAWN_R, e = 0, inclination = 0, atRest = false } = opts;
  assertFinite(r, 'r');
  assertFinite(e, 'e');
  assertFinite(inclination, 'inclination');
  if (r <= 0) throw new Error(`r debe ser > 0, recibido: ${r}`);
  if (e < 0) throw new Error(`e debe ser >= 0, recibido: ${e}`);
  if (inclination < 0 || inclination > Math.PI) {
    throw new Error(`inclination debe estar en [0, π], recibido: ${inclination}`);
  }
  if (typeof atRest !== 'boolean') {
    throw new Error(`opts.atRest debe ser booleano, recibido: ${String(atRest)}`);
  }
  if (atRest && e !== 0) {
    throw new Error(`opts.atRest (caída radial L=0) exige e = 0, recibido e = ${e}`);
  }
  // Fase azimutal del spawn: primer valor del stream 'ship' de la semilla.
  const { value: u } = rngNext(streamState(seed, 'ship'));
  const phi0 = 2 * Math.PI * u;
  const radial = [Math.cos(phi0), Math.sin(phi0), 0];
  let vel;
  if (atRest) {
    // Caída radial: spawn en reposo (L = 0; trayectoria cicloidal de freeFallTau).
    vel = [0, 0, 0];
  } else {
    const tangential = [-Math.sin(phi0), Math.cos(phi0), 0]; // sentido antihorario
    // Dominio de Darwin: p > M(3+e²) ⇔ L² > 0. En e=0 equivale a r > 3M.
    const p = r * (1 + e);
    const denom = p - M * (3 + e * e);
    if (denom <= 0) {
      throw new Error(`spawn sin geodésica: p = ${p} debe ser > M(3+e²) = ${M * (3 + e * e)} (L² <= 0)`);
    }
    const L2 = (p * p * M) / denom;
    const vTan = Math.sqrt(L2) / r; // en el periastro ṙ = 0: toda la velocidad es tangencial
    vel = [vTan * tangential[0], vTan * tangential[1], 0];
  }
  const pos = rotX([r * radial[0], r * radial[1], 0], inclination);
  vel = rotX(vel, inclination);
  return Object.freeze({
    pos: Object.freeze(pos),
    vel: Object.freeze(vel),
    orient: IDENTITY_ORIENT,
    fuel: FUEL_MAX_KG,
    thrust: 0,
    alive: true,
    time: 0, // tiempo propio acumulado τ (segundos de paso RK4; la integración es en τ)
    coordTime: 0, // tiempo coordenado de Schwarzschild t (dt/dτ = Ẽ/f, T14.7)
    lastSignal: null, // telemetría de la última señal; se rellena en la captura (T2.3)
    damage: 0, // daño estructural acumulado por mareas ∈ [0,1] (T2.4)
  });
}
// --- Propulsores: convención de eje corporal (ROS REP-103) ---
const THRUST_AXES = ['thrustForward', 'thrustLeft', 'thrustUp', 'brake'];

function assertCommands(commands) {
  if (commands === null || typeof commands !== 'object' || Array.isArray(commands)) {
    throw new Error(`commands debe ser un objeto, recibido: ${String(commands)}`);
  }
  for (const key of Object.keys(commands)) {
    if (!THRUST_AXES.includes(key)) {
      throw new Error(`comando desconocido: ${key} (válidos: ${THRUST_AXES.join(', ')})`);
    }
    const lv = commands[key];
    // T15.8a: ejes de empuje firmados [-1,1] (retro-empuje); brake sigue [0,1].
    const lo = key === 'brake' ? 0 : -1;
    if (typeof lv !== 'number' || !Number.isFinite(lv) || lv < lo || lv > 1) {
      throw new Error(`${key} debe ser un nivel finito en [${lo},1], recibido: ${String(lv)}`);
    }
  }
}

function assertOrient(orient) {
  if (!Array.isArray(orient) || orient.length !== 3) {
    throw new Error(`orient debe ser una matriz 3x3, recibido: ${String(orient)}`);
  }
  for (let i = 0; i < 3; i++) {
    if (!Array.isArray(orient[i]) || orient[i].length !== 3) {
      throw new Error(`orient[${i}] debe ser un vector de 3 números`);
    }
    for (let j = 0; j < 3; j++) {
      if (typeof orient[i][j] !== 'number' || !Number.isFinite(orient[i][j])) {
        throw new Error(`orient[${i}][${j}] no es finito: ${String(orient[i][j])}`);
      }
    }
  }
}

function assertShipState(ship) {
  if (ship === null || typeof ship !== 'object') {
    throw new Error(`ship debe ser un objeto, recibido: ${String(ship)}`);
  }
  for (const key of ['pos', 'vel']) {
    const v = ship[key];
    if (!Array.isArray(v) || v.length !== 3) {
      throw new Error(`ship.${key} debe ser un vector de 3 números`);
    }
    for (let i = 0; i < 3; i++) {
      if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) {
        throw new Error(`ship.${key}[${i}] no es finito: ${String(v[i])}`);
      }
    }
  }
  if (typeof ship.fuel !== 'number' || !Number.isFinite(ship.fuel) || ship.fuel < 0) {
    throw new Error(`ship.fuel debe ser finito y >= 0, recibido: ${String(ship.fuel)}`);
  }
  if (typeof ship.alive !== 'boolean') {
    throw new Error(`ship.alive debe ser booleano, recibido: ${String(ship.alive)}`);
  }
  if (typeof ship.time !== 'number' || !Number.isFinite(ship.time) || ship.time < 0) {
    throw new Error(`ship.time debe ser finito y >= 0, recibido: ${String(ship.time)}`);
  }
  if (typeof ship.coordTime !== 'number' || !Number.isFinite(ship.coordTime) || ship.coordTime < 0) {
    throw new Error(`ship.coordTime debe ser finito y >= 0, recibido: ${String(ship.coordTime)}`);
  }
  if (typeof ship.damage !== 'number' || !Number.isFinite(ship.damage) || ship.damage < 0 || ship.damage > 1) {
    throw new Error(`ship.damage debe ser finito en [0,1], recibido: ${String(ship.damage)}`);
  }
  if (ship.lastSignal !== null) {
    const ls = ship.lastSignal;
    if (ls === null || typeof ls !== 'object' || !Array.isArray(ls.pos) || ls.pos.length !== 3) {
      throw new Error(`ship.lastSignal debe ser null o {pos: vec3, r, time}`);
    }
    for (let i = 0; i < 3; i++) {
      if (typeof ls.pos[i] !== 'number' || !Number.isFinite(ls.pos[i])) {
        throw new Error(`ship.lastSignal.pos[${i}] no es finito: ${String(ls.pos[i])}`);
      }
    }
    if (typeof ls.r !== 'number' || !Number.isFinite(ls.r) || ls.r < 0) {
      throw new Error(`ship.lastSignal.r debe ser finito y >= 0, recibido: ${String(ls.r)}`);
    }
    if (typeof ls.time !== 'number' || !Number.isFinite(ls.time) || ls.time < 0) {
      throw new Error(`ship.lastSignal.time debe ser finito y >= 0, recibido: ${String(ls.time)}`);
    }
  }
  assertOrient(ship.orient);
}

// Columna j de la matriz de orientación (dirección mundo del eje j local).
function orientColumn(orient, j) {
  return [orient[0][j], orient[1][j], orient[2][j]];
}

// Aceleración de empuje en coordenadas del mundo para un frame de comandos.
// Superposición lineal de los 3 ejes + brake (−nivel·THRUST_MAX·v̂, congelada en v
// durante el tick; sin dirección si |v| = 0). PURE: no toca combustible.
export function shipThrustAccel(commands, orient, v) {
  assertCommands(commands);
  assertOrient(orient);
  if (!Array.isArray(v) || v.length !== 3) {
    throw new Error(`v debe ser un vector de 3 números`);
  }
  for (let i = 0; i < 3; i++) {
    if (typeof v[i] !== 'number' || !Number.isFinite(v[i])) {
      throw new Error(`v[${i}] no es finito: ${String(v[i])}`);
    }
  }
  const a = [0, 0, 0];
  const levels = [commands.thrustForward ?? 0, commands.thrustLeft ?? 0, commands.thrustUp ?? 0];
  for (let j = 0; j < 3; j++) {
    const col = orientColumn(orient, j);
    const k = THRUST_MAX * levels[j];
    a[0] += k * col[0];
    a[1] += k * col[1];
    a[2] += k * col[2];
  }
  const brake = commands.brake ?? 0;
  if (brake > 0) {
    const speed = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
    if (speed > 0) {
      const k = (THRUST_MAX * brake) / speed;
      a[0] -= k * v[0];
      a[1] -= k * v[1];
      a[2] -= k * v[2];
    }
  }
  return a;
}

// --- Un tick de la nave: RK4 + empuje del frame + combustible + captura/daño de mareas ---
// orientOverride (T15.8b): base de empuje alternativa (p. ej. la mirada de la cámara);
// null => usa ship.orient (camino por defecto intacto).
export function stepShip(ship, dt, commands, M, opts = {}, orientOverride = null) {
  assertShipState(ship);
  assertPositiveM(M);
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt > 0)) {
    throw new Error(`dt debe ser finito y > 0, recibido: ${String(dt)}`);
  }
  if (opts === null || typeof opts !== 'object') {
    throw new Error(`opts debe ser un objeto, recibido: ${String(opts)}`);
  }
  const { horizonR = RS, tidal = false, warnR = TIDAL_WARN_R, destroyR = TIDAL_DESTROY_R } = opts;
  if (horizonR !== null && !(typeof horizonR === 'number' && Number.isFinite(horizonR) && horizonR > 0)) {
    throw new Error(`horizonR debe ser finito y > 0 o null, recibido: ${String(horizonR)}`);
  }
  if (typeof tidal !== 'boolean') {
    throw new Error(`opts.tidal debe ser booleano, recibido: ${String(tidal)}`);
  }
  if (tidal) {
    for (const [name, value] of [['warnR', warnR], ['destroyR', destroyR]]) {
      if (!(typeof value === 'number' && Number.isFinite(value) && value > 0)) {
        throw new Error(`opts.${name} debe ser finito y > 0, recibido: ${String(value)}`);
      }
    }
    if (destroyR >= warnR) {
      throw new Error(`opts de marea exigen destroyR < warnR, recibido destroyR = ${destroyR}, warnR = ${warnR}`);
    }
  }
  // Nave muerta: no-op de identidad (la última señal se preserva intacta).
  if (ship.alive !== true) return ship;
  const orient = orientOverride === null ? ship.orient : orientOverride;
  const a = ship.fuel > 0 ? shipThrustAccel(commands, orient, ship.vel) : [0, 0, 0];
  const out = propagateShip(
    [ship.pos[0], ship.pos[1], ship.pos[2], ship.vel[0], ship.vel[1], ship.vel[2]],
    dt,
    a,
    M,
    { horizonR },
  );
  const aMag = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]) / THRUST_MAX;
  const fuel = Math.max(0, ship.fuel - FUEL_BURN_RATE * aMag * dt);
  const time = ship.time + dt;
  const coordTime = ship.coordTime + out.state[6]; // dt/dτ = Ẽ/f acumulado (T14.7)
  const pos = Object.freeze([out.state[0], out.state[1], out.state[2]]);
  const vel = Object.freeze([out.state[3], out.state[4], out.state[5]]);
  const rNew = Math.hypot(pos[0], pos[1], pos[2]);
  let { damage } = ship;
  let lastSignal = ship.lastSignal;
  let alive = true;
  if (tidal) {
    const w = tidalWarning(rNew, M, { warnR, destroyR });
    if (rNew < destroyR || damage + HULL_DAMAGE_RATE * w * dt >= 1) {
      alive = false;
      damage = 1;
      if (lastSignal === null) lastSignal = Object.freeze({ pos, r: rNew, time });
    } else {
      damage += HULL_DAMAGE_RATE * w * dt;
    }
  }
  if (alive && out.captured) {
    return Object.freeze({
      ...ship,
      pos,
      vel,
      fuel,
      thrust: aMag,
      time,
      coordTime,
      damage,
      alive: false,
      lastSignal: Object.freeze({ pos, r: rNew, time }),
    });
  }
  return Object.freeze({ ...ship, pos, vel, fuel, thrust: aMag, time, coordTime, damage, alive, lastSignal });
}

// Evento de captura ship_consumed (solo transición alive true->false; 1x por vida).
export function shipConsumedEvent(prev, next) {
  if (prev === next) return null;
  return prev.alive === true && next.alive === false ? 'ship_consumed' : null;
}
