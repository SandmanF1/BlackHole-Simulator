// Composición de escena (T3.6): render por frame desde snapshot de solo lectura; cero estado de juego (A1), sin DOM.

import {
  M, RS, RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_ESCAPE_R,
  RENDER_DPR_CAP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, DISK_T_PEAK, DISK_GAIN,
  STAR_BG_DENSITY, STAR_BG_GAIN, NEBULA_STRENGTH,
  CAM_POS, CAM_WORLD_UP, KERR_A_STAR, KERR_A_STAR_MAX,
} from '../physics/config.js';
import { assertVec3 } from '../physics/checks.js';
import { vSub, vCross, vNormOrZero } from '../physics/vec.js';
import { horizonR as kerrHorizonR } from '../physics/kerr.js';
// uRedshift/uStretch llegan por view (nivel de captura, T5.3b): estado de frame, no constantes de escena.

// Spec de uniforms de la escena (fuente única con el pipeline).
export const SCENE_UNIFORMS = Object.freeze({
  uCamPos: 'v3',
  uCamBasis: 'm3',
  uM: 'f1',
  uHorizonR: 'f1',
  uFocal: 'f1',
  uEscapeR: 'f1',
  uSteps: 'i1',
  uResolution: 'v2',
  uStarDensity: 'f1',
  uStarBgDensity: 'f1',
  uStarBgGain: 'f1',
  uNebula: 'f1',
  uRedshift: 'f1',
  uStretch: 'f1',
  uDiskIn: 'f1',
  uDiskOut: 'f1',
  uDiskView: 'f1',
  uDiskTemp: 'f1',
  uDiskGain: 'f1',
  uTime: 'f1',
  uLens: 'f1',
  uGrav: 'f1',
  uSpin: 'f1', // spin adimensional a* de Kerr (T20.3): 0 = Schwarzschild (rama explícita)
});

// Base de cámara column-major (right | up | forward; REP-103: forward hacia el objetivo).
export function cameraBasis(camPos, worldUp = CAM_WORLD_UP) {
  assertVec3('cameraBasis: camPos', camPos);
  assertVec3('cameraBasis: worldUp', worldUp);
  const fwd = vNormOrZero(vSub([0, 0, 0], camPos)); // objetivo = origen
  const right = vNormOrZero(vCross(fwd, worldUp));
  if (!Number.isFinite(right[0]) || (right[0] === 0 && right[1] === 0 && right[2] === 0)) {
    throw new Error('cameraBasis: cámara paralela al worldUp (base degenerada)');
  }
  const up = vCross(right, fwd);
  // Canonicalización -0 -> 0 (convención del oráculo) en los cross products.
  const nz = (x) => (x === 0 ? 0 : x);
  return Object.freeze([
    nz(right[0]), nz(right[1]), nz(right[2]),
    nz(up[0]), nz(up[1]), nz(up[2]),
    nz(fwd[0]), nz(fwd[1]), nz(fwd[2]),
  ]);
}

// Posición de cámara según modo: 'ship' = nave del snapshot; 'free' = cámara libre. Solo lectura.
export function cameraFromSnapshot(snapshot, mode = 'free', freePos = CAM_POS) {
  if (snapshot === null || typeof snapshot !== 'object') {
    throw new Error(`cameraFromSnapshot: snapshot inválido, recibido: ${String(snapshot)}`);
  }
  if (mode === 'ship') {
    const ship = snapshot.ship;
    if (ship === null || typeof ship !== 'object' || ship.pos === undefined) {
      throw new Error('cameraFromSnapshot: modo ship exige snapshot.ship.pos');
    }
    return ship.pos;
  }
  if (mode !== 'free') {
    throw new Error(`cameraFromSnapshot: modo desconocido '${String(mode)}' (esperados: ship|free)`);
  }
  return freePos;
}

// Resolución de frame en píxeles de dispositivo: CSS x DPR con tope (RENDER_DPR_CAP); enteros >= 1.
export function frameSize(cssWidth, cssHeight, dpr) {
  for (const [name, v] of [['cssWidth', cssWidth], ['cssHeight', cssHeight], ['dpr', dpr]]) {
    if (!(typeof v === 'number' && Number.isFinite(v) && v > 0)) {
      throw new Error(`frameSize: ${name} debe ser finito y > 0, recibido: ${String(v)}`);
    }
  }
  const scale = Math.min(dpr, RENDER_DPR_CAP);
  const width = Math.max(1, Math.round(cssWidth * scale));
  const height = Math.max(1, Math.round(cssHeight * scale));
  return Object.freeze({ width, height });
}

// Dibuja un frame de la escena: arma los uniforms de escena vía pipeline; steps clampeado a [1, RENDER_STEPS_CAP].
export function drawFrame(pipeline, view) {
  if (pipeline === null || typeof pipeline !== 'object'
      || typeof pipeline.use !== 'function' || typeof pipeline.set !== 'function') {
    throw new Error('drawFrame: pipeline inválido (use createUniformPipeline de gl.js)');
  }
  if (view === null || typeof view !== 'object') {
    throw new Error(`drawFrame: view inválido, recibido: ${String(view)}`);
  }
  const { camPos, width, height } = view;
  assertVec3('drawFrame: camPos', camPos);
  let basis = null;
  if (view.basis !== undefined) {
    if (!Array.isArray(view.basis) || view.basis.length !== 9) {
      throw new Error('drawFrame: view.basis debe ser mat3 (9 componentes)');
    }
    for (let i = 0; i < 9; i += 1) {
      if (!(typeof view.basis[i] === 'number' && Number.isFinite(view.basis[i]))) {
        throw new Error(`drawFrame: view.basis[${i}] no finito: ${String(view.basis[i])}`);
      }
    }
    basis = view.basis;
  }
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    throw new Error(`drawFrame: resolution inválida (${String(width)}×${String(height)})`);
  }
  const stepsRaw = view.steps === undefined ? RENDER_STEPS : view.steps;
  if (!Number.isInteger(stepsRaw) || stepsRaw < 1) {
    throw new Error(`drawFrame: steps inválido: ${String(stepsRaw)}`);
  }
  const steps = Math.min(stepsRaw, RENDER_STEPS_CAP);
  const diskView = view.diskView === undefined ? 0 : view.diskView;
  if (diskView !== 0 && diskView !== 1) {
    throw new Error(`drawFrame: diskView debe ser 0 o 1, recibido: ${String(diskView)}`);
  }
  // Nivel de captura (T5.3b): [0,1]; default 0 (vuelo normal, baseline intacto).
  const redshift = view.redshift === undefined ? 0 : view.redshift;
  if (!(typeof redshift === 'number' && Number.isFinite(redshift) && redshift >= 0 && redshift <= 1)) {
    throw new Error(`drawFrame: redshift debe ser número en [0,1], recibido: ${String(redshift)}`);
  }
  const stretch = view.stretch === undefined ? 0 : view.stretch;
  if (!(typeof stretch === 'number' && Number.isFinite(stretch) && stretch >= 0 && stretch <= 1)) {
    throw new Error(`drawFrame: stretch debe ser número en [0,1], recibido: ${String(stretch)}`);
  }
  // Tiempo de escena (T11.3): finito ≥ 0; default 0 (patrón de disco estático).
  const time = view.time === undefined ? 0 : view.time;
  if (!(typeof time === 'number' && Number.isFinite(time) && time >= 0)) {
    throw new Error(`drawFrame: time debe ser finito ≥ 0, recibido: ${String(time)}`);
  }
  // Modos de comparación (T15.6b): 0/1 estrictos; default 1 = comportamiento
  // canónico (cielo lensado + gravedad GR). Ramas del shader; la física pura no cambia.
  const lens = view.lens === undefined ? 1 : view.lens;
  if (lens !== 0 && lens !== 1) {
    throw new Error(`drawFrame: lens debe ser 0 o 1, recibido: ${String(lens)}`);
  }
  const grav = view.grav === undefined ? 1 : view.grav;
  if (grav !== 0 && grav !== 1) {
    throw new Error(`drawFrame: grav debe ser 0 o 1, recibido: ${String(grav)}`);
  }
  // Spin de Kerr (T20.3): a* ∈ [0, KERR_A_STAR_MAX]; default KERR_A_STAR (0 = Schwarzschild).
  // a*=0 ⇒ rama explícita (uHorizonR = RS): bit-idéntico al baseline.
  const spin = view.spin === undefined ? KERR_A_STAR : view.spin;
  if (!(typeof spin === 'number' && Number.isFinite(spin) && spin >= 0 && spin <= KERR_A_STAR_MAX)) {
    throw new Error(`drawFrame: spin debe ser finito en [0, ${KERR_A_STAR_MAX}], recibido: ${String(spin)}`);
  }
  const horizonR = spin === 0 ? RS : kerrHorizonR(spin, M);
  // T20.4b: el anillo de render es fijo [DISK_INNER_R, DISK_OUTER_R] para todo spin.
  // ISCO_pro(a*)→M en a*→1 habría anclado el pico NT (49/36)·rIn dentro de la sombra y
  // enfriado el anillo visible a ~1.2–1.8 kK (cola Wien ⇒ emisión visible ≈ 0). El spin
  // actúa sobre la geodésica (sombra/lente/Doppler); ISCO_pro queda como referencia física.
  const diskIn = DISK_INNER_R;

  pipeline.use();
  pipeline.set('uCamPos', camPos);
  pipeline.set('uCamBasis', basis === null ? cameraBasis(camPos) : basis);
  pipeline.set('uM', M);
  pipeline.set('uHorizonR', horizonR); // r_h(a*) (T20.3); a*=0 ⇒ RS exacto
  pipeline.set('uFocal', RENDER_FOCAL);
  pipeline.set('uEscapeR', RENDER_ESCAPE_R);
  pipeline.set('uSteps', steps);
  pipeline.set('uResolution', [width, height]);
  pipeline.set('uStarDensity', STAR_DENSITY);
  // Fondo estelar + nebula (T5.2 → T15.1): densidad/ganancia de las dos capas; nebula apagada por defecto.
  pipeline.set('uStarBgDensity', STAR_BG_DENSITY);
  pipeline.set('uStarBgGain', STAR_BG_GAIN);
  pipeline.set('uNebula', NEBULA_STRENGTH);
  pipeline.set('uRedshift', redshift);
  pipeline.set('uStretch', stretch);
  pipeline.set('uDiskIn', diskIn); // anillo de render fijo DISK_INNER_R (T20.4b)
  pipeline.set('uDiskOut', DISK_OUTER_R);
  pipeline.set('uDiskView', diskView);
  pipeline.set('uDiskTemp', DISK_T_PEAK);
  pipeline.set('uDiskGain', DISK_GAIN);
  // Tiempo de escena (T11.3): advección del disco; 0 = patrón estático.
  pipeline.set('uTime', time);
  // Modos de comparación (T15.6b): cielo lensado/rectilíneo y GR/Newton.
  pipeline.set('uLens', lens);
  pipeline.set('uGrav', grav);
  // Spin de Kerr (T20.3): a* despachado al shader (rama gravitomagnética uSpin>0).
  pipeline.set('uSpin', spin);
}
