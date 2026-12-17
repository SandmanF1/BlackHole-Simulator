// Borde analítico de la sombra Schwarzschild (T3.3b; T3.5 corregido, ver S10).
// Criterio EXACTO de captura del modelo de rayos del shader: la cantidad
// conservada por la geodésica null de Schwarzschild integrada por el shader
// NO es b = |r×v̂| (euclídea en el punto de emisión) sino el parámetro de
// impacto verdadero b_true = L/E = |r×v̂| / √(1 − 2M·|r×v̂|²/r³), capturado
// iff b_true < b_crit. La forma euclídea |r×v̂| = b_crit mide otro objeto
// (da un borde ~7 px más ancho que la sombra converge); el cono local
// sin θ = b_crit√(1−r_s/r)/r (versión T3.3b) mide el ángulo propio del
// observador estático y también difiere (~22 px). Resolución exacta:
//   B² ≡ |r×v̂|²  en el borde:  B² = b_crit² / (1 + 2M·b_crit²/r_obs³).
// El borde en la fila central se resuelve por bisección sobre B(x) (monótono
// alejándose del centro). El mapeo pantalla→dirección replica el shader:
// vel = normalize(basis·(ndc·aspect, focal)), ndc.x = ((k+0.5)/w)·2 − 1,
// fila central (ndc.y = 0) — convención de main.js (ndc.x *= aspect).
// Las constantes se importan de src/physics/config.js (fuente canónica, A4): el gate
// compara esto contra el borde MEDIDO por main.js y catches la deriva del
// espejo CFG de main.js y de config.js por separado.
// Uso: node tools/shadow-edge.mjs ANCHO ALTO  →  emprime "L R" (índice px).
import { M, RS, B_CRIT, RENDER_FOCAL, CAM_POS } from '../src/physics/config.js';

const [wArg, hArg] = process.argv.slice(2);
const w = Number(wArg);
const h = Number(hArg);
if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
  console.error('uso: node tools/shadow-edge.mjs ANCHO ALTO (enteros positivos)');
  process.exit(2);
}

// Base de cámara euclídea (idéntica a main.js/shader): fwd al origen,
// right = normalize(fwd × worldUp), up = right × fwd.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]); return [a[0] / l, a[1] / l, a[2] / l]; };
const fwd = norm(sub([0, 0, 0], CAM_POS));
const right = norm(cross(fwd, [0, 0, 1]));
const up = cross(right, fwd);

// b(x) del rayo de la fila central (ndcY = 0) en el centro del píxel x.
const bOfPixel = (k) => {
  const ndcX = ((k + 0.5) / w) * 2 - 1;
  const sx = ndcX * (w / h); // el shader hace ndc.x *= aspect (main.js L141)
  const v = [
    right[0] * sx + up[0] * 0 + fwd[0] * RENDER_FOCAL,
    right[1] * sx + up[1] * 0 + fwd[1] * RENDER_FOCAL,
    right[2] * sx + up[2] * 0 + fwd[2] * RENDER_FOCAL,
  ];
  const cv = cross(CAM_POS, norm(v));
  return Math.hypot(cv[0], cv[1], cv[2]);
};

// Umbral exacto en unidades de B = |r×v̂|: captura iff B < B_EDGE con
// B_EDGE = b_crit/√(1 + 2M·b_crit²/r_obs³) (ver cabecera). r_obs = |CAM_POS|.
const rObs = Math.hypot(CAM_POS[0], CAM_POS[1], CAM_POS[2]);
if (rObs <= RS) {
  console.error('shadow-edge: observador dentro del horizonte (sin sombra)');
  process.exit(2);
}
const B_EDGE = B_CRIT / Math.sqrt(1 + 2 * M * B_CRIT * B_CRIT / (rObs * rObs * rObs));

// Bisección: B crece desde ~0 en el centro (capturado) hasta > B_EDGE hacia el
// borde del frame (escape). Invariante: B(lo) < B_EDGE <= B(hi).
const mid = Math.floor(w / 2);
if (bOfPixel(mid) >= B_EDGE) {
  console.error('shadow-edge: el centro del frame no cae en la sombra (config inválida)');
  process.exit(2);
}
let lo = mid;
let hi = w - 1;
if (bOfPixel(hi) < B_EDGE) {
  console.error('shadow-edge: la sombra no cruza la mitad del frame (config inválida)');
  process.exit(2);
}
for (let i = 0; i < 60; i += 1) {
  const m = (lo + hi) >> 1;
  if (bOfPixel(m) < B_EDGE) lo = m; else hi = m;
}
const eRight = hi - 0.5; // transición entre píxeles hi-1 (capturado) e hi
const eLeft = (w - 1) - eRight; // simetría del disco respecto al centro
console.log(`${eLeft.toFixed(3)} ${eRight.toFixed(3)}`);