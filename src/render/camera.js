// Cámara dinámica pura (T4.7a): estado congelado {mode, pos, basis}; updateCamera -> estado nuevo. Capa pura (A1).
import {
  CAM_POS, CAM_WORLD_UP, CAM_FOLLOW_DIST, CAM_DAMP, CAM_MOVE_SPEED, CAM_MOUSE_SENS,
  CAM_KEY_RATE, CAM_AIM_PITCH_MAX,
} from '../physics/config.js';
import { PHASE_FLYING } from '../physics/state.js';
import { assertVec3 } from '../physics/checks.js';
import { vSub, vAdd, vScale, vCross, vDot, vNormOrZero } from '../physics/vec.js';

const MODES = new Set(['ship', 'free']);

// Canonicalización -0 -> 0 (convención del oráculo) en products/cross con componentes nulos.
const nz = (x) => (x === 0 ? 0 : x);

// Base lookAt column-major: mira de pos hacia target con mundo up. Aborta si pos||up.
export function lookAt(pos, target, up = CAM_WORLD_UP) {
  assertVec3('lookAt: pos', pos);
  assertVec3('lookAt: target', target);
  assertVec3('lookAt: up', up);
  const fwd = vNormOrZero(vSub(target, pos));
  const right = vNormOrZero(vCross(fwd, up));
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

// Proyección mundo→pantalla (T12.2a): misma convención que fsMain — el shader mapea
// vel ∝ right·ndc.x + up·ndc.y + fwd·focal con ndc.x ya escalado por aspect; la
// inversa exacta da u,v ∈ [0,1] (0,0 = esquina sup-izq) y front = cz > 0.
export function projectToScreen(pos, camPos, basis, focal, aspect) {
  assertVec3('projectToScreen: pos', pos);
  assertVec3('projectToScreen: camPos', camPos);
  if (!Array.isArray(basis) || basis.length !== 9) {
    throw new Error('projectToScreen: basis debe ser mat3 (9 componentes)');
  }
  for (let i = 0; i < 9; i += 1) {
    if (!(typeof basis[i] === 'number' && Number.isFinite(basis[i]))) {
      throw new Error(`projectToScreen: basis[${i}] no finito: ${String(basis[i])}`);
    }
  }
  if (!(typeof focal === 'number' && Number.isFinite(focal) && focal > 0)) {
    throw new Error(`projectToScreen: focal debe ser finito > 0, recibido: ${String(focal)}`);
  }
  if (!(typeof aspect === 'number' && Number.isFinite(aspect) && aspect > 0)) {
    throw new Error(`projectToScreen: aspect debe ser finito > 0, recibido: ${String(aspect)}`);
  }
  const right = col(basis, 0);
  const up = col(basis, 1);
  const fwd = col(basis, 2);
  const d = vSub(pos, camPos);
  const cx = vDot(d, right);
  const cy = vDot(d, up);
  const cz = vDot(d, fwd);
  if (!(cz > 0)) return Object.freeze({ u: 0, v: 0, front: false });
  const nx = focal * cx / cz; // ndc.x escalado por aspect (convención del shader)
  const ny = focal * cy / cz;
  return Object.freeze({
    u: 0.5 + nx / (2 * aspect),
    v: 0.5 - ny / 2,
    front: true,
  });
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

// Rota la base por yaw (alrededor del up) y pitch (alrededor del right) con re-ortogonalización.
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
  const right2 = vNormOrZero(vCross(f, u));
  const up2 = vCross(right2, f);
  return Object.freeze([
    nz(right2[0]), nz(right2[1]), nz(right2[2]),
    nz(up2[0]), nz(up2[1]), nz(up2[2]),
    nz(f[0]), nz(f[1]), nz(f[2]),
  ]);
}

// Estado inicial congelado. mode ∈ {ship, free}; pos default CAM_POS.
// aimX/aimY: offset de puntería del orbit-aim en modo ship (px-equivalente, T15.8b).
export function createCamera(mode = 'free', pos = CAM_POS) {
  if (!MODES.has(mode)) {
    throw new Error(`createCamera: modo desconocido '${String(mode)}' (esperados: ship|free)`);
  }
  assertVec3('createCamera: pos', pos);
  return Object.freeze({
    mode,
    pos: Object.freeze([...pos]),
    basis: lookAt(pos, [0, 0, 0]),
    aimX: 0,
    aimY: 0,
  });
}

// Paso de cámara: frame de input, snapshot de solo lectura y dt >= 0; devuelve estado nuevo congelado.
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
  for (const key of ['thrustForward', 'thrustLeft', 'thrustUp', 'mouseDX', 'mouseDY',
    'camYaw', 'camPitch']) {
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
    // Orbit-aim (T15.8b): ratón/flechas acumulan un offset de puntería (mismo espacio
    // px-equivalente que free); la base es lookAt rotado por el aim, pitch acotado.
    const aimX = state.aimX + frame.mouseDX + frame.camYaw * CAM_KEY_RATE * dt;
    let aimY = state.aimY + frame.mouseDY + frame.camPitch * CAM_KEY_RATE * dt;
    const lim = CAM_AIM_PITCH_MAX / CAM_MOUSE_SENS;
    if (aimY > lim) aimY = lim;
    else if (aimY < -lim) aimY = -lim;
    const basis = rotateBasis(lookAt(pos, shipPos), aimX, aimY);
    return Object.freeze({ mode, pos: Object.freeze(pos), basis, aimX, aimY });
  }

  // Modo libre: rotación por ratón (independiente de dt) + flechas (T11.2a/b:
  // camYaw/camPitch integran como px-equivalente·dt en el mismo espacio de
  // deltas) + traslación ∝ dt.
  const dx = frame.mouseDX + frame.camYaw * CAM_KEY_RATE * dt;
  const dy = frame.mouseDY + frame.camPitch * CAM_KEY_RATE * dt;
  const basis = rotateBasis(state.basis, dx, dy);
  const right = col(basis, 0);
  const up = col(basis, 1);
  const fwd = col(basis, 2);
  const step = CAM_MOVE_SPEED * dt;
  const delta = vAdd(
    vAdd(vScale(fwd, frame.thrustForward * step), vScale(right, frame.thrustLeft * step)),
    vScale(up, frame.thrustUp * step),
  );
  const pos = vAdd(state.pos, delta);
  return Object.freeze({ mode, pos: Object.freeze(pos), basis, aimX: state.aimX, aimY: state.aimY });
}
