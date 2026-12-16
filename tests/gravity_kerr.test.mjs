// Tests T20.2: geodésica nula ecuatorial Kerr (tracePhotonRayKerr/photonStateKerr).
// CA: (1) a*=0 ⇒ delegación bit-idéntica a tracePhotonRay (passthrough exacto);
// (2) determinismo (misma entrada ⇒ salida ===); (3) captura con caída radial
// (λ=0) en pasos finitos y minR ≤ r_h(a*); (4) asimetría frame-dragging: periastron
// progrado (λ>0) > retrógrado (λ<0) con el mismo |λ|, y ambos coinciden con la raíz
// de R̃(r)=0 por bisección (< 1e-6); (5) invariante nulo C = ṙ² − R̃/r⁴ ≈ 0 a lo
// largo de la traza (re-integrando la primera integral); (6) frontera: inicio dentro
// del horizonte, dirección puramente tangencial, entrada fuera del plano (D1),
// dt/maxSteps/escapeR inválidos, a* inválido; (7) photonStateKerr valida dominio
// (Δ ≤ 0 lanza; anclas a*=0: φ̇=λ/r², r̈=λ²/r³−3Mλ²/r⁴).
import assert from 'node:assert/strict';
import * as g from '../src/gravity.js';
import * as k from '../src/kerr.js';
import { step } from '../src/integrator.js';
import { RS, KERR_A_STAR_MAX } from '../src/config.js';

const M = 1;

// Rayo entrante desde (r0, 0) con componente tangencial dy (λ ∝ dy).
function rayIn(r0, dy) {
  const d = [-0.3, dy, 0];
  const n = Math.hypot(d[0], d[1]);
  return { pos: [r0, 0, 0], dir: [d[0] / n, d[1] / n, 0] };
}

// Raíz exterior de R̃(r)=0 (periastron analítico) por bisección en [r_h+ε, r0].
function periastronRoot(r0, lam, aStar) {
  const a = aStar * M;
  const R3 = (r) => {
    const P = r * r + a * a - a * lam;
    const D = r * r - 2 * M * r + a * a;
    return P * P - D * (lam - a) * (lam - a);
  };
  let lo = k.horizonR(aStar, M) + 1e-9;
  let hi = r0;
  // Bajar hasta encontrar signo (R̃(r0) > 0 siempre en los casos de prueba).
  for (let i = 0; i < 300 && R3(lo) > 0; i++) lo = lo + (hi - lo) / 4;
  for (let i = 0; i < 200; i++) {
    const mid = (lo + hi) / 2;
    if (R3(mid) > 0) hi = mid; else lo = mid;
  }
  return (lo + hi) / 2;
}

export default function () {
  // --- (1) a*=0: delegación bit-idéntica a tracePhotonRay ---
  {
    const { pos, dir } = rayIn(20, 0.2);
    const tk = g.tracePhotonRayKerr(pos, dir, M, 0, { dt: 0.01, maxSteps: 100000 });
    const ts = g.tracePhotonRay(pos, dir, M, { dt: 0.01, maxSteps: 100000 });
    assert.equal(tk.steps, ts.steps, 'a*=0: steps idénticos');
    assert.equal(tk.minR, ts.minR, 'a*=0: minR idéntico (===)');
    assert.equal(tk.captured, ts.captured, 'a*=0: captured idéntico');
    assert.equal(tk.escaped, ts.escaped, 'a*=0: escaped idéntico');
  }

  // --- (2) Determinismo: misma entrada ⇒ salida bit a bit ---
  {
    const { pos, dir } = rayIn(20, 0.2);
    const t1 = g.tracePhotonRayKerr(pos, dir, M, 0.9, { dt: 0.01 });
    const t2 = g.tracePhotonRayKerr(pos, dir, M, 0.9, { dt: 0.01 });
    assert.equal(t1.steps, t2.steps);
    assert.equal(t1.minR, t2.minR);
    assert.equal(t1.captured, t2.captured);
    assert.equal(t1.escaped, t2.escaped);
  }

  // --- (3) Captura radial (λ=0): caída libre hasta el horizonte ---
  {
    const t = g.tracePhotonRayKerr([20, 0, 0], [-1, 0, 0], M, 0.9, { dt: 0.01, maxSteps: 200000 });
    assert.ok(t.captured && !t.escaped, `caída radial debe capturar: ${JSON.stringify({ c: t.captured, e: t.escaped })}`);
    assert.ok(t.steps < 200000, 'captura radial en pasos finitos');
    assert.ok(t.minR <= k.horizonR(0.9, M) + 1e-9, `minR=${t.minR} ≤ r_h`);
  }

  // --- (4) Asimetría frame-dragging + periastron = raíz de R̃ ---
  {
    const aStar = 0.9;
    const tp = g.tracePhotonRayKerr(...Object.values(rayIn(20, 0.2)), M, aStar, { dt: 0.005, maxSteps: 400000 });
    const tr = g.tracePhotonRayKerr(...Object.values(rayIn(20, -0.2)), M, aStar, { dt: 0.005, maxSteps: 400000 });
    assert.ok(tp.escaped && tr.escaped, 'ambos rayos escapan (|minR| > r_h)');
    assert.ok(tp.minR > tr.minR, `periastron progrado > retrógrado: pro=${tp.minR} ret=${tr.minR}`);
    // λ de cada rayo: (r×d̂)·ẑ = r0·dy (con d̂ normalizado).
    const n = Math.hypot(0.3, 0.2);
    const lam = 20 * (0.2 / n);
    const rootP = periastronRoot(20, lam, aStar);
    const rootR = periastronRoot(20, -lam, aStar);
    assert.ok(Math.abs(tp.minR - rootP) < 1e-6, `minR pro ${tp.minR} vs raíz ${rootP}`);
    assert.ok(Math.abs(tr.minR - rootR) < 1e-6, `minR ret ${tr.minR} vs raíz ${rootR}`);
  }

  // --- (5) Invariante nulo C = ṙ² − R̃/r⁴ ≈ 0 a lo largo de la traza ---
  // Re-integración independiente con el mismo derivador (step + photonStateKerr):
  // la dinámica exacta conserva C; cualquier fuga la rompe photonStateKerr.
  {
    const aStar = 0.9;
    const a = aStar * M;
    const { pos, dir } = rayIn(20, 0.2);
    const n = Math.hypot(dir[0], dir[1]);
    const d0 = [dir[0] / n, dir[1] / n, 0];
    const lam = pos[0] * d0[1] - pos[1] * d0[0];
    const r0 = 20;
    const D0 = r0 * r0 - 2 * M * r0 + a * a;
    const P0 = r0 * r0 + a * a - a * lam;
    const R30 = P0 * P0 - D0 * (lam - a) * (lam - a);
    let s = [r0, 0, -Math.sqrt(R30) / (r0 * r0)]; // condición nula exacta, entrante
    let maxC = 0;
    for (let i = 0; i < 30000; i++) {
      const rr = s[0];
      const D = rr * rr - 2 * M * rr + a * a;
      const P = rr * rr + a * a - a * lam;
      const R3 = P * P - D * (lam - a) * (lam - a);
      const C = s[2] * s[2] - R3 / (rr * rr * rr * rr);
      if (Math.abs(C) > maxC) maxC = Math.abs(C);
      s = step(s, 0.01, (st) => g.photonStateKerr(st[0], st[1], st[2], lam, aStar, M));
      if (s[0] <= k.horizonR(aStar, M) || s[0] > 3 * r0) break; // captura o escape
    }
    assert.ok(maxC < 1e-6, `invariante nulo C violado: max|C|=${maxC}`);
  }

  // --- (6) Fronteras y dominio ---
  {
    const { pos, dir } = rayIn(20, 0.2);
    const rh = k.horizonR(0.9, M);
    // Inicio dentro del horizonte.
    assert.throws(() => g.tracePhotonRayKerr([rh - 0.1, 0, 0], [-1, 0, 0], M, 0.9), /horizonte/);
    // Dirección puramente tangencial (sin geodésica nula en r0).
    assert.throws(() => g.tracePhotonRayKerr([20, 0, 0], [0, 1, 0], M, 0.9), /tangencial/);
    // Entrada fuera del plano ecuatorial (D1).
    assert.throws(() => g.tracePhotonRayKerr([20, 0, 0.5], [-1, 0, 0], M, 0.9), /ecuatorial/);
    assert.throws(() => g.tracePhotonRayKerr([20, 0, 0], [-1, 0, 0.5], M, 0.9), /ecuatorial/);
    // opts inválidos.
    assert.throws(() => g.tracePhotonRayKerr(pos, dir, M, 0.9, { dt: 0 }), /dt/);
    assert.throws(() => g.tracePhotonRayKerr(pos, dir, M, 0.9, { maxSteps: 0 }), /maxSteps/);
    assert.throws(() => g.tracePhotonRayKerr(pos, dir, M, 0.9, { escapeR: 5 }), /escapeR/);
    // a* inválido.
    assert.throws(() => g.tracePhotonRayKerr(pos, dir, M, KERR_A_STAR_MAX + 1e-9), /a\*/);
    assert.throws(() => g.tracePhotonRayKerr(pos, dir, M, -0.5), /a\*/);
    assert.throws(() => g.tracePhotonRayKerr(pos, dir, M, NaN), /a\*/);
    // Nota: la rama R̃(r0)<0 es defensiva — con dirección unitaria |λ| ≤ r0 y
    // R̃(r0) > 0 siempre (verificado por barrido), inalcanzable por la API.
  }

  // --- (7) photonStateKerr: dominio y anclas a*=0 ---
  {
    // Δ ≤ 0 (dentro del horizonte) lanza.
    assert.throws(() => g.photonStateKerr(1.0, 0, -1, 5, 0.9, M), /Δ ≤ 0/);
    assert.throws(() => g.photonStateKerr(0, 0, -1, 5, 0.9, M), /r debe ser finito/);
    assert.throws(() => g.photonStateKerr(10, 0, NaN, 5, 0.9, M), /rdot/);
    assert.throws(() => g.photonStateKerr(10, 0, -1, Infinity, 0.9, M), /lambda/);
    // Anclas a*=0: φ̇ = λ/r², r̈ = λ²/r³ − 3Mλ²/r⁴ (verificado: en la esfera de
    // fotones r=3M, λ²=27M² da r̈=0 — órbita circular).
    const lam = 6;
    const r = 10;
    const [dr, dphi, ddv] = g.photonStateKerr(r, 0, -0.5, lam, 0, M);
    assert.equal(dr, -0.5, 'derivada de r = ṙ');
    assert.ok(Math.abs(dphi - lam / (r * r)) < 1e-15, `a*=0: φ̇ = λ/r² = ${lam / (r * r)}, obtenido ${dphi}`);
    const rddRef = (lam * lam) / (r ** 3) - (3 * M * lam * lam) / (r ** 4);
    assert.ok(Math.abs(ddv - rddRef) < 1e-14, `a*=0: r̈ = λ²/r³−3Mλ²/r⁴ = ${rddRef}, obtenido ${ddv}`);
  }

  // Lint A1: sin identificadores DOM/WebGL en el bloque Kerr de gravity.js.
  // (Cobertura global ya la hace gl.test; aquí solo anclas específicas.)
  assert.ok(RS === 2, 'RS = 2M (ancla)');
}