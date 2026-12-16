// Núcleo analítico Kerr (Boyer–Lindquist, plano ecuatorial) — capa pura (A1), unidades geométricas G=c=1.
// Spin adimensional a* ∈ [0, KERR_A_STAR_MAX]; a = a*·M. a* = 0 reduce bit-idéntico a
// Schwarzschild: r_h = 2M, r_ph = 3M (±tolerancia fp de cos), ISCO = 6M, ω = 0.
import { assertPositiveM } from './checks.js';
import { KERR_A_STAR_MAX, NT_FLUX_SIMPSON_N } from './config.js';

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

// --- Disco de acreción: cinemática de órbitas circulares ecuatoriales (T21.1a) ---

// Ω kepleriana de Kerr (prograda, ecuador): Ω = √M/(r^{3/2} + a√M), a = a*·M.
// a*=0 ⇒ √M/r^{3/2} exacto (Schwarzschild); estrictamente decreciente en r.
export function diskOmegaKerr(r, aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  const a = aStar * M;
  return Math.sqrt(M) / (r * Math.sqrt(r) + a * Math.sqrt(M));
}

// Factor radial D(x, a*) = x^{3/2} − 3x^{1/2} + 2a* bajo la raíz de u^t y g
// (x = r/M adimensional). Compartido para que u^t y g sean bit-coherentes.
function diskRadialFactor(x, aStar) {
  const xh = Math.sqrt(x);
  return x * xh - 3 * xh + 2 * aStar;
}

// u^t = dt/dτ de la órbita circular ecuatorial prograda de Kerr. Con x = r/M y
// D = diskRadialFactor: u^t = (x^{3/2}+a*)/(x^{3/4}·√D) — adimensional.
// Dominio: D > 0 (fuera del radio donde la raíz se anula; en el anillo del disco
// siempre se cumple). a*=0 ⇒ √(r/(r−3M)) (Schwarzschild, ±fp). Diverge hacia
// adelante al disminuir r hasta D→0.
export function diskUtauKerr(r, aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  const x = r / M;
  const D = diskRadialFactor(x, aStar);
  if (!(D > 0)) {
    throw new Error(`diskUtauKerr: D ≤ 0 en r=${String(r)} (a*=${String(aStar)}) — órbita circular sin interpretación`);
  }
  const xh = Math.sqrt(x);
  return (x * xh + aStar) / (xh * Math.sqrt(xh) * Math.sqrt(D));
}

// Factor relativista completo del emisor (Doppler + gravitatorio) hacia un
// observador estático en el infinito: g = 1/(u^t·(1 − Ω·b)), b el parámetro de
// impacto del fotón (longitud). Forma cerrada: g = x^{3/4}·√D/(x^{3/2}+a*−b/M).
// a*=0 ⇒ √(1−3M/r)/(1−Ω_Schw·b) — la cerrada de diskEmit (±fp). Dominio: D > 0;
// el denominador x^{3/2}+a*−b/M puede anularse o volverse negativo (polo / lado
// recesivo): la función devuelve el ratio crudo sin clamp — el shader clampea.
export function diskGFactorKerr(r, aStar, M, b) {
  assertAStar(aStar);
  assertPositiveM(M);
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  if (!(typeof b === 'number' && Number.isFinite(b))) {
    throw new Error(`b debe ser finito, recibido: ${String(b)}`);
  }
  const x = r / M;
  const D = diskRadialFactor(x, aStar);
  if (!(D > 0)) {
    throw new Error(`diskGFactorKerr: D ≤ 0 en r=${String(r)} (a*=${String(aStar)}) — órbita circular sin interpretación`);
  }
  const xh = Math.sqrt(x);
  return (xh * Math.sqrt(xh) * Math.sqrt(D)) / (x * xh + aStar - b / M);
}

// --- NT/Page–Thorne: perfil radial de flujo del disco (T21.1c-i) ---

// K(x) = Ẽ − Ω·Λ de la órbita circular ecuatorial prograda (adimensional, M=1):
// Ẽ = 𝒢/√𝒞, Ω = 1/(x^{3/2}+a*), Λ = √x·𝔉/√𝒞, con 𝒞 = D/x^{3/2} (D =
// diskRadialFactor — bit-coherente con u^t/g), 𝒢 = 1−2/x+a*x^{−3/2} y
// 𝔉 = 1−2a*x^{−3/2}+a*²x^{−2} (NT Les Houches 1973 §5.4). Privado.
function ntK(x, aStar) {
  const xh = Math.sqrt(x);
  const C = diskRadialFactor(x, aStar) / (x * xh);
  const Fc = 1 - 2 * aStar / (x * xh) + (aStar * aStar) / (x * x);
  const G = 1 - 2 / x + aStar / (x * xh);
  const cS = Math.sqrt(C);
  return G / cS - (xh * Fc / cS) / (x * xh + aStar);
}

// dΛ/dx exacto de Λ = √x·𝔉/√𝒞: Λ′ = 𝔉/(2√x√𝒞) + √x·𝔉′/√𝒞 − √x·𝔉𝒞′/(2𝒞^{3/2}),
// con 𝔉′ = 3a*x^{−5/2}−2a*²x^{−3} y 𝒞′ = 3x^{−2}−3a*x^{−5/2}. Privado.
function ntDLambda(x, aStar) {
  const xh = Math.sqrt(x);
  const x2 = x * x;
  const x52 = x2 * xh;
  const C = diskRadialFactor(x, aStar) / (x * xh);
  const Fc = 1 - 2 * aStar / (x * xh) + (aStar * aStar) / x2;
  const FcP = 3 * aStar / x52 - 2 * (aStar * aStar) / (x2 * x);
  const CP = 3 / x2 - 3 * aStar / x52;
  const cS = Math.sqrt(C);
  return Fc / (2 * xh * cS) + (xh * FcP) / cS - (xh * Fc * CP) / (2 * C * cS);
}

// Flujo radial NT/Page–Thorne (Ṁ₀=1, unidades geométricas G=c=1):
// F(r) = −(1/(4πr))·(dΩ/dr)·I(r)/K(r)² con I(r) = ∫_{r_ms}^{r} K(u)·(dΛ/du) du
// y K/Λ de ntK/ntDLambda (adimensional M=1; escala general F ~ 1/M²). Simpson
// compuesto con NT_FLUX_SIMPSON_N intervalos fijos en x′ = r′/M (determinista;
// convergencia ≤3.3e-9 rel en el anillo x∈[6,24] vs scipy — T21.1c-i). Equivale
// a la forma P&T 1974 / NT 5.6.14 F = (3Ṁ₀/8πr²)(M/r)·𝒬/(√𝒞ℬ); 𝒬 sin forma
// cerrada (cuadratura). F(r_ms) = 0 exacto (zero-torque); asintótico 3/(8πx³)
// por cara (Newtoniano). Dominio: r ≥ r_ms(a*) — dentro del ISCO hay plunging
// (sin disco NT): lanza. Devuelve el flujo crudo sin normalizar (Ṁ₀=1).
export function ntFluxKerr(r, aStar, M) {
  assertAStar(aStar);
  assertPositiveM(M);
  if (!(typeof r === 'number' && Number.isFinite(r) && r > 0)) {
    throw new Error(`r debe ser finito y > 0, recibido: ${String(r)}`);
  }
  const x = r / M;
  const xMs = iscoPro(aStar, M) / M;
  if (x < xMs) {
    throw new Error(`ntFluxKerr: r=${String(r)} < ISCO (a*=${String(aStar)}) — región de plunging sin disco NT`);
  }
  const K = ntK(x, aStar);
  if (!(K > 0)) {
    throw new Error(`ntFluxKerr: K ≤ 0 en x=${String(x)} (a*=${String(aStar)}) — órbita circular sin interpretación`);
  }
  const N = NT_FLUX_SIMPSON_N;
  const h = (x - xMs) / N;
  let acc = ntK(xMs, aStar) * ntDLambda(xMs, aStar);
  for (let i = 1; i < N; i++) {
    const xi = xMs + i * h;
    acc += ((i & 1) === 1 ? 4 : 2) * ntK(xi, aStar) * ntDLambda(xi, aStar);
  }
  acc += ntK(x, aStar) * ntDLambda(x, aStar);
  const I = (h / 3) * acc;
  const xh = Math.sqrt(x);
  const omInv = x * xh + aStar;              // Ω_dim^{-1} = x^{3/2}+a*
  const dOmdx = -1.5 * xh / (omInv * omInv); // dΩ/dx de Ω = 1/(x^{3/2}+a*)
  const F = -(dOmdx * I) / (4 * Math.PI * x * K * K) / (M * M);
  return F === 0 ? 0 : F; // zero-torque en ISCO: +0 canónico (I = −0 allí)
}

