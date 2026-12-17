// Tests T4.2: acumulador de timestep fijo (createAccumulator/advanceAccumulator,
// src/sim.js). CA: (1) múltiplos exactos de DT_SIM dan ticks exactos (la
// tolerancia fp no desborda ni se queda corta); (2) frames largos no desbordan
// (tope MAX_TICKS_PER_FRAME + backlog descartado, sin catch-up posterior);
// (3) acumulación correcta entre frames; (4) fronteras: elapsed 0/negativo/no
// finito => 0 ticks con carry conservado; (5) pureza: entrada congelada y no
// mutada, salida congelada, determinista; (6) validación estricta de estado
// y maxTicks.
import assert from 'node:assert/strict';
import { createAccumulator, advanceAccumulator } from '../../src/physics/sim.js';
import { DT_SIM, MAX_TICKS_PER_FRAME } from '../../src/physics/config.js';

export default function accumulatorTests() {
  // --- createAccumulator: estado inicial congelado ---
  {
    const s = createAccumulator();
    assert.ok(Object.isFrozen(s), 'estado congelado');
    assert.equal(s.carry, 0);
  }

  // --- (1) Múltiplos exactos: elapsed = k·DT_SIM, k in [0, cap] => k ticks ---
  // Tortura fp: k·(1/120) no es exacto en binario para k impar; la tolerancia
  // TICK_TOL debe dar floor(k) sin desbordar a k+1.
  for (let k = 0; k <= MAX_TICKS_PER_FRAME; k += 1) {
    const r = advanceAccumulator(createAccumulator(), k * DT_SIM);
    assert.equal(r.ticks, k, `múltiplo k=${k}: ticks exactos`);
    assert.equal(r.carry, 0, `múltiplo k=${k}: carry exacto`);
    assert.ok(Object.isFrozen(r), 'salida congelada');
  }

  // --- (2) Frame largo: tope + backlog descartado (sin catch-up) ---
  {
    const r = advanceAccumulator(createAccumulator(), 10); // 10 s >> cap·DT_SIM
    assert.equal(r.ticks, MAX_TICKS_PER_FRAME, 'frame largo se topa');
    assert.equal(r.carry, 0, 'backlog descartado al topar');
    // El frame siguiente con elapsed pequeño da ticks exactos (no slow-motion).
    const r2 = advanceAccumulator(r, DT_SIM);
    assert.equal(r2.ticks, 1, 'sin catch-up residual');
    assert.equal(r2.carry, 0);
  }
  // Tope exacto (elapsed = cap·DT_SIM): no se descarta backlog inexistente.
  {
    const r = advanceAccumulator(createAccumulator(), MAX_TICKS_PER_FRAME * DT_SIM);
    assert.equal(r.ticks, MAX_TICKS_PER_FRAME);
    assert.equal(r.carry, 0);
  }

  // --- (3) Acumulación entre frames: 2 medios frames => 1 tick ---
  {
    let r = advanceAccumulator(createAccumulator(), DT_SIM / 2);
    assert.equal(r.ticks, 0, 'medio frame no tick-ea');
    assert.ok(Math.abs(r.carry - DT_SIM / 2) < 1e-15, 'carry ≈ DT_SIM/2');
    r = advanceAccumulator(r, DT_SIM / 2);
    assert.equal(r.ticks, 1, 'la suma de medios frames tick-ea');
    assert.equal(r.carry, 0, 'carry agotado exacto');
  }

  // --- (4) Fronteras: elapsed 0/negativo/NaN/Infinity => 0 ticks ---
  {
    const s = createAccumulator();
    assert.equal(advanceAccumulator(s, 0).ticks, 0, 'elapsed 0');
    assert.equal(advanceAccumulator(s, -1).ticks, 0, 'elapsed negativo');
    assert.equal(advanceAccumulator(s, NaN).ticks, 0, 'elapsed NaN (dominio documentado)');
    assert.equal(advanceAccumulator(s, Infinity).ticks, 0, 'elapsed Infinity');
    // Carry conservado ante elapsed inválido (no se pierde lo acumulado).
    const half = advanceAccumulator(s, DT_SIM / 2);
    const kept = advanceAccumulator(half, -5);
    assert.equal(kept.ticks, 0);
    assert.equal(kept.carry, half.carry, 'elapsed inválido conserva carry');
  }

  // --- (5) Pureza y determinismo ---
  {
    const s = Object.freeze({ carry: DT_SIM / 3 });
    const a = advanceAccumulator(s, DT_SIM);
    const b = advanceAccumulator(s, DT_SIM);
    assert.deepEqual(a, b, 'misma entrada => misma salida');
    assert.equal(s.carry, DT_SIM / 3, 'entrada no mutada');
    assert.ok(Object.isFrozen(a) && Object.isFrozen(b));
  }

  // --- (6) Validación estricta: maxTicks y estado ---
  {
    const r = advanceAccumulator(createAccumulator(), 5 * DT_SIM, 3);
    assert.equal(r.ticks, 3, 'maxTicks custom');
    assert.equal(r.carry, 0, 'backlog custom descartado');
    assert.throws(() => advanceAccumulator(createAccumulator(), DT_SIM, 0), RangeError);
    assert.throws(() => advanceAccumulator(createAccumulator(), DT_SIM, -1), RangeError);
    assert.throws(() => advanceAccumulator(createAccumulator(), DT_SIM, 1.5), RangeError);
    assert.throws(() => advanceAccumulator(createAccumulator(), DT_SIM, '3'), RangeError);
    assert.throws(() => advanceAccumulator(null, DT_SIM), Error, 'estado null');
    assert.throws(() => advanceAccumulator({ carry: NaN }, DT_SIM), Error, 'carry NaN');
    assert.throws(() => advanceAccumulator({ carry: 'x' }, DT_SIM), Error, 'carry no numérico');
  }
}