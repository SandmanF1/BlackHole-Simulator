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
import * as sim from '../../src/physics/sim.js';
import * as st from '../../src/physics/state.js';
import * as sh from '../../src/physics/ship.js';
import { M, RS, DT_SIM, DEFAULT_SEED, FUEL_MAX_KG, HUD_Z_CLAMP, CAPTURE_FLASH_TICKS, ORBIT_PRESETS } from '../../src/physics/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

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
    // T15.8b: frame.orient (mat3 3x3 finita o null) validado en resolveFrame.
    assert.throws(() => sim.stepSim(s, { orient: 42 }), /orient/);
    assert.throws(() => sim.stepSim(s, { orient: [[1, 0, 0], [0, 1]] }), /orient/);
    assert.throws(() => sim.stepSim(s, { orient: [[NaN, 0, 0], [0, 1, 0], [0, 0, 1]] }), /finito/);
    // Niveles inválidos: los valida shipThrustAccel en la fase física (fase flying).
    const flying = sim.stepSim(s, { phaseCommand: 'start' });
    assert.throws(() => sim.stepSim(flying, { commands: { thrustForward: 2 } }), /thrustForward/);
    assert.throws(() => sim.stepSim(flying, { commands: { nope: 1 } }), /desconocido/);
    // T15.8b: orient válido cambia la trayectoria del mismo empuje (flujo a stepShip).
    {
      const cmdF = Object.freeze({ thrustForward: 1 });
      const def = sim.stepSim(flying, { commands: cmdF });
      const ovr = sim.stepSim(flying, { commands: cmdF, orient: [[0, 1, 0], [0, 0, 1], [1, 0, 0]] });
      assert.notDeepEqual(ovr.ship.vel, def.ship.vel, 'orient válido cambia la velocidad');
    }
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

  // --- T2.6 telemetría: anclas exactas en órbita circular r=10, monotonicidad de
  //     properTime, snapshot la incluye, y dominio capturado sin NaN/throws ---
  {
    // Órbita circular r = 10M sin empuje: 500 ticks.
    let s = sim.createSim(DEFAULT_SEED, { r: 10 });
    s = sim.stepSim(s, { phaseCommand: 'start' });
    const rs10 = 2 / 10;
    const zAnchor = 1 / Math.sqrt(1 - rs10) - 1; // 1+z = 1/√(1−r_s/r)
    const dAnchor = Math.sqrt(1 - rs10); // dilatación estática
    const tAnchor = (2 * M) / 10 ** 3; // marea 2M/r³
    const vAnchor = Math.sqrt(M / (10 - 3 * M)); // v_tan = L_circ/r = sqrt(M/(r−3M))
    let prevProper = -1;
    for (let i = 0; i < 500; i++) {
      s = sim.stepSim(s, {});
      const t = sim.telemetry(s);
      // Anclas exactas (la órbita deriva ~1e-14 en 500 ticks; margen >1e2 en z).
      assert.ok(Math.abs(t.r - 10) < 1e-9, `r = ${t.r}`);
      assert.ok(Math.abs(t.z_grav - zAnchor) < 1e-12, `z_grav = ${t.z_grav} vs ${zAnchor}`);
      assert.ok(Math.abs(t.dilation - dAnchor) < 1e-12, `dilation = ${t.dilation} vs ${dAnchor}`);
      assert.ok(Math.abs(t.tidal - tAnchor) < 1e-15, `tidal = ${t.tidal} vs ${tAnchor}`);
      assert.ok(Math.abs(t.v - vAnchor) < 1e-9, `v = ${t.v} vs ${vAnchor}`);
      // Anclas exactas de constantes del movimiento en la circular r = 10 (T12.3b):
      // L = L_circ(10) = √(M r²/(r−3M)) = √(100/7); Ẽ = Ẽ_circ(10) = 8/√70.
      const lAnchor = Math.sqrt(100 / 7);
      const eAnchor = 8 / Math.sqrt(70);
      assert.ok(Math.abs(t.L - lAnchor) < 1e-9, `L = ${t.L} vs ${lAnchor}`);
      assert.ok(Math.abs(t.energy - eAnchor) < 1e-9, `energy = ${t.energy} vs ${eAnchor}`);
      assert.equal(t.fuel, FUEL_MAX_KG);
      assert.equal(t.phase, 'flying');
      // T14.7: missionTime = tiempo coordenado t (ship.coordTime); properTime = τ.
      // En circular r=10: dt/dτ = Ẽ/f = (8/√70)/0.8 = 10/√70 constante (deriva reconocida).
      assert.equal(t.missionTime, s.ship.coordTime);
      assert.equal(t.properTime, s.ship.time);
      assert.ok(
        Math.abs(t.missionTime - t.properTime * (10 / Math.sqrt(70))) < 1e-9,
        `missionTime=${t.missionTime} vs properTime·10/√70 en el tic ${i}`,
      );
      // Monotonía estricta del tiempo propio en vuelo.
      assert.ok(t.properTime > prevProper, `properTime no monótono en el tic ${i}`);
      prevProper = t.properTime;
      // Serializable: JSON round-trip sin NaN/Infinity.
      const rt = JSON.parse(JSON.stringify(t));
      assert.deepEqual(rt, { ...t });
    }
    // Forma exacta: 11 claves del CA (9 originales + L/energy de T12.3b — deriva reconocida
    // del contrato DTO con justificación escrita, precedente T5.4a).
    assert.deepEqual(
      Object.keys(sim.telemetry(s)).sort(),
      ['L', 'dilation', 'energy', 'fuel', 'missionTime', 'phase', 'properTime', 'r', 'tidal', 'v', 'z_grav'],
    );
    // El snapshot incluye la telemetría (misma composición, congelada).
    const snap = sim.simSnapshot(s);
    assert.deepEqual(snap.telemetry, sim.telemetry(s));
    assert.ok(Object.isFrozen(snap.telemetry));

    // Muerte por mareas en órbita (r = 10 > r_s): la telemetría capturada no lanza,
    // dilatación válida; los dos relojes del DTO cuentan el tick final (lo que se
    // congela es tick/simTime del estado, convención del oráculo).
    let d = sim.createSim(DEFAULT_SEED, { r: 10, tidal: true });
    d = sim.stepSim(d, { phaseCommand: 'start' });
    for (let i = 0; i < 30000 && d.state.phase === 'flying'; i++) d = sim.stepSim(d, {});
    assert.equal(d.state.phase, 'captured');
    const td = sim.telemetry(d);
    assert.equal(td.phase, 'captured');
    assert.ok(td.dilation > 0, `dilation válida fuera del horizonte: ${td.dilation}`);
    assert.equal(td.properTime, d.ship.time);
    // T14.7: missionTime = reloj coordenado (ship.coordTime); avanza también en el tick de
    // muerte (lo que se congela es tick/simTime del estado, convención del oráculo).
    assert.equal(td.missionTime, d.ship.coordTime);
    // Circular r=10 durante toda la vida: missionTime = properTime·10/√70.
    assert.ok(
      Math.abs(td.missionTime - td.properTime * (10 / Math.sqrt(70))) < 1e-9,
      `missionTime=${td.missionTime} vs properTime·10/√70=${td.properTime * (10 / Math.sqrt(70))}`,
    );
    const pd = td.properTime;
    const md = td.missionTime;
    for (let i = 0; i < 50; i++) {
      d = sim.stepSim(d, {});
      assert.equal(sim.telemetry(d).properTime, pd, 'properTime congelado tras la muerte');
      assert.equal(sim.telemetry(d).missionTime, md, 'missionTime congelado tras la muerte');
    }

    // Captura por horizonte (r < r_s en lastSignal): dilatación saturada a 0 por
    // continuidad y z_grav saturado a HUD_Z_CLAMP — sin throws ni NaN.
    let h = sim.createSim(DEFAULT_SEED, { r: 10 });
    h = sim.stepSim(h, { phaseCommand: 'start' });
    for (let i = 0; i < 70000 && h.state.phase === 'flying'; i++) {
      h = sim.stepSim(h, { commands: { brake: 1 } });
    }
    assert.equal(h.state.phase, 'captured');
    const th = sim.telemetry(h);
    assert.ok(th.r <= RS, `r capturado = ${th.r} <= r_s`);
    assert.equal(th.dilation, 0, 'dilation saturada a 0 dentro del horizonte');
    assert.equal(th.z_grav, HUD_Z_CLAMP, 'z_grav saturado dentro del horizonte');
    assert.ok(Number.isFinite(th.tidal) && th.tidal > 0);
    assert.ok(Number.isFinite(th.v));
  }

  // --- T2.6 fail-fast: forma de sim inválida ---
  {
    const s = sim.createSim(DEFAULT_SEED, { r: 10 });
    assert.throws(() => sim.telemetry(null), /sim/);
    assert.throws(() => sim.telemetry({ ...s, ship: null }), /sim.ship/);
    assert.throws(() => sim.telemetry({ ...s, state: { ...s.state, phase: 'x' } }), /phase/);
  }

  // --- Lint A1: sin identificadores DOM/WebGL en sim.js ---
  {
    const src = readFileSync(join(srcDir, 'physics', 'sim.js'), 'utf8');
    for (const token of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!src.includes(token), `sim.js contiene el token DOM prohibido: ${token}`);
    }
    assert.ok(!src.includes('Math.random'), 'sim.js usa Math.random (prohibido, A3)');
  }

  // --- T5.3a: núcleo de captura (captureTick 1x + flash decaído + snapshot final) ---
  {
    // Preset CAÍDA RADIAL: captura determinista por horizonte (τ ≈ 280 M).
    let s = sim.createSim(DEFAULT_SEED, ORBIT_PRESETS[3].opts);
    s = sim.stepSim(s, { phaseCommand: 'start' });
    let captureTick = -1;
    for (let i = 0; i < 40000; i += 1) {
      s = sim.stepSim(s, { commands: {} });
      if (s.state.phase === st.PHASE_CAPTURED) {
        captureTick = s.state.captureTick;
        break;
      }
    }
    assert.ok(captureTick >= 0, 'preset radial alcanza la captura');
    // Una sola vez por captura: ticks posteriores no tocan captureTick ni tick.
    const after = sim.stepSim(s, { commands: {} });
    assert.equal(after.state.captureTick, captureTick, 'captureTick inmutable tras capturar');
    assert.equal(after.state.tick, s.state.tick, 'tick congelado en captured');
    // Snapshot incluye el estado final (CA T5.3).
    const snap = sim.simSnapshot(s);
    assert.equal(snap.captureTick, captureTick);
    assert.equal(snap.phase, st.PHASE_CAPTURED);
    assert.ok(snap.telemetry.r < RS, 'r final bajo el horizonte');
    // Flash: activo en el frame de captura, decae lineal a 0, clamp y fail-fast.
    assert.equal(sim.captureFlashLevel(0), 1, 'activo en el frame de captura');
    assert.equal(sim.captureFlashLevel(CAPTURE_FLASH_TICKS), 0, 'decae a 0');
    let prev = 1;
    for (let f = 0; f <= CAPTURE_FLASH_TICKS; f += 10) {
      const lv = sim.captureFlashLevel(f);
      assert.ok(lv <= prev + 1e-12, `decaimiento monótono en ${f}`);
      prev = lv;
    }
    assert.equal(sim.captureFlashLevel(CAPTURE_FLASH_TICKS * 3), 0, 'clamp para >');
    assert.throws(() => sim.captureFlashLevel(-1), /entero/);
    assert.throws(() => sim.captureFlashLevel(1.5), /entero/);
    assert.throws(() => sim.captureFlashLevel(Number.NaN), /entero/);
    // Sentinel -1 en sims sin captura (canonical-safe).
    const fresh = sim.simSnapshot(sim.createSim(DEFAULT_SEED, { r: 10 }));
    assert.equal(fresh.captureTick, -1, 'sentinel -1 sin captura');
  }
}