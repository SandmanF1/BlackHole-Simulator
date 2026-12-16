// Harness de ejecución del oráculo (T1.10): composición pura y determinista de
// nave en órbita circular (r = 10M) + paquete de fotones con b derivado de la semilla.
// CAPA DE TEST (no producción): el sim real llega en T2.5 (src/sim.js); aquí se
// reproduce la composición mínima para el doble replay del oráculo.
//
// Paquete fotónico: b_i = B_CRIT·(0.7 + 1.3·u_i) con u_i ~ rng(streamState(seed,'photons')).
// Rango [0.7, 2.0]·b_crit = [3.64, 10.39]: cruza la frontera de captura b_crit (cobertura
// de ambos resultados) y se mantiene por debajo del límite de existencia de geodésicas
// entrantes desde r0 = 10M (b < √125 ≈ 11.18, fuera de él du² < 0 en rayFromB).
import * as g from '../src/physics/gravity.js';
import * as st from '../src/physics/state.js';
import { rngNext, streamState } from '../src/physics/rng.js';
import { M, RS, B_CRIT } from '../src/physics/config.js';

export const ORBIT_R = 10;        // radio de la órbita circular de la nave (M=1)
export const PHOTON_R0 = 10;      // radio de lanzamiento del paquete (misma órbita)
export const PACKET_SIZE = 50;    // fotones por paquete (CA de T1.10)
export const SHIP_DT = 1e-3;      // paso de la nave en el oráculo (unidad de tick)
export const RAY_DT = 0.01;       // paso de los fotones
export const RAY_MAX_STEPS = 400000;

// b de cada fotón del paquete, derivados del stream 'photons' de la semilla (A3).
export function photonBValues(seed, count = PACKET_SIZE) {
  let s = streamState(seed, 'photons');
  const bs = [];
  for (let i = 0; i < count; i++) {
    const r = rngNext(s);
    s = r.state;
    bs.push(B_CRIT * (0.7 + 1.3 * r.value));
  }
  return bs;
}

// Dirección geodésica (no recta) de un rayo con parámetro de impacto asintótico b
// lanzado entrante desde r0: primera integral de Binet (du/dφ)² = 1/b² − u² + 2Mu³.
// Idéntico al helper rayFromB de tests/gravity_photons.test.mjs. Exportado en
// T6.6 para el caso de frontera b = b_crit del oráculo.
export function rayFromB(r0, b) {
  const u0 = 1 / r0;
  const du = Math.sqrt(1 / (b * b) - u0 * u0 + 2 * M * u0 ** 3); // > 0: entrante
  return { pos: [r0, 0, 0], dir: [-b * du, b / r0, 0] };
}

// Nave en órbita circular r = ORBIT_R: v tangencial = L_circ/r (sin empuje).
export function shipOnCircularOrbit() {
  const L = g.shipCircularL(ORBIT_R, M);
  return [ORBIT_R, 0, 0, 0, L / ORBIT_R, 0];
}

// run(seed, ticks, opts): payload puro y determinista para el oráculo.
// opts.photons: tamaño del paquete (0 = lista vacía, frontera del CA).
// opts.dt: paso de la nave. opts.thrust: (tick) => vec3|null — empuje por tick
// (vuelos con input del oráculo T6.6; null = inercia). Los fotones se trazan
// una vez (geodésicas completas, independientes de ticks); la nave avanza
// ticks pasos de propagateShip.
export function run(seed, ticks, opts = {}) {
  const { photons = PACKET_SIZE, dt = SHIP_DT, thrust: thrustFn = null } = opts;
  if (thrustFn !== null && typeof thrustFn !== 'function') {
    throw new Error('run: opts.thrust debe ser función (tick) => vec3|null o null');
  }
  let state = st.transition(st.createState(seed, shipOnCircularOrbit()), 'start');
  for (let i = 0; i < ticks; i++) {
    const thrust = thrustFn === null ? null : thrustFn(i);
    const out = g.propagateShip(state.ship, dt, thrust, M, { horizonR: RS });
    if (out.captured) {
      state = st.transition({ ...state, ship: out.state }, 'capture');
      break;
    }
    state = Object.freeze({ ...state, tick: state.tick + 1, simTime: state.simTime + dt, ship: out.state });
  }
  const rays = [];
  for (const b of photonBValues(seed, photons)) {
    const { pos, dir } = rayFromB(PHOTON_R0, b);
    const t = g.tracePhotonRay(pos, dir, M, { dt: RAY_DT, maxSteps: RAY_MAX_STEPS });
    rays.push({ b, captured: t.captured, escaped: t.escaped, minR: t.minR, steps: t.steps });
  }
  return {
    seed,
    tick: state.tick,
    simTime: state.simTime,
    phase: state.phase,
    ship: [...state.ship],
    photons: rays,
  };
}