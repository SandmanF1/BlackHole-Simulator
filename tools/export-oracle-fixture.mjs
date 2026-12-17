#!/usr/bin/env node
// Exporta el fixture determinista tests/fixtures/oracle-v1.json con los 12 casos
// y 212 semillas de tests/oracle.mjs para validación cruzada en Rust (R1).
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  run, shipOnCircularOrbit, PACKET_SIZE, rayFromB,
  ORBIT_R, PHOTON_R0, RAY_DT, RAY_MAX_STEPS, SHIP_DT,
} from '../tests/harness.mjs';
import * as g from '../src/physics/gravity.js';
import { createSim, stepSim } from '../src/physics/sim.js';
import { streamState, rngNext, deriveSeed } from '../src/physics/rng.js';
import { M, RS, B_CRIT, PHOTON_SPHERE, DEFAULT_SEED } from '../src/physics/config.js';

function canonicalize(value, path = '$') {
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

function canonicalHash(str) {
  return createHash('sha256').update(str).digest('hex');
}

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

function packPayload(payload) {
  const canonical = canonicalize(payload);
  return { payload, canonical, hash: canonicalHash(canonical) };
}

function conservationMetrics(p) {
  const s0 = shipOnCircularOrbit();
  const p0 = [s0[0], s0[1], s0[2]];
  const v0 = [s0[3], s0[4], s0[5]];
  const p1 = [p.ship[0], p.ship[1], p.ship[2]];
  const v1 = [p.ship[3], p.ship[4], p.ship[5]];
  const L0 = g.shipAngMom(p0, v0);
  const L1 = g.shipAngMom(p1, v1);
  const E0 = g.shipEnergy(p0, v0, L0, M);
  const E1 = g.shipEnergy(p1, v1, L1, M);
  return { L0, L1, E0, E1 };
}

// 1. replay-3600
const replay3600 = packPayload(run(DEFAULT_SEED, 3600));

// 2. divergence
const seedPlus1 = (DEFAULT_SEED + 1) >>> 0;
const divergenceB = packPayload(run(seedPlus1, 3600));

// 3. invariants
const invariantsMetrics = conservationMetrics(replay3600.payload);

// 4. boundary-ticks0
const boundaryTicks0 = packPayload(run(DEFAULT_SEED, 0));

// 5. boundary-empty-packet
const boundaryEmptyPacket = packPayload(run(DEFAULT_SEED, 100, { photons: 0 }));

// 6. sweep-geodesics-100
const sweepGeodesics = [];
for (let i = 0; i < 100; i++) {
  const label = `sweep-geo-${i}`;
  const seed = deriveSeed(DEFAULT_SEED, label);
  const packed = packPayload(run(seed, 360, { photons: 2 }));
  sweepGeodesics.push({
    index: i,
    label,
    seed,
    ticks: 360,
    photons: 2,
    conservation: conservationMetrics(packed.payload),
    ...packed,
  });
}

// 7. sweep-input-flights-100
const sweepInputFlights = [];
for (let i = 0; i < 100; i++) {
  const label = `sweep-input-${i}`;
  const seed = deriveSeed(DEFAULT_SEED, label);
  const packed = packPayload(run(seed, 720, { photons: 0, thrust: seededThrust(seed) }));
  sweepInputFlights.push({
    index: i,
    label,
    seed,
    ticks: 720,
    photons: 0,
    ...packed,
  });
}

// 8. sweep-replay-subset (8 geo + 4 input = 12 seeds)
const sweepReplaySubset = {
  geodesics: sweepGeodesics.slice(0, 8).map((e) => ({
    index: e.index,
    label: e.label,
    seed: e.seed,
    ticks: e.ticks,
    photons: e.photons,
    hash: e.hash,
  })),
  inputFlights: sweepInputFlights.slice(0, 4).map((e) => ({
    index: e.index,
    label: e.label,
    seed: e.seed,
    ticks: e.ticks,
    photons: e.photons,
    hash: e.hash,
  })),
};

// 9. capture-idempotency
const captureIdempotency = (() => {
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
  const finalPacked = packPayload(sim.state);
  return {
    seed: DEFAULT_SEED,
    params: { atRest: true, r: 20 },
    ticks,
    consumedCount: consumed,
    captureTick: sim.state.captureTick,
    finalState: finalPacked,
  };
})();

// 10. corner-horizon
const cornerHorizon = (() => {
  const atHorizonInit = [RS, 0, 0, 0, 0, 0];
  const atHorizonOut = g.propagateShip(atHorizonInit, SHIP_DT, null, M, { horizonR: RS });
  const nearInit = [RS + 1e-6, 0, 0, 0, 0, 0];
  const nearFirst = g.propagateShip(nearInit, SHIP_DT, null, M, { horizonR: RS });
  let s = nearFirst.state;
  let captured = false;
  let stepsToCapture = 0;
  for (let i = 0; i < 10000 && !captured; i++) {
    const o = g.propagateShip(s, SHIP_DT, null, M, { horizonR: RS });
    s = o.state;
    captured = o.captured;
    stepsToCapture = i + 1;
  }
  return {
    atHorizon: {
      input: atHorizonInit,
      dt: SHIP_DT,
      M,
      horizonR: RS,
      captured: atHorizonOut.captured,
      state: [...atHorizonOut.state],
      canonical: canonicalize(atHorizonOut.state),
      hash: canonicalHash(canonicalize(atHorizonOut.state)),
    },
    nearHorizon: {
      input: nearInit,
      dt: SHIP_DT,
      M,
      horizonR: RS,
      firstStepCaptured: nearFirst.captured,
      firstStepState: [...nearFirst.state],
      capturedAfterExtraSteps: captured,
      extraStepsToCapture: stepsToCapture,
      finalState: [...s],
      finalHash: canonicalHash(canonicalize(s)),
    },
  };
})();

// 11. corner-bcrit
const cornerBcrit = (() => {
  const trace = (label, b) => {
    const { pos, dir } = rayFromB(PHOTON_R0, b);
    const out = g.tracePhotonRay(pos, dir, M, { dt: RAY_DT, maxSteps: RAY_MAX_STEPS });
    const canonical = canonicalize(out);
    return {
      label,
      b,
      pos,
      dir,
      output: out,
      canonical,
      hash: canonicalHash(canonical),
    };
  };
  return [
    trace('exact', B_CRIT),
    trace('minus_1e-9', B_CRIT * (1 - 1e-9)),
    trace('plus_1e-9', B_CRIT * (1 + 1e-9)),
  ];
})();

// 12. corner-photon-sphere-domain
const cornerPhotonSphereDomain = {
  invalidInputs: [PHOTON_SPHERE, PHOTON_SPHERE - 1e-9],
  validInput: PHOTON_SPHERE + 1e-6,
  validL: g.shipCircularL(PHOTON_SPHERE + 1e-6, M),
};

const fixture = {
  schemaVersion: 1,
  oracleContract: {
    caseCount: 12,
    seededCases: 212,
    defaultSeed: DEFAULT_SEED,
    constants: {
      M,
      RS,
      B_CRIT,
      PHOTON_SPHERE,
      ORBIT_R,
      PHOTON_R0,
      PACKET_SIZE,
      SHIP_DT,
      RAY_DT,
      RAY_MAX_STEPS,
      THRUST_HOLD,
      THRUST_AMP,
    },
  },
  cases: {
    'replay-3600': {
      seed: DEFAULT_SEED,
      ticks: 3600,
      photons: PACKET_SIZE,
      ...replay3600,
    },
    divergence: {
      seedA: DEFAULT_SEED,
      seedB: seedPlus1,
      ticks: 3600,
      photons: PACKET_SIZE,
      hashA: replay3600.hash,
      hashB: divergenceB.hash,
      payloadB: divergenceB.payload,
      canonicalB: divergenceB.canonical,
    },
    invariants: {
      seed: DEFAULT_SEED,
      ticks: 3600,
      photons: PACKET_SIZE,
      hash: replay3600.hash,
      conservation: invariantsMetrics,
    },
    'boundary-ticks0': {
      seed: DEFAULT_SEED,
      ticks: 0,
      photons: PACKET_SIZE,
      ...boundaryTicks0,
    },
    'boundary-empty-packet': {
      seed: DEFAULT_SEED,
      ticks: 100,
      photons: 0,
      ...boundaryEmptyPacket,
    },
    'sweep-geodesics-100': {
      seeds: 100,
      entries: sweepGeodesics,
    },
    'sweep-input-flights-100': {
      seeds: 100,
      entries: sweepInputFlights,
    },
    'sweep-replay-subset': {
      seeds: 12,
      ...sweepReplaySubset,
    },
    'capture-idempotency': captureIdempotency,
    'corner-horizon': cornerHorizon,
    'corner-bcrit': cornerBcrit,
    'corner-photon-sphere-domain': cornerPhotonSphereDomain,
  },
};

const __dirname = dirname(fileURLToPath(import.meta.url));
const outPath = resolve(__dirname, '../tests/fixtures/oracle-v1.json');
mkdirSync(dirname(outPath), { recursive: true });
const json = `${JSON.stringify(fixture, null, 2)}\n`;
writeFileSync(outPath, json, 'utf8');
const fileHash = canonicalHash(json);
console.log(`export-oracle-fixture: wrote ${outPath} (${Buffer.byteLength(json)} bytes, sha256=${fileHash})`);
