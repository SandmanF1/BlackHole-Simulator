// Benchmark headless del sim (T6.5): presupuesto de rendimiento medible.
// Carga de trabajo real (no micro-benchmark):
//   1. Bucle de runtime: createSim + 10 000 × stepSim (fase flying, comandos
//      vacíos) — el camino que recorre el loop rAF de main.js por frame.
//   2. Workload del oráculo: harness run(seed, 10 000) — nave + paquete de 50
//      fotones (tracePhotonRay) por corrida; doble ejecución exigiendo
//      resultado idéntico (determinismo, contrato del oráculo).
//
// PRESUPUESTO (contrato; relajar solo con justificación escrita + medición):
//   - BUCGET_SIM_MS: 10 000 ticks de stepSim ≤ 600 ms. Referencia medida
//     2026-12-14 (Ryzen 9 5900XT, Node 26, JIT frío): 29.6 ms (~338 k
//     ticks/s) → margen ~20× atrapa regresiones de orden de magnitud sin
//     volverse flaky en CPUs más lentas.
//   - BUDGET_HARNESS_MS: run(seed, 10 000) ≤ 3000 ms por corrida. Referencia
//     medida 2026-12-14: 240 ms (frío) / 585 ms (caliente + presión GC) →
//     margen ≥5× sobre el peor caso observado.
// El benchmark NO falla por crecimiento de heap (ruido de GC entre corridas);
// el heap se IMPRIME como referencia. La inmutabilidad funcional del sim
// (estado nuevo congelado por tick) es diseño documentado en sim.js — el
// coste se mide aquí, no se persigue con pooling (A5 aplica a comandos/
// eventos: los Set de input.js son persistentes y buildFrame los drena).
//
// Exit 0 solo si ambos benchmarks cumplen presupuesto Y el determinismo se
// sostiene. Nunca `|| true`. Uso: `npm run bench` o `node tests/bench.mjs`.
import { run } from './harness.mjs';
import { createSim, stepSim, telemetry } from '../src/physics/sim.js';
import { DEFAULT_SEED } from '../src/physics/config.js';
import { pathToFileURL } from 'node:url';

const BUDGET_SIM_MS = 600;      // 10 000 × stepSim (ver cabecera)
const BUDGET_HARNESS_MS = 3000; // run(seed, 10 000) por corrida (ver cabecera)
const TICKS = 10000;

export default function benchMain() {
  // --- Benchmark 1: bucle de runtime (stepSim funcional) ---
  const t0 = performance.now();
  let sim = createSim(DEFAULT_SEED);
  sim = stepSim(sim, { commands: {}, phaseCommand: 'start' });
  for (let i = 1; i < TICKS; i += 1) sim = stepSim(sim, { commands: {} });
  const simMs = performance.now() - t0;
  const tel = telemetry(sim);
  if (tel.phase !== 'flying') {
    throw new Error(`bench: la nave cayó de fase '${tel.phase}' en ${TICKS} ticks (spawn inestable?)`);
  }
  if (simMs > BUDGET_SIM_MS) {
    throw new Error(`bench: stepSim ${TICKS} ticks = ${simMs.toFixed(1)} ms > presupuesto ${BUDGET_SIM_MS} ms`);
  }
  const heapAfterSim = process.memoryUsage().heapUsed;

  // --- Benchmark 2: workload del oráculo (nave + 50 fotones), doble corrida ---
  const h0 = performance.now();
  const a = run(DEFAULT_SEED, TICKS);
  const h1 = performance.now();
  const b = run(DEFAULT_SEED, TICKS);
  const h2 = performance.now();
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    throw new Error('bench: run(seed, ticks) no determinista entre corridas');
  }
  if (h1 - h0 > BUDGET_HARNESS_MS || h2 - h1 > BUDGET_HARNESS_MS) {
    throw new Error(
      `bench: run ${TICKS} ticks = ${(h1 - h0).toFixed(1)}/${(h2 - h1).toFixed(1)} ms `
      + `> presupuesto ${BUDGET_HARNESS_MS} ms`,
    );
  }

  console.log(
    `bench: stepSim ${TICKS} = ${simMs.toFixed(1)} ms (${Math.round(TICKS / (simMs / 1000))} ticks/s) | `
    + `run ${TICKS} = ${(h1 - h0).toFixed(1)}/${(h2 - h1).toFixed(1)} ms | `
    + `heap_delta=${((heapAfterSim - process.memoryUsage().heapUsed) / 1048576).toFixed(1)} MB | `
    + `fase=${tel.phase} r=${tel.r.toFixed(3)} t=${tel.missionTime.toFixed(2)} | OK`,
  );
}
// Auto-ejecución solo cuando se invoca directamente (npm run bench); importado
// por otro módulo (p. ej. el ratchet de dead-exports) no corre.
if (process.argv[1] !== undefined
    && import.meta.url === pathToFileURL(process.argv[1]).href) {
  benchMain();
}
