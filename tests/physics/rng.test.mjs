// Tests T1.2: mulberry32 determinista, rangos válidos, streams aislados, sin Math.random.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as rng from '../../src/physics/rng.js';
import * as simMod from '../../src/physics/sim.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

export default function () {
  // Misma semilla -> misma secuencia (1000 valores).
  let s1 = 12345, s2 = 12345;
  for (let i = 0; i < 1000; i++) {
    const a = rng.rngNext(s1);
    const b = rng.rngNext(s2);
    assert.equal(a.value, b.value);
    assert.equal(a.state, b.state);
    s1 = a.state;
    s2 = b.state;
  }

  // Semillas distintas -> secuencias distintas.
  let x = 1, y = 2, diffs = 0;
  for (let i = 0; i < 10; i++) {
    const a = rng.rngNext(x);
    const b = rng.rngNext(y);
    if (a.value !== b.value) diffs++;
    x = a.state;
    y = b.state;
  }
  assert.equal(diffs, 10);

  // Sin NaN/Infinity; valores en [0, 1); estados siempre uint32 válidos.
  let s = 0xDEADBEEF;
  let min = 1, max = 0;
  for (let i = 0; i < 5000; i++) {
    const r = rng.rngNext(s);
    assert.ok(Number.isFinite(r.value) && r.value >= 0 && r.value < 1, `valor fuera de rango: ${r.value}`);
    assert.ok(Number.isInteger(r.state) && r.state >= 0 && r.state <= 0xFFFFFFFF);
    min = Math.min(min, r.value);
    max = Math.max(max, r.value);
    s = r.state;
  }
  assert.ok(min < 0.2 && max > 0.8, `cobertura deficiente [${min}, ${max}]`);

  // randInt: rango exacto y determinista; randInt inválido lanza.
  const ri = rng.randInt(777, 6);
  assert.ok(ri.value >= 0 && ri.value < 6 && Number.isInteger(ri.value));
  assert.throws(() => rng.randInt(1, 0), /maxExclusive/);
  assert.throws(() => rng.randInt(1, 2.5), /maxExclusive/);

  // pick: elemento del array, determinista; array vacío lanza.
  const arr = ['a', 'b', 'c'];
  const p1 = rng.pick(42, arr);
  const p2 = rng.pick(42, arr);
  assert.equal(p1.value, p2.value);
  assert.ok(arr.includes(p1.value));
  assert.throws(() => rng.pick(1, []), /no vacío/);

  // Streams aislados: nombres/semillas distintos no colisionan; aislados de la semilla cruda.
  const base = 0x414C4F4E;
  const stars = rng.streamState(base, 'stars');
  const stars2 = rng.streamState(base, 'stars');
  const jitter = rng.streamState(base, 'jitter');
  const other = rng.streamState(base + 1, 'stars');
  assert.equal(stars, stars2);
  assert.notEqual(stars, jitter);
  assert.notEqual(stars, other);
  assert.notEqual(stars, base);
  assert.throws(() => rng.streamState(base, ''), /string/);
  assert.throws(() => rng.streamState(-1, 'x'), /uint32/);

  // T4.8: deriveSeed determinista (A3) — misma (seed, purpose) => misma semilla.
  {
    const s = rng.deriveSeed(12345, 'restart');
    assert.equal(s, rng.deriveSeed(12345, 'restart'), 'misma (seed, purpose) => misma semilla');
    assert.ok(Number.isInteger(s) && s >= 0 && s <= 0xFFFFFFFF, 'uint32');
    assert.notEqual(s, rng.deriveSeed(12346, 'restart'), 'seeds distintas => semillas distintas');
    assert.notEqual(s, rng.deriveSeed(12345, 'restart2'), 'purpose distinto => semilla distinta');
    assert.throws(() => rng.deriveSeed(-1, 'restart'), /uint32/);
    assert.throws(() => rng.deriveSeed(1, ''), /string/);
  }

  // T4.8: reinicio con semilla derivada — snapshot limpio (sin entidades
  // muertas residuales), semilla registrada y doble replay determinista.
  {
    const seed0 = 0x414C4F4E;
    const seed1 = rng.deriveSeed(seed0, 'restart');
    const snap = simMod.simSnapshot(simMod.createSim(seed1));
    assert.equal(snap.seed, seed1, 'semilla nueva registrada en el snapshot');
    assert.equal(snap.tick, 0);
    assert.equal(snap.phase, 'boot');
    assert.equal(snap.ship.alive, true, 'nave viva tras reinicio');
    assert.equal(snap.events.length, 0, 'sin eventos residuales');
    const run = () => {
      let s = simMod.createSim(seed1);
      s = simMod.stepSim(s, { commands: {}, phaseCommand: 'start' });
      for (let i = 0; i < 50; i += 1) s = simMod.stepSim(s, { commands: {} });
      return JSON.stringify(simMod.simSnapshot(s));
    };
    assert.equal(run(), run(), 'doble replay tras reinicio = idéntico');
    let other = simMod.createSim(rng.deriveSeed(seed0 + 1, 'restart'));
    other = simMod.stepSim(other, { commands: {}, phaseCommand: 'start' });
    for (let i = 0; i < 50; i += 1) other = simMod.stepSim(other, { commands: {} });
    assert.notEqual(JSON.stringify(simMod.simSnapshot(other)), run(), 'semilla distinta diverge');
  }

  // Lint A3: Math.random prohibido en toda la capa src/.
  for (const f of readdirSync(srcDir, { recursive: true }).filter((x) => x.endsWith('.js'))) {
    if (!f.endsWith('.js')) continue;
    const text = readFileSync(join(srcDir, f), 'utf8');
    assert.ok(!text.includes('Math.random'), `${f} usa Math.random (prohibido, regla A3)`);
  }
}
