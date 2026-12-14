// Borde analítico de la sombra Schwarzschild (T3.3b). Observador estático a
// r_obs = |CAM_POS|: la sombra es un cono de radio angular θ con
//   sin θ = b_crit·√(1 − r_s/r_obs) / r_obs.
// En la fila central (ndcY = 0) el borde cumple ndcX = focal·tan θ; con
// ndcX = sx·aspect y sx = ((k+0.5)/w)·2 − 1 (centro del píxel k), el borde en
// índice de píxel es E = ((sx+1)/2)·w − 0.5.
// Las constantes se importan de src/config.js (fuente canónica, A4): el gate
// compara esto contra el borde MEDIDO por main.js, catches la deriva del
// espejo CFG de main.js y de config.js por separado.
// Uso: node tools/shadow-edge.mjs ANCHO ALTO  →  emprime "L R" (índice px).
import { RS, B_CRIT, RENDER_FOCAL, CAM_POS } from '../src/config.js';

const [wArg, hArg] = process.argv.slice(2);
const w = Number(wArg);
const h = Number(hArg);
if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
  console.error('uso: node tools/shadow-edge.mjs ANCHO ALTO (enteros positivos)');
  process.exit(2);
}

const rObs = Math.hypot(CAM_POS[0], CAM_POS[1], CAM_POS[2]);
const oneMinusRsOverR = 1 - RS / rObs;
if (oneMinusRsOverR <= 0) {
  console.error('shadow-edge: observador dentro del horizonte (sin sombra)');
  process.exit(2);
}
const sinTheta = (B_CRIT / rObs) * Math.sqrt(oneMinusRsOverR);
const tanTheta = sinTheta / Math.sqrt(1 - sinTheta * sinTheta);
const ndcX = RENDER_FOCAL * tanTheta;
const sx = ndcX / (w / h); // aspect = w/h
const eRight = ((sx + 1) / 2) * w - 0.5;
const eLeft = (w - 1) - eRight; // simetría del disco respecto al centro
console.log(`${eLeft.toFixed(3)} ${eRight.toFixed(3)}`);