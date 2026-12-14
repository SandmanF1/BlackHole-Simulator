// Tests T2.1 + T2.2: estado de la nave, spawn en órbita configurable y propulsores.
// CA T2.1: spawn determinista por semilla; órbita inicial circular estable (error radial
// < 1e-3 tras 1000 ticks sin input); fail-fast de parámetros fuera de dominio.
// CA T2.2: empuje constante → Δv = a·t en línea recta lejos del BH (forma cerrada);
// combustible monótono decreciente y nunca negativo; empuje sin combustible = no-op;
// frame rotado 45° → dirección exacta.
// Anclas: L unificado de Darwin L² = p²M/(p−M(3+e²)) (e=0 => L_circ² = Mr²/(r−3M)),
// spawn en periastro (ṙ = 0 => pos·vel = 0), plano orbital con normal rotX(i)·ẑ.
// Frame corporal ROS REP-103 (+x adelante, +y izquierda, +z arriba); world = R·local,
// direcciones mundo = columnas de R. RK4 con empuje constante es exacto para a = cte.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sh from '../src/ship.js';
import * as g from '../src/gravity.js';
import { M, RS, FUEL_MAX_KG, THRUST_MAX, FUEL_BURN_RATE, SHIP_SPAWN_R, DEFAULT_SEED } from '../src/config.js';

const DT = 1e-3;
const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const vec = (s) => [...s.pos, ...s.vel]; // puente objeto->vector de propagateShip

export default function () {
  // --- Forma y defaults ---
  {
    const s = sh.createShip(DEFAULT_SEED);
    assert.deepEqual(Object.keys(s).sort(), ['alive', 'fuel', 'orient', 'pos', 'thrust', 'vel']);
    assert.equal(s.fuel, FUEL_MAX_KG);
    assert.equal(s.thrust, 0);
    assert.equal(s.alive, true);
    assert.deepEqual(s.orient, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    assert.equal(s.pos.length, 3);
    assert.equal(s.vel.length, 3);
    assert.ok(Math.abs(Math.hypot(...s.pos) - SHIP_SPAWN_R) < 1e-12, `|pos| = ${Math.hypot(...s.pos)}`);
    // Inmutabilidad: el objeto y sus arrays están congelados.
    assert.throws(() => { s.fuel = 1; }, TypeError);
    assert.throws(() => { s.pos[0] = 1; }, TypeError);
  }

  // --- CA: determinismo por semilla ---
  {
    const a = sh.createShip(DEFAULT_SEED, { r: 10, e: 0, inclination: 0.7 });
    const b = sh.createShip(DEFAULT_SEED, { r: 10, e: 0, inclination: 0.7 });
    assert.deepEqual(a, b, 'mismo (seed, opts) => nave idéntica');
    const c = sh.createShip((DEFAULT_SEED + 1) >>> 0, { r: 10, e: 0, inclination: 0.7 });
    assert.notDeepEqual(a.pos, c.pos, 'semillas distintas => fase φ0 distinta');
    assert.ok(Math.abs(Math.hypot(...c.pos) - 10) < 1e-12, 'ambas conservan el radio de spawn');
  }

  // --- CA: circular estable (r=10, 1000 ticks sin input, error radial < 1e-3) ---
  {
    const s = sh.createShip(DEFAULT_SEED, { r: 10 });
    // Anclas del spawn: L = L_circ(10M), velocidad tangencial (pos·vel = 0), L̂ = +ẑ.
    const L = g.shipAngMom(s.pos, s.vel);
    assert.ok(Math.abs(L - g.shipCircularL(10, M)) < 1e-12, `L = ${L} vs L_circ(10M)`);
    assert.ok(Math.abs(s.pos[0] * s.vel[0] + s.pos[1] * s.vel[1] + s.pos[2] * s.vel[2]) < 1e-15, 'spawn en periastro: pos·vel = 0');
    const Lz = s.pos[0] * s.vel[1] - s.pos[1] * s.vel[0];
    assert.ok(Math.abs(Lz / L - 1) < 1e-15, `L̂ = +ẑ en plano ecuatorial, Lz/L = ${Lz / L}`);
    let st = vec(s);
    let dRad = 0;
    for (let i = 0; i < 1000; i++) {
      st = g.propagateShip(st, DT, null, M, { horizonR: RS }).state;
      const r = Math.hypot(st[0], st[1], st[2]);
      dRad = Math.max(dRad, Math.abs(r - 10));
    }
    assert.ok(dRad < 1e-3, `CA circular estable: error radial = ${dRad}`);
  }

  // --- Inclinación: normal del plano = rotX(i)·ẑ = (0, −sin i, cos i) ---
  {
    const inc = Math.PI / 3;
    const s = sh.createShip(DEFAULT_SEED, { r: 10, inclination: inc });
    assert.ok(Math.abs(Math.hypot(...s.pos) - 10) < 1e-12, '|pos| = r tras rotar');
    const L = g.shipAngMom(s.pos, s.vel);
    const n = [0, -Math.sin(inc), Math.cos(inc)];
    const Lhat = [
      (s.pos[1] * s.vel[2] - s.pos[2] * s.vel[1]) / L,
      (s.pos[2] * s.vel[0] - s.pos[0] * s.vel[2]) / L,
      (s.pos[0] * s.vel[1] - s.pos[1] * s.vel[0]) / L,
    ];
    for (let k = 0; k < 3; k++) {
      assert.ok(Math.abs(Lhat[k] - n[k]) < 1e-14, `normal del plano ${Lhat} vs ${n}`);
    }
    // El plano orbital se conserva: pos·L̂ = 0 durante 1000 ticks.
    let st = vec(s);
    let drift = 0;
    for (let i = 0; i < 1000; i++) {
      st = g.propagateShip(st, DT, null, M, { horizonR: RS }).state;
      const dot = st[0] * Lhat[0] + st[1] * Lhat[1] + st[2] * Lhat[2];
      drift = Math.max(drift, Math.abs(dot));
    }
    assert.ok(drift < 1e-10, `plano orbital se conserva: |pos·L̂| = ${drift}`);
  }

  // --- Elíptica e=0.3 (periastro r=10): L de Darwin y conservación ---
  {
    const e = 0.3, r = 10;
    const p = r * (1 + e); // 13
    const L2 = (p * p * M) / (p - M * (3 + e * e)); // 169/9.91
    const s = sh.createShip(DEFAULT_SEED, { r, e });
    const L = g.shipAngMom(s.pos, s.vel);
    assert.ok(Math.abs(L * L - L2) / L2 < 1e-12, `L² = ${L * L} vs Darwin ${L2}`);
    assert.ok(Math.abs(s.pos[0] * s.vel[0] + s.pos[1] * s.vel[1]) < 1e-15, 'periastro: pos·vel = 0');
    const rA = p / (1 - e); // apoastro 18.571...
    let st = vec(s);
    let dL = 0;
    for (let i = 0; i < 1000; i++) {
      st = g.propagateShip(st, DT, null, M, { horizonR: RS }).state;
      const L1 = g.shipAngMom([st[0], st[1], st[2]], [st[3], st[4], st[5]]);
      dL = Math.max(dL, Math.abs(L1 - L) / L);
      const rr = Math.hypot(st[0], st[1], st[2]);
      assert.ok(rr >= r - 1e-9 && rr <= rA + 1e-9, `r = ${rr} fuera de [${r}, ${rA}]`);
    }
    assert.ok(dL < 1e-12, `L conservada en elíptica: dL/L = ${dL}`);
  }

  // --- Hiperbólica e=2 (dominio no acotado a e<1): p=30 > M(3+4)=7 ---
  {
    const s = sh.createShip(DEFAULT_SEED, { r: 10, e: 2 });
    const L2 = (30 * 30 * M) / (30 - M * (3 + 4)); // 900/23
    const L = g.shipAngMom(s.pos, s.vel);
    assert.ok(Math.abs(L * L - L2) / L2 < 1e-12, `hiperbólica L² = ${L * L} vs ${L2}`);
    assert.deepEqual(s, sh.createShip(DEFAULT_SEED, { r: 10, e: 2 }), 'determinista');
  }

  // --- Fail-fast fuera de dominio ---
  {
    for (const bad of ['x', -1, 1.5, 0x100000000, NaN, null]) {
      assert.throws(() => sh.createShip(bad), /seed/, `seed inválido: ${String(bad)}`);
    }
    assert.throws(() => sh.createShip(DEFAULT_SEED, null), /opts/);
    for (const bad of [0, -1, NaN]) {
      assert.throws(() => sh.createShip(DEFAULT_SEED, { r: bad }), /r/, `r inválido: ${String(bad)}`);
    }
    // r = 3M exacto y por debajo: sin geodésica circular (denom <= 0).
    assert.throws(() => sh.createShip(DEFAULT_SEED, { r: 3 * M }), /geodésica/);
    assert.throws(() => sh.createShip(DEFAULT_SEED, { r: 2.9 }), /geodésica/);
    for (const bad of [-0.1, NaN]) {
      assert.throws(() => sh.createShip(DEFAULT_SEED, { e: bad }), /e/, `e inválido: ${String(bad)}`);
    }
    // p <= M(3+e²): r=4, e=10 => 44 < 103.
    assert.throws(() => sh.createShip(DEFAULT_SEED, { r: 4, e: 10 }), /geodésica/);
    for (const bad of [-0.1, Math.PI + 0.1, NaN]) {
      assert.throws(() => sh.createShip(DEFAULT_SEED, { inclination: bad }), /inclination/, `inclination inválido: ${String(bad)}`);
    }
  }

  // --- T2.2 CA: empuje constante -> Δv = a·t en línea recta lejos del BH ---
  {
    // Nave en reposo a r = 1e6 M: gravedad ~M/r² = 1e-12 despreciable frente a
    // THRUST_MAX. Identidad + thrustForward=1 => a = THRUST_MAX·x̂ (se aleja del BH).
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    const R0 = 1e6;
    const s0 = Object.freeze({
      pos: Object.freeze([R0, 0, 0]),
      vel: Object.freeze([0, 0, 0]),
      orient: ID3,
      fuel: 100,
      thrust: 0,
      alive: true,
    });
    const T = 10;
    const dt = 0.01;
    let s = s0;
    for (let i = 0; i < T / dt; i++) s = sh.stepShip(s, dt, { thrustForward: 1 }, M);
    // Forma cerrada: Δv = a·T (RK4 exacto para a cte), x = R0 + ½·a·T².
    assert.ok(Math.abs(s.vel[0] - THRUST_MAX * T) < 1e-8, `Δv_x = ${s.vel[0]} vs ${THRUST_MAX * T}`);
    assert.ok(Math.abs(s.vel[1]) < 1e-11, `Δv_y = ${s.vel[1]} (debería ser ~0)`);
    assert.ok(Math.abs(s.vel[2]) < 1e-11, `Δv_z = ${s.vel[2]} (debería ser ~0)`);
    assert.ok(Math.abs(s.pos[0] - (R0 + 0.5 * THRUST_MAX * T * T)) < 1e-5, `x = ${s.pos[0]}`);
    assert.ok(Math.abs(s.pos[1]) < 1e-11 && Math.abs(s.pos[2]) < 1e-11, 'línea recta: y = z = 0');
    // Combustible: burn = FUEL_BURN_RATE·1·T = 10 kg (un eje a nivel 1).
    assert.ok(Math.abs(s.fuel - (100 - FUEL_BURN_RATE * T)) < 1e-8, `fuel = ${s.fuel}`);
    assert.equal(s.thrust, 1, 'thrust = |a|/THRUST_MAX = 1');
    // Pureza: nave original intacta; resultado congelado y determinista.
    assert.equal(s0.fuel, 100);
    assert.throws(() => { s.fuel = 0; }, TypeError);
    const replay = (() => {
      let r = s0;
      for (let i = 0; i < T / dt; i++) r = sh.stepShip(r, dt, { thrustForward: 1 }, M);
      return r;
    })();
    assert.deepEqual(s, replay, 'mismo resultado en replay');
  }

  // --- T2.2 CA: frame rotado 45° -> dirección exacta (columnas de R) ---
  {
    const c45 = Math.cos(Math.PI / 4);
    const s45 = Math.sin(Math.PI / 4);
    const R45 = Object.freeze([
      Object.freeze([c45, -s45, 0]),
      Object.freeze([s45, c45, 0]),
      Object.freeze([0, 0, 1]),
    ]);
    // Forward = columna 0 de R = (c45, s45, 0); Left = columna 1 = (−s45, c45, 0).
    const af = sh.shipThrustAccel({ thrustForward: 1 }, R45, [0, 0, 0]);
    assert.ok(Math.abs(af[0] - THRUST_MAX * c45) < 1e-15, `a_x = ${af[0]}`);
    assert.ok(Math.abs(af[1] - THRUST_MAX * s45) < 1e-15, `a_y = ${af[1]}`);
    assert.equal(af[2], 0);
    const al = sh.shipThrustAccel({ thrustLeft: 1 }, R45, [0, 0, 0]);
    assert.ok(Math.abs(al[0] + THRUST_MAX * s45) < 1e-15, `left a_x = ${al[0]}`);
    assert.ok(Math.abs(al[1] - THRUST_MAX * c45) < 1e-15, `left a_y = ${al[1]}`);
    // Superposición forward+left: |a| = THRUST_MAX·√2, thrust field = √2.
    const as = sh.shipThrustAccel({ thrustForward: 1, thrustLeft: 1 }, R45, [0, 0, 0]);
    const amag = Math.hypot(as[0], as[1], as[2]);
    assert.ok(Math.abs(amag - THRUST_MAX * Math.SQRT2) < 1e-15, `|a| = ${amag}`);
    // Integrado lejos del BH: Δv apunta a 45° exactos (componentes iguales).
    const s0 = Object.freeze({
      pos: Object.freeze([1e6, 0, 0]),
      vel: Object.freeze([0, 0, 0]),
      orient: R45,
      fuel: 100,
      thrust: 0,
      alive: true,
    });
    const T = 1;
    let s = s0;
    for (let i = 0; i < T / 0.01; i++) s = sh.stepShip(s, 0.01, { thrustForward: 1 }, M);
    assert.ok(Math.abs(s.vel[0] - THRUST_MAX * c45 * T) < 1e-9, `Δv_x = ${s.vel[0]}`);
    assert.ok(Math.abs(s.vel[1] - THRUST_MAX * s45 * T) < 1e-9, `Δv_y = ${s.vel[1]}`);
    assert.ok(Math.abs(s.vel[2]) < 1e-11, 'Δv_z ~ 0');
  }

  // --- Brake: frena en −v̂ con magnitud nivel·THRUST_MAX; |v|=0 => sin dirección ---
  {
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    const a = sh.shipThrustAccel({ brake: 1 }, ID3, [3, 4, 0]); // |v| = 5
    assert.ok(Math.abs(a[0] + 0.3) < 1e-15, `brake a_x = ${a[0]} (esperado −0.3)`);
    assert.ok(Math.abs(a[1] + 0.4) < 1e-15, `brake a_y = ${a[1]} (esperado −0.4)`);
    assert.equal(a[2], 0);
    const a0 = sh.shipThrustAccel({ brake: 1 }, ID3, [0, 0, 0]);
    assert.deepEqual(a0, [0, 0, 0], 'brake con |v| = 0 no tiene dirección');
  }

  // --- T2.2 CA: combustible monótono decreciente y nunca negativo ---
  {
    // Empuje total (1 eje, nivel 1): burn = 1 kg/s; 500 kg se agotan en 500 s.
    // 62000 ticks a dt = 1/120 (516.7 s) cubren el agotamiento + margen.
    const s0 = sh.createShip(DEFAULT_SEED, { r: 10 });
    const dt = 1 / 120;
    let s = s0;
    let prev = s0.fuel;
    for (let i = 0; i < 62000; i++) {
      s = sh.stepShip(s, dt, { thrustForward: 1 }, M);
      assert.ok(s.fuel >= 0, `fuel negativo en el tick ${i}: ${s.fuel}`);
      assert.ok(s.fuel <= prev + 1e-15, `fuel creció en el tick ${i}: ${prev} -> ${s.fuel}`);
      prev = s.fuel;
    }
    assert.equal(s.fuel, 0, 'fuel termina exactamente en 0 (clamp)');
    assert.equal(s.thrust, 0, 'sin combustible thrust = 0');
  }

  // --- T2.2 CA: empuje sin combustible (o nave muerta) = no-op ---
  {
    const s0 = sh.createShip(DEFAULT_SEED, { r: 10 });
    const dt = 1 / 120;
    const empty = Object.freeze({ ...s0, fuel: 0 });
    const withCmd = sh.stepShip(empty, dt, { thrustForward: 1, brake: 1, thrustLeft: 0.5 }, M);
    const coast = sh.stepShip(empty, dt, {}, M);
    assert.deepEqual(withCmd.pos, coast.pos, 'fuel = 0: pos idéntica a inercia');
    assert.deepEqual(withCmd.vel, coast.vel, 'fuel = 0: vel idéntica a inercia');
    assert.equal(withCmd.thrust, 0);
    assert.equal(withCmd.fuel, 0, 'fuel sigue en 0');
    // Nave muerta con combustible: tampoco empuja.
    const dead = Object.freeze({ ...s0, alive: false });
    const d1 = sh.stepShip(dead, dt, { thrustForward: 1 }, M);
    const d2 = sh.stepShip(dead, dt, {}, M);
    assert.deepEqual(d1.pos, d2.pos);
    assert.deepEqual(d1.vel, d2.vel);
    assert.equal(d1.thrust, 0);
    // Coast sin comandos: combustible intacto (byte a byte).
    assert.equal(coast.fuel, 0);
    const fresh = sh.stepShip(s0, dt, {}, M);
    assert.equal(fresh.fuel, s0.fuel, 'sin empuje no se consume combustible');
    assert.equal(fresh.thrust, 0);
  }

  // --- T2.2 fail-fast: ship, dt, M, commands y v fuera de dominio ---
  {
    const s0 = sh.createShip(DEFAULT_SEED, { r: 10 });
    const dt = 1 / 120;
    assert.throws(() => sh.stepShip(null, dt, {}, M), /ship/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, fuel: -1 }), dt, {}, M), /fuel/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, fuel: NaN }), dt, {}, M), /fuel/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, pos: Object.freeze([1, 2]) }), dt, {}, M), /pos/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, vel: Object.freeze([1, NaN, 0]) }), dt, {}, M), /vel/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, alive: 'si' }), dt, {}, M), /alive/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, orient: Object.freeze([[1, 0, 0]]) }), dt, {}, M), /orient/);
    for (const bad of [0, -1, NaN, '0.1']) {
      assert.throws(() => sh.stepShip(s0, bad, {}, M), /dt/, `dt inválido: ${String(bad)}`);
    }
    for (const bad of [0, -1, NaN]) {
      assert.throws(() => sh.stepShip(s0, dt, {}, bad), /M/, `M inválido: ${String(bad)}`);
    }
    assert.throws(() => sh.stepShip(s0, dt, null, M), /commands/);
    assert.throws(() => sh.stepShip(s0, dt, [], M), /commands/);
    assert.throws(() => sh.stepShip(s0, dt, { nope: 1 }, M), /desconocido/);
    for (const bad of [1.5, -0.1, NaN]) {
      assert.throws(() => sh.stepShip(s0, dt, { thrustForward: bad }, M), /thrustForward/, `nivel inválido: ${String(bad)}`);
      assert.throws(() => sh.stepShip(s0, dt, { brake: bad }, M), /brake/, `brake inválido: ${String(bad)}`);
    }
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    assert.throws(() => sh.shipThrustAccel({}, ID3, [1, 2]), /v/);
    assert.throws(() => sh.shipThrustAccel({}, ID3, [1, NaN, 0]), /v/);
    assert.throws(() => sh.shipThrustAccel({}, null, [0, 0, 0]), /orient/);
    assert.throws(() => sh.shipThrustAccel(null, ID3, [0, 0, 0]), /commands/);
  }

  // --- Lint A1: sin identificadores DOM/WebGL en ship.js ---
  {
    const text = readFileSync(join(srcDir, 'ship.js'), 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `ship.js contiene token DOM prohibido: ${tok}`);
    }
  }
}