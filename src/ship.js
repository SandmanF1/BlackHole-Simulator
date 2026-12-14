// Estado de la nave (T2.1 spawn, T2.2 propulsores): objeto dato puro + dinámica.
// CAPA PURA (A1): sin DOM; la geodésica temporal la integra propagateShip (T1.6),
// que este módulo reutiliza para los ticks con empuje.
//
// Spawn: punto de periastro a radio r con excentricidad e e inclinación orbital i,
// fase azimutal φ0 derivada de la semilla (stream 'ship', A3). Forma unificada de
// Darwin para el momento angular específico (M general):
//   p = r·(1+e),  L² = p²·M / (p − M·(3+e²))
// que en e=0 reduce exactamente a la circular temporal L_circ² = M·r²/(r−3M).
// Dominio físico: r > 0, e ≥ 0, i ∈ [0, π] y p > M·(3+e²) (garantiza L² > 0; incluye
// circulares, elípticas e hiperbólicas ligadas/no ligadas con periastro válido).
import { M, RS, FUEL_MAX_KG, THRUST_MAX, FUEL_BURN_RATE, SHIP_SPAWN_R, HULL_DAMAGE_RATE, TIDAL_WARN_R, TIDAL_DESTROY_R } from './config.js';
import { rngNext, streamState } from './rng.js';
import { propagateShip } from './gravity.js';
import { tidalWarning } from './observables.js';

const UINT32_MAX = 0xFFFFFFFF;

function assertPositiveM(Mass) {
  if (!(typeof Mass === 'number' && Number.isFinite(Mass) && Mass > 0)) {
    throw new Error(`M debe ser finita y > 0, recibido: ${String(Mass)}`);
  }
}

// Orientación inicial: matriz de rotación identidad 3x3 (sin ambigüedad de sign,
// a diferencia de un cuaternión). La rota la capa de actitud (T4.x), no los propulsores.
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
    // Caída radial (T5.1): spawn en reposo, L = 0; la geodésica de Darwin
    // (p/L) no aplica — la trayectoria es la cicloidal de freeFallTau.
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
    time: 0, // tiempo de misión acumulado (segundos de paso RK4)
    lastSignal: null, // telemetría de la última señal; se rellena en la captura (T2.3)
    damage: 0, // daño estructural acumulado por mareas ∈ [0,1] (T2.4)
  });
}
// --- Propulsores (T2.2, parte 2) ---
// Convención de eje corporal (ROS REP-103): +x = adelante, +y = izquierda, +z = arriba.
// `orient` mapea local->mundo (world = R·local), así que las direcciones mundo son
// las COLUMNAS de R. Comandos abstractos: niveles ∈ [0,1] (la capa T4.1 traduce teclas
// a niveles); ausente = 0. `brake` frena en sentido opuesto a la velocidad actual.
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
    if (typeof lv !== 'number' || !Number.isFinite(lv) || lv < 0 || lv > 1) {
      throw new Error(`${key} debe ser un nivel finito en [0,1], recibido: ${String(lv)}`);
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

// Un tick de la nave: RK4 de la geodésica temporal (propagateShip, L instantáneo por
// paso) + empuje constante del frame + consumo de combustible.
// Combustible: burn = FUEL_BURN_RATE·(|a_empuje|/THRUST_MAX)·dt (empuje total de un
// eje = 1 kg/s, coherente con config); se aplica el empuje completo si hay algo de
// combustible al inicio del tick y el resultado se trunca a 0 (nunca negativo).
// Sin combustible el empuje es no-op. El umbral de combustible se evalúa al inicio
// del tick; la dirección del brake se congela en v del inicio (error O(dt²),
// consistente con el paso fijo).
// Captura (T2.3): si el estado integrado cruza r <= opts.horizonR (default RS),
// alive pasa a false y se graba lastSignal = {pos, r, time} del tick de captura;
// a partir de ahí la nave queda CONGELADA (stepShip devuelve el mismo objeto:
// la última señal es telemetría final y el bucle del sim sigue corriendo sin errores).
// Daño estructural por mareas (T2.4, opt-in `opts.tidal`): damage += HULL_DAMAGE_RATE·
// tidalWarning(r)·dt; destrucción instantánea si r < opts.destroyR (default
// TIDAL_DESTROY_R) o si damage >= 1. La destrucción por mareas TIENE PRECEDENCIA
// sobre la captura del horizonte: destroyR (1.2·RS) > RS, así que toda trayectoria
// que alcanza r <= horizonR con tidal activo cruzó antes r < destroyR (en un tick
// previo —ya destruida— o a mitad del tick actual). Umbrales configurables
// (opts.warnR/opts.destroyR, CA T2.4); con tidal inactivo (default) damage queda
// intacto y la captura se comporta exactamente como en T2.3.
// Devuelve una nave NUEVA congelada; `thrust` = |a_empuje|/THRUST_MAX (0 si no hay).
export function stepShip(ship, dt, commands, M, opts = {}) {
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
  const a = ship.fuel > 0 ? shipThrustAccel(commands, ship.orient, ship.vel) : [0, 0, 0];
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
      damage,
      alive: false,
      lastSignal: Object.freeze({ pos, r: rNew, time }),
    });
  }
  return Object.freeze({ ...ship, pos, vel, fuel, thrust: aMag, time, damage, alive, lastSignal });
}

// Evento de captura `ship_consumed`: se emite SOLO en la transición alive true->false
// (garantiza 1× por vida de la nave: tras la captura stepShip es no-op de identidad
// y prev === next). Pure: no muta ni depende del reloj.
export function shipConsumedEvent(prev, next) {
  if (prev === next) return null;
  return prev.alive === true && next.alive === false ? 'ship_consumed' : null;
}
