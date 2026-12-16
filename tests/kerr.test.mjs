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

  // --- (10) Disco: cinemática de órbitas circulares ecuatoriales (T21.1a) ---
  // (10a) Anclas a*=0: cerradas del shader actual (diskEmit) ± fp.
  for (const r of [6, 8.5, 12, 24, 100]) {
    const omS = Math.sqrt(M / (r * r * r)); // Ω Schwarzschild (forma del shader)
    const omK = k.diskOmegaKerr(r, 0, M);
    assert.ok(Math.abs(omK - omS) < 1e-13 * omS, `Ω a*=0 ≈ Schwarzschild, r=${r}`);
    const utS = Math.sqrt(r / (r - 3 * M));
    const utK = k.diskUtauKerr(r, 0, M);
    assert.ok(Math.abs(utK - utS) < 1e-13 * utS, `u^t a*=0 ≈ √(r/(r−3M)), r=${r}`);
    for (const b of [-8, 0, 3.5, 11]) {
      const gS = Math.sqrt(1 - 3 * M / r) / (1 - omS * b);
      const gK = k.diskGFactorKerr(r, 0, M, b);
      assert.ok(Math.abs(gK - gS) < 1e-12 * Math.abs(gS), `g a*=0 ≈ cerrada shader, r=${r} b=${b}`);
    }
  }
  // Ω_ISCO(Schw) = 1/(6√6·M) — ancla de literatura (Ω·6√6·M = 1 exacto en M=1).
  assert.ok(Math.abs(k.diskOmegaKerr(6 * M, 0, M) - 1 / (6 * Math.sqrt(6) * M)) < 1e-15,
    'Ω(ISCO Schwarzschild) = 1/(6√6 M)');

  // (10b) Normalización métrica g_μν u^μu^ν = −1 (BL ecuatorial) — ancla
  // independiente del álgebra de u^t/Ω. Métrica: g_tt = −(1−2M/r),
  // g_tφ = −2Ma/r, g_φφ = r²+a²+2Ma²/r; órbita: u^t, u^φ = Ω·u^t.
  for (const s of GRID) {
    for (let r = 4; r <= 40; r += 0.75) {
      const ut = k.diskUtauKerr(r, s, M);
      const om = k.diskOmegaKerr(r, s, M);
      const a = s * M;
      const gtt = -(1 - 2 * M / r);
      const gtphi = -2 * M * a / r;
      const gphph = r * r + a * a + 2 * M * a * a / r;
      const uphi = om * ut;
      const norm = gtt * ut * ut + 2 * gtphi * ut * uphi + gphph * uphi * uphi;
      assert.ok(Math.abs(norm + 1) < 1e-11, `normalización métrica s=${s} r=${r}: norm=${norm}`);
    }
  }

  // (10c) Ω decreciente en r (a*>0) y límite kepleriano asintótico.
  let prevOm = Number.POSITIVE_INFINITY;
  for (let r = 4; r <= 80; r += 0.5) {
    const om = k.diskOmegaKerr(r, 0.9, M);
    assert.ok(om > 0 && om < prevOm, `Ω > 0 y decrece en r=${r}`);
    prevOm = om;
  }
  const rBig = 1e4;
  const kepler = k.diskOmegaKerr(rBig, 0.7, M) * Math.pow(rBig, 1.5) / Math.sqrt(M);
  assert.ok(Math.abs(kepler - 1) < 1e-3, `Ω → kepleriano a r grande: ${kepler}`);

  // (10d) Homogeneidad en M: Ω escala 1/λ; u^t y g bit-exactas (x = r/M y b/M invariantes).
  for (const s of [0, 0.5, 0.999]) {
    const lam = 3;
    const om1 = k.diskOmegaKerr(10, s, M);
    const om2 = k.diskOmegaKerr(10 * lam, s, M * lam);
    assert.ok(Math.abs(om2 - om1 / lam) < 1e-14 * (om1 / lam), `Ω homogénea s=${s}`);
    assert.equal(k.diskUtauKerr(10 * lam, s, M * lam), k.diskUtauKerr(10, s, M), `u^t homogénea bit-exacta s=${s}`);
    assert.equal(k.diskGFactorKerr(10 * lam, s, M * lam, 4 * lam), k.diskGFactorKerr(10, s, M, 4),
      `g homogénea bit-exacta s=${s}`);
  }

  // (10e) Límite a*→MAX: D = x^{3/2}−3x^{1/2}+2a* < 0 para x pequeño (a*=0.999,
  // x=1 ⇒ D = −0.002) — lanza; justo por encima de la raíz D > 0 y u^t grande.
  assert.throws(() => k.diskUtauKerr(M, KERR_A_STAR_MAX, M), 'D ≤ 0 lanza u^t (a*→MAX, r=M)');
  assert.throws(() => k.diskGFactorKerr(M, KERR_A_STAR_MAX, M, 1), 'D ≤ 0 lanza g (a*→MAX, r=M)');
  const utNear = k.diskUtauKerr(1.06 * M, KERR_A_STAR_MAX, M); // D(1.06) ≈ 6.5e-4 > 0
  assert.ok(Number.isFinite(utNear) && utNear > 50, `u^t grande cerca de D→0: ${utNear}`);

  // (10f) Fronteras de dominio y validación (estilo kerr.js).
  for (const bad of [-1, Number.NaN, Number.POSITIVE_INFINITY, KERR_A_STAR_MAX + 0.001]) {
    assert.throws(() => k.diskOmegaKerr(10, bad, M), `Ω a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.diskUtauKerr(10, bad, M), `u^t a* inválido lanza: ${String(bad)}`);
    assert.throws(() => k.diskGFactorKerr(10, bad, M, 2), `g a* inválido lanza: ${String(bad)}`);
  }
  for (const badR of [0, -5, Number.NaN]) {
    assert.throws(() => k.diskOmegaKerr(badR, 0.5, M), `Ω r inválido lanza: ${String(badR)}`);
    assert.throws(() => k.diskUtauKerr(badR, 0.5, M), `u^t r inválido lanza: ${String(badR)}`);
    assert.throws(() => k.diskGFactorKerr(badR, 0.5, M, 2), `g r inválido lanza: ${String(badR)}`);
  }
  assert.throws(() => k.diskOmegaKerr(10, 0.5, 0), 'Ω M ≤ 0 lanza');
  assert.throws(() => k.diskGFactorKerr(10, 0.5, M, Number.NaN), 'g b no finito lanza');

  // (10g) g en el anillo del disco (r ∈ [6, 24], a*=0.999): finito y positivo
  // para b físico aproximante (0 ≤ b ≤ r — rayos ecuatoriales desde el exterior).
  for (const r of [6, 10, 16, 24]) {
    for (const b of [0, r / 2, r]) {
      const g = k.diskGFactorKerr(r, 0.999, M, b);
      assert.ok(Number.isFinite(g) && g > 0, `g finito > 0 en anillo r=${r} b=${b}: ${g}`);
    }
  }

  // (10h) Determinismo: misma entrada ⇒ misma salida (===).
  for (const s of [0, 0.4, 0.999]) {
    assert.equal(k.diskOmegaKerr(9.3, s, M), k.diskOmegaKerr(9.3, s, M), `determinismo Ω s=${s}`);
    assert.equal(k.diskUtauKerr(9.3, s, M), k.diskUtauKerr(9.3, s, M), `determinismo u^t s=${s}`);
    assert.equal(k.diskGFactorKerr(9.3, s, M, 2.2), k.diskGFactorKerr(9.3, s, M, 2.2), `determinismo g s=${s}`);
  }
}
