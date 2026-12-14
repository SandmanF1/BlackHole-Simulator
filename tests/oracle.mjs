// Oráculo determinista (T1.10): casos reales de geodésicas — nave en órbita circular
// (r = 10M) + paquete de 50 fotones con b derivado de la semilla, a 3600 ticks.
// Contrato: doble replay con la misma semilla -> canonicalState idéntico (string + sha256);
// semillas distintas divergen. Invariantes y fronteras se añaden por tarea.
// Exit 0 solo si todo pasa. Nunca relajar este archivo sin aprobación explícita.
// Las reglas de canonicalize son las de src/state.js (canonicalState), verificadas
// equivalentes por tests/state.test.mjs; aquí se canonicaliza el payload completo.
import { createHash } from 'node:crypto';
import { run, shipOnCircularOrbit, PACKET_SIZE } from './harness.mjs';
import * as g from '../src/gravity.js';
import { M, DEFAULT_SEED } from '../src/config.js';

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
];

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
console.log(`oracle: ${CASES.length} casos, ${failed} fallos (T1.10: geodésicas nave+paquete)`);
process.exit(failed === 0 ? 0 : 1);
