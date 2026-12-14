// Composición de escena (T3.6): capa de render por frame. Recibe el pipeline
// de uniforms (src/gl.js) y una vista de solo lectura; arma los uniforms de la
// escena raymarchada desde el snapshot del sim y dibuja. CERO estado de juego:
// nunca muta el snapshot ni el sim (A1); sin DOM — el cableado de plataforma
// (main.js, T4.3/T4.5) inyecta canvas, resolución y modo de cámara.
// Estilo fail-fast homólogo a gl.js: errores con mensaje explícito.

import {
  M, RS, RENDER_STEPS, RENDER_STEPS_CAP, RENDER_FOCAL, RENDER_DT, RENDER_ESCAPE_R,
  RENDER_DPR_CAP, STAR_DENSITY, DISK_INNER_R, DISK_OUTER_R, BEAMING_STRENGTH,
  STAR_BG_DENSITY, STAR_BG_GAIN, STAR_BG_DEPTH, NEBULA_STRENGTH,
  CAM_POS, CAM_WORLD_UP,
} from './config.js';
// uRedshift/uStretch llegan por view (nivel de captura, T5.3b); no viven en
// config.js porque son estado de frame, no constantes de escena.

// Spec de uniforms de la escena (espejo de la spec inline de main.js hasta
// T4.5; el bundler importará este módulo y borrará la duplicación).
export const SCENE_UNIFORMS = Object.freeze({
  uCamPos: 'v3',
  uCamBasis: 'm3',
  uM: 'f1',
  uHorizonR: 'f1',
  uFocal: 'f1',
  uEscapeR: 'f1',
  uDt: 'f1',
  uSteps: 'i1',
  uResolution: 'v2',
  uStarDensity: 'f1',
  uStarBgDensity: 'f1',
  uStarBgGain: 'f1',
  uStarBgDepth: 'f1',
  uNebula: 'f1',
  uRedshift: 'f1',
  uStretch: 'f1',
  uDiskIn: 'f1',
  uDiskOut: 'f1',
  uBeaming: 'f1',
  uDiskView: 'f1',
});

const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vNorm = (a) => {
  const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
};

function assertVec3(name, v) {
  if (!Array.isArray(v) || v.length !== 3) {
    throw new Error(`${name}: se esperaba vec3, recibido: ${String(v)}`);
  }
  for (let i = 0; i < 3; i += 1) {
    if (!(typeof v[i] === 'number' && Number.isFinite(v[i]))) {
      throw new Error(`${name}: componente ${i} no finito: ${String(v[i])}`);
    }
  }
}

// Base de cámara column-major (right | up | forward, direcciones mundo;
// convención REP-103: forward = hacia el objetivo). Idéntica a main.js.
// Aborta si la posición es degenerada (paralela al up: base no definida).
export function cameraBasis(camPos, worldUp = CAM_WORLD_UP) {
  assertVec3('cameraBasis: camPos', camPos);
  assertVec3('cameraBasis: worldUp', worldUp);
  const fwd = vNorm(vSub([0, 0, 0], camPos)); // objetivo = origen
  const right = vNorm(vCross(fwd, worldUp));
  if (!Number.isFinite(right[0]) || (right[0] === 0 && right[1] === 0 && right[2] === 0)) {
    throw new Error('cameraBasis: cámara paralela al worldUp (base degenerada)');
  }
  const up = vCross(right, fwd);
  // Canonicalización -0 → 0 (convención del oráculo): los cross products con
  // componentes nulos generan -0; los uniforms se despachan canónicos.
  const nz = (x) => (x === 0 ? 0 : x);
  return Object.freeze([
    nz(right[0]), nz(right[1]), nz(right[2]),
    nz(up[0]), nz(up[1]), nz(up[2]),
    nz(fwd[0]), nz(fwd[1]), nz(fwd[2]),
  ]);
}

// Posición de cámara según el modo: 'ship' = posición de la nave en el
// snapshot; 'free' = cámara libre (default CFG.CAM_POS). Solo lectura.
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

// Resolución de frame en píxeles de dispositivo: escala CSS por DPR con tope
// (RENDER_DPR_CAP). Enteros ≥ 1; aborta ante entradas inválidas.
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

// Dibuja un frame de la escena: usa el pipeline, arma los 20 uniforms de la
// escena y deja el quad dibujado (el draw lo emite quien posea el pipeline;
// aquí se despacha todo vía pipeline para mantener el orden testeable).
// view: {camPos: vec3, basis?: mat3, width: entero>0, height: entero>0,
//        steps?: entero, diskView?: 0|1, redshift?: [0,1], stretch?: [0,1]}.
// steps se clampea a [1, RENDER_STEPS_CAP]
// (bound compile-time del loop GLSL); diskView default 0 (composición
// completa). basis: base de cámara column-major [right|up|fwd] opcional
// (T4.7b); default = cameraBasis(camPos) (look-at al origen).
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

  pipeline.use();
  pipeline.set('uCamPos', camPos);
  pipeline.set('uCamBasis', basis === null ? cameraBasis(camPos) : basis);
  pipeline.set('uM', M);
  pipeline.set('uHorizonR', RS);
  pipeline.set('uFocal', RENDER_FOCAL);
  pipeline.set('uEscapeR', RENDER_ESCAPE_R);
  pipeline.set('uDt', RENDER_DT);
  pipeline.set('uSteps', steps);
  pipeline.set('uResolution', [width, height]);
  pipeline.set('uStarDensity', STAR_DENSITY);
  // Fondo no lensado + nebula (T5.2): densidad/ganancia/profundidad de la capa
  // con parallax e intensidad de la nebula (dirección inicial del rayo).
  pipeline.set('uStarBgDensity', STAR_BG_DENSITY);
  pipeline.set('uStarBgGain', STAR_BG_GAIN);
  pipeline.set('uStarBgDepth', STAR_BG_DEPTH);
  pipeline.set('uNebula', NEBULA_STRENGTH);
  pipeline.set('uRedshift', redshift);
  pipeline.set('uStretch', stretch);
  pipeline.set('uDiskIn', DISK_INNER_R);
  pipeline.set('uDiskOut', DISK_OUTER_R);
  pipeline.set('uBeaming', BEAMING_STRENGTH);
  pipeline.set('uDiskView', diskView);
}
