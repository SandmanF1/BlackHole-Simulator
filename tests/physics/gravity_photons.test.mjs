// Tests T1.4: photonAccel (valores conocidos, sin NaN hacia r->0) + deflectAngle.
// Referencia exacta: integración RK4 de Binet u'' + u = 3M u^2 (rama entrante, u(0)=0),
// convergencia verificada dt=1e-5 vs 1e-6 (< 1e-10 de diferencia).
//
// CA corregido (ver bugs.md #S1): el plan pedía "α ≈ 4M/b con error < 2% para b ≥ 10 r_s",
// pero la corrección de 2o orden (15π/16)(M/b) vale 14.7% en b = 10 r_s: imposible cumplirlo
// contra la fórmula débil. Se prueba (a) el rayo contra la geodésica exacta (< 0.5%) en
// b = 10/20/50 r_s y (b) la fórmula débil < 2% solo donde es válida (b ≥ 100 r_s),
// más un caso de regresión que documenta la desviación real (+18%) en b = 10 r_s.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as g from '../../src/physics/gravity.js';
import { RS, B_CRIT, PHOTON_SPHERE } from '../../src/physics/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');

// Referencia exacta: deflexión por integración de Binet (independiente de la forma vectorial).
function alphaBinet(b, M = 1, dt = 1e-5) {
  const deriv = (s) => [s[1], 3 * M * s[0] * s[0] - s[0]];
  let s = [0, 1 / b]; // u = 0 (infinito), du/dφ = 1/b
  let phi = 0;
  const maxSteps = Math.ceil(2.0 / dt);
  for (let i = 0; i < maxSteps; i++) {
    const k1 = deriv(s);
    const y2 = [s[0] + (dt / 2) * k1[0], s[1] + (dt / 2) * k1[1]];
    const k2 = deriv(y2);
    const y3 = [s[0] + (dt / 2) * k2[0], s[1] + (dt / 2) * k2[1]];
    const k3 = deriv(y3);
    const y4 = [s[0] + dt * k3[0], s[1] + dt * k3[1]];
    const k4 = deriv(y4);
    const sNew = [
      s[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      s[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
    ];
    if (sNew[1] <= 0) {
      const frac = s[1] / (s[1] - sNew[1]); // cruce de w dentro del paso
      return 2 * (phi + frac * dt) - Math.PI;
    }
    s = sNew;
    phi += dt;
  }
  throw new Error('alphaBinet: no convergió');
}

// Rayo que llega desde x=-R con dirección +x y parámetro de impacto b (b² = |r0×d0|² = b²).
function rayDeflect(b, M = 1, opts = {}) {
  const R = 40 * b;
  return g.deflectAngle([-R, b, 0], [1, 0, 0], M, opts);
}

export default function () {
  // --- photonAccel: valor conocido a mano ---
  // r=(10,0,0), d=(0,1,0): b²=100; a = -3·1·100·(10,0,0)/10^5 = (-0.03, 0, 0).
  const a = g.photonAccel([10, 0, 0], [0, 1, 0], 1);
  assert.ok(Math.abs(a[0] + 0.03) < 1e-12 && Math.abs(a[1]) < 1e-15 && Math.abs(a[2]) < 1e-15);

  // Sin NaN hacia r -> 0: valores finitos (grandes) hasta el borde del dominio; r=0 lanza.
  for (const eps of [1e-2, 1e-4, 1e-6, 1e-9]) {
    const aa = g.photonAccel([eps, 0, 0], [0, 1, 0], 1);
    assert.ok(aa.every(Number.isFinite), `photonAccel no finito en r=${eps}`);
  }
  assert.throws(() => g.photonAccel([0, 0, 0], [0, 1, 0], 1), /r = 0/);
  assert.throws(() => g.photonAccel([1, 0, 0], [0, 1, 0], 0), /M/);
  // T6.2c3 (B4): gravity migró a checks.js — mensaje de vec3 unificado al estilo
  // camera/render. Dominio idéntico: array de longitud 2 sigue rechazado; solo
  // cambia el texto del error.
  assert.throws(() => g.photonAccel([1, 0], [0, 1, 0], 1), /se esperaba vec3/);

  // --- deflectAngle vs geodésica exacta (CA corregido, parte a): b = 10/20/50 r_s ---
  for (const rs of [10, 20, 50]) {
    const b = rs * RS;
    const num = rayDeflect(b);
    const ref = alphaBinet(b);
    const rel = Math.abs(num / ref - 1);
    assert.ok(rel < 0.005, `b=${rs} r_s: desviación ${rel} >= 0.5% (num=${num}, ref=${ref})`);
  }

  // --- Fórmula débil α ≈ 4M/b < 2% donde es válida (CA corregido, parte b): b ≥ 100 r_s ---
  for (const rs of [100, 200, 400]) {
    const b = rs * RS;
    const num = rayDeflect(b);
    const weak = 4 / b; // M = 1
    const rel = Math.abs(num / weak - 1);
    assert.ok(rel < 0.02, `b=${rs} r_s: |α−4M/b|/(4M/b) = ${rel} >= 2%`);
  }

  // --- Caso de regresión de la CA mal especificada: en b = 10 r_s la fórmula débil
  // se desvía ~18% (corrección de 2o orden). Si alguien "arregla" el código para
  // cumplir el CA original, este assert falla. ---
  const b10 = 10 * RS;
  const num10 = rayDeflect(b10);
  const ratio = num10 / (4 / b10);
  assert.ok(ratio > 1.15 && ratio < 1.21, `ratio α/(4M/b) en 10 r_s = ${ratio}, esperado ~1.18`);

  // Convergencia propia: dt más fino no cambia el resultado de forma significativa.
  const fine = rayDeflect(20, 1, { dt: 20 / 64 });
  const coarse = rayDeflect(20, 1, { dt: 20 / 16 });
  assert.ok(Math.abs(fine / coarse - 1) < 0.002);

  // Fail-fast de dt inválido.
  assert.throws(() => g.deflectAngle([100, 5, 0], [1, 0, 0], 1, { dt: 0 }), /dt/);
  assert.throws(() => g.deflectAngle([100, 5, 0], [1, 0, 0], 1, { dt: -1 }), /dt/);

  // ============ T1.5: tracePhotonRay ============
  const M = 1;
  // Rayo con parámetro de impacto asintótico b desde r0. La dirección debe ser la
  // geodésica, no la recta: por la primera integral de Binet (du/dφ)² = 1/b² − u² + 2Mu³,
  // la velocidad radial en r0 es dr/dλ = −b·du/dφ y la tangencial b/r0. Una dirección
  // recta a r0 finito corresponde a un parámetro de impacto asintótico distinto
  // (E² = 1 − 2Mb²/r0³ ≠ 1) y invierte el caso crítico (verificado numéricamente).
  const rayFromB = (r0, b) => {
    const u0 = 1 / r0;
    const du = Math.sqrt(1 / (b * b) - u0 * u0 + 2 * M * u0 ** 3); // > 0: entrante
    return { pos: [r0, 0, 0], dir: [-b * du, b / r0, 0] };
  };

  // Referencia analítica: periastron r_min desde la primera integral de Binet. Punto de
  // giro: g(u) = 1/b² − u² + 2Mu³ = 0. Si g(1/(3M)) ≥ 0 no hay giro (captura); si no,
  // la raíz menor u₁ da r_min = 1/u₁ (bisección: g monótona decreciente en (0, 1/(3M))).
  const analyticRmin = (b) => {
    const gc = (u) => 1 / (b * b) - u * u + 2 * M * u * u * u;
    const uc = 1 / (3 * M);
    if (gc(uc) >= 0) return null;
    let lo = 1e-12, hi = uc;
    for (let i = 0; i < 200; i++) {
      const mid = (lo + hi) / 2;
      if (gc(mid) > 0) lo = mid; else hi = mid;
    }
    return 1 / lo;
  };

  // b_crit bilateral: b_crit − ε captura en ticks finitos; b_crit + ε escapa.
  const eps = 1e-3 * B_CRIT;
  {
    const { pos, dir } = rayFromB(10, B_CRIT - eps);
    const t = g.tracePhotonRay(pos, dir, M, { dt: 0.01, maxSteps: 400000 });
    assert.ok(t.captured && !t.escaped, `b_crit−ε debe capturar: ${JSON.stringify({ c: t.captured, e: t.escaped, steps: t.steps })}`);
    assert.ok(t.steps < 400000, 'captura debe terminar en ticks finitos');
    assert.ok(t.minR <= RS + 0.05, `minR=${t.minR} debe tocar el horizonte`);
  }
  {
    const { pos, dir } = rayFromB(10, B_CRIT + eps);
    const t = g.tracePhotonRay(pos, dir, M, { dt: 0.01, maxSteps: 400000 });
    assert.ok(t.escaped && !t.captured, `b_crit+ε debe escapar: ${JSON.stringify({ c: t.captured, e: t.escaped, steps: t.steps })}`);
    assert.ok(t.steps < 400000, 'escape debe terminar en ticks finitos');
    assert.ok(t.minR > PHOTON_SPHERE, `rayo con b>b_crit no debe cruzar la esfera de fotones: minR=${t.minR}`);
    // Periastron coincide con la referencia analítica de Binet.
    const ref = analyticRmin(B_CRIT + eps);
    assert.ok(Math.abs(t.minR - ref) < 1e-3, `minR=${t.minR} vs analítico ${ref}`);
  }

  // Esfera de fotones: b == b_crit (fp) asymptota a 3M y permanece muchos ticks cerca
  // antes de decidir. El desenlace (captura/escape) depende de la representación fp de
  // √27 (~1e-16) y NO se afirma; las firmas sí: alcanza r ≈ 3M y permanece allí
  // (muchos más ticks con r < 3.5 que los casos claros b=2 y b=8).
  {
    const { pos, dir } = rayFromB(10, B_CRIT);
    const t = g.tracePhotonRay(pos, dir, M, { dt: 0.01, maxSteps: 400000, recordSamples: true });
    assert.ok(t.minR <= PHOTON_SPHERE + 0.01, `el rayo crítico debe alcanzar r ≈ 3M: minR=${t.minR}`);
    let n35 = 0;
    for (const [x, y, z] of t.samples) {
      const r = Math.sqrt(x * x + y * y + z * z);
      if (r < 3.5 * M) n35++;
    }
    assert.ok(n35 >= 1500, `el rayo crítico debe permanecer cerca de la esfera de fotones: n35=${n35}`);
  }

  // Casos claros: b=2 cae rápido; b=8 escapa sin llegar a 3M, con periastron
  // coincidente con la referencia analítica.
  {
    const a = rayFromB(10, 2);
    const ta = g.tracePhotonRay(a.pos, a.dir, M, { dt: 0.01, maxSteps: 400000 });
    assert.ok(ta.captured && ta.steps < 100000, 'b=2 debe capturar rápido');
    const c = rayFromB(10, 8);
    const tc = g.tracePhotonRay(c.pos, c.dir, M, { dt: 0.01, maxSteps: 400000 });
    assert.ok(tc.escaped && tc.minR > PHOTON_SPHERE, `b=8 debe escapar con minR > 3M: minR=${tc.minR}`);
    const ref8 = analyticRmin(8);
    assert.ok(Math.abs(tc.minR - ref8) < 1e-3, `minR(b=8)=${tc.minR} vs analítico ${ref8}`);
  }

  // Determinismo: misma entrada -> mismo resultado bit a bit.
  {
    const { pos, dir } = rayFromB(10, B_CRIT + eps);
    const t1 = g.tracePhotonRay(pos, dir, M, { dt: 0.01 });
    const t2 = g.tracePhotonRay(pos, dir, M, { dt: 0.01 });
    assert.equal(t1.steps, t2.steps);
    assert.equal(t1.minR, t2.minR);
    assert.equal(t1.captured, t2.captured);
    assert.equal(t1.escaped, t2.escaped);
  }

  // Fail-fast: dt/maxSteps inválidos; inicio dentro del horizonte; escapeR <= |r0|.
  {
    const { pos, dir } = rayFromB(10, 3);
    assert.throws(() => g.tracePhotonRay(pos, dir, M, { dt: 0 }), /dt/);
    assert.throws(() => g.tracePhotonRay(pos, dir, M, { maxSteps: 0 }), /maxSteps/);
    assert.throws(() => g.tracePhotonRay([1, 0, 0], dir, M), /horizonte/);
    assert.throws(() => g.tracePhotonRay(pos, dir, M, { escapeR: 5 }), /escapeR/);
  }

  // Lint A1: sin identificadores DOM/WebGL en gravity.js.
  const text = readFileSync(join(srcDir, 'physics', 'gravity.js'), 'utf8');
  for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
    assert.ok(!text.includes(tok), `gravity.js contiene token DOM prohibido: ${tok}`);
  }
}
