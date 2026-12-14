// Tests T1.8: observables — gravRedshift, timeDilation, tidalMagnitude, isInsideHorizon,
// isInsidePhotonSphere. CA: z(r) monótono, clampado a un máximo de config nunca Infinity,
// z(r_s·(1+ε)) ≈ 1/√ε; dilatación estática = √(1−r_s/r) exacto; mareas ∝ 1/r³;
// fronteras r = r_s, r = 0. Anclas: 1+z = 1/√(1−r_s/r), dτ/dt = √(1−r_s/r), marea 2M/r³.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as o from '../src/observables.js';
import { RS, HUD_Z_CLAMP } from '../src/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const M = 1;
const rs = 2 * M;

export default function () {
  // --- gravRedshift: valor exacto en r = 4M ---
  // 1 − r_s/r = 0.5 => 1+z = √2 => z = √2 − 1.
  {
    const z = o.gravRedshift(4 * M, M);
    assert.ok(Math.abs(z - (Math.SQRT2 - 1)) < 1e-15, `z(4M) = ${z}, esperado √2−1 = ${Math.SQRT2 - 1}`);
  }

  // --- CA: z(r_s·(1+ε)) ≈ 1/√ε (ε = 1e-8 => 1/√ε = 1e4) ---
  {
    const eps = 1e-8;
    const z = o.gravRedshift(rs * (1 + eps), M);
    const inv = 1 / Math.sqrt(eps); // 1e4
    // z = √((1+ε)/ε) − 1 ≈ 1/√ε − 1: relative a 1/√ε la desviación es ~√ε = 1e-4.
    assert.ok(Math.abs(z / inv - 1) < 1e-3, `z(r_s(1+1e-8)) = ${z} vs 1/√ε = ${inv}`);
    // Forma exacta de la ancla: 1+z = 1/√(1−r_s/r) = √((1+ε)/ε).
    // Tolerancia RELATIVA 1e-7: la sustracción 1 − r_s/r en ε=1e-8 cancela ~8 dígitos
    // (error fp absoluto ~1e-16 ⇒ ~1e-8 relativo en ε ⇒ ~5e-9 relativo en 1+z ~ 1e4).
    // La ancla exacta se verifica sin cancelación en r = 4M (tolerancia 1e-15 abajo).
    assert.ok(Math.abs((1 + z) / Math.sqrt((1 + eps) / eps) - 1) < 1e-7, '1+z vs ancla exacta');
  }

  // --- CA: clampado a un máximo de config, nunca Infinity ---
  {
    // r = r_s exacto: sin clamp la fórmula daría Infinity.
    assert.equal(o.gravRedshift(rs, M), HUD_Z_CLAMP, 'z(r_s) = clamp');
    // Justo por encima: 1+z = 1e6 => z ≈ 1e6−1 > clamp => satura.
    assert.equal(o.gravRedshift(rs * (1 + 1e-12), M), HUD_Z_CLAMP, 'z(r_s(1+1e-12)) = clamp');
    // Por debajo del rodilla de clamp (z ≈ 999 < 1e4) NO satura.
    const z = o.gravRedshift(rs * (1 + 1e-6), M);
    assert.ok(z < HUD_Z_CLAMP && Math.abs(z - 999) < 1, `z(r_s(1+1e-6)) = ${z}`);
    // Dentro del horizonte: sin emisoras estáticas => satura (nunca NaN).
    assert.equal(o.gravRedshift(M, M), HUD_Z_CLAMP, 'z(r < r_s) = clamp');
    // Nunca Infinity en toda la grilla.
    for (let i = 1; i <= 2000; i++) {
      const r = rs * (1 + i * 1e-6) * (1 + i / 500);
      const zz = o.gravRedshift(r, M);
      assert.ok(Number.isFinite(zz) && zz >= 0 && zz <= HUD_Z_CLAMP, `z(${r}) = ${zz} fuera de [0, clamp]`);
    }
  }

  // --- CA: z(r) monótono (no creciente) + límite débil z ≈ M/r ---
  {
    let prev = Infinity;
    for (let i = 0; i < 5000; i++) {
      const r = rs * (1 + 1e-9) + (i / 5000) * 1000 * rs;
      const z = o.gravRedshift(r, M);
      assert.ok(z <= prev + 0, `z no monótono en r=${r}: ${z} > ${prev}`);
      prev = z;
    }
    // Límite débil: z → M/r para r ≫ r_s.
    const rBig = 1e6 * M;
    assert.ok(Math.abs(o.gravRedshift(rBig, M) - M / rBig) / (M / rBig) < 1e-5, 'z ≈ M/r en r=1e6M');
  }

  // --- timeDilation: exacta √(1−r_s/r), frontera r = r_s, fail-fast dentro ---
  {
    assert.ok(Math.abs(o.timeDilation(4 * M, M) - Math.sqrt(0.5)) < 1e-15, 'dilatación exacta en 4M');
    assert.equal(o.timeDilation(rs, M), 0, 'd τ/dt = 0 en r = r_s (frontera exacta)');
    // Monótona creciente hacia 1.
    let prev = -1;
    for (let i = 1; i <= 1000; i++) {
      const r = rs + (i / 1000) * 100 * rs;
      const d = o.timeDilation(r, M);
      assert.ok(d > prev && d < 1, `dilatación no monótona en r=${r}: ${d}`);
      prev = d;
    }
    // r → ∞: dτ/dt → 1 (corrección −M/r).
    assert.ok(Math.abs(o.timeDilation(1e6 * M, M) - (1 - 1e-6)) < 1e-11, 'dilatación → 1');
    // Identidad con el redshift: (1+z)·dτ/dt = 1 exacto fuera de la zona de clamp.
    for (const r of [2.0001 * rs, 3 * rs, 10 * rs, 100 * rs]) {
      const prod = (1 + o.gravRedshift(r, M)) * o.timeDilation(r, M);
      assert.ok(Math.abs(prod - 1) < 1e-14, `(1+z)·dil = ${prod} en r=${r}`);
    }
    // Fail-fast: dentro del horizonte (dominio estático roto) y r ≤ 0.
    assert.throws(() => o.timeDilation(M, M), /r_s/);
    assert.throws(() => o.timeDilation(0, M), /r/);
    assert.throws(() => o.timeDilation(-1, M), /r/);
  }

  // --- tidalMagnitude: ∝ 1/r³ exacto, lineal en M, frontera ---
  {
    assert.ok(Math.abs(o.tidalMagnitude(10, M) - 0.002) < 1e-18, 'marea(10M) = 2M/1000');
    // Escala 1/r³ exacta (potencias de 2: aritmética fp exacta).
    assert.equal(o.tidalMagnitude(20, M) / o.tidalMagnitude(10, M), 1 / 8, '∝ 1/r³');
    assert.equal(o.tidalMagnitude(30, M) / o.tidalMagnitude(10, M), 1 / 27, '∝ 1/r³');
    // Lineal en M.
    assert.equal(o.tidalMagnitude(10, 2 * M) / o.tidalMagnitude(10, M), 2, 'lineal en M');
    // En el horizonte: 2M/(2M)³ = 1/(4M²) = 0.25 (M=1).
    assert.ok(Math.abs(o.tidalMagnitude(rs, M) - 0.25) < 1e-15, 'marea en r_s');
    // Decrece a 0 y fail-fast r ≤ 0.
    assert.ok(o.tidalMagnitude(1000, M) < o.tidalMagnitude(10, M) / 100, 'decrece');
    assert.throws(() => o.tidalMagnitude(0, M), /r/);
    assert.throws(() => o.tidalMagnitude(-2, M), /r/);
  }

  // --- isInsideHorizon / isInsidePhotonSphere: fronteras r = r_s, r = 3M, r = 0 ---
  {
    assert.equal(o.isInsideHorizon(rs, M), false, 'r = r_s: SOBRE el horizonte, no dentro');
    assert.equal(o.isInsideHorizon(rs + 1e-9, M), false, 'justo fuera del horizonte');
    assert.equal(o.isInsideHorizon(rs - 1e-9, M), true, 'justo dentro del horizonte');
    assert.equal(o.isInsideHorizon(0.5 * rs, M), true, 'interior');
    assert.equal(o.isInsideHorizon(0, M), true, 'frontera r = 0: dentro');
    assert.equal(o.isInsideHorizon(10 * rs, M), false, 'exterior claro');

    assert.equal(o.isInsidePhotonSphere(3 * M, M), false, 'r = 3M: SOBRE la esfera de fotones');
    assert.equal(o.isInsidePhotonSphere(3 * M - 1e-9, M), true, 'justo dentro');
    assert.equal(o.isInsidePhotonSphere(2 * M, M), true, 'en el horizonte => dentro de la esfera');
    assert.equal(o.isInsidePhotonSphere(0, M), true, 'frontera r = 0');
    assert.equal(o.isInsidePhotonSphere(6 * M, M), false, 'ISCO: fuera de la esfera');
    // Consistencia de dominios: dentro del horizonte => dentro de la esfera de fotones.
    for (let i = 1; i <= 100; i++) {
      const r = (i / 100) * rs;
      assert.ok(!o.isInsideHorizon(r, M) || o.isInsidePhotonSphere(r, M), `consistencia en r=${r}`);
    }
    // Fail-fast.
    assert.throws(() => o.isInsideHorizon(0, 0), /M/);
    assert.throws(() => o.isInsidePhotonSphere(-1, M), /r/);
    assert.throws(() => o.isInsideHorizon(NaN, M), /r/);
  }

  // --- Lint A1: sin identificadores DOM/WebGL en observables.js ---
  {
    const text = readFileSync(join(srcDir, 'observables.js'), 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `observables.js contiene token DOM prohibido: ${tok}`);
    }
  }
}