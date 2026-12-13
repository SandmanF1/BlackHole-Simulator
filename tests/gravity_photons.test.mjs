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
import * as g from '../src/gravity.js';
import { RS } from '../src/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');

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
  assert.throws(() => g.photonAccel([1, 0], [0, 1, 0], 1), /vector 3/);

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

  // Lint A1: sin identificadores DOM/WebGL en gravity.js.
  const text = readFileSync(join(srcDir, 'gravity.js'), 'utf8');
  for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
    assert.ok(!text.includes(tok), `gravity.js contiene token DOM prohibido: ${tok}`);
  }
}
