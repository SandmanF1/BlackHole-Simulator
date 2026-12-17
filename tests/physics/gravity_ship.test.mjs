// Tests T1.6: shipAccel (forma cartesiana exacta), shipAngMom, shipEnergy, propagateShip (RK4).
// Ancla de AGENTS.md (radial coordenada): r̈ = a⃗·r̂ + L²/r³ = −M/r² + L²/r³ − 3ML²/r⁴.
// shipAccel devuelve el vector cartesiano a⃗ = −(M/r² + 3ML²/r⁴)·r̂ (el +L²/r³ es centrífugo
// de polares y ya está en d²r⃗/dτ²; ver bugs.md #S2). Referencia independiente: Binet
// u'' + u = M/L² + 3Mu², verificado contra propagateShip a 2.3e-12 (una vuelta completa).
import assert from 'node:assert/strict';
import * as g from '../../src/physics/gravity.js';
import { vDot } from '../../src/physics/vec.js';
import { M, RS } from '../../src/physics/config.js';

export default function () {
  // --- shipAccel: forma y ancla radial ---
  {
    // Caída libre (L=0): a⃗ = −(M/r²)·r̂, puramente radial y atractiva.
    const r = [10, 0, 0], v = [0, 1, 0];
    const a = g.shipAccel(r, v, 0, M);
    assert.ok(Math.abs(a[0] + M / 100) < 1e-15, `a_x=${a[0]}`);
    assert.ok(Math.abs(a[1]) < 1e-15 && Math.abs(a[2]) < 1e-15, 'debe ser puramente radial');
    // Descomposición del ancla: a⃗·r̂ = −M/r² − 3ML²/r⁴  y  r̈ = a⃗·r̂ + L²/r³.
    const L = 3.5, rr = [6, 8, 0]; // |r| = 10
    const aa = g.shipAccel(rr, [0, 0, 0], L, M);
    const rHat = [rr[0] / 10, rr[1] / 10, rr[2] / 10];
    const aRadial = vDot(aa, rHat);
    const rdd = aRadial + (L * L) / 1000; // L²/r³
    const anchor = -M / 100 + (L * L) / 1000 - (3 * M * L * L) / 10000;
    assert.ok(Math.abs(aRadial - (-M / 100 - (3 * M * L * L) / 10000)) < 1e-15, 'a⃗·r̂ sin centrífugo');
    assert.ok(Math.abs(rdd - anchor) < 1e-14, `r̈=${rdd} vs ancla ${anchor}`);
    // Fail-fast.
    assert.throws(() => g.shipAccel([0, 0, 0], v, L, M), /r = 0/);
    assert.throws(() => g.shipAccel(r, v, NaN, M), /L/);
    assert.throws(() => g.shipAccel(r, v, L, 0), /M/);
    assert.throws(() => g.shipAccel(r, [0, Infinity, 0], L, M), /v/);
  }

  // --- shipAngMom / shipEnergy ---
  {
    assert.ok(Math.abs(g.shipAngMom([10, 0, 0], [0, 0.5, 0]) - 5) < 1e-15, 'L = |r×v|');
    assert.ok(g.shipAngMom([10, 0, 0], [1, 0, 0]) === 0, 'velocidad radial => L = 0');
    // Circular r=10: L² = M r²/(r−3M) = 100/7; Ẽ² = (1−2M/r)(1+L²/r²) = 0.8·(1+1/7).
    const Lc = Math.sqrt(100 / 7);
    const E = g.shipEnergy([10, 0, 0], [0, Lc / 10, 0], Lc, M);
    assert.ok(Math.abs(E - Math.sqrt(0.8 * (1 + 1 / 7))) < 1e-14, `E=${E}`);
    // Fail-fast: dentro del horizonte Ẽ² < 0.
    assert.throws(() => g.shipEnergy([1, 0, 0], [0, 0, 0], 0, M), /Ẽ²/);
    assert.throws(() => g.shipEnergy([0, 0, 0], [0, 0, 0], 0, M), /r = 0/);
  }

  // --- propagateShip: órbita circular r=10 (CA: error radial < 1e-3 tras 1000 ticks;
  //    L y Ẽ conservados < 1e-6 relativo en 10000 pasos) ---
  {
    const Lc = Math.sqrt(M * 100 / 7); // L_circ² = M r²/(r−3M), exacto
    let s = [10, 0, 0, 0, Lc / 10, 0];
    const L0 = g.shipAngMom([s[0], s[1], s[2]], [s[3], s[4], s[5]]);
    const E0 = g.shipEnergy([s[0], s[1], s[2]], [s[3], s[4], s[5]], L0, M);
    let dL = 0, dE = 0, dRad1k = 0;
    for (let i = 1; i <= 10000; i++) {
      s = g.propagateShip(s, 1e-3, null, M).state;
      const r = [s[0], s[1], s[2]], v = [s[3], s[4], s[5]];
      const Li = g.shipAngMom(r, v);
      const Ei = g.shipEnergy(r, v, Li, M);
      dL = Math.max(dL, Math.abs(Li - L0) / L0);
      dE = Math.max(dE, Math.abs(Ei - E0) / E0);
      if (i <= 1000) dRad1k = Math.max(dRad1k, Math.abs(Math.hypot(s[0], s[1]) - 10));
    }
    assert.ok(dRad1k < 1e-3, `error radial tras 1000 ticks = ${dRad1k}`);
    assert.ok(dL < 1e-6, `dL/L = ${dL}`);
    assert.ok(dE < 1e-6, `dE/E = ${dE}`);
  }

  // --- propagateShip: orbitando excéntrica con turning points exactos (8, 12) ---
  // L² = (f_a−f_p)/(f_p/r_p²−f_a/r_a²), f = 1−2M/r (ṙ=0 en ambos extremos).
  {
    const r_p = 8, r_a = 12;
    const f_p = 1 - 2 * M / r_p, f_a = 1 - 2 * M / r_a;
    const L2 = (f_a - f_p) / (f_p / (r_p * r_p) - f_a / (r_a * r_a));
    const L = Math.sqrt(L2);
    let s = [r_p, 0, 0, 0, L / r_p, 0];
    const Le0 = g.shipAngMom([s[0], s[1], s[2]], [s[3], s[4], s[5]]);
    const Ee0 = g.shipEnergy([s[0], s[1], s[2]], [s[3], s[4], s[5]], Le0, M);
    let dLe = 0, dEe = 0, rMax = 0, ang = 0, prev = 0;
    // dt=1e-3: una vuelta completa de esta órbita profunda toma τ ≈ 175 (~175k pasos).
    // Error RK4 global ~ dt⁴: conservación ~1e-11 y apoastro < 1e-3 (verificado).
    for (let i = 0; i < 250000 && ang < 2 * Math.PI; i++) {
      s = g.propagateShip(s, 1e-3, null, M).state;
      const rr = [s[0], s[1], s[2]], v = [s[3], s[4], s[5]];
      const Li = g.shipAngMom(rr, v);
      const Ei = g.shipEnergy(rr, v, Li, M);
      dLe = Math.max(dLe, Math.abs(Li - Le0) / Le0);
      dEe = Math.max(dEe, Math.abs(Ei - Ee0) / Ee0);
      rMax = Math.max(rMax, Math.hypot(s[0], s[1]));
      const a = Math.atan2(s[1], s[0]);
      let dA = a - prev;
      if (dA > Math.PI) dA -= 2 * Math.PI;
      if (dA < -Math.PI) dA += 2 * Math.PI;
      prev = a;
      ang += dA;
    }
    assert.ok(dLe < 1e-6 && dEe < 1e-6, `conservación excéntrica: dL/L=${dLe} dE/E=${dEe}`);
    assert.ok(Math.abs(rMax - r_a) < 1e-3, `apoastro=${rMax} vs ${r_a}`);
    assert.ok(ang >= 2 * Math.PI, `una vuelta completa: azimut=${ang}`);
  }

  // --- propagateShip: caída radial desde reposo r=3, corte por horizonte ---
  {
    let s = [3, 0, 0, 0, 0, 0]; // L = 0, v = 0
    let captured = false, rPrev = 3;
    for (let i = 0; i < 50000 && !captured; i++) {
      const out = g.propagateShip(s, 1e-3, null, M, { horizonR: RS });
      s = out.state;
      captured = out.captured;
      const r = Math.hypot(s[0], s[1]);
      assert.ok(r <= rPrev + 1e-12, 'caída libre: r monótono decreciente');
      rPrev = r;
    }
    assert.ok(captured, 'la caída desde r=3 debe cruzar el horizonte');
  }

  // --- thrust: null ≡ [0,0,0]; hover propio exacto y empuje que NO congela L (T14.7) ---
  {
    const s0 = [10, 0, 0, 0, 0.3, 0];
    const a = g.propagateShip(s0, 1e-3, null, M);
    assert.deepEqual(a.state, g.propagateShip(s0, 1e-3, [0, 0, 0], M).state);
    // Hover en r0=10: el empuje propio debe ser α = M/(r0²√f), f = 1−2M/r0; la conversión
    // radial ×√f del boost lo devuelve a M/r0² en el ODE => aceleración neta exacta 0.
    const f0 = 1 - 2 * M / 10;
    const alpha = M / (100 * Math.sqrt(f0));
    let s = [10, 0, 0, 0, 0, 0];
    for (let i = 0; i < 100; i++) s = g.propagateShip(s, 1e-3, [alpha, 0, 0], M).state;
    // Estado espacial invariante; el reloj coordinado avanza dt/dτ = 1/√f => t = 0.1/√0.8.
    assert.ok(Math.abs(s[0] - 10) < 1e-12 && Math.abs(s[3]) < 1e-12, 'hover: pos/vel invariantes');
    assert.ok(Math.abs(s[6] - 0.1 / Math.sqrt(f0)) < 1e-12, `hover: t=${s[6]}`);
    // Empuje tangencial propio en circular r=10: L ya no se conserva (deja de congelarse).
    const Lc = Math.sqrt(M * 100 / 7);
    let sc = [10, 0, 0, 0, Lc / 10, 0];
    const L0 = g.shipAngMom([sc[0], sc[1], sc[2]], [sc[3], sc[4], sc[5]]);
    for (let i = 0; i < 1000; i++) sc = g.propagateShip(sc, 1e-3, [0, 0.02, 0], M).state;
    const L1 = g.shipAngMom([sc[0], sc[1], sc[2]], [sc[3], sc[4], sc[5]]);
    assert.ok(L1 > L0, `empuje tangencial debe aumentar L: ${L0} -> ${L1}`);
    // Determinismo bit a bit.
    const t1 = g.propagateShip(s0, 1e-3, null, M).state;
    const t2 = g.propagateShip(s0, 1e-3, null, M).state;
    assert.deepEqual(t1, t2);
  }

  // --- Reloj coordinado en caída radial (T14.7): t(10→5) vs cuádratura mpmath ---
  {
    let s = [10, 0, 0, 0, 0, 0]; // caída desde el reposo en r=10 (E² = f(10) = 0.8)
    let r = 10;
    for (let i = 0; i < 200000 && r > 5; i++) {
      s = g.propagateShip(s, 1e-3, null, M).state;
      r = Math.hypot(s[0], s[1], s[2]);
    }
    assert.ok(r <= 5, `la caída debe llegar a r=5: r=${r}`);
    // Referencia independiente: t = ∫ E dr/(f√(E²−f)) con mpmath dps=25 => 34.1883731524647.
    // Tolerancia 1e-4: sobrepaso del último paso (~4e-5 relativo) + error RK4 (≪1e-6).
    const tRef = 34.1883731524647;
    assert.ok(Math.abs(s[6] - tRef) / tRef < 1e-4, `t(10→5)=${s[6]} vs ${tRef}`);
    // t > τ siempre en caída (el reloj coordinado va más lento cerca de M): τ closed-form.
    const eta = Math.acos((2 * 5) / 10 - 1);
    const tauRef = Math.sqrt(1000 / 8) * (eta + Math.sin(eta));
    assert.ok(s[6] > tauRef, `t=${s[6]} debe exceder τ=${tauRef}`);
  }

  // --- Fail-fast: frontera dt mínimo y estados inválidos (CA) ---
  {
    const s0 = [10, 0, 0, 0, 0.3, 0];
    assert.throws(() => g.propagateShip(s0, 0, null, M), /dt/);
    assert.throws(() => g.propagateShip(s0, -1e-3, null, M), /dt/);
    assert.throws(() => g.propagateShip(s0, NaN, null, M), /dt/);
    assert.throws(() => g.propagateShip(s0, Infinity, null, M), /dt/);
    assert.throws(() => g.propagateShip([10, 0, 0, 0, 0], 1e-3, null, M), /state/);
    assert.throws(() => g.propagateShip([10, 0, 0, 0, NaN, 0], 1e-3, null, M), /state/);
    assert.throws(() => g.propagateShip(s0, 1e-3, null, 0), /M/);
    assert.throws(() => g.propagateShip(s0, 1e-3, [1, 2], M), /thrustAccel/);
    assert.throws(() => g.propagateShip(s0, 1e-3, null, M, { horizonR: -1 }), /horizonR/);
  }
}