// Oráculo determinista (T1.10, ampliado T6.6): casos reales de geodésicas — nave
// en órbita circular (r = 10M) + paquete de fotones con b derivado de la semilla,
// a 3600 ticks; barrido de ≥ 200 casos semillados (geodésicas + vuelos con input
// semeado), invariantes universales por payload, idempotencia de captura a nivel
// sim.js y fronteras exactas (r = r_s, b = b_crit, dominio r > 3M).
// Contrato: doble replay con la misma semilla -> canonicalState idéntico (string + sha256);
// semillas distintas divergen. Exit 0 solo si todo pasa. Nunca relajar este archivo sin
// aprobación explícita. Las reglas de canonicalize son las de src/state.js
// (canonicalState), verificadas equivalentes por tests/state.test.mjs; aquí se
// canonicaliza el payload completo.
import { createHash } from 'node:crypto';
import {
  run, shipOnCircularOrbit, PACKET_SIZE, rayFromB,
  PHOTON_R0, RAY_DT, RAY_MAX_STEPS, SHIP_DT,
} from './harness.mjs';
import * as g from '../src/physics/gravity.js';
import { createSim, stepSim } from '../src/physics/sim.js';
import { streamState, rngNext, deriveSeed } from '../src/physics/rng.js';
import { M, RS, B_CRIT, PHOTON_SPHERE, DEFAULT_SEED } from '../src/physics/config.js';

// Serialización canónica: claves ordenadas, números exactos, -0 -> 0, NaN/Infinity abortan.
export function canonicalize(value, path = '$') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (Number.isNaN(value)) throw new Error(`NaN en ${path}`);
    if (!Number.isFinite(value)) throw new Error(`Infinity en ${path}`);
    return JSON.stringify(Object.is(value, -0) ? 0 : value);
  }
  if (Array.isArray(value)) return `[${value.map((v, i) => canonicalize(v, `${path}[${i}]`)).join(',')}]`;
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k], `${path}.${k}`)}`).join(',')}}`;
  }
  throw new Error(`tipo no serializable (${typeof value}) en ${path}`);
}

export function canonicalHash(str) {
  return createHash('sha256').update(str).digest('hex');
}

// Estructura de doble replay: run(seed, ticks) debe devolver un estado serializable puro.
// run es inyectable (tests/oráculo la recibe por parámetro); sin run no hay casos.
export function doubleReplay(run, seed, ticks) {
  const a = canonicalize(run(seed, ticks));
  const b = canonicalize(run(seed, ticks));
  if (a !== b) throw new Error(`doble replay divergió (seed=${seed}, ticks=${ticks})`);
  return { canonical: a, hash: canonicalHash(a) };
}

// Invariantes universales del payload del harness (T6.6): sin NaN/Infinity
// (gate de canonicalize con ruta), resultado ÚNICO por fotón (captured XOR
// escaped — sin fantasmas ni contradicciones = sin entidades muertas
// residuales), minR finito >= 0, steps entero >= 0, componentes de nave
// finitas, r >= 0, fase conocida y consistencia tick/simTime: en 'flying'
// se completaron los ticks pedidos; la captura es absorbente (tick y
// simTime congelados por debajo de lo pedido — convención del harness).
function checkPayload(p, { photons = null, ticks = null } = {}) {
  canonicalize(p);
  if (photons !== null && p.photons.length !== photons) {
    throw new Error(`paquete de ${p.photons.length} != ${photons} (seed=${p.seed})`);
  }
  for (const ray of p.photons) {
    if (ray.captured === ray.escaped) {
      throw new Error(`fantasma/contradicción: captured=${ray.captured} escaped=${ray.escaped} en b=${ray.b}`);
    }
    if (!Number.isFinite(ray.minR) || ray.minR < 0) {
      throw new Error(`minR inválido: ${ray.minR} en b=${ray.b}`);
    }
    if (!Number.isInteger(ray.steps) || ray.steps < 0) {
      throw new Error(`steps inválido: ${ray.steps} en b=${ray.b}`);
    }
  }
  for (const c of p.ship) {
    if (!Number.isFinite(c)) throw new Error(`componente de nave no finito: ${c} (seed=${p.seed})`);
  }
  const r = Math.hypot(p.ship[0], p.ship[1], p.ship[2]);
  if (!(r >= 0) || !Number.isFinite(r)) throw new Error(`radio de nave inválido: ${r}`);
  if (p.phase !== 'flying' && p.phase !== 'captured') {
    throw new Error(`fase desconocida: ${p.phase}`);
  }
  if (ticks !== null) {
    if (p.phase === 'flying' && p.tick !== ticks) {
      throw new Error(`flying con tick=${p.tick}, esperados ${ticks} (seed=${p.seed})`);
    }
    if (p.phase === 'captured' && p.tick >= ticks) {
      throw new Error(`captured con tick=${p.tick} >= ${ticks}: la captura debe congelar el tick`);
    }
    if (Math.abs(p.simTime - p.tick * SHIP_DT) > 1e-9) {
      throw new Error(`simTime=${p.simTime} inconsistente con tick·dt (tick=${p.tick})`);
    }
  }
}

// Empuje semeado para vuelos con input (A3): dirección aleatoria nueva cada
// THRUST_HOLD ticks, magnitud constante THRUST_AMP (comparable a la gravedad
// local M/r² ≈ 0.01 en r = 10M). Vector unitario desde el cubo [-1,1)³
// (degenerado cero => +x). Determinista por semilla: stream 'thrust'.
const THRUST_HOLD = 30;
const THRUST_AMP = 0.005;
function seededThrust(seed) {
  let s = streamState(seed, 'thrust');
  let dir = [1, 0, 0];
  let hold = 0;
  return () => {
    if (hold <= 0) {
      const v = [0, 0, 0];
      for (let k = 0; k < 3; k++) {
        const r = rngNext(s);
        s = r.state;
        v[k] = r.value * 2 - 1;
      }
      const n = Math.hypot(v[0], v[1], v[2]);
      dir = n === 0 ? [1, 0, 0] : [v[0] / n, v[1] / n, v[2] / n];
      hold = THRUST_HOLD;
    }
    hold -= 1;
    return [dir[0] * THRUST_AMP, dir[1] * THRUST_AMP, dir[2] * THRUST_AMP];
  };
}

// expectThrows local (estilo oracle: errores planos con mensaje explícito).
function expectThrows(fn, re, label) {
  try {
    fn();
  } catch (err) {
    if (re.test(err.message)) return;
    throw new Error(`${label}: mensaje inesperado: ${err.message}`);
  }
  throw new Error(`${label}: no lanzó ${re}`);
}

// Conservación de L y Ẽ en vuelo inercial (sin empuje, T6.6): la nave parte de
// la órbita circular del harness; ambas constantes se preservan a 1e-10 relativo
// (RK4 dt=1e-3, mismo ancla que el caso 'invariants' de T1.10). NO aplica a
// vuelos con empuje: ahí la energía entra por el controlador.
function checkConservation(p) {
  const s0 = shipOnCircularOrbit();
  const p0 = [s0[0], s0[1], s0[2]];
  const v0 = [s0[3], s0[4], s0[5]];
  const p1 = [p.ship[0], p.ship[1], p.ship[2]];
  const v1 = [p.ship[3], p.ship[4], p.ship[5]];
  const L0 = g.shipAngMom(p0, v0);
  const L1 = g.shipAngMom(p1, v1);
  const E0 = g.shipEnergy(p0, v0, L0, M);
  const E1 = g.shipEnergy(p1, v1, L1, M);
  if (Math.abs(L1 - L0) / L0 > 1e-10) {
    throw new Error(`L no conservada: ${L0} -> ${L1} (seed=${p.seed})`);
  }
  if (Math.abs(E1 - E0) / E0 > 1e-10) {
    throw new Error(`E no conservada: ${E0} -> ${E1} (seed=${p.seed})`);
  }
}

// Casos del oráculo (T1.10: geodésicas — nave en órbita + paquete de fotones).
const CASES = [
  {
    // Doble replay mismo seed: string idéntico + sha256 estable + consistencia con canonicalize.
    id: 'replay-3600',
    run: () => {
      const { canonical, hash } = doubleReplay(run, DEFAULT_SEED, 3600);
      if (canonicalize(run(DEFAULT_SEED, 3600)) !== canonical) {
        throw new Error('canonicalize(run) inconsistente con doubleReplay');
      }
      if (hash !== canonicalHash(canonical)) throw new Error('hash != sha256(canonical)');
      if (!canonical.includes('"phase":"flying"')) throw new Error('fase final inesperada');
    },
  },
  {
    // Semillas distintas deben divergir (rngState + b del paquete dependen de la semilla).
    id: 'divergence',
    run: () => {
      const a = canonicalize(run(DEFAULT_SEED, 3600));
      const b = canonicalize(run((DEFAULT_SEED + 1) >>> 0, 3600));
      if (a === b) throw new Error('semillas distintas no divergen');
    },
  },
  {
    // Invariantes sobre el payload: sin NaN/Infinity (gate de canonicalize), fotones con
    // resultado único (captured !== escaped cubre contradicción e indeterminado = fantasma),
    // cobertura del paquete, minR >= 0, radio de nave finito, fase/tick correctos y
    // conservación de L y Ẽ de la nave sin empuje.
    id: 'invariants',
    run: () => {
      const p = run(DEFAULT_SEED, 3600);
      canonicalize(p); // gate: NaN/Infinity abortan con ruta
      let nCap = 0;
      let nEsc = 0;
      for (const ray of p.photons) {
        if (ray.captured === ray.escaped) {
          throw new Error(`fantasma/contradicción: captured=${ray.captured} escaped=${ray.escaped} en b=${ray.b}`);
        }
        if (!Number.isFinite(ray.minR) || ray.minR < 0) {
          throw new Error(`minR inválido: ${ray.minR} en b=${ray.b}`);
        }
        if (ray.captured) nCap += 1;
        else nEsc += 1;
      }
      if (p.photons.length !== PACKET_SIZE) throw new Error(`paquete de ${p.photons.length} != ${PACKET_SIZE}`);
      if (nCap === 0 || nEsc === 0) throw new Error(`paquete sin cobertura: ${nCap} capturados, ${nEsc} escapados`);
      for (const c of p.ship) {
        if (!Number.isFinite(c)) throw new Error(`componente de nave no finito: ${c}`);
      }
      const r = Math.hypot(p.ship[0], p.ship[1], p.ship[2]);
      if (!(r >= 0) || !Number.isFinite(r)) throw new Error(`radio de nave inválido: ${r}`);
      if (p.phase !== 'flying') throw new Error(`fase inesperada: ${p.phase}`);
      if (p.tick !== 3600) throw new Error(`tick = ${p.tick}`);
      // Conservación de L y Ẽ (constantes del movimiento sin empuje).
      const s0 = shipOnCircularOrbit();
      const p0 = [s0[0], s0[1], s0[2]];
      const v0 = [s0[3], s0[4], s0[5]];
      const p1 = [p.ship[0], p.ship[1], p.ship[2]];
      const v1 = [p.ship[3], p.ship[4], p.ship[5]];
      const L0 = g.shipAngMom(p0, v0);
      const L1 = g.shipAngMom(p1, v1);
      const E0 = g.shipEnergy(p0, v0, L0, M);
      const E1 = g.shipEnergy(p1, v1, L1, M);
      if (Math.abs(L1 - L0) / L0 > 1e-10) throw new Error(`L no conservada: ${L0} -> ${L1}`);
      if (Math.abs(E1 - E0) / E0 > 1e-10) throw new Error(`E no conservada: ${E0} -> ${E1}`);
    },
  },
  {
    // Frontera ticks = 0: la nave no se mueve (igualdad estricta), simTime = 0,
    // el paquete se traza igual (las geodésicas son independientes de los ticks).
    id: 'boundary-ticks0',
    run: () => {
      const { canonical } = doubleReplay(run, DEFAULT_SEED, 0);
      const p = run(DEFAULT_SEED, 0);
      if (p.tick !== 0 || p.simTime !== 0) throw new Error(`ticks=0: tick=${p.tick} simTime=${p.simTime}`);
      const s0 = shipOnCircularOrbit();
      for (let i = 0; i < 6; i++) {
        if (p.ship[i] !== s0[i]) throw new Error(`ticks=0 movió la nave en ship[${i}]`);
      }
      if (p.photons.length !== PACKET_SIZE) throw new Error('el paquete debe trazarse igual con ticks=0');
      if (canonical !== canonicalize(p)) throw new Error('canonical inconsistente en ticks=0');
    },
  },
  {
    // Frontera lista vacía: paquete de 0 fotones serializa como [] y sigue determinista.
    id: 'boundary-empty-packet',
    run: () => {
      const p = run(DEFAULT_SEED, 100, { photons: 0 });
      if (!Array.isArray(p.photons) || p.photons.length !== 0) throw new Error('lista de fotones no vacía');
      if (!canonicalize(p).includes('"photons":[]')) throw new Error('lista vacía no serializa como []');
      doubleReplay((seed, ticks) => run(seed, ticks, { photons: 0 }), DEFAULT_SEED, 100);
    },
  },

  // --- T6.6: barridos semillados (CA: >= 200 casos en total) ---
  {
    // 100 geodésicas semilladas: semillas derivadas únicas (stream 'sweep-geo-i'),
    // payload completo bajo invariantes universales (checkPayload).
    id: 'sweep-geodesics-100',
    seeds: 100,
    run: () => {
      const seen = new Set();
      for (let i = 0; i < 100; i++) {
        const seed = deriveSeed(DEFAULT_SEED, `sweep-geo-${i}`);
        if (seen.has(seed)) throw new Error(`semilla duplicada en sweep geo: ${seed}`);
        seen.add(seed);
        const p = run(seed, 360, { photons: 2 });
        checkPayload(p, { photons: 2, ticks: 360 });
        checkConservation(p); // vuelo inercial: L y Ẽ preservadas
      }
    },
  },
  {
    // 100 vuelos con input semillados: empuje seededThrust (A3, stream 'thrust'),
    // paquete vacío (la Frontera de lista vacía ya se prueba arriba), mismos
    // invariantes universales; la captura bajo empuje es absorbente si ocurre.
    id: 'sweep-input-flights-100',
    seeds: 100,
    run: () => {
      const seen = new Set();
      for (let i = 0; i < 100; i++) {
        const seed = deriveSeed(DEFAULT_SEED, `sweep-input-${i}`);
        if (seen.has(seed)) throw new Error(`semilla duplicada en sweep input: ${seed}`);
        seen.add(seed);
        checkPayload(
          run(seed, 720, { photons: 0, thrust: seededThrust(seed) }),
          { photons: 0, ticks: 720 },
        );
      }
    },
  },
  {
    // Doble replay sobre subconjunto no trivial (string canónico + sha256
    // estable): 8 geodésicas + 4 vuelos con input del barrido.
    id: 'sweep-replay-subset',
    seeds: 12,
    run: () => {
      for (let i = 0; i < 8; i++) {
        const seed = deriveSeed(DEFAULT_SEED, `sweep-geo-${i}`);
        const { canonical, hash } = doubleReplay((s, t) => run(s, t, { photons: 2 }), seed, 360);
        if (hash !== canonicalHash(canonical)) throw new Error(`hash != sha256(canonical) seed=${seed}`);
      }
      for (let i = 0; i < 4; i++) {
        const seed = deriveSeed(DEFAULT_SEED, `sweep-input-${i}`);
        const { canonical, hash } = doubleReplay(
          (s, t) => run(s, t, { photons: 0, thrust: seededThrust(s) }), seed, 720,
        );
        if (hash !== canonicalHash(canonical)) throw new Error(`hash != sha256(canonical) seed=${seed}`);
      }
    },
  },
  {
    // Idempotencia de captura (T6.6, nivel sim.js): caída radial (atRest, L=0)
    // desde 20M. El evento 'ship_consumed' se emite EXACTAMENTE 1× por vida;
    // tras la captura stepSim es no-op de identidad: sin re-emisión, sin
    // mutación, tick/captureTick congelados y el estado conserva identidad de
    // referencia (contrato del paso 5 de stepSim). Sin entidades muertas
    // residuales.
    id: 'capture-idempotency',
    run: () => {
      let sim = createSim(DEFAULT_SEED, { atRest: true, r: 20 });
      sim = stepSim(sim, { commands: {}, phaseCommand: 'start' });
      let consumed = 0;
      let ticks = 0;
      while (sim.state.phase !== 'captured' && ticks < 200000) {
        sim = stepSim(sim, { commands: {} });
        for (const ev of sim.events) {
          if (ev === 'ship_consumed') consumed += 1;
        }
        ticks += 1;
      }
      if (sim.state.phase !== 'captured') {
        throw new Error(`caída radial desde 20M no capturada en ${ticks} ticks`);
      }
      if (consumed !== 1) throw new Error(`ship_consumed emitido ${consumed}× (debe ser exactamente 1)`);
      const captureTick = sim.state.captureTick;
      if (!Number.isInteger(captureTick) || captureTick < 0) {
        throw new Error(`captureTick inválido: ${captureTick}`);
      }
      const frozenState = sim.state;
      for (let i = 0; i < 50; i++) {
        sim = stepSim(sim, { commands: {} });
        if (sim.state !== frozenState) throw new Error('estado mutado/recreado tras la captura');
        if (sim.state.captureTick !== captureTick) throw new Error('captureTick se movió tras la captura');
        if (sim.events.length !== 0) throw new Error(`evento re-emitido tras la captura: ${sim.events}`);
      }
      if (sim.state.tick !== captureTick) {
        throw new Error(`tick=${sim.state.tick} != captureTick=${captureTick} (deben congelarse juntos)`);
      }
    },
  },
  {
    // Frontera exacta r = r_s (T6.6): nave sobre el horizonte con v = 0 =>
    // captura en el primer paso (contrato rl <= horizonR), determinista y
    // finita. Inmediatamente fuera (r_s + 1e-6): NO capturada en el primer
    // paso (la frontera no está invertida) y capturada pocos ticks después.
    id: 'corner-horizon',
    run: () => {
      const atHorizon = [RS, 0, 0, 0, 0, 0];
      const a = g.propagateShip(atHorizon, SHIP_DT, null, M, { horizonR: RS });
      const b = g.propagateShip(atHorizon, SHIP_DT, null, M, { horizonR: RS });
      if (!a.captured) throw new Error('nave en r=r_s sin captura (contrato rl <= horizonR)');
      if (canonicalize(a.state) !== canonicalize(b.state)) {
        throw new Error('no determinismo en r=r_s');
      }
      for (const c of a.state) {
        if (!Number.isFinite(c)) throw new Error(`componente no finito en r=r_s: ${c}`);
      }
      const near = [RS + 1e-6, 0, 0, 0, 0, 0];
      const n0 = g.propagateShip(near, SHIP_DT, null, M, { horizonR: RS });
      if (n0.captured) throw new Error('r=r_s+1e-6 capturada en el primer paso (frontera invertida)');
      let s = n0.state;
      let captured = false;
      for (let i = 0; i < 10000 && !captured; i++) {
        const o = g.propagateShip(s, SHIP_DT, null, M, { horizonR: RS });
        s = o.state;
        captured = o.captured;
      }
      if (!captured) throw new Error('r=r_s+1e-6 no capturada en 10k pasos');
      for (const c of s) {
        if (!Number.isFinite(c)) throw new Error(`componente no finito durante la caída: ${c}`);
      }
    },
  },
  {
    // Frontera exacta b = b_crit (T6.6): fotón crítico. Resultado ÚNICO,
    // determinista (canonicalize estricto) y minR anclado a la esfera de
    // fotones — el rayo crítico asymptota a r = 3M (ancla física de la
    // captura; medido 3.000005). Vecindad b_crit·(1±1e-9): resultado único
    // + determinismo (los lados captura/escapa con eps mayor ya están
    // anclados en tests/gravity_photons.test.mjs — no se duplica el ancla).
    id: 'corner-bcrit',
    run: () => {
      const trace = (b) => {
        const { pos, dir } = rayFromB(PHOTON_R0, b);
        return g.tracePhotonRay(pos, dir, M, { dt: RAY_DT, maxSteps: RAY_MAX_STEPS });
      };
      const a = trace(B_CRIT);
      if (canonicalize(a) !== canonicalize(trace(B_CRIT))) {
        throw new Error('b_crit no determinista');
      }
      if (a.captured === a.escaped) {
        throw new Error(`fantasma/contradicción en b_crit: captured=${a.captured} escaped=${a.escaped}`);
      }
      if (!(Number.isFinite(a.minR) && a.minR >= 0)) throw new Error(`minR inválido en b_crit: ${a.minR}`);
      if (Math.abs(a.minR - PHOTON_SPHERE) >= 0.01) {
        throw new Error(`minR=${a.minR} en b_crit sin anclar a la esfera de fotones (3M ± 0.01)`);
      }
      for (const f of [1 - 1e-9, 1 + 1e-9]) {
        const t1 = trace(B_CRIT * f);
        if (canonicalize(t1) !== canonicalize(trace(B_CRIT * f))) {
          throw new Error(`b_crit·${f} no determinista`);
        }
        if (t1.captured === t1.escaped) throw new Error(`fantasma en b_crit·${f}`);
        if (!(Number.isFinite(t1.minR) && t1.minR >= 0)) {
          throw new Error(`minR inválido en b_crit·${f}: ${t1.minR}`);
        }
      }
    },
  },
  {
    // Frontera de dominio de órbitas circulares (T6.6): r = 3M (esfera de
    // fotones) y por debajo deben abortar — no existen circulares temporales
    // en o por dentro de la esfera de fotones (L_circ diverge en r -> 3M+).
    // Justo fuera: finita y positiva.
    id: 'corner-photon-sphere-domain',
    run: () => {
      expectThrows(() => g.shipCircularL(PHOTON_SPHERE, M), /r > 3M/, 'r = 3M');
      expectThrows(() => g.shipCircularL(PHOTON_SPHERE - 1e-9, M), /r > 3M/, 'r < 3M');
      const L = g.shipCircularL(PHOTON_SPHERE + 1e-6, M);
      if (!Number.isFinite(L) || !(L > 0)) throw new Error(`L_circ(3M+1e-6) inválido: ${L}`);
    },
  },
];

// CA T6.6: el oráculo se niega a correr en verde con menos de 200 casos
// semillados declarados (el barrido los cuenta; los fijos no aportan seeds).
const SEEDED_CASES = CASES.reduce((acc, c) => acc + (c.seeds ?? 0), 0);
if (SEEDED_CASES < 200) {
  console.error(`oracle: contrato T6.6 violado — ${SEEDED_CASES} casos semillados < 200`);
  process.exit(1);
}

let failed = 0;
for (const c of CASES) {
  try {
    c.run();
    console.log(`ok   oracle/${c.id}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL oracle/${c.id}: ${(err && err.message) || err}`);
  }
}
console.log(
  `oracle: ${CASES.length} casos (${SEEDED_CASES} semillados), ${failed} fallos`
  + ' (T6.6: sweep + invariantes + fronteras + idempotencia de captura)',
);
process.exit(failed === 0 ? 0 : 1);
