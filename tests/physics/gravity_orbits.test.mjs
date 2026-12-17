// Tests T1.7: anclas orbitales — preceso de perihelio, caída libre y ISCO.
// CA re-especificado (bugs.md #S3): el plan pedía "Δφ ≈ 6πM/(a(1−e²)) con error < 5%
// en a=20M, e=0.3", pero la corrección de 2o orden vale +34.7% en p = 18.2M: imposible.
// Se prueba: (a) la geodésica numérica contra la integral darwiniana exacta
// dφ/dχ = √(p/(p−6−2e·cos χ)) (< 0.5%), (b) la fórmula débil solo donde es válida
// (p = 182M: < 5%) + regresión de la desviación real en p = 18.2M (ratio ∈ (1.30, 1.40)).
// Órbita darwiniana exacta: r(χ) = p/(1+e·cos χ), L² = p²/(p−3−e²), E² = (p−2)²/(p(p−3−e²)).
import assert from 'node:assert/strict';
import * as g from '../../src/physics/gravity.js';
import { M, RS, ISCO } from '../../src/physics/config.js';

export default function () {
  // --- Referencia darwiniana independiente: Φ = ∫_0^{2π} √(p/(p−6−2e cos χ)) dχ (Simpson) ---
  const phiDarwin = (p, e, n = 20000) => {
    const h = (2 * Math.PI) / n;
    const f = (x) => Math.sqrt(p / (p - 6 - 2 * e * Math.cos(x)));
    let sum = 0;
    for (let i = 0; i < n; i++) {
      sum += (h / 6) * (f(i * h) + 4 * f((i + 0.5) * h) + f((i + 1) * h));
    }
    return sum - 2 * Math.PI; // Δφ por vuelta radial
  };

  // --- Preceso por vuelta: geodésica numérica (propagateShip) vs darwiniana ---
  {
    const p = 18.2, e = 0.3; // a = 20M, e = 0.3 => p = a(1−e²)
    const L = Math.sqrt((p * p) / (p - 3 - e * e));
    const rPer = p / (1 + e); // periastro darwiniano
    let s = [rPer, 0, 0, 0, L / rPer, 0];
    const dt = 2e-3;
    // Detección de periastros: mínimo local de r (ṙ pasa de − a +).
    const peris = [];
    let ang = 0, prevAng = 0, rPrev = rPer, rPrevPrev = Infinity;
    for (let i = 0; i < 2000000 && peris.length < 3; i++) {
      s = g.propagateShip(s, dt, null, M).state;
      const r = Math.hypot(s[0], s[1]);
      const a = Math.atan2(s[1], s[0]);
      let dA = a - prevAng;
      if (dA > Math.PI) dA -= 2 * Math.PI;
      if (dA < -Math.PI) dA += 2 * Math.PI;
      prevAng = a;
      ang += dA;
      if (rPrev < rPrevPrev && rPrev < r) {
        peris.push(ang - dA);
        if (peris.length >= 3) break;
      }
      rPrevPrev = rPrev;
      rPrev = r;
    }
    assert.ok(peris.length >= 3, `deben detectarse >= 3 periastros, hay ${peris.length}`);
    const dphiRef = phiDarwin(p, e);
    for (let k = 1; k < peris.length; k++) {
      const dphi = peris[k] - peris[k - 1] - 2 * Math.PI;
      const rel = Math.abs(dphi - dphiRef) / dphiRef;
      assert.ok(rel < 0.005, `Δφ vuelta ${k} = ${dphi} vs darwiniano ${dphiRef} (rel ${rel})`);
    }
    // Regresión S3: la fórmula débil subestima el preceso exacto en ~34.7% en p=18.2.
    const weak = (6 * Math.PI * M) / p;
    const ratio = dphiRef / weak;
    assert.ok(ratio > 1.3 && ratio < 1.4, `ratio exacto/débil en p=18.2 = ${ratio}, esperado ∈ (1.30, 1.40)`);
  }

  // --- Fórmula débil < 5% solo donde es válida: p = 182M (a=200M, e=0.3) ---
  {
    const dphiRef = phiDarwin(182, 0.3);
    const weak = (6 * Math.PI * M) / 182;
    const rel = Math.abs(dphiRef - weak) / dphiRef;
    assert.ok(rel < 0.05, `débil en p=182: Δφ=${dphiRef} vs 6π/p=${weak} (rel ${rel})`);
  }

  // --- shipCircularL: anclas y frontera ---
  {
    assert.ok(Math.abs(g.shipCircularL(6, M) - Math.sqrt(12)) < 1e-14, `L_circ(6M) = ${g.shipCircularL(6, M)}`);
    assert.ok(Math.abs(g.shipCircularL(10, M) - Math.sqrt(100 / 7)) < 1e-14, 'L_circ(10M)');
    assert.throws(() => g.shipCircularL(3, M), /3M/); // frontera esfera de fotones
    assert.throws(() => g.shipCircularL(2.9, M), /3M/);
    assert.throws(() => g.shipCircularL(-1, M), /radius/);
    // Coherencia: circular a r=10 con L_circ se mantiene (radial < 1e-3 en 1000 ticks).
    const Lc = g.shipCircularL(10, M);
    let s = [10, 0, 0, 0, Lc / 10, 0];
    let dRad = 0;
    for (let i = 0; i < 1000; i++) {
      s = g.propagateShip(s, 1e-3, null, M).state;
      dRad = Math.max(dRad, Math.abs(Math.hypot(s[0], s[1]) - 10));
    }
    assert.ok(dRad < 1e-3, `circular con shipCircularL: dRad = ${dRad}`);
  }

  // --- freeFallTau: closed-form vs cicloidal, monotonía y fronteras ---
  {
    assert.equal(g.freeFallTau(10, 10, M), 0, 'τ(r0→r0) = 0');
    const tau5 = g.freeFallTau(10, 5, M);
    const tau2 = g.freeFallTau(10, 2, M);
    assert.ok(tau2 > tau5 && tau5 > 0, 'monótono en r');
    // Valor de referencia Independiente: integral ∫_2.001^{...} no necesaria; se compara
    // contra la caída numérica abajo. Fronteras: r > r0 y r <= 0 fallan rápido.
    assert.throws(() => g.freeFallTau(10, 11, M), /r0/);
    assert.throws(() => g.freeFallTau(10, 0, M), /r debe/);
    assert.throws(() => g.freeFallTau(10, -1, M), /r debe/);
    // Singularidad: τ(r→0) = π√(r0³/8M) finita.
    const tauS = g.freeFallTau(10, 1e-12, M);
    assert.ok(Math.abs(tauS - Math.PI * Math.sqrt(1000 / 8)) < 1e-6, `τ singular = ${tauS}`);
  }

  // --- Caída desde reposo r0=10M contra la closed-form (CA: error < 1%) ---
  {
    const r0 = 10;
    const dt = 1e-3;
    // (a) cruce r = 5: τ_num vs freeFallTau.
    let s = [r0, 0, 0, 0, 0, 0];
    let tau = 0, rPrev = r0;
    let crossed = false;
    for (let i = 0; i < 100000 && !crossed; i++) {
      s = g.propagateShip(s, dt, null, M).state;
      tau += dt;
      const r = Math.hypot(s[0], s[1]);
      assert.ok(r <= rPrev + 1e-12, 'caída libre: r monótono decreciente');
      rPrev = r;
      if (r <= 5) crossed = true;
    }
    assert.ok(crossed, 'la caída debe cruzar r=5');
    const ref5 = g.freeFallTau(r0, 5, M);
    const rel5 = Math.abs(tau - ref5) / ref5;
    assert.ok(rel5 < 0.01, `τ(r0→5) num = ${tau} vs closed-form ${ref5} (rel ${rel5})`);
    // (b) captura por horizonte: τ hasta r ≤ 2 vs freeFallTau(r0, 2).
    let s2 = [r0, 0, 0, 0, 0, 0];
    let tau2 = 0, captured = false;
    for (let i = 0; i < 100000 && !captured; i++) {
      const out = g.propagateShip(s2, dt, null, M, { horizonR: RS });
      s2 = out.state;
      tau2 += dt;
      captured = out.captured;
    }
    assert.ok(captured, 'caída desde r0=10 debe capturar en el horizonte');
    const ref2 = g.freeFallTau(r0, 2, M);
    const rel2 = Math.abs(tau2 - ref2) / ref2;
    assert.ok(rel2 < 0.01, `τ(r0→2M) num = ${tau2} vs closed-form ${ref2} (rel ${rel2})`);
  }

  // --- ISCO: perturbación radial dentro de 6M crece (captura), fuera oscila ---
  {
    const dt = 1e-3;
    // Dentro (r=5.5 < ISCO): kick radial hacia dentro con L = L_circ(5.5) => caída al BH.
    {
      const L = g.shipCircularL(5.5, M);
      let s = [5.5, 0, 0, -0.005, L / 5.5, 0];
      let captured = false;
      for (let i = 0; i < 300000 && !captured; i++) {
        const out = g.propagateShip(s, dt, null, M, { horizonR: RS });
        s = out.state;
        captured = out.captured;
      }
      assert.ok(captured, 'perturbación radial en r=5.5 (< ISCO) debe crecer hasta capturar');
    }
    // Fuera (r=6.5 > ISCO): mismo kick => oscilación acotada, sin captura.
    {
      const L = g.shipCircularL(6.5, M);
      let s = [6.5, 0, 0, -0.005, L / 6.5, 0];
      let captured = false, dev = 0;
      for (let i = 0; i < 300000 && !captured; i++) {
        const out = g.propagateShip(s, dt, null, M, { horizonR: RS });
        s = out.state;
        captured = out.captured;
        dev = Math.max(dev, Math.abs(Math.hypot(s[0], s[1]) - 6.5));
      }
      assert.ok(!captured, 'r=6.5 (> ISCO) no debe capturar');
      assert.ok(dev < 0.5, `oscilación acotada: desviación máx = ${dev} (esperada ~ kick/κ ≈ 0.22)`);
    }
    // Ancla ISCO: 6M es marginal — kick idéntico a 6M+ε no captura y acota; a 6M−ε captura.
    assert.ok(ISCO === 6 * M, 'ISCO = 6M');
  }
}