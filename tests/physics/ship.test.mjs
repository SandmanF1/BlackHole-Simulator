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
import * as sh from '../../src/physics/ship.js';
import * as g from '../../src/physics/gravity.js';
import { M, RS, FUEL_MAX_KG, THRUST_MAX, FUEL_BURN_RATE, SHIP_SPAWN_R, DEFAULT_SEED, TIDAL_DESTROY_R } from '../../src/physics/config.js';
import * as cfg from '../../src/physics/config.js';

const DT = 1e-3;
// Paso para arcos largos de presets (T5.1a): el período orbital (τ_apo ≈ 313)
// y τ de captura radial (≈ 280) exceden la ventana útil de DT = 1e-3.
const DT_PRESET = 0.01;
const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
const vec = (s) => [...s.pos, ...s.vel]; // puente objeto->vector de propagateShip

export default function () {
  // --- Forma y defaults ---
  {
    const s = sh.createShip(DEFAULT_SEED);
    assert.deepEqual(Object.keys(s).sort(), ['alive', 'coordTime', 'damage', 'fuel', 'lastSignal', 'orient', 'pos', 'thrust', 'time', 'vel']);
    assert.equal(s.fuel, FUEL_MAX_KG);
    assert.equal(s.thrust, 0);
    assert.equal(s.alive, true);
    assert.equal(s.time, 0);
    assert.equal(s.coordTime, 0);
    assert.equal(s.lastSignal, null);
    assert.equal(s.damage, 0);
    assert.deepEqual(s.orient, [[1, 0, 0], [0, 1, 0], [0, 0, 1]]);
    assert.equal(s.pos.length, 3);
    assert.equal(s.vel.length, 3);
    assert.ok(Math.abs(Math.hypot(...s.pos) - SHIP_SPAWN_R) < 1e-12, `|pos| = ${Math.hypot(...s.pos)}`);
    // Inmutabilidad: el objeto y sus arrays están congelados.
    assert.throws(() => { s.fuel = 1; }, TypeError);
    assert.throws(() => { s.pos[0] = 1; }, TypeError);
    assert.throws(() => { s.time = 1; }, TypeError);
    assert.throws(() => { s.lastSignal = {}; }, TypeError);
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

  // --- T2.2 CA (T14.7): empuje propio constante -> forma cerrada relativista lejos del BH ---
  {
    // Nave en reposo a r = 1e6 M: gravedad ~M/r² = 1e-12 despreciable frente a THRUST_MAX.
    // Identidad + thrustForward=1 => empuje propio α = THRUST_MAX·x̂ (se aleja del BH).
    // Límite plano de la 4-aceleración boosteada: dv/dτ = α√(1+v²) => v(τ) = sinh(ατ),
    // x(τ) = (cosh(ατ)−1)/α, t(τ) = sinh(ατ)/α (rapidez lineal en τ; Newton: v ≈ ατ).
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    const R0 = 1e6;
    const s0 = Object.freeze({
      pos: Object.freeze([R0, 0, 0]),
      vel: Object.freeze([0, 0, 0]),
      orient: ID3,
      fuel: 100,
      thrust: 0,
      alive: true,
      time: 0,
      coordTime: 0,
      lastSignal: null,
      damage: 0,
    });
    const T = 10;
    const dt = 0.01;
    let s = s0;
    for (let i = 0; i < T / dt; i++) s = sh.stepShip(s, dt, { thrustForward: 1 }, M);
    const alpha = THRUST_MAX;
    const vRef = Math.sinh(alpha * T);
    const xRef = (Math.cosh(alpha * T) - 1) / alpha;
    const tRef = Math.sinh(alpha * T) / alpha;
    // Tolerancias: error global RK4 (dt=0.01) medido ~7e-5 en v y ~1.5e-4 en x/t.
    assert.ok(Math.abs(s.vel[0] - vRef) < 1e-3, `Δv_x = ${s.vel[0]} vs sinh(${alpha * T}) = ${vRef}`);
    assert.ok(Math.abs(s.vel[1]) < 1e-11, `Δv_y = ${s.vel[1]} (debería ser ~0)`);
    assert.ok(Math.abs(s.vel[2]) < 1e-11, `Δv_z = ${s.vel[2]} (debería ser ~0)`);
    assert.ok(Math.abs(s.pos[0] - (R0 + xRef)) < 1e-2, `x = ${s.pos[0]} vs ${R0 + xRef}`);
    assert.ok(Math.abs(s.pos[1]) < 1e-11 && Math.abs(s.pos[2]) < 1e-11, 'línea recta: y = z = 0');
    // Reloj coordinado (T14.7): t = ∫Ẽdτ = sinh(ατ)/α en el mismo escenario.
    assert.ok(Math.abs(s.coordTime - tRef) < 1e-2, `coordTime = ${s.coordTime} vs ${tRef}`);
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
    // Integrado lejos del BH (T14.7): |v⃗| = sinh(|α|τ) a lo largo de la dirección del
    // empuje; la descomposición radial ×√f/tangencial introduce O(1e-6) de dirección.
    const s0 = Object.freeze({
      pos: Object.freeze([1e6, 0, 0]),
      vel: Object.freeze([0, 0, 0]),
      orient: R45,
      fuel: 100,
      thrust: 0,
      alive: true,
      time: 0,
      coordTime: 0,
      lastSignal: null,
      damage: 0,
    });
    const T = 1;
    let s = s0;
    for (let i = 0; i < T / 0.01; i++) s = sh.stepShip(s, 0.01, { thrustForward: 1 }, M);
    const vRef = Math.sinh(THRUST_MAX * T) / Math.SQRT2; // componentes 45° de sinh(0.5)
    assert.ok(Math.abs(s.vel[0] - vRef) < 1e-5, `Δv_x = ${s.vel[0]} vs ${vRef}`);
    assert.ok(Math.abs(s.vel[1] - vRef) < 1e-5, `Δv_y = ${s.vel[1]} vs ${vRef}`);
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
    for (const bad of [1.5, -1.5, NaN]) {
      assert.throws(() => sh.stepShip(s0, dt, { thrustForward: bad }, M), /thrustForward/, `nivel inválido: ${String(bad)}`);
    }
    for (const bad of [1.5, -0.1, NaN]) {
      assert.throws(() => sh.stepShip(s0, dt, { brake: bad }, M), /brake/, `brake inválido: ${String(bad)}`);
    }
    // T15.8a: retro-empuje firmado: -1 en thrustForward acelera en −col0.
    {
      const ID_REV = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
      const aRev = sh.shipThrustAccel(Object.freeze({ thrustForward: -1 }), ID_REV, [0, 0, 0]);
      assert.ok(aRev[0] < 0, `retro-empuje negativo: ${String(aRev)}`);
    }
    // T15.8b: orientOverride redirige el empuje sin tocar ship.orient.
    {
      // Nave en reposo sobre el eje x (gravedad pura en −X; el spawn canónico usa
      // fase azimutal aleatoria, así que se fija pos/vel a mano).
      const rest = Object.freeze({
        ...sh.createShip(DEFAULT_SEED, { r: 10, atRest: true }),
        pos: Object.freeze([10, 0, 0]),
        vel: Object.freeze([0, 0, 0]),
      });
      const cmdF = Object.freeze({ thrustForward: 1 });
      // Override: col0 (forward) = +Z, col1 (left) = +X, col2 (up) = +Y (rotación propia).
      const OVR = Object.freeze([
        Object.freeze([0, 1, 0]),
        Object.freeze([0, 0, 1]),
        Object.freeze([1, 0, 0]),
      ]);
      const withOvr = sh.stepShip(rest, dt, cmdF, M, {}, OVR);
      assert.ok(withOvr.vel[2] > 0, `override: empuje hacia +Z (col0), vel=${String(withOvr.vel)}`);
      assert.ok(withOvr.vel[1] === 0, 'override: sin componente Y');
      const noOvr = sh.stepShip(rest, dt, cmdF, M, {});
      assert.ok(noOvr.vel[2] === 0, 'default: sin componente Z (empuje y gravedad en el plano z=0)');
      assert.ok(noOvr.vel[0] !== 0, 'default: empuje a lo largo de X (col0 identidad)');
      assert.throws(
        () => sh.stepShip(rest, dt, cmdF, M, {}, Object.freeze([[NaN, 0, 0], [0, 1, 0], [0, 0, 1]])),
        /orient/, 'override inválido: fail-fast',
      );
    }
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    assert.throws(() => sh.shipThrustAccel({}, ID3, [1, 2]), /v/);
    assert.throws(() => sh.shipThrustAccel({}, ID3, [1, NaN, 0]), /v/);
    assert.throws(() => sh.shipThrustAccel({}, null, [0, 0, 0]), /orient/);
    assert.throws(() => sh.shipThrustAccel(null, ID3, [0, 0, 0]), /commands/);
  }

  // --- T2.3: caída radial desde 5r_s — captura finita y determinista, evento 1×,
  //     telemetría de última señal y el bucle sigue corriendo tras la captura ---
  {
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    const dt = 1 / 120;
    // Nave en reposo en r = 5·r_s = 10 (sin empuje): caída radial con L = 0.
    const mkShip = () => Object.freeze({
      pos: Object.freeze([10, 0, 0]),
      vel: Object.freeze([0, 0, 0]),
      orient: ID3,
      fuel: FUEL_MAX_KG,
      thrust: 0,
      alive: true,
      time: 0,
      coordTime: 0,
      lastSignal: null,
      damage: 0,
    });
    const fly = () => {
      let s = mkShip();
      let events = 0;
      let capturedAt = -1;
      for (let i = 0; i < 20000 && capturedAt < 0; i++) {
        const prev = s;
        s = sh.stepShip(s, dt, {}, M);
        if (sh.shipConsumedEvent(prev, s) !== null) {
          events += 1;
          capturedAt = s.time;
        }
      }
      return { s, events, capturedAt };
    };
    const r1 = fly();
    const r2 = fly();
    assert.ok(r1.capturedAt > 0, 'la caída debe capturar en ticks finitos (< 20000)');
    assert.deepEqual(r1.s, r2.s, 'determinista: mismo estado final en doble replay');
    assert.equal(r1.events, 1, `evento ship_consumed emitido ${r1.events}× (debe ser 1)`);
    assert.equal(r1.s.alive, false);
    // Telemetría de última señal: pos/r/tiempo del tick de captura.
    const ls = r1.s.lastSignal;
    assert.ok(ls !== null, 'lastSignal grabado en la captura');
    const rCap = Math.hypot(ls.pos[0], ls.pos[1], ls.pos[2]);
    assert.ok(rCap <= RS, `lastSignal.r = ${rCap} <= r_s = ${RS}`);
    assert.deepEqual([...ls.pos], [...r1.s.pos], 'lastSignal.pos == pos del tick de captura');
    assert.equal(ls.time, r1.capturedAt, 'lastSignal.time == tiempo del tick de captura');
    // Ancla física independiente: τ(r0=10 -> r_s) de la cicloidal cerrada.
    // RK4 a dt=1/120: error medido 2.2e-4; tolerancia 1e-3 (margen ~4.5x).
    const ref = g.freeFallTau(10, RS, M);
    const rel = Math.abs(r1.capturedAt - ref) / ref;
    assert.ok(rel < 1e-3, `τ captura num = ${r1.capturedAt} vs closed-form ${ref} (rel ${rel})`);
    // El bucle sigue corriendo tras la captura: no-op de identidad, sin errores
    // ni eventos nuevos, aunque le den comandos.
    let s = r1.s;
    let evAfter = 0;
    for (let i = 0; i < 200; i++) {
      const prev = s;
      s = sh.stepShip(s, dt, { thrustForward: 1, brake: 1 }, M);
      if (sh.shipConsumedEvent(prev, s) !== null) evAfter += 1;
    }
    assert.equal(s, r1.s, 'nave muerta: stepShip devuelve el MISMO objeto (congelada)');
    assert.equal(evAfter, 0, 'sin eventos nuevos tras la captura');
  }

  // --- T2.3 fronteras: r = r_s exacto captura; r_s + ε no (en el primer tick) ---
  {
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    const mkAt = (x) => Object.freeze({
      pos: Object.freeze([x, 0, 0]),
      vel: Object.freeze([0, 0, 0]),
      orient: ID3,
      fuel: FUEL_MAX_KG,
      thrust: 0,
      alive: true,
      time: 0,
      coordTime: 0,
      lastSignal: null,
      damage: 0,
    });
    // Frontera exacta r = r_s: el criterio es r <= horizonR -> captura en el 1er tick.
    const atRS = mkAt(RS);
    const s1 = sh.stepShip(atRS, 1 / 120, {}, M);
    assert.equal(s1.alive, false, 'r = r_s exacto: SÍ captura');
    assert.ok(Math.hypot(...s1.pos) <= RS, 'pos de captura dentro o en el horizonte');
    assert.notEqual(sh.shipConsumedEvent(atRS, s1), null, 'evento en la frontera exacta');
    // r_s + ε con dt pequeño: NO captura en 100 ticks (recorre ~1e-9 << ε).
    const eps = 1e-6;
    let s = mkAt(RS + eps);
    for (let i = 0; i < 100; i++) s = sh.stepShip(s, 1e-6, {}, M);
    assert.ok(s.alive, `r_s + ε con dt=1e-6: sigue viva tras 100 ticks (r = ${Math.hypot(...s.pos)})`);
    // ...y captura eventualmente en ticks finitos (con dt del sim).
    let s2 = mkAt(RS + eps);
    let n = 0;
    while (s2.alive && n < 100000) {
      s2 = sh.stepShip(s2, 1 / 120, {}, M);
      n += 1;
    }
    assert.ok(!s2.alive && n < 100000, `r_s + ε captura eventualmente (n = ${n})`);
  }

  // --- T2.3 sin falsos positivos: órbita circular estable no captura ---
  {
    const s0 = sh.createShip(DEFAULT_SEED, { r: 10 });
    let s = s0;
    for (let i = 0; i < 3600; i++) s = sh.stepShip(s, 1 / 120, {}, M);
    assert.ok(s.alive, 'órbita circular r=10 sobrevive 3600 ticks');
    assert.equal(s.lastSignal, null, 'sin captura: lastSignal null');
    assert.ok(Math.abs(Math.hypot(...s.pos) - 10) < 1e-3, `r se mantiene ~10 (r = ${Math.hypot(...s.pos)})`);
    assert.equal(sh.shipConsumedEvent(s0, s), null, 'sin transición: sin evento');
  }

  // --- T2.3 fail-fast: opts/horizonR y campos time/lastSignal inválidos ---
  {
    const s0 = sh.createShip(DEFAULT_SEED, { r: 10 });
    const dt = 1 / 120;
    assert.throws(() => sh.stepShip(s0, dt, {}, M, null), /opts/);
    for (const bad of [0, -1, NaN, 'x']) {
      assert.throws(() => sh.stepShip(s0, dt, {}, M, { horizonR: bad }), /horizonR/, `horizonR inválido: ${String(bad)}`);
    }
    // horizonR = null desactiva el corte (la nave cruza y sigue): no captura nunca.
    const noCut = sh.stepShip(s0, dt, {}, M, { horizonR: null });
    assert.ok(noCut.alive);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, time: -1 }), dt, {}, M), /time/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, time: NaN }), dt, {}, M), /time/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, lastSignal: { pos: [1, 2], r: 1, time: 0 } }), dt, {}, M), /lastSignal/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, lastSignal: { pos: [1, 2, 3], r: -1, time: 0 } }), dt, {}, M), /lastSignal/);
    assert.throws(() => sh.stepShip(Object.freeze({ ...s0, lastSignal: { pos: [1, 2, 3], r: 1, time: NaN } }), dt, {}, M), /lastSignal/);
  }

  // --- T2.4 mareas: daño acumulado determinista, destrucción instantánea,
  //     umbrales configurables y precedencia sobre la captura ---
  {
    const ID3 = Object.freeze([Object.freeze([1, 0, 0]), Object.freeze([0, 1, 0]), Object.freeze([0, 0, 1])]);
    const mkAt = (x, vx = 0) => Object.freeze({
      pos: Object.freeze([x, 0, 0]),
      vel: Object.freeze([vx, 0, 0]),
      orient: ID3,
      fuel: FUEL_MAX_KG,
      thrust: 0,
      alive: true,
      time: 0,
      coordTime: 0,
      lastSignal: null,
      damage: 0,
    });
    const dt = 1 / 120;

    // (1) tidal INACTIVO por defecto: la caída radial de T2.3 no cambia —
    //     captura en el horizonte con damage = 0 intacto.
    {
      let s = mkAt(10);
      let n = 0;
      while (s.alive && n < 20000) {
        s = sh.stepShip(s, dt, {}, M);
        n += 1;
      }
      assert.equal(s.alive, false, 'sin tidal: la caída captura');
      assert.equal(s.damage, 0, 'sin tidal: damage se queda en 0');
      assert.ok(s.lastSignal.r <= RS, `sin tidal: captura en el horizonte (r = ${s.lastSignal.r})`);
    }

    // (2) Daño acumulado determinista y monótono: nave en reposo en r=6 (dentro de
    //     warnR=12, fuera de destroyR=2.4) con tidal activo. El daño crece con el
    //     warning y destruye antes del horizonte.
    {
      const fly = () => {
        let s = mkAt(6);
        let prevDamage = 0;
        let destroyedAt = -1;
        for (let i = 0; i < 20000 && destroyedAt < 0; i++) {
          s = sh.stepShip(s, dt, {}, M, { tidal: true });
          assert.ok(s.damage >= 0 && s.damage <= 1, `damage fuera de [0,1]: ${s.damage}`);
          assert.ok(s.damage >= prevDamage, `damage no monótono en el tick ${i}: ${prevDamage} -> ${s.damage}`);
          if (s.alive) assert.ok(s.damage < 1, `viva con damage = 1 en el tick ${i}`);
          prevDamage = s.damage;
          if (!s.alive) destroyedAt = s.time;
        }
        return { s, destroyedAt };
      };
      const r1 = fly();
      const r2 = fly();
      assert.ok(r1.destroyedAt > 0, 'el daño acumulado debe destruir la nave en ticks finitos');
      assert.deepEqual(r1.s, r2.s, 'daño acumulado determinista (doble replay)');
      assert.equal(r1.s.damage, 1, 'destruida: damage = 1');
      assert.ok(r1.s.lastSignal.r > RS, `destruida fuera del horizonte (r = ${r1.s.lastSignal.r})`);
      // Ancla: la destrucción ocurre antes que la captura por horizonte (que sería
      // τ = freeFallTau(6, 2) ≈ 25.9); con daño acumulado llega antes.
      const tauCapture = g.freeFallTau(6, RS, M);
      assert.ok(r1.destroyedAt < tauCapture, `destruida en τ=${r1.destroyedAt} < τ_captura=${tauCapture}`);
      // Freeze tras la destrucción: misma referencia, sin errores.
      const after = sh.stepShip(r1.s, dt, { thrustForward: 1 }, M, { tidal: true });
      assert.equal(after, r1.s, 'nave destruida: no-op de identidad');
    }

    // (3) Destrucción instantánea a r < destroyR: nave en r=2.5 con vX = −10 y un
    //     tick grande: cruza 2.4 en un paso -> destruida con damage = 1.
    {
      const s0 = mkAt(2.5, -10);
      const s1 = sh.stepShip(s0, 0.01, {}, M, { tidal: true });
      const rNew = Math.hypot(...s1.pos);
      assert.equal(s1.alive, false, 'r < destroyR: destrucción instantánea');
      assert.equal(s1.damage, 1);
      assert.ok(rNew < TIDAL_DESTROY_R, `pos de destrucción r = ${rNew} < ${TIDAL_DESTROY_R}`);
      assert.ok(rNew > RS, `destrucción instantánea fuera del horizonte (r = ${rNew})`);
      assert.equal(s1.lastSignal.r, rNew);
    }

    // (4) Precedencia observable: nave en reposo en r=2.3 (entre RS y destroyR).
    //     Con tidal: destrucción instantánea (r < destroyR). Sin tidal: sobrevive
    //     (r > RS, sin captura) — la diferencia es el modo de muerte.
    {
      const withTidal = sh.stepShip(mkAt(2.3), dt, {}, M, { tidal: true });
      assert.equal(withTidal.alive, false, 'tidal activo: r=2.3 < destroyR destruye');
      assert.ok(withTidal.lastSignal.r > RS, 'muerte por marea fuera del horizonte');
      const noTidal = sh.stepShip(mkAt(2.3), dt, {}, M);
      assert.equal(noTidal.alive, true, 'tidal inactivo: r=2.3 > RS sobrevive un tick');
    }

    // (5) Umbrales configurables en stepShip: destroyR = 5.4 (custom) destruye
    //     instantáneamente donde el default (2.4) deja vivir.
    {
      const s1 = sh.stepShip(mkAt(5.5, -10), 0.01, {}, M, { tidal: true, warnR: 20, destroyR: 5.4 });
      assert.equal(s1.alive, false, 'custom destroyR=5.4: destrucción instantánea');
      const rNew = Math.hypot(...s1.pos);
      assert.ok(rNew < 5.4, `destrucción a r = ${rNew} < 5.4`);
      assert.equal(s1.damage, 1);
      // Control: con destroyR default la misma nave sobrevive este tick.
      const s2 = sh.stepShip(mkAt(5.5, -10), 0.01, {}, M, { tidal: true });
      assert.equal(s2.alive, true, 'default destroyR: sobrevive este tick');
    }

    // (6) Fail-fast: opts.tidal no booleano, umbrales inválidos, damage inválido.
    {
      const s0 = mkAt(10);
      assert.throws(() => sh.stepShip(s0, dt, {}, M, { tidal: 'si' }), /tidal/);
      assert.throws(() => sh.stepShip(s0, dt, {}, M, { tidal: true, warnR: 4, destroyR: 12 }), /destroyR < warnR/);
      assert.throws(() => sh.stepShip(s0, dt, {}, M, { tidal: true, destroyR: 0 }), /destroyR/);
      assert.throws(() => sh.stepShip(s0, dt, {}, M, { tidal: true, warnR: NaN }), /warnR/);
      // Sin tidal los umbrales no se validan (inofensivos).
      assert.doesNotThrow(() => sh.stepShip(s0, dt, {}, M, { warnR: -1 }));
      for (const bad of [-0.1, 1.5, NaN, undefined]) {
        assert.throws(
          () => sh.stepShip(Object.freeze({ ...s0, damage: bad }), dt, {}, M),
          /damage/,
          `damage inválido: ${String(bad)}`,
        );
      }
    }
  }

  // --- T5.1a: presets de órbita (ORBIT_PRESETS) — forma cerrada por preset ---
  {
    // Tabla: congelada, 4 entradas con nombres únicos y opts congelados.
    assert.ok(Object.isFrozen(cfg.ORBIT_PRESETS), 'ORBIT_PRESETS congelada');
    assert.equal(cfg.ORBIT_PRESETS.length, 4);
    assert.equal(new Set(cfg.ORBIT_PRESETS.map((p) => p.name)).size, 4, 'nombres únicos');
    for (const p of cfg.ORBIT_PRESETS) {
      assert.ok(Object.isFrozen(p) && Object.isFrozen(p.opts), `${p.name}: entrada y opts congelados`);
      assert.ok(p.name.length > 0);
    }

    // 1) CIRCULAR 5rs: r = 5·r_s = 10M, e = 0 — estable (error radial < 1e-3).
    {
      const preset = cfg.ORBIT_PRESETS[0];
      assert.equal(preset.opts.r, 5 * RS);
      assert.equal(preset.opts.e, 0);
      let s = sh.createShip(DEFAULT_SEED, preset.opts);
      let dRad = 0;
      for (let i = 0; i < 1000; i += 1) {
        s = sh.stepShip(s, DT, {}, M);
        dRad = Math.max(dRad, Math.abs(Math.hypot(...s.pos) - preset.opts.r));
      }
      assert.ok(dRad < 1e-3, `circular estable: error radial = ${dRad}`);
    }

    // 2) ELÍPTICA e=0.5, periastro 10M: r_min = 10 y r_apo = r(1+e)/(1−e) = 30.
    {
      const preset = cfg.ORBIT_PRESETS[1];
      assert.equal(preset.opts.r, 10 * M);
      assert.equal(preset.opts.e, 0.5);
      let s = sh.createShip(DEFAULT_SEED, preset.opts);
      let rmin = Infinity;
      let rmax = -Infinity;
      // τ_apo ≈ 313 (medido): 40000 ticks × 0.01 = 400 de tiempo propio.
      for (let i = 0; i < 40000; i += 1) {
        s = sh.stepShip(s, DT_PRESET, {}, M);
        const r = Math.hypot(...s.pos);
        if (r < rmin) rmin = r;
        if (r > rmax) rmax = r;
      }
      const rApo = (10 * M) * (1 + 0.5) / (1 - 0.5); // forma cerrada
      assert.ok(Math.abs(rmin - 10 * M) < 1e-3, `r_min = ${rmin} ≈ 10M`);
      assert.ok(Math.abs(rmax - rApo) < 1e-3, `r_apo = ${rmax} ≈ ${rApo}`);
      assert.ok(s.alive, 'la elíptica no captura en 40000 ticks');
    }

    // 3) HIPERBÓLICA e=2, periastro 10M: L = Darwin exacta, Ẽ > 1 (no acotada)
    //    y escape radial (r crece sin cota).
    {
      const preset = cfg.ORBIT_PRESETS[2];
      assert.equal(preset.opts.e, 2);
      const s0 = sh.createShip(DEFAULT_SEED, preset.opts);
      const L = g.shipAngMom(s0.pos, s0.vel);
      const p = preset.opts.r * (1 + preset.opts.e);
      const Ld = Math.sqrt((p * p * M) / (p - M * (3 + preset.opts.e * preset.opts.e)));
      assert.ok(Math.abs(L - Ld) < 1e-12, `L = ${L} vs Darwin ${Ld}`);
      assert.ok(g.shipEnergy(s0.pos, s0.vel, L, M) > 1, 'Ẽ > 1: órbita no acotada');
      let s = s0;
      // Escape radial: con DT_PRESET, 20000 ticks = τ=200 → r ≈ 78 (medido).
      for (let i = 0; i < 20000; i += 1) s = sh.stepShip(s, DT_PRESET, {}, M);
      assert.ok(s.alive, 'la hiperbólica no captura');
      assert.ok(Math.hypot(...s.pos) > 50, `escape: r = ${Math.hypot(...s.pos)} > 50 tras 20000 ticks`);
    }

    // 4) CAÍDA RADIAL 20rs: spawn en reposo (L = 0 exacto), r decreciente,
    //    captura finita con τ vs cicloidal cerrada, y doble replay idéntico.
    {
      const preset = cfg.ORBIT_PRESETS[3];
      assert.equal(preset.opts.r, 40 * M);
      assert.equal(preset.opts.atRest, true);
      const run = () => {
        let s = sh.createShip(DEFAULT_SEED, preset.opts);
        assert.equal(g.shipAngMom(s.pos, s.vel), 0, 'L = 0 exacto en el spawn');
        assert.ok(s.pos[0] * s.vel[0] + s.pos[1] * s.vel[1] + s.pos[2] * s.vel[2] === 0, 'reposo: pos·vel = 0');
        let rPrev = Math.hypot(...s.pos);
        let tick = 0;
        // Captura a τ ≈ 280 (medido): con DT_PRESET son ~28000 ticks.
        while (s.alive && tick < 40000) {
          s = sh.stepShip(s, DT_PRESET, {}, M);
          const r = Math.hypot(...s.pos);
          assert.ok(r <= rPrev + 1e-12, 'caída radial: r monótono decreciente');
          rPrev = r;
          tick += 1;
        }
        return { s, tick };
      };
      const { s, tick } = run();
      assert.ok(tick < 40000 && !s.alive, `captura finita en tick ${tick}`);
      const tauRef = g.freeFallTau(40 * M, RS, M);
      const rel = Math.abs(s.time - tauRef) / tauRef;
      assert.ok(rel < 1e-3, `τ = ${s.time} vs cicloidal ${tauRef} (rel ${rel})`);
      const again = run();
      assert.equal(JSON.stringify(again.s), JSON.stringify(s), 'doble replay idéntico');
      assert.equal(again.tick, tick);
    }

    // atRest: fail-fast de tipo y de compatibilidad con e ≠ 0.
    assert.throws(() => sh.createShip(DEFAULT_SEED, { atRest: 1 }), /atRest debe ser booleano/);
    assert.throws(() => sh.createShip(DEFAULT_SEED, { r: 40, e: 0.5, atRest: true }), /exige e = 0/);
  }

  // --- Lint A1: sin identificadores DOM/WebGL en ship.js ---
  {
    const text = readFileSync(join(srcDir, 'physics', 'ship.js'), 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `ship.js contiene token DOM prohibido: ${tok}`);
    }
  }
}