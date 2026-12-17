// Tests T4.7a: núcleo puro de cámara (src/camera.js).
// CA: (1) createCamera/lookAt validan y producen base ortonormal; (2) secuencia
// de poses determinista con guion sintético (doble replay idéntico); (3) el
// cambio de modo es no-op fuera de 'flying'; (4) chase 'ship' amortigua hacia
// el objetivo radial y la base mira a la nave; (5) modo 'free': rotación de
// ratón con signos documentados (+dx derecha, +dy abajo) y ortonormalidad
// sostenida (re-ortogonalización anti-deriva); traslación ∝ dt (dt=0 = no-op
// de traslación); (6) fail-fast de state/frame/snapshot/dt.
import assert from 'node:assert/strict';
import test from 'node:test';
import { createCamera, updateCamera, lookAt, projectToScreen } from '../../src/render/camera.js';
import { CAM_POS, CAM_FOLLOW_DIST, CAM_KEY_RATE, CAM_AIM_PITCH_MAX, CAM_MOUSE_SENS, CAM_WORLD_UP } from '../../src/physics/config.js';

const ORTHO_EPS = 1e-9;

function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm(a) {
  const l = Math.sqrt(dot(a, a));
  return [a[0] / l, a[1] / l, a[2] / l];
}
const col = (basis, i) => [basis[i * 3], basis[i * 3 + 1], basis[i * 3 + 2]];

function assertOrthonormal(basis, msg) {
  for (const v of [col(basis, 0), col(basis, 1), col(basis, 2)]) {
    assert.ok(Math.abs(Math.sqrt(dot(v, v)) - 1) < ORTHO_EPS, `${msg}: columna unitaria`);
  }
  assert.ok(Math.abs(dot(col(basis, 0), col(basis, 1))) < ORTHO_EPS, `${msg}: right⊥up`);
  assert.ok(Math.abs(dot(col(basis, 0), col(basis, 2))) < ORTHO_EPS, `${msg}: right⊥fwd`);
  assert.ok(Math.abs(dot(col(basis, 1), col(basis, 2))) < ORTHO_EPS, `${msg}: up⊥fwd`);
}

function makeFrame(over = {}) {
  return {
    thrustForward: 0, thrustLeft: 0, thrustUp: 0, brake: 0,
    cameraToggle: false, pause: false, confirm: false,
    mouseDX: 0, mouseDY: 0, mouseButtons: Object.freeze([]),
    camYaw: 0, camPitch: 0,
    ...over,
  };
}

function makeSnapshot(phase = 'flying', shipPos = [10, 0, 0]) {
  return { phase, ship: Object.freeze({ pos: Object.freeze([...shipPos]) }) };
}

test('camera: createCamera — default free, base ortonormal, validación', () => {
  const cam = createCamera();
  assert.equal(cam.mode, 'free');
  assert.deepEqual([...cam.pos], [...CAM_POS]);
  assertOrthonormal(cam.basis, 'createCamera');
  assert.throws(() => createCamera('orbit'), /modo desconocido/);
  assert.throws(() => createCamera('free', [1, 2]), /vec3/);
  assert.throws(() => createCamera('free', [1, NaN, 3]), /no finito/);
  assert.throws(() => lookAt([0, 0, 5], [0, 0, 0]), /degenerada/); // pos ∥ up
  const b = lookAt([10, 0, 0], [0, 0, 0]);
  assertOrthonormal(b, 'lookAt');
  assert.deepEqual(col(b, 2), [-1, 0, 0]); // fwd mira al origen
});

test('camera: secuencia de poses determinista (doble replay idéntico)', () => {
  const script = [
    [makeFrame({ mouseDX: 12, mouseDY: -7, thrustForward: 1 }), makeSnapshot(), 1 / 60],
    [makeFrame({ mouseDX: -5, thrustLeft: 1 }), makeSnapshot(), 1 / 60],
    [makeFrame({ cameraToggle: true }), makeSnapshot(), 1 / 120],
    [makeFrame({ mouseDY: 3 }), makeSnapshot('flying', [12, 3, -1]), 1 / 30],
    [makeFrame({ thrustUp: 1 }), makeSnapshot('flying', [12, 3, -1]), 0],
  ];
  const run = () => {
    let state = createCamera();
    const poses = [];
    for (const [frame, snap, dt] of script) {
      state = updateCamera(state, frame, snap, dt);
      poses.push(JSON.stringify(state));
    }
    return poses;
  };
  const a = run();
  const b = run();
  assert.deepEqual(a, b, 'doble replay con el mismo guion = poses idénticas');
  // Semilla distinta de guion (otro delta) diverge: el estado responde a la entrada.
  const other = [makeFrame({ mouseDX: 13, mouseDY: -7, thrustForward: 1 }), makeSnapshot(), 1 / 60];
  let s = createCamera();
  s = updateCamera(s, other[0], other[1], other[2]);
  assert.notEqual(JSON.stringify(s), a[0], 'entrada distinta => pose distinta');
});

test('camera: cambio de modo es no-op fuera de flying', () => {
  let state = createCamera();
  state = updateCamera(state, makeFrame({ cameraToggle: true }), makeSnapshot('boot'), 1 / 60);
  assert.equal(state.mode, 'free', 'boot: C no conmuta');
  state = updateCamera(state, makeFrame({ cameraToggle: true }), makeSnapshot('captured'), 1 / 60);
  assert.equal(state.mode, 'free', 'captured: C no conmuta');
  state = updateCamera(state, makeFrame({ cameraToggle: true }), makeSnapshot('flying'), 1 / 60);
  assert.equal(state.mode, 'ship', 'flying: C conmuta a ship');
  state = updateCamera(state, makeFrame({ cameraToggle: true }), makeSnapshot('flying'), 1 / 60);
  assert.equal(state.mode, 'free', 'flying: C conmuta de vuelta');
});

test('camera: modo ship — chase amortiguado converge y la base mira a la nave', () => {
  let state = createCamera('ship', [30, 0, 0]);
  const snap = makeSnapshot('flying', [10, 0, 0]);
  const target = [10 - CAM_FOLLOW_DIST, 0, 0];
  for (let i = 0; i < 400; i += 1) state = updateCamera(state, makeFrame(), snap, 1 / 60);
  for (let i = 0; i < 3; i += 1) {
    assert.ok(Math.abs(state.pos[i] - target[i]) < 0.01, `pos converge al objetivo (${state.pos})`);
  }
  const fwd = col(state.basis, 2);
  const toShip = norm([10 - state.pos[0], -state.pos[1], -state.pos[2]]);
  assert.ok(Math.abs(dot(fwd, toShip) - 1) < 1e-6, 'fwd mira a la nave');
  assertOrthonormal(state.basis, 'ship chase');
  // dt=0 en modo ship: la amortiguación es no-op (pos congelada).
  const frozen = state.pos;
  state = updateCamera(state, makeFrame(), snap, 0);
  assert.deepEqual([...state.pos], [...frozen], 'dt=0: pos sin avance');
});

test('camera: modo free — signos de ratón documentados y ortonormalidad sostenida', () => {
  let state = createCamera('free', [10, 0, 0]);
  const right0 = col(state.basis, 0);
  const up0 = col(state.basis, 1);
  state = updateCamera(state, makeFrame({ mouseDX: 100 }), makeSnapshot(), 1 / 60);
  assert.ok(dot(col(state.basis, 2), right0) > 0, '+dx mira a la derecha');
  state = createCamera('free', [10, 0, 0]);
  state = updateCamera(state, makeFrame({ mouseDY: 100 }), makeSnapshot(), 1 / 60);
  assert.ok(dot(col(state.basis, 2), up0) < 0, '+dy mira abajo');
  // Rotaciones sostenidas: la re-ortogonalización acota la deriva.
  for (let i = 0; i < 500; i += 1) {
    state = updateCamera(state, makeFrame({ mouseDX: 7, mouseDY: -5 }), makeSnapshot(), 1 / 60);
  }
  assertOrthonormal(state.basis, 'free sostenido');
});

test('camera: modo free — traslación ∝ dt; dt=0 sólo rota', () => {
  const state = createCamera('free', [10, 0, 0]);
  const fwd = col(state.basis, 2);
  const moved = updateCamera(state, makeFrame({ thrustForward: 1 }), makeSnapshot(), 0.5);
  const delta = [moved.pos[0] - state.pos[0], moved.pos[1] - state.pos[1], moved.pos[2] - state.pos[2]];
  const along = dot(delta, fwd);
  assert.ok(along > 0, 'thrustForward avanza hacia fwd');
  assert.ok(Math.abs(along - 2 * 0.5) < 1e-9, `magnitud = CAM_MOVE_SPEED·dt (got ${along})`);
  const rotated = updateCamera(state, makeFrame({ thrustForward: 1, mouseDX: 50 }), makeSnapshot(), 0);
  assert.deepEqual([...rotated.pos], [...state.pos], 'dt=0: sin traslación');
  assert.notDeepEqual([...rotated.basis], [...state.basis], 'dt=0: la rotación sí aplica');
});

// T11.2b: flechas = cámara en modo free. Mismo espacio de deltas que el ratón:
// camYaw>0 gira fwd hacia +right; camPitch<0 (arriba) gira fwd hacia +up;
// dt=0 no rota; ortonormalidad sostenida; fail-fast de campos no finitos.
test('camera: flechas rotan la base (T11.2b)', () => {
  const cam = createCamera();
  const right0 = col(cam.basis, 0);
  const up0 = col(cam.basis, 1);
  // Flecha derecha (camYaw=+1): fwd gira hacia +right.
  const yr = updateCamera(cam, makeFrame({ camYaw: 1 }), makeSnapshot(), 1 / 60);
  assertOrthonormal(yr.basis, 'flecha derecha');
  assert.ok(dot(col(yr.basis, 2), right0) > dot(col(cam.basis, 2), right0),
    'camYaw>0 acerca fwd a +right');
  // Flecha arriba (camPitch=-1): fwd gira hacia +up.
  const yu = updateCamera(cam, makeFrame({ camPitch: -1 }), makeSnapshot(), 1 / 60);
  assertOrthonormal(yu.basis, 'flecha arriba');
  assert.ok(dot(col(yu.basis, 2), up0) > dot(col(cam.basis, 2), up0),
    'camPitch<0 acerca fwd a +up');
  // dt=0: ni rotación (las flechas integran ∝ dt, a diferencia del ratón).
  const y0 = updateCamera(cam, makeFrame({ camYaw: 1, camPitch: -1 }), makeSnapshot(), 0);
  assert.deepEqual([...y0.basis], [...cam.basis], 'dt=0 no rota con flechas');
  // Equivalencia de magnitud: 1 s de flecha a full ≅ CAM_KEY_RATE px de ratón.
  const oneSec = updateCamera(cam, makeFrame({ camYaw: 1 }), makeSnapshot(), 1);
  const mouseEq = updateCamera(cam, makeFrame({ mouseDX: CAM_KEY_RATE }), makeSnapshot(), 0);
  for (let i = 0; i < 9; i += 1) {
    assert.ok(Math.abs(oneSec.basis[i] - mouseEq.basis[i]) < 1e-9,
      `flecha 1 s ≅ ${CAM_KEY_RATE} px de ratón (componente ${i})`);
  }
  // Fail-fast: campos de cámara no finitos.
  const snap = makeSnapshot();
  assert.throws(() => updateCamera(cam, makeFrame({ camYaw: NaN }), snap, 1), /camYaw no finito/);
  assert.throws(() => updateCamera(cam, makeFrame({ camPitch: Infinity }), snap, 1), /camPitch no finito/);
});

test('camera: fail-fast de state/frame/snapshot/dt', () => {
  const cam = createCamera();
  const snap = makeSnapshot();
  assert.throws(() => updateCamera(null, makeFrame(), snap, 1), /state inválido/);
  assert.throws(() => updateCamera({ ...cam, mode: 'orbit' }, makeFrame(), snap, 1), /state inválido/);
  assert.throws(() => updateCamera(cam, null, snap, 1), /frame inválido/);
  assert.throws(() => updateCamera(cam, makeFrame({ mouseDX: NaN }), snap, 1), /frame.mouseDX no finito/);
  assert.throws(() => updateCamera(cam, makeFrame({ cameraToggle: 1 }), snap, 1), /cameraToggle debe ser booleano/);
  assert.throws(() => updateCamera(cam, makeFrame(), null, 1), /snapshot inválido/);
  assert.throws(() => updateCamera(cam, makeFrame(), { phase: 'flying', ship: { pos: [1, 2] } }, 1), /vec3/);
  assert.throws(() => updateCamera(cam, makeFrame(), snap, -1), /dt debe ser finito ≥ 0/);
  assert.throws(() => updateCamera(cam, makeFrame(), snap, NaN), /dt debe ser finito ≥ 0/);
});

// T12.2a: proyección mundo→pantalla (inversa exacta de la convención de fsMain).
test('camera: projectToScreen — eje, signos, detrás y consistencia inversa', () => {
  const camPos = [8, 0, 6];
  const basis = lookAt(camPos, [0, 0, 0]);
  const right = col(basis, 0);
  const up = col(basis, 1);
  const fwd = col(basis, 2);
  const focal = 1.5;
  const aspect = 780 / 580;
  const add = (a, s, b) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];

  // Punto en el eje de la cámara → centro de pantalla.
  const onAxis = projectToScreen(add(camPos, 10, fwd), camPos, basis, focal, aspect);
  assert.ok(onAxis.front);
  assert.ok(Math.abs(onAxis.u - 0.5) < 1e-12);
  assert.ok(Math.abs(onAxis.v - 0.5) < 1e-12);

  // Desplazamiento a la derecha → u > 0.5; hacia arriba → v < 0.5 (y CSS hacia abajo).
  const rgt = projectToScreen(add(add(camPos, 2, right), 10, fwd), camPos, basis, focal, aspect);
  assert.ok(rgt.u > 0.5);
  assert.ok(Math.abs(rgt.v - 0.5) < 1e-12);
  const upp = projectToScreen(add(add(camPos, 2, up), 10, fwd), camPos, basis, focal, aspect);
  assert.ok(upp.v < 0.5);

  // Detrás de la cámara → front=false.
  const behind = projectToScreen(add(camPos, -5, fwd), camPos, basis, focal, aspect);
  assert.equal(behind.front, false);

  // Consistencia inversa con el mapa directo del shader: ndc=(nx, ny) con
  // vel = right·nx + up·ny + fwd·focal ⇒ u = (nx/aspect+1)/2, v = (1−ny)/2.
  const nx = 0.7 * aspect;
  const ny = -0.4;
  const vel = add(add(add([0, 0, 0], nx, right), ny, up), focal, fwd);
  const pt = projectToScreen(add(camPos, 3, vel), camPos, basis, focal, aspect);
  assert.ok(pt.front);
  assert.ok(Math.abs(pt.u - (nx / aspect + 1) / 2) < 1e-12);
  assert.ok(Math.abs(pt.v - (1 - ny) / 2) < 1e-12);

  // Fail-fast.
  assert.throws(() => projectToScreen([0, 0, 0], camPos, basis, 0, aspect), /focal/);
  assert.throws(() => projectToScreen([0, 0, 0], camPos, basis, focal, -1), /aspect/);
  assert.throws(() => projectToScreen([0, 0, 0], camPos, basis.slice(0, 8), focal, aspect), /mat3/);
  assert.throws(() => projectToScreen([0, 0, NaN], camPos, basis, focal, aspect), /pos/);
});

// T15.8b: orbit-aim en modo ship — ratón/flechas acumulan un offset de puntería
// (espacio px-equivalente); base = lookAt rotado por el aim; pitch acotado a
// CAM_AIM_PITCH_MAX; el aim persiste entre frames con entrada neutral.
test('camera: modo ship — orbit-aim con ratón, flechas y tope de pitch (T15.8b)', () => {
  const snap = makeSnapshot('flying', [10, 0, 0]);
  const cam = createCamera('ship', [30, 0, 0]);
  // Frame neutral, dt=0: base = lookAt puro (aim 0, sin cambio).
  const neutral = updateCamera(cam, makeFrame(), snap, 0);
  assert.deepEqual([...neutral.basis], [...cam.basis], 'aim 0: lookAt sin cambio');
  // +dx (ratón a la derecha): fwd se acerca a +right; ortonormalidad sostenida.
  const right0 = col(cam.basis, 0);
  const yr = updateCamera(cam, makeFrame({ mouseDX: 100 }), snap, 0);
  assertOrthonormal(yr.basis, 'ship aim');
  assert.ok(dot(col(yr.basis, 2), right0) > dot(col(cam.basis, 2), right0), '+dx gira fwd hacia +right');
  // El aim persiste: un frame neutral con dt=0 no devuelve la base al lookAt.
  const hold = updateCamera(yr, makeFrame(), snap, 0);
  assert.deepEqual([...hold.basis], [...yr.basis], 'aim persistente con dt=0');
  // Flechas integran en el mismo espacio px-equivalente que el ratón (aimX).
  const keyEq = updateCamera(cam, makeFrame({ camYaw: 1 }), snap, 1);
  const mouseEq = updateCamera(cam, makeFrame({ mouseDX: CAM_KEY_RATE }), snap, 0);
  assert.equal(keyEq.aimX, mouseEq.aimX, 'camYaw 1 s ≅ CAM_KEY_RATE px (aimX)');
  // Tope de pitch: dy enorme no vuelca la base; fwd queda en el límite.
  const dn = updateCamera(cam, makeFrame({ mouseDY: 1e7 }), snap, 0);
  assertOrthonormal(dn.basis, 'pitch acotado');
  assert.equal(dn.aimY, CAM_AIM_PITCH_MAX / CAM_MOUSE_SENS, 'aimY clamped al tope');
  assert.ok(Math.abs(dot(col(dn.basis, 2), CAM_WORLD_UP) + Math.sin(CAM_AIM_PITCH_MAX)) < 1e-9,
    'fwd abajo (−up mundo) en el tope de pitch');
  const upLimit = updateCamera(cam, makeFrame({ mouseDY: -1e7 }), snap, 0);
  assert.ok(Math.abs(dot(col(upLimit.basis, 2), CAM_WORLD_UP) - Math.sin(CAM_AIM_PITCH_MAX)) < 1e-9,
    'fwd arriba (+up mundo) en el tope de pitch');
});
