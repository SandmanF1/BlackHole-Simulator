// Tests T2.5: src/sim.js — composición pura del tick con orden canónico.
// CA: doble replay con guion de input sintético -> canonicalState idéntico (string
// exacto) y semillas distintas divergen; orden canónico verificable (evento de
// captura en la cola en el mismo tick en que la compactación materializa 'captured',
// evento 1x, tick/simTime congelados en el tick de muerte); sin import de DOM/WebGL.
// Anclas: puente state.ship = [...pos, ...vel] sincronizado cada tick; gate de fase
// (boot no simula); capture por horizonte con brake sostenido (medido: 64030 ticks);
// muerte por mareas en órbita r=10 con warnR=12 (medido: 20440 ticks, fuera del horizonte).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sim from '../src/sim.js';
import * as st from '../src/state.js';
import * as sh from '../src/ship.js';
import { M, RS, DT_SIM, DEFAULT_SEED } from '../src/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

// Guion de input sintético determinista: start en el tic 0, inercia, empuje, brake.
function scriptFrame(i) {
  if (i === 0) return { phaseCommand: 'start' };
  if (i < 100) return {};
  if (i < 200) return { commands: { thrustForward: 0.5 } };
  if (i < 300) return { commands: { brake: 0.3 } };
  return {};
}

function replay(seed, ticks) {
  let s = sim.createSim(seed, { r: 10 });
  for (let i = 0; i < ticks; i++) {
    s = sim.stepSim(s, scriptFrame(i));
    // Puente nave->estado sincronizado en cada tick (fase de compactación).
    assert.deepEqual([...s.state.ship], [...s.ship.pos, ...s.ship.vel], `puente en el tic ${i}`);
  }
  return s;
}

export default function () {
  // --- Forma inicial y gate de fase (boot no simula) ---
  {
    const s = sim.createSim(DEFAULT_SEED, { r: 10 });
    assert.equal(s.state.phase, 'boot');
    assert.equal(s.state.tick, 0);
    assert.equal(s.state.simTime, 0);
    assert.equal(s.ship.alive, true);
    assert.equal(s.obs.r, Math.hypot(...s.ship.pos));
    assert.deepEqual(s.events, []);
    // Sin 'start': la física no corre; estado y nave conservan identidad.
    const s1 = sim.stepSim(s, {});
    assert.equal(s1.state.phase, 'boot');
    assert.equal(s1.state.tick, 0, 'boot: tick no avanza');
    assert.equal(s1.state, s.state, 'boot: estado con identidad');
    assert.equal(s1.ship, s.ship, 'boot: nave con identidad');
    // 'start' en el primer tick: fase flying y física en el mismo tick.
    const s2 = sim.stepSim(s, { phaseCommand: 'start' });
    assert.equal(s2.state.phase, 'flying');
    assert.equal(s2.state.tick, 1, 'tick de arranque simula');
    assert.equal(s2.state.simTime, DT_SIM);
    // 'start' repetido en flying: no-op de fase, la física sigue.
    const s3 = sim.stepSim(s2, { phaseCommand: 'start' });
    assert.equal(s3.state.phase, 'flying');
    assert.equal(s3.state.tick, 2);
  }

  // --- Doble replay con guion sintético: canonicalState idéntico; semillas divergen ---
  {
    const TICKS = 500;
    const a = replay(DEFAULT_SEED, TICKS);
    const b = replay(DEFAULT_SEED, TICKS);
    const ca = st.canonicalState(a.state);
    const cb = st.canonicalState(b.state);
    assert.equal(ca, cb, 'canonicalState idéntico en doble replay (string exacto)');
    assert.deepEqual(a, b, 'sim deep-equal en doble replay');
    assert.equal(a.state.phase, 'flying');
    assert.equal(a.state.tick, TICKS);
    assert.ok(Math.abs(a.state.simTime - TICKS * DT_SIM) < 1e-9, `simTime = ${a.state.simTime}`);
    // Semillas distintas: el spawn difiere (stream 'ship') => canonicalState diverge.
    const c = replay(DEFAULT_SEED + 1, TICKS);
    assert.notEqual(st.canonicalState(c.state), ca, 'semillas distintas divergen');
    // El guion con empuje cambió la órbita: r ya no es ~10 al final.
    assert.ok(Math.abs(a.obs.r - 10) > 1e-6, `el empuje perturbió la órbita (r = ${a.obs.r})`);
  }

  // --- Orden canónico: muerte por mareas — evento y 'captured' en el mismo tick,
  //     evento 1x, tick/simTime congelados en el tick de muerte, identidad tras la muerte ---
  {
    const s0 = sim.createSim(DEFAULT_SEED, { r: 10, tidal: true });
    let s = sim.stepSim(s0, { phaseCommand: 'start' });
    assert.equal(s.state.phase, 'flying');
    let deathTick = -1;
    let prev = s;
    for (let i = 0; i < 30000 && s.state.phase === 'flying'; i++) {
      prev = s;
      s = sim.stepSim(s, {});
      if (s.state.phase !== 'flying') deathTick = prev.state.tick + 1;
      // Invariante por tick: el evento solo existe en el tick de muerte y 1x.
      if (s.state.phase === 'flying') assert.deepEqual(s.events, [], 'sin evento mientras vuela');
    }
    assert.ok(deathTick > 0, 'la nave muere por mareas en ticks finitos');
    // Tick de muerte: evento en la cola, fase materializada, vector sincronizado.
    assert.deepEqual(s.events, ['ship_consumed'], 'evento de consumo en el tick de muerte');
    assert.equal(s.state.phase, 'captured');
    assert.deepEqual([...s.state.ship], [...s.ship.pos, ...s.ship.vel], 'puente sincronizado en la muerte');
    assert.equal(s.ship.alive, false);
    assert.equal(s.ship.damage, 1);
    assert.ok(s.ship.lastSignal.r > RS, `muerte por marea fuera del horizonte (r = ${s.ship.lastSignal.r})`);
    // Convención del oráculo: el tick de muerte NO avanza tick/simTime.
    assert.equal(s.state.tick, deathTick - 1, 'tick congelado en el tick de muerte');
    assert.ok(
      Math.abs(s.state.simTime - (deathTick - 1) * DT_SIM) < 1e-9,
      `simTime congelado en el tick de muerte (${s.state.simTime} vs ${(deathTick - 1) * DT_SIM})`,
    );
    // El evento es la transición de la nave, no del estado: 1x por vida.
    assert.equal(sh.shipConsumedEvent(prev.ship, s.ship), 'ship_consumed');
    // Tras la muerte el bucle sigue corriendo: identidad de estado y nave, sin eventos.
    let after = s;
    for (let i = 0; i < 100; i++) after = sim.stepSim(after, { commands: { thrustForward: 1 } });
    assert.equal(after.state, s.state, 'captured: estado con identidad');
    assert.equal(after.ship, s.ship, 'captured: nave con identidad');
    assert.deepEqual(after.events, [], 'sin eventos nuevos tras la muerte');
  }

  // --- Captura por horizonte a través del sim: brake sostenido desde r=10 ---
  {
    let s = sim.createSim(DEFAULT_SEED, { r: 10 });
    s = sim.stepSim(s, { phaseCommand: 'start' });
    let n = 0;
    while (s.state.phase === 'flying' && n < 70000) {
      s = sim.stepSim(s, { commands: { brake: 1 } });
      n += 1;
    }
    assert.equal(s.state.phase, 'captured', `captura por horizonte en < 70000 ticks (n = ${n})`);
    assert.deepEqual(s.events, ['ship_consumed'], 'evento exactamente en el tick de captura');
    assert.ok(s.ship.lastSignal.r <= RS, `última señal en el horizonte (r = ${s.ship.lastSignal.r} <= ${RS})`);
    // Tick de arranque = tic 1; las n−1 iteraciones vivas lo llevan a n; el tick de
    // captura lo congela en n (convención del oráculo).
    assert.equal(s.state.tick, n, 'tick congelado en el tick de captura');
  }

  // --- simSnapshot: DTO de solo lectura ---
  {
    const s = sim.createSim(DEFAULT_SEED, { r: 10 });
    const snap = sim.simSnapshot(s);
    assert.equal(snap.seed, DEFAULT_SEED);
    assert.equal(snap.tick, 0);
    assert.equal(snap.phase, 'boot');
    assert.equal(snap.ship, s.ship, 'snapshot referencia la nave congelada');
    assert.equal(snap.r, s.obs.r);
    assert.deepEqual(snap.events, []);
    assert.throws(() => { snap.tick = 5; }, TypeError);
  }

  // --- Fail-fast: frame, hullOpts y forma de sim ---
  {
    const s = sim.createSim(DEFAULT_SEED, { r: 10 });
    assert.throws(() => sim.stepSim(s, null), /frame/);
    assert.throws(() => sim.stepSim(s, []), /frame/);
    assert.throws(() => sim.stepSim(s, { commands: [] }), /commands/);
    assert.throws(() => sim.stepSim(s, { dt: 0 }), /dt/);
    assert.throws(() => sim.stepSim(s, { dt: NaN }), /dt/);
    assert.throws(() => sim.stepSim(s, { phaseCommand: 'capture' }), /phaseCommand/, 'la captura no viene de entrada');
    assert.throws(() => sim.stepSim(s, { phaseCommand: 42 }), /phaseCommand/);
    // Niveles inválidos: los valida shipThrustAccel en la fase física (fase flying).
    const flying = sim.stepSim(s, { phaseCommand: 'start' });
    assert.throws(() => sim.stepSim(flying, { commands: { thrustForward: 2 } }), /thrustForward/);
    assert.throws(() => sim.stepSim(flying, { commands: { nope: 1 } }), /desconocido/);
    // hullOpts inválidos en createSim (fail-fast temprano).
    assert.throws(() => sim.createSim(DEFAULT_SEED, { tidal: 'si' }), /tidal/);
    assert.throws(() => sim.createSim(DEFAULT_SEED, { tidal: true, warnR: 4, destroyR: 12 }), /destroyR < warnR/);
    assert.throws(() => sim.createSim(DEFAULT_SEED, { horizonR: -1 }), /horizonR/);
    assert.throws(() => sim.createSim(DEFAULT_SEED, null), /opts/);
    // Forma de sim corrupta.
    assert.throws(() => sim.stepSim({ ...s, state: { ...s.state, phase: 'otoño' } }), /phase/);
    assert.throws(() => sim.stepSim({ ...s, ship: null }), /sim.ship/);
    assert.throws(() => sim.simSnapshot(null), /sim/);
  }

  // --- Lint A1: sin identificadores DOM/WebGL en sim.js ---
  {
    const src = readFileSync(join(srcDir, 'sim.js'), 'utf8');
    for (const token of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!src.includes(token), `sim.js contiene el token DOM prohibido: ${token}`);
    }
    assert.ok(!src.includes('Math.random'), 'sim.js usa Math.random (prohibido, A3)');
  }
}