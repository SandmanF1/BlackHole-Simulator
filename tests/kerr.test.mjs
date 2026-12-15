// Tests T20.1: núcleo analítico Kerr (src/kerr.js) — plano ecuatorial, a* ∈ [0, KERR_A_STAR_MAX].
// CA: (1) anclas a*=0 bit-exactas contra Schwarzschild (r_h=2M, ISCO=6M, ω=0, ergosfera
// ecuatorial=2M; esfera de fotones 3M con tolerancia fp de cos, documentada);
// (2) monotonía en el spin en grilla (ISCO pro↓/ret↑, esferas de fotones pro↓/ret↑,
// r_h↓); (3) invariantes de orden (r_h < r_ph_pro ≤ ISCO_pro, r_ph_ret ≤ ISCO_ret,
// ergosfera ≥ horizonte) y finitud; (4) límites a*→MAX (ISCO pro→M, ret→9M, r_ph→M/4M);
// (5) valores de la literatura (a*=0.5: ISCO 4.233/7.554; a*=0.9: 2.320/8.718);
// (6) fronteras de dominio (lanza fuera de [0, MAX], M ≤ 0, cosθ/r inválidos);
// (7) homogeneidad en M; (8) determinismo; (9) ω > 0 y decreciente en r para a*>0.
import assert from 'node:assert/strict';
import * as k from '../src/kerr.js';
import { RS, PHOTON_SPHERE, ISCO, KERR_A_STAR_MAX } from '../src/config.js';

// Grilla de spin densa (invariantes, no un caso feliz); i/200 exacto ⇒ el último
// punto es KERR_A_STAR_MAX sin redondeo por encima.
const GRID = Array.from({ length: 201 }, (_, i) => KERR_A_STAR_MAX * (i / 200));

export default function () {
  const M = 1;

  // --- (1) Anclas a*=0: Schwarzschild exacto ---
  assert.equal(k.horizonR(0, M), RS, 'a*=0: r_h = 2M exacto');
  assert.equal(k.iscoPro(0, M), ISCO, 'a*=0: ISCO pro = 6M exacto');
  assert.equal(k.iscoRetro(0, M), ISCO, 'a*=0: ISCO ret = 6M exacto');
  assert.equal(k.frameDragOmega(7.3, 0, M), 0, 'a*=0: ω = 0 exacto');
  for (const s of [0, 0.5, 0.9, KERR_A_STAR_MAX]) {
    assert.equal(k.ergosphereR(s, M, 0), RS, `ergosfera ecuatorial = 2M exacta, spin=${s}`);
  }
  // Esferas de fotones: la fórmula con cos no reduce bit-exacto; tolerancia fp.
  assert.ok(Math.abs(k.photonSphereRPro(0, M) - PHOTON_SPHERE) < 1e-12, 'a*=0: r_ph pro = 3M ± fp');
  assert.ok(Math.abs(k.photonSphereRRetro(0, M) - PHOTON_SPHERE) < 1e-12, 'a*=0: r_ph ret = 3M ± fp');

  // --- (2) Monotonía en el spin (grilla) ---
  let prevHp = Number.POSITIVE_INFINITY;
  let prevHr = Number.NEGATIVE_INFINITY;
  let prevIsp = Number.POSITIVE_INFINITY;
  let prevIsr = Number.NEGATIVE_INFINITY;
  let prevRh = Number.POSITIVE_INFINITY;
  for (const s of GRID) {
    const hp = k.photonSphereRPro(s, M);
    const hr = k.photonSphereRRetro(s, M);
    const isp = k.iscoPro(s, M);
    const isr = k.iscoRetro(s, M);
    const rh = k.horizonR(s, M);
    assert.ok(hp < prevHp, `r_ph pro decrece en s=${s}`);
    assert.ok(hr > prevHr, `r_ph ret crece en s=${s}`);
    assert.ok(isp < prevIsp, `ISCO pro decrece en s=${s}`);
    assert.ok(isr > prevIsr, `ISCO ret crece en s=${s}`);
    assert.ok(rh < prevRh, `r_h decrece en s=${s}`);
    // (3) Invariantes de orden y finitud.
    assert.ok(rh < hp && hp < isp, `r_h < r_ph_pro < ISCO_pro en s=${s}`);
    assert.ok(hr <= isr, `r_ph_ret ≤ ISCO_ret en s=${s}`);
    assert.ok(isp <= isr, `ISCO pro ≤ ISCO ret en s=${s} (igual en s=0)`);
    for (const ct of [-1, -0.5, 0, 0.5, 1]) {
      const re = k.ergosphereR(s, M, ct);
      assert.ok(re >= rh, `ergosfera ≥ horizonte en s=${s}, cosθ=${ct}`);
    }
    for (const v of [hp, hr, isp, isr, rh, k.frameDragOmega(5, s, M)]) {
      assert.ok(Number.isFinite(v), `finito en s=${s}: ${v}`);
      assert.ok(!Number.isNaN(v), `no NaN en s=${s}`);
    }
    prevHp = hp; prevHr = hr; prevIsp = isp; prevIsr = isr; prevRh = rh;
  }

  // --- (4) Límites a*→MAX ---
  assert.ok(k.iscoPro(KERR_A_STAR_MAX, M) > 1 && k.iscoPro(KERR_A_STAR_MAX, M) < 1.3,
    `ISCO pro→M en MAX: ${k.iscoPro(KERR_A_STAR_MAX, M)}`);
  assert.ok(k.iscoRetro(KERR_A_STAR_MAX, M) > 8.7 && k.iscoRetro(KERR_A_STAR_MAX, M) < 9.05,
    `ISCO ret→9M en MAX: ${k.iscoRetro(KERR_A_STAR_MAX, M)}`);
  assert.ok(k.photonSphereRPro(KERR_A_STAR_MAX, M) < 1.1,
    `r_ph pro→M en MAX: ${k.photonSphereRPro(KERR_A_STAR_MAX, M)}`);
  assert.ok(k.photonSphereRRetro(KERR_A_STAR_MAX, M) > 3.9 && k.photonSphereRRetro(KERR_A_STAR_MAX, M) < 4.05,
    `r_ph ret→4M en MAX: ${k.photonSphereRRetro(KERR_A_STAR_MAX, M)}`);
  assert.ok(k.horizonR(KERR_A_STAR_MAX, M) > 1 && k.horizonR(KERR_A_STAR_MAX, M) < 1.1,
    `r_h→M en MAX: ${k.horizonR(KERR_A_STAR_MAX, M)}`);

  // --- (5) Valores de la literatura ---
  assert.ok(Math.abs(k.iscoPro(0.5, M) - 4.233) < 5e-3, `ISCO pro a*=0.5: ${k.iscoPro(0.5, M)}`);
  assert.ok(Math.abs(k.iscoRetro(0.5, M) - 7.554) < 5e-3, `ISCO ret a*=0.5: ${k.iscoRetro(0.5, M)}`);
  assert.ok(Math.abs(k.iscoPro(0.9, M) - 2.320) < 5e-3, `ISCO pro a*=0.9: ${k.iscoPro(0.9, M)}`);
  assert.ok(Math.abs(k.iscoRetro(0.9, M) - 8.718) < 5e-3, `ISCO ret a*=0.9: ${k.iscoRetro(0.9, M)}`);

  // --- (6) Fronteras de dominio: lanza fuera del contrato ---
  const badA = [-1e-9, KERR_A_STAR_MAX + 1e-9, NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '0.5', null];
  for (const bad of badA) {
    assert.throws(() => k.aOf(bad, M), `a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.horizonR(bad, M), `horizonR a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.iscoPro(bad, M), `iscoPro a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.photonSphereRPro(bad, M), `photonSphereRPro a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.photonSphereRRetro(bad, M), `photonSphereRRetro a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.frameDragOmega(5, bad, M), `frameDragOmega a* inválido lanza: ${String(bad)}`);
  }
  for (const badM of [0, -1, NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => k.aOf(0.5, badM), `M inválido lanza: ${String(badM)}`);
    assert.throws(() => k.horizonR(0.5, badM), `horizonR M inválido lanza: ${String(badM)}`);
    assert.throws(() => k.iscoRetro(0.5, badM), `iscoRetro M inválido lanza: ${String(badM)}`);
    assert.throws(() => k.frameDragOmega(5, 0.5, badM), `frameDragOmega M inválido lanza: ${String(badM)}`);
  }
  for (const bad of [1 + 1e-9, -1 - 1e-9, NaN, Number.POSITIVE_INFINITY, '0']) {
    assert.throws(() => k.ergosphereR(0.5, M, bad), `cosθ inválido lanza: ${String(bad)}`);
  }
  for (const bad of [0, -1, NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => k.frameDragOmega(bad, 0.5, M), `r inválido lanza: ${String(bad)}`);
  }
  // Fronteras válidas exactas.
  assert.ok(Number.isFinite(k.aOf(0, M)) && Number.isFinite(k.aOf(KERR_A_STAR_MAX, M)), 'a* 0/MAX válidos');
  assert.equal(k.ergosphereR(0.5, M, 1), k.horizonR(0.5, M), 'cosθ=±1: ergosfera = horizonte (polo)');
  assert.equal(k.ergosphereR(0.5, M, -1), k.horizonR(0.5, M), 'cosθ=−1: ergosfera = horizonte (polo)');

  // --- (7) Homogeneidad en M (unidades geométricas: todo radio ∝ M) ---
  for (const s of [0, 0.3, 0.7, KERR_A_STAR_MAX]) {
    assert.ok(Math.abs(k.horizonR(s, 2) - 2 * k.horizonR(s, M)) < 1e-14, `r_h homogénea s=${s}`);
    assert.ok(Math.abs(k.iscoPro(s, 2) - 2 * k.iscoPro(s, M)) < 1e-14, `ISCO pro homogéneo s=${s}`);
    assert.ok(Math.abs(k.photonSphereRRetro(s, 2) - 2 * k.photonSphereRRetro(s, M)) < 1e-14, `r_ph ret homogéneo s=${s}`);
  }

  // --- (8) Determinismo: misma entrada ⇒ misma salida (===) ---
  for (const s of [0, 0.25, 0.999]) {
    assert.equal(k.horizonR(s, M), k.horizonR(s, M), `determinismo r_h s=${s}`);
    assert.equal(k.iscoPro(s, M), k.iscoPro(s, M), `determinismo ISCO pro s=${s}`);
    assert.equal(k.frameDragOmega(9, s, M), k.frameDragOmega(9, s, M), `determinismo ω s=${s}`);
  }

  // --- (9) ω para a*>0: positiva y estrictamente decreciente en r ---
  let prevW = Number.POSITIVE_INFINITY;
  for (let r = 2; r <= 60; r += 0.5) {
    const w = k.frameDragOmega(r, 0.9, M);
    assert.ok(w > 0, `ω > 0 en r=${r}`);
    assert.ok(w < prevW, `ω decrece en r=${r}`);
    prevW = w;
  }
  assert.ok(k.frameDragOmega(1000, 0.9, M) < k.frameDragOmega(10, 0.9, M), 'ω → 0 a r grande');
}
