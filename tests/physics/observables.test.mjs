// Tests T1.8: observables — gravRedshift, timeDilation, tidalMagnitude, isInsideHorizon,
// isInsidePhotonSphere. CA: z(r) monótono, clampado a un máximo de config nunca Infinity,
// z(r_s·(1+ε)) ≈ 1/√ε; dilatación estática = √(1−r_s/r) exacto; mareas ∝ 1/r³;
// fronteras r = r_s, r = 0. Anclas: 1+z = 1/√(1−r_s/r), dτ/dt = √(1−r_s/r), marea 2M/r³.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as o from '../../src/physics/observables.js';
import { RS, HUD_Z_CLAMP, TIDAL_WARN_R, TIDAL_DESTROY_R } from '../../src/physics/config.js';

const srcDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src');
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

  // --- T2.4 tidalWarning: 0 lejos, ->1 al umbral, monótono, umbrales configurables ---
  {
    const wR = TIDAL_WARN_R; // 12
    const dR = TIDAL_DESTROY_R; // 2.4
    // Lejos del BH: warning 0 (r >= warnR), incluida la frontera exacta.
    assert.equal(o.tidalWarning(100, M), 0, 'r >> warnR: warning 0');
    assert.equal(o.tidalWarning(wR, M), 0, 'r = warnR exacto: warning 0');
    assert.equal(o.tidalWarning(wR + 1e-9, M), 0, 'ligeramente fuera de warnR: 0');
    // Cerca: warning 1 (r <= destroyR), incluida la frontera y r = 0.
    assert.equal(o.tidalWarning(dR, M), 1, 'r = destroyR exacto: warning 1');
    assert.equal(o.tidalWarning(dR - 1e-9, M), 1, 'ligeramente dentro de destroyR: 1');
    assert.equal(o.tidalWarning(0, M), 1, 'r = 0 (frontera admisible): satura en 1 sin evaluar T(0)');
    // Monotonía estricta al acercarse: 200 muestras de wR a dR con r decreciente.
    let prev = -1;
    for (let i = 0; i <= 200; i++) {
      const r = wR - ((wR - dR) * i) / 200; // de wR (i=0) hasta dR (i=200)
      const w = o.tidalWarning(r, M);
      assert.ok(w >= prev && w >= 0 && w <= 1, `monotonía/rango en r=${r}: w=${w} prev=${prev}`);
      if (i > 0 && r < wR && r > dR) {
        assert.ok(w > prev, `crecimiento estricto en r=${r}: ${prev} -> ${w}`);
      }
      prev = w;
    }
    // Forma cerrada intermedia (lineal en la marea T = 2M/r³):
    // w(6) = ((wR/6)³ − 1) / ((wR/dR)³ − 1) = (8 − 1)/(125 − 1) = 7/124.
    const w6 = ((wR / 6) ** 3 - 1) / ((wR / dR) ** 3 - 1);
    assert.ok(Math.abs(o.tidalWarning(6, M) - w6) < 1e-15, `w(6) = ${o.tidalWarning(6, M)} vs ${w6}`);
    assert.ok(Math.abs(w6 - 7 / 124) < 1e-15, `w(6) = ${w6} vs 7/124`);
    // Continuidad en las fronteras: el límite lateral coincide con el valor asignado.
    assert.ok(Math.abs(o.tidalWarning(wR - 1e-12, M)) < 1e-9, 'continuo en warnR por debajo');
    assert.ok(Math.abs(o.tidalWarning(dR + 1e-12, M) - 1) < 1e-9, 'continuo en destroyR por encima');
    // Independencia de M: la M se cancela en el cociente (umbrales fijos).
    assert.equal(o.tidalWarning(6, 1), o.tidalWarning(6, 2), 'w independiente de M');
    assert.equal(o.tidalWarning(3.7, 0.5), o.tidalWarning(3.7, 7), 'w independiente de M (otro par)');
    // Umbrales configurables (CA T2.4): otra geometía de umbrales reescala la curva.
    const cw = o.tidalWarning(6, M, { warnR: 20, destroyR: 4 });
    const closed = ((20 / 6) ** 3 - 1) / ((20 / 4) ** 3 - 1);
    assert.ok(Math.abs(cw - closed) < 1e-15, `umbrales custom: w(6) = ${cw} vs ${closed}`);
    assert.equal(o.tidalWarning(20, M, { warnR: 20, destroyR: 4 }), 0, 'custom: r = warnR -> 0');
    assert.equal(o.tidalWarning(4, M, { warnR: 20, destroyR: 4 }), 1, 'custom: r = destroyR -> 1');
    // Fail-fast.
    assert.throws(() => o.tidalWarning(-1, M), /r/);
    assert.throws(() => o.tidalWarning(NaN, M), /r/);
    assert.throws(() => o.tidalWarning(6, 0), /M/);
    assert.throws(() => o.tidalWarning(6, M, null), /opts/);
    assert.throws(() => o.tidalWarning(6, M, { warnR: 4, destroyR: 12 }), /destroyR < warnR/, 'warnR <= destroyR');
    assert.throws(() => o.tidalWarning(6, M, { warnR: -1, destroyR: 4 }), /warnR/);
    assert.throws(() => o.tidalWarning(6, M, { destroyR: 0 }), /destroyR/);
    assert.throws(() => o.tidalWarning(6, M, { warnR: NaN }), /warnR/);
  }

  // --- T12.3a: observables exactos de órbitas circulares (anclas sympy verificadas) ---
  // v_esc local = √(r_s/r): exacta; 1 en el horizonte; monótona decreciente.
  {
    assert.ok(Math.abs(o.escapeSpeedLocal(4 * M, M) - Math.SQRT1_2) < 1e-12);
    assert.ok(Math.abs(o.escapeSpeedLocal(2 * M, M) - 1) < 1e-12);
    assert.ok(o.escapeSpeedLocal(4 * M, M) < o.escapeSpeedLocal(3 * M, M));
    assert.throws(() => o.escapeSpeedLocal(0, M), /debe ser finito y > 0/);
  }
  // L_circ = √(M r²/(r−3M)): ancla ISCO 2√3 M; diverge al 3M⁺; aborta dentro de 3M.
  {
    assert.ok(Math.abs(o.circAngMom(6 * M, M) - 2 * Math.sqrt(3)) < 1e-12);
    assert.ok(o.circAngMom(3 * M + 1e-6, M) > 1e3, 'L_circ → ∞ al 3M⁺');
    assert.throws(() => o.circAngMom(3 * M, M), /esfera de fotones/);
    assert.throws(() => o.circAngMom(2 * M, M), /esfera de fotones/);
  }
  // Ẽ_circ = (r−2M)/√(r(r−3M)): Ẽ(4M)=1 (marginal), Ẽ(6M)=2√2/3=√(8/9) (ISCO), >1 en 3M<r<4M.
  {
    assert.ok(Math.abs(o.circEnergy(4 * M, M) - 1) < 1e-12);
    assert.ok(Math.abs(o.circEnergy(6 * M, M) - 2 * Math.SQRT2 / 3) < 1e-12);
    assert.ok(Math.abs(o.circEnergy(6 * M, M) - Math.sqrt(8 / 9)) < 1e-12);
    assert.ok(o.circEnergy(3.5 * M, M) > 1, 'circular en 3M<r<4M es NO ligada');
    assert.throws(() => o.circEnergy(3 * M, M), /esfera de fotones/);
  }
  // v_loc = √(1−f/Ẽ²): v_loc(circ, 6M) = 1/2; coherencia Ẽ=1 en 4M con v_esc; dominios.
  {
    assert.ok(Math.abs(o.localSpeed(o.circEnergy(6 * M, M), 6 * M, M) - 0.5) < 1e-12);
    assert.ok(Math.abs(o.localSpeed(1, 4 * M, M) - o.escapeSpeedLocal(4 * M, M)) < 1e-12);
    assert.throws(() => o.localSpeed(Math.sqrt(2 / 3), 6 * M, M), /evanescente/); // Ẽ² = f exacto
    assert.throws(() => o.localSpeed(0.9, 2 * M, M), /observador estático/);
    assert.throws(() => o.localSpeed(NaN, 6 * M, M), /finito/);
  }
  // Consistencia pedagógica exacta: v_loc(circ) vs v_esc — ligadas r>4M, marginal r=4M,
  // NO ligadas 3M<r<4M (las circulares de la zona son de energía > 1).
  {
    for (const rr of [3.5, 4, 5, 6, 8, 10, 30]) {
      const r = rr * M;
      const vloc = o.localSpeed(o.circEnergy(r, M), r, M);
      const vesc = o.escapeSpeedLocal(r, M);
      if (rr < 4) assert.ok(vloc > vesc, `r=${rr}: circular no ligada (v_loc > v_esc)`);
      else if (rr === 4) assert.ok(Math.abs(vloc - vesc) < 1e-12, 'r=4: marginal');
      else assert.ok(vloc < vesc, `r=${rr}: circular ligada (v_loc < v_esc)`);
    }
  }

  // --- Lint A1: sin identificadores DOM/WebGL en observables.js ---
  {
    const text = readFileSync(join(srcDir, 'physics', 'observables.js'), 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `observables.js contiene token DOM prohibido: ${tok}`);
    }
  }
}