// Núcleo analítico Kerr (Boyer–Lindquist, plano ecuatorial) — capa pura (A1), unidades geométricas G=c=1.
// Spin adimensional a* ∈ [0, KERR_A_STAR_MAX]; a = a*·M. a* = 0 reduce bit-idéntico a
// Schwarzschild: r_h = 2M, r_ph = 3M (±tolerancia fp de cos), ISCO = 6M, ω = 0.
import { assertPositiveM } from './checks.js';
import { KERR_A_STAR_MAX } from './config.js';

// Valida a* en su dominio [0, KERR_A_STAR_MAX]; lanza si no es finito o excede el tope.
function assertAStar(aStar) {
  if (!(typeof aStar === 'number' && Number.isFinite(aStar) && aStar >= 0 && aStar <= KERR_A_STAR_MAX)) {
    throw new Error(`a* debe ser finito en [0, ${KERR_A_STAR_MAX}], recibido: ${String(aStar)}`);
  }
}

// a = a*·M (radio de giro geométrico); valida dominio de a* y M.
export function aOf(aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  return aStar * M;
}

// Horizonte exterior (BL): r_h = M + sqrt(M² − a²). a*=0 ⇒ 2M exacto.
export function horizonR(aStar, M) {
  const a = aOf(aStar, M);
  return M + Math.sqrt(M * M - a * a);
}

// Esfera de fotones ecuatorial prograda (co-rotante): r = 2M{1 + cos[(2/3)arccos(−a*)]}.
// a*=0 ⇒ 3M (±1e-15 por fp de cos); a*→1 ⇒ M. Decrece monótonamente con el spin.
export function photonSphereRPro(aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  return 2 * M * (1 + Math.cos((2 / 3) * Math.acos(-aStar)));
}

// Esfera de fotones ecuatorial retrógrada: r = 2M{1 + cos[(2/3)arccos(+a*)]}.
// a*=0 ⇒ 3M; a*→1 ⇒ 4M. Crece monótonamente con el spin.
export function photonSphereRRetro(aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  return 2 * M * (1 + Math.cos((2 / 3) * Math.acos(aStar)));
}

// ISCO progrado (Bardeen 1972): a*=0 ⇒ 6M exacto; a*→1 ⇒ M. Decrece con el spin.
export function iscoPro(aStar, M) {
  const { z1, z2 } = bardeenZ(aStar, M);
  return M * (3 + z2 - Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)));
}

// ISCO retrógrado (Bardeen 1972): a*=0 ⇒ 6M exacto; a*→1 ⇒ 9M. Crece con el spin.
export function iscoRetro(aStar, M) {
  const { z1, z2 } = bardeenZ(aStar, M);
  return M * (3 + z2 + Math.sqrt((3 - z1) * (3 + z1 + 2 * z2)));
}

// Coeficientes de Bardeen: Z1 = 1 + (1−a*²)^{1/3}[(1+a*)^{1/3}+(1−a*)^{1/3}],
// Z2 = sqrt(Z1² + 3a*²). Privado; ancla interna de iscoPro/iscoRetro.
function bardeenZ(aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  const s2 = aStar * aStar;
  const z1 = 1 + Math.cbrt(1 - s2) * (Math.cbrt(1 + aStar) + Math.cbrt(1 - aStar));
  const z2 = Math.sqrt(z1 * z1 + 3 * s2);
  return { z1, z2 };
}

// Ergosfera (límite estático): r_E = M + sqrt(M² − a²cos²θ). En el ecuador (cosθ=0)
// vale 2M para todo spin (la forma 3D no se visualiza; límite etiquetado, D1).
export function ergosphereR(aStar, M, cosTheta) {
  const a = aOf(aStar, M);
  if (!(typeof cosTheta === 'number' && Number.isFinite(cosTheta) && cosTheta >= -1 && cosTheta <= 1)) {
    throw new Error(`cosTheta debe ser finito en [-1, 1], recibido: ${String(cosTheta)}`);
  }
  return M + Math.sqrt(M * M - a * a * cosTheta * cosTheta);
}

// Velocidad de arrastre de marcos en el ecuador: ω = 2Ma / (r³ + a²r + 2Ma²).
// a*=0 ⇒ 0 exacto; decrece estrictamente con r (denominador creciente).
export function frameDragOmega(r, aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  const a = aStar * M;
  return 2 * M * a / (r * r * r + a * a * r + 2 * M * a * a);
}
