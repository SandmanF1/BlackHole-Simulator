// Cámara dinámica pura (T4.7a): estado congelado {mode, pos, basis} y
// updateCamera(state, {frame, snapshot, dt}) -> estado nuevo congelado.
// Capa pura (A1): sin DOM ni GPU; solo lectura del snapshot del sim.
//
// Modos:
// - 'ship': chase con amortiguación exponencial (factor 1-exp(-CAM_DAMP·dt))
//   hacia el punto radial por detrás de la nave (ship.pos - r̂·CAM_FOLLOW_DIST);
//   la base mira a la nave (lookAt) con mundo CAM_WORLD_UP.
// - 'free': traslación en el plano de la cámara (thrustForward/thrustLeft/
//   thrustUp del frame, ∝ dt·CAM_MOVE_SPEED) + rotación por deltas de ratón
//   (yaw alrededor del up, pitch alrededor del right) con re-ortogonalización
//   de la base tras cada rotación (deriva numérica acotada).
// La conmutación (flanco cameraToggle) sólo opera en fase 'flying': fuera de
// ella es no-op (el flanco ya fue drenado por buildFrame; no se re-encola).
//
// Convención de signos: mouseDX > 0 mira a la DERECHA de la base actual;
// mouseDY > 0 mira ABAJO. La base es column-major [right|up|fwd] (direcciones
// mundo), idéntica a la spec uCamBasis del shader.
import {
  CAM_POS, CAM_WORLD_UP, CAM_FOLLOW_DIST, CAM_DAMP, CAM_MOVE_SPEED, CAM_MOUSE_SENS,
} from './config.js';
import { PHASE_FLYING } from './state.js';

const MODES = new Set(['ship', 'free']);

const vSub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vAdd = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const vScale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const vCross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const vDot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vNorm = (a) => {
  const l = Math.sqrt(vDot(a, a));
  return [a[0] / l, a[1] / l, a[2] / l];
};
// Canonicalización -0 → 0 (convención del oráculo): los products/cross con
// componentes nulos generan -0; el estado de cámara se despacha canónico.
const nz = (x) => (x === 0 ? 0 : x);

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

// Base lookAt column-major: mira de pos hacia target con mundo `up`.
// Aborta si pos∥up (right degenerada). Exportada para tests y reutilización.
export function lookAt(pos, target, up = CAM_WORLD_UP) {
  assertVec3('lookAt: pos', pos);
  assertVec3('lookAt: target', target);
  assertVec3('lookAt: up', up);
  const fwd = vNorm(vSub(target, pos));
  const right = vNorm(vCross(fwd, up));
  if (vDot(right, right) === 0 || !Number.isFinite(right[0])) {
    throw new Error('lookAt: cámara paralela al up (base degenerada)');
  }
  const upv = vCross(right, fwd);
  return Object.freeze([
    nz(right[0]), nz(right[1]), nz(right[2]),
    nz(upv[0]), nz(upv[1]), nz(upv[2]),
    nz(fwd[0]), nz(fwd[1]), nz(fwd[2]),
  ]);
}

// Columna i de la base (right=0, up=1, fwd=2).
const col = (basis, i) => [basis[i * 3], basis[i * 3 + 1], basis[i * 3 + 2]];

// Rotación de Rodrigues de v alrededor del eje unitario k por angulo a.
function rotAxis(v, k, a) {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const kxv = vCross(k, v);
  const kdv = vDot(k, v);
  return vAdd(vAdd(vScale(v, c), vScale(kxv, s)), vScale(k, kdv * (1 - c)));
}

// Rota la base por yaw (alrededor del up) y pitch (alrededor del right) y la
// re-ortogonaliza: right' = norm(fwd × up), up' = right' × fwd (convención
// lookAt). mouseDX>0 => mira a la derecha; mouseDY>0 => mira abajo.
function rotateBasis(basis, dx, dy) {
  const right = col(basis, 0);
  const up = col(basis, 1);
  const fwd = col(basis, 2);
  const yaw = -dx * CAM_MOUSE_SENS;   // +dx => fwd gira hacia +right
  const pitch = -dy * CAM_MOUSE_SENS; // +dy => fwd gira hacia -up (abajo); el
                                      // eje es right = fwd×up, cuyo signo invierte
  let f = rotAxis(fwd, up, yaw);
  f = rotAxis(f, right, pitch);
  let u = rotAxis(up, up, yaw);
  u = rotAxis(u, right, pitch);
  const right2 = vNorm(vCross(f, u));
  const up2 = vCross(right2, f);
  return Object.freeze([
    nz(right2[0]), nz(right2[1]), nz(right2[2]),
    nz(up2[0]), nz(up2[1]), nz(up2[2]),
    nz(f[0]), nz(f[1]), nz(f[2]),
  ]);
}

// Estado inicial congelado. mode ∈ {ship, free}; pos default CAM_POS.
export function createCamera(mode = 'free', pos = CAM_POS) {
  if (!MODES.has(mode)) {
    throw new Error(`createCamera: modo desconocido '${String(mode)}' (esperados: ship|free)`);
  }
  assertVec3('createCamera: pos', pos);
  return Object.freeze({
    mode,
    pos: Object.freeze([...pos]),
    basis: lookAt(pos, [0, 0, 0]),
  });
}

// Paso de cámara: frame = buildFrame(input) (niveles + flancos + deltas de
// ratón), snapshot = simSnapshot(sim) (solo lectura), dt = segundos de sim
// del frame (≥ 0; con dt=0 la amortiguación y la traslación son no-op y sólo
// se aplica la rotación de ratón). Devuelve estado nuevo congelado.
export function updateCamera(state, frame, snapshot, dt) {
  if (state === null || typeof state !== 'object' || !MODES.has(state.mode)) {
    throw new Error(`updateCamera: state inválido, recibido: ${String(state)}`);
  }
  assertVec3('updateCamera: state.pos', state.pos);
  if (!Array.isArray(state.basis) || state.basis.length !== 9) {
    throw new Error('updateCamera: state.basis debe ser mat3 (9 componentes)');
  }
  if (frame === null || typeof frame !== 'object') {
    throw new Error(`updateCamera: frame inválido (use buildFrame), recibido: ${String(frame)}`);
  }
  for (const key of ['thrustForward', 'thrustLeft', 'thrustUp', 'mouseDX', 'mouseDY']) {
    if (!(typeof frame[key] === 'number' && Number.isFinite(frame[key]))) {
      throw new Error(`updateCamera: frame.${key} no finito: ${String(frame[key])}`);
    }
  }
  if (typeof frame.cameraToggle !== 'boolean') {
    throw new Error(`updateCamera: frame.cameraToggle debe ser booleano, recibido: ${String(frame.cameraToggle)}`);
  }
  if (snapshot === null || typeof snapshot !== 'object'
      || snapshot.ship === null || typeof snapshot.ship !== 'object') {
    throw new Error(`updateCamera: snapshot inválido (use simSnapshot), recibido: ${String(snapshot)}`);
  }
  assertVec3('updateCamera: snapshot.ship.pos', snapshot.ship.pos);
  if (typeof snapshot.phase !== 'string') {
    throw new Error(`updateCamera: snapshot.phase inválido: ${String(snapshot.phase)}`);
  }
  if (!(typeof dt === 'number' && Number.isFinite(dt) && dt >= 0)) {
    throw new Error(`updateCamera: dt debe ser finito ≥ 0, recibido: ${String(dt)}`);
  }

  // Conmutación de modo: sólo en fase flying (fuera es no-op explícito).
  let mode = state.mode;
  if (frame.cameraToggle && snapshot.phase === PHASE_FLYING) {
    mode = mode === 'ship' ? 'free' : 'ship';
  }

  if (mode === 'ship') {
    // Chase radial: objetivo por detrás de la nave (alejándose del origen).
    const shipPos = snapshot.ship.pos;
    const r = Math.sqrt(vDot(shipPos, shipPos));
    if (r === 0) {
      throw new Error('updateCamera: ship.pos en el origen (chase degenerado)');
    }
    const radial = vScale(shipPos, 1 / r);
    const target = vSub(shipPos, vScale(radial, CAM_FOLLOW_DIST));
    const k = 1 - Math.exp(-CAM_DAMP * dt); // amortiguación exponencial
    const pos = vAdd(state.pos, vScale(vSub(target, state.pos), k));
    return Object.freeze({ mode, pos: Object.freeze(pos), basis: lookAt(pos, shipPos) });
  }

  // Modo libre: rotación por ratón (independiente de dt) + traslación ∝ dt.
  const basis = rotateBasis(state.basis, frame.mouseDX, frame.mouseDY);
  const right = col(basis, 0);
  const up = col(basis, 1);
  const fwd = col(basis, 2);
  const step = CAM_MOVE_SPEED * dt;
  const delta = vAdd(
    vAdd(vScale(fwd, frame.thrustForward * step), vScale(right, frame.thrustLeft * step)),
    vScale(up, frame.thrustUp * step),
  );
  const pos = vAdd(state.pos, delta);
  return Object.freeze({ mode, pos: Object.freeze(pos), basis });
}
