// Tests T2.1: estado de la nave + spawn en órbita configurable.
// CA: spawn determinista por semilla; órbita inicial circular estable (error radial
// < 1e-3 tras 1000 ticks sin input); fail-fast de parámetros fuera de dominio.
// Anclas: L unificado de Darwin L² = p²M/(p−M(3+e²)) (e=0 => L_circ² = Mr²/(r−3M)),
// spawn en periastro (ṙ = 0 => pos·vel = 0), plano orbital con normal rotX(i)·ẑ.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as sh from '../src/ship.js';
import * as g from '../src/gravity.js';
import { M, RS, FUEL_MAX_KG, SHIP_SPAWN_R, DEFAULT_SEED } from '../src/config.js';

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

  // --- Lint A1: sin identificadores DOM/WebGL en ship.js ---
  {
    const text = readFileSync(join(srcDir, 'ship.js'), 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `ship.js contiene token DOM prohibido: ${tok}`);
    }
  }
}