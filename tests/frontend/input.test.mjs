// T4.1 — src/input.js: capa pura de input.
// Contrato: niveles sostenidos (held → build), flancos de una sola pulsación
// (press → build una vez), cancelación de opuestos por eje, deltas de ratón
// consumidos, fail-fast, y el frame se proyecta a los comandos que stepSim
// acepta (eventos sintéticos → frame → stepSim responde). Lint A1: la capa
// pura no toca DOM (lo enforcea tests/gl.test.mjs sobre todo src/*.js).

import { test } from 'node:test';
import assert from 'node:assert/strict';

import * as input from '../../src/frontend/input.js';
import { THRUST_KEYS, CAM_KEY_BINDINGS, BRAKE_KEYS, EDGE_KEYS, DEFAULT_KEYMAP } from '../../src/frontend/keymap.js';
import { createSim, stepSim, simSnapshot } from '../../src/physics/sim.js';
import { FUEL_MAX_KG } from '../../src/physics/config.js';

// T22.2a: las tablas de mapeo viven en keymap.js (fuente única); las aserciones
// de forma/contenidos son las mismas, redirigidas al nuevo dueño.
test('input: tablas de mapeo congeladas', () => {
  assert.ok(Object.isFrozen(THRUST_KEYS));
  assert.ok(Object.isFrozen(BRAKE_KEYS));
  assert.ok(Object.isFrozen(EDGE_KEYS));
  assert.equal(EDGE_KEYS.KeyC, 'cameraToggle');
  assert.equal(EDGE_KEYS.KeyP, 'pause');
  assert.equal(EDGE_KEYS.Enter, 'confirm');
  assert.equal(EDGE_KEYS.KeyR, 'restart');
  assert.equal(EDGE_KEYS.Digit1, 'preset1');
  assert.equal(EDGE_KEYS.Digit2, 'preset2');
  assert.equal(EDGE_KEYS.Digit3, 'preset3');
  assert.equal(EDGE_KEYS.Digit4, 'preset4');
  assert.equal(EDGE_KEYS.KeyM, 'muteToggle');
  assert.equal(EDGE_KEYS.KeyF, 'physicsToggle');
  assert.equal(EDGE_KEYS.KeyO, 'overlayToggle');
  assert.equal(EDGE_KEYS.KeyL, 'lensToggle');
  assert.equal(EDGE_KEYS.KeyG, 'gravToggle');
  assert.equal(EDGE_KEYS.KeyE, 'exportToggle');
  assert.deepEqual(BRAKE_KEYS, ['ShiftLeft', 'ShiftRight']);
  for (const binding of Object.values(THRUST_KEYS)) {
    assert.ok(Object.isFrozen(binding));
    assert.ok(['thrustForward', 'thrustLeft', 'thrustUp'].includes(binding.axis));
    assert.ok(binding.sign === 1 || binding.sign === -1);
  }
  // T11.2a: las flechas ya NO son propulsores (pasaron a cámara).
  for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
    assert.ok(!Object.hasOwn(THRUST_KEYS, code), `${code} fuera de THRUST_KEYS`);
  }
  assert.ok(Object.isFrozen(CAM_KEY_BINDINGS));
  for (const binding of Object.values(CAM_KEY_BINDINGS)) {
    assert.ok(Object.isFrozen(binding));
    assert.ok(['camYaw', 'camPitch'].includes(binding.axis));
    assert.ok(binding.sign === 1 || binding.sign === -1);
  }
  // Signos en el espacio de deltas del ratón: +camYaw => +right, +camPitch => abajo.
  assert.equal(CAM_KEY_BINDINGS.ArrowRight.sign, 1);
  assert.equal(CAM_KEY_BINDINGS.ArrowLeft.sign, -1);
  assert.equal(CAM_KEY_BINDINGS.ArrowUp.sign, -1);
  assert.equal(CAM_KEY_BINDINGS.ArrowDown.sign, 1);
});

test('input: niveles sostenidos — held persiste entre builds; Shift = brake', () => {
  const st = input.createInput();
  input.keyPress(st, 'KeyW');
  assert.equal(input.buildFrame(st).thrustForward, 1);
  assert.equal(input.buildFrame(st).thrustForward, 1, 'nivel sostenido, no flanco');
  input.keyPress(st, 'Space');
  const both = input.buildFrame(st);
  assert.equal(both.thrustForward, 1);
  assert.equal(both.thrustUp, 1);
  input.keyRelease(st, 'KeyW');
  input.keyRelease(st, 'Space');
  const none = input.buildFrame(st);
  assert.equal(none.thrustForward, 0);
  assert.equal(none.thrustUp, 0);
  input.keyPress(st, 'ShiftLeft');
  assert.equal(input.buildFrame(st).brake, 1);
  input.keyRelease(st, 'ShiftLeft');
  input.keyPress(st, 'ShiftRight');
  assert.equal(input.buildFrame(st).brake, 1);
  input.keyRelease(st, 'ShiftRight');
  assert.equal(input.buildFrame(st).brake, 0);
});

// T11.2a: flechas = cámara (redundancia del ratón). Niveles [-1,1] en el
// espacio de deltas; opuestos se cancelan; no tocan los ejes de propulsión.
test('input: flechas -> camYaw/camPitch (T11.2a)', () => {
  const st = input.createInput();
  input.keyPress(st, 'ArrowRight');
  let f = input.buildFrame(st);
  assert.equal(f.camYaw, 1);
  assert.equal(f.camPitch, 0);
  assert.equal(f.thrustForward, 0, 'flechas no empujan');
  assert.equal(f.thrustLeft, 0);
  assert.equal(f.camYaw, 1, 'nivel sostenido, no flanco');
  input.keyPress(st, 'ArrowLeft');
  f = input.buildFrame(st);
  assert.equal(f.camYaw, 0, 'opuestos del mismo eje se cancelan');
  input.keyRelease(st, 'ArrowRight');
  f = input.buildFrame(st);
  assert.equal(f.camYaw, -1);
  input.keyRelease(st, 'ArrowLeft');
  input.keyPress(st, 'ArrowUp');
  f = input.buildFrame(st);
  assert.equal(f.camPitch, -1, 'arriba = delta dy negativo (mira arriba)');
  input.keyPress(st, 'ArrowDown');
  assert.equal(input.buildFrame(st).camPitch, 0, 'pitch opuestos se cancelan');
  input.keyRelease(st, 'ArrowUp');
  input.keyRelease(st, 'ArrowDown');
  f = input.buildFrame(st);
  assert.equal(f.camYaw, 0);
  assert.equal(f.camPitch, 0);
  // WASD sigue siendo propulsión pura (sin fuga a cámara).
  input.keyPress(st, 'KeyW');
  input.keyPress(st, 'KeyA');
  f = input.buildFrame(st);
  assert.equal(f.thrustForward, 1);
  assert.equal(f.thrustLeft, 1);
  assert.equal(f.camYaw, 0);
  assert.equal(f.camPitch, 0);
  // La cámara no se cuela en los comandos del buque.
  input.keyRelease(st, 'KeyW');
  input.keyRelease(st, 'KeyA');
  input.keyPress(st, 'ArrowRight');
  const cmds = input.toShipCommands(input.buildFrame(st));
  assert.deepEqual(Object.keys(cmds).sort(), ['brake', 'thrustForward', 'thrustLeft', 'thrustUp']);
});

test('input: cancelación de opuestos y ejes firmados (T15.8a)', () => {
  const st = input.createInput();
  input.keyPress(st, 'KeyW');
  input.keyPress(st, 'KeyS');
  assert.equal(input.buildFrame(st).thrustForward, 0, 'opuestos del mismo eje se cancelan');
  input.keyRelease(st, 'KeyW');
  assert.equal(input.buildFrame(st).thrustForward, -1, 'S solo: retro-empuje -1 (T15.8a)');
  input.keyRelease(st, 'KeyS');
  input.keyPress(st, 'KeyA');
  input.keyPress(st, 'KeyD');
  assert.equal(input.buildFrame(st).thrustLeft, 0, 'A+D se cancelan');
  input.keyRelease(st, 'KeyA');
  assert.equal(input.buildFrame(st).thrustLeft, -1, 'D solo: strafe derecho -1 (T15.8a)');
  input.keyRelease(st, 'KeyD');
  input.keyPress(st, 'KeyX');
  assert.equal(input.buildFrame(st).thrustUp, -1, 'X solo: abajo -1 (T15.8a)');
  input.keyRelease(st, 'KeyX');
  // Opuestos en ejes DISTINTOS no se interfieren.
  input.keyPress(st, 'KeyW');
  input.keyPress(st, 'KeyA');
  const frame = input.buildFrame(st);
  assert.equal(frame.thrustForward, 1);
  assert.equal(frame.thrustLeft, 1);
});

test('input: flancos de una pulsación — edge vs nivel', () => {
  const st = input.createInput();
  input.keyPress(st, 'KeyC');
  assert.equal(input.buildFrame(st).cameraToggle, true, 'el flanco se emite una vez');
  assert.equal(input.buildFrame(st).cameraToggle, false, 'consumido: el segundo build ya no lo ve');
  input.keyRelease(st, 'KeyC');
  input.keyPress(st, 'KeyC');
  assert.equal(input.buildFrame(st).cameraToggle, true, 'nueva pulsación → nuevo flanco');
  // Doble press sin build entre medias: un solo flanco (conjunto de pendientes).
  input.keyRelease(st, 'KeyC');
  input.keyPress(st, 'KeyC');
  input.keyPress(st, 'KeyC');
  assert.equal(input.buildFrame(st).cameraToggle, true);
  assert.equal(input.buildFrame(st).cameraToggle, false);
  // Press + release ANTES del build: el flanco sobrevive (buffer de entrada).
  input.keyPress(st, 'KeyP');
  input.keyRelease(st, 'KeyP');
  assert.equal(input.buildFrame(st).pause, true);
  // Los tres flancos son independientes.
  input.keyPress(st, 'Enter');
  input.keyPress(st, 'KeyC');
  const f = input.buildFrame(st);
  assert.equal(f.confirm, true);
  assert.equal(f.cameraToggle, true);
  assert.equal(f.pause, false);
  // T4.8: flanco restart (KeyR) — una vez por pulsación, independiente.
  input.keyPress(st, 'KeyR');
  const f2 = input.buildFrame(st);
  assert.equal(f2.restart, true);
  assert.equal(input.buildFrame(st).restart, false, 'restart consumido');
  // T5.4b: flanco muteToggle (KeyM) — una vez por pulsación, independiente.
  input.keyPress(st, 'KeyM');
  const f3 = input.buildFrame(st);
  assert.equal(f3.muteToggle, true);
  assert.equal(f3.restart, false, 'muteToggle no pisa restart');
  assert.equal(input.buildFrame(st).muteToggle, false, 'muteToggle consumido');
  // T5.5: flanco physicsToggle (KeyF) — una vez por pulsación, independiente.
  input.keyPress(st, 'KeyF');
  const f4 = input.buildFrame(st);
  assert.equal(f4.physicsToggle, true);
  assert.equal(f4.muteToggle, false, 'physicsToggle no pisa muteToggle');
  assert.equal(input.buildFrame(st).physicsToggle, false, 'physicsToggle consumido');
  // T15.6a: flanco overlayToggle (KeyO) — independiente, se consume al build.
  input.keyPress(st, 'KeyO');
  const f5 = input.buildFrame(st);
  assert.equal(f5.overlayToggle, true);
  assert.equal(f5.physicsToggle, false, 'overlayToggle no pisa physicsToggle');
  assert.equal(input.buildFrame(st).overlayToggle, false, 'overlayToggle consumido');
  // T15.6b: flancos lensToggle (KeyL) y gravToggle (KeyG) — independientes.
  input.keyPress(st, 'KeyL');
  input.keyPress(st, 'KeyG');
  const f6 = input.buildFrame(st);
  assert.equal(f6.lensToggle, true);
  assert.equal(f6.gravToggle, true);
  assert.equal(f6.overlayToggle, false, 'lensToggle no pisa overlayToggle');
  const f7 = input.buildFrame(st);
  assert.equal(f7.lensToggle, false, 'lensToggle consumido');
  assert.equal(f7.gravToggle, false, 'gravToggle consumido');
  // T15.6c3: flanco exportToggle (KeyE) — independiente, se consume al build.
  input.keyPress(st, 'KeyE');
  const f8 = input.buildFrame(st);
  assert.equal(f8.exportToggle, true);
  assert.equal(f8.lensToggle, false, 'exportToggle no pisa lensToggle');
  assert.equal(input.buildFrame(st).exportToggle, false, 'exportToggle consumido');
  // T5.1b: presets 1–4 — índice en frame.preset; 0 sin flancos; si varias
  // caen en el mismo frame gana la de mayor índice (determinista).
  assert.equal(input.buildFrame(st).preset, 0, 'sin flancos => preset 0');
  input.keyPress(st, 'Digit2');
  assert.equal(input.buildFrame(st).preset, 2);
  assert.equal(input.buildFrame(st).preset, 0, 'preset consumido');
  input.keyRelease(st, 'Digit2');
  input.keyPress(st, 'Digit1');
  input.keyPress(st, 'Digit3');
  input.keyPress(st, 'Digit4');
  assert.equal(input.buildFrame(st).preset, 4, 'mismo frame: gana el mayor índice');
  assert.equal(input.buildFrame(st).preset, 0);
});

test('input: ratón — deltas acumulados y consumidos; botones ordenados', () => {
  const st = input.createInput();
  input.mouseMove(st, 3, -2);
  input.mouseMove(st, 1, 4);
  const f1 = input.buildFrame(st);
  assert.equal(f1.mouseDX, 4);
  assert.equal(f1.mouseDY, 2);
  const f2 = input.buildFrame(st);
  assert.equal(f2.mouseDX, 0, 'delta consumido');
  assert.equal(f2.mouseDY, 0);
  input.mousePress(st, 2, true);
  input.mousePress(st, 0, true);
  assert.deepEqual(input.buildFrame(st).mouseButtons, [0, 2], 'ordenados');
  input.mousePress(st, 0, false);
  assert.deepEqual(input.buildFrame(st).mouseButtons, [2]);
  input.mousePress(st, 2, false);
  assert.deepEqual(input.buildFrame(st).mouseButtons, []);
});

test('input: fail-fast completo', () => {
  const st = input.createInput();
  assert.throws(() => input.keyPress(st, null), /code/);
  assert.throws(() => input.keyPress(st, ''), /code/);
  assert.throws(() => input.keyPress(null, 'KeyW'), /input inválido/);
  assert.throws(() => input.keyRelease(null, 'KeyW'), /input inválido/);
  assert.throws(() => input.mouseMove(st, NaN, 0), /finitos/);
  assert.throws(() => input.mouseMove(st, 0, Infinity), /finitos/);
  assert.throws(() => input.mouseMove(null, 0, 0), /input inválido/);
  assert.throws(() => input.mousePress(st, -1, true), /entero/);
  assert.throws(() => input.mousePress(st, 1.5, true), /entero/);
  assert.throws(() => input.mousePress(st, 0, 'yes'), /booleano/);
  assert.throws(() => input.mousePress(null, 0, true), /input inválido/);
  assert.throws(() => input.buildFrame(null), /input inválido/);
  assert.throws(() => input.buildFrame({}), /input inválido/);
  assert.throws(() => input.toShipCommands(null), /frame inválido/);
});

test('input: toShipCommands proyecta solo los 4 comandos del buque', () => {
  const st = input.createInput();
  input.keyPress(st, 'KeyW');
  input.keyPress(st, 'KeyC'); // clave UI: no debe colarse
  const frame = input.buildFrame(st);
  const cmds = input.toShipCommands(frame);
  assert.deepEqual(Object.keys(cmds).sort(), ['brake', 'thrustForward', 'thrustLeft', 'thrustUp']);
  assert.equal(cmds.thrustForward, 1);
  assert.equal(cmds.brake, 0);
  assert.ok(Object.isFrozen(cmds));
  // Frame ausente de claves opcionales → defaults 0.
  assert.deepEqual(input.toShipCommands({}), {
    thrustForward: 0, thrustLeft: 0, thrustUp: 0, brake: 0,
  });
});

test('input: eventos sintéticos → frame → stepSim responde (integración)', () => {
  // Ancla: carrera de coasting puro (misma semilla/estado inicial, comandos
  // vacíos). La gravedad actúa durante el coast, así que "el empuje existe" se
  // prueba contra coast, no contra el estado inicial.
  const start = () => stepSim(createSim(42), { commands: {}, phaseCommand: 'start' });
  let sC = start();
  for (let i = 0; i < 10; i += 1) sC = stepSim(sC, { commands: {} });
  assert.equal(sC.state.phase, 'flying');
  assert.equal(sC.ship.fuel, FUEL_MAX_KG, 'coasting no consume');

  // Carrera con W sostenida: el frame de input se proyecta a comandos del buque.
  const stW = input.createInput();
  input.keyPress(stW, 'KeyW');
  let sW = start();
  for (let i = 0; i < 10; i += 1) {
    sW = stepSim(sW, { commands: input.toShipCommands(input.buildFrame(stW)) });
  }
  assert.notDeepEqual(sW.ship.vel, sC.ship.vel, 'el empuje W cambia la velocidad vs gravedad pura');
  assert.ok(sW.ship.fuel < FUEL_MAX_KG, 'el empuje consume combustible');

  // Cancelación total: W+S sostenidos → frame sin empuje → idéntico a coast.
  const stX = input.createInput();
  input.keyPress(stX, 'KeyW');
  input.keyPress(stX, 'KeyS');
  let sX = start();
  for (let i = 0; i < 10; i += 1) {
    sX = stepSim(sX, { commands: input.toShipCommands(input.buildFrame(stX)) });
  }
  assert.equal(JSON.stringify(simSnapshot(sX)), JSON.stringify(simSnapshot(sC)), 'W+S cancelado = coasting');

  // Determinismo: la misma secuencia de eventos reproduce el estado exacto.
  const stW2 = input.createInput();
  input.keyPress(stW2, 'KeyW');
  let sW2 = start();
  for (let i = 0; i < 10; i += 1) {
    sW2 = stepSim(sW2, { commands: input.toShipCommands(input.buildFrame(stW2)) });
  }
  assert.equal(JSON.stringify(simSnapshot(sW2)), JSON.stringify(simSnapshot(sW)));
});

// --- T22.3 — keymap activo en el input: el estado porta `input.map`
// (default DEFAULT_KEYMAP = contrato vigente bit-idéntico); mapas custom
// rutean ejes/freno/flancos; inválido o conflictivo => throw en la construcción;
// input artesanal sin mapa => fail-fast en el uso. ---
test('input: T22.3 keymap activo — default y mapa custom', () => {
  // Default: misma referencia que DEFAULT_KEYMAP (el resto de la suite ya
  // cubre el comportamiento con las tablas vigentes).
  const d = input.createInput();
  assert.equal(d.map, DEFAULT_KEYMAP, 'default = DEFAULT_KEYMAP (misma referencia)');

  // Mapa custom limpio (códigos disjuntos entre secciones):
  // W rota la cámara (ya no empuja), I es el nuevo adelante, B frena,
  // V conmuta cámara (C queda inerte), P conserva pausa.
  const custom = Object.freeze({
    version: 1,
    axes: Object.freeze({
      KeyW: Object.freeze({ axis: 'camYaw', sign: 1 }),
      KeyI: Object.freeze({ axis: 'thrustForward', sign: 1 }),
    }),
    brake: Object.freeze(['KeyB']),
    edges: Object.freeze({ KeyV: 'cameraToggle', KeyP: 'pause' }),
  });
  const st = input.createInput(custom);
  assert.equal(st.map, custom, 'el estado porta el mapa activo');
  input.keyPress(st, 'KeyW');
  input.keyPress(st, 'KeyB');
  input.keyPress(st, 'ShiftLeft'); // ya NO es freno en este mapa
  input.keyPress(st, 'KeyV');
  input.keyPress(st, 'KeyC');      // flanco viejo: inerte
  let f = input.buildFrame(st);
  assert.equal(f.camYaw, 1, 'KeyW rutea a camYaw');
  assert.equal(f.thrustForward, 0, 'W ya no empuja (sin KeyI oprimida)');
  assert.equal(f.brake, 1, 'KeyB frena');
  assert.equal(f.cameraToggle, true, 'KeyV es el nuevo cameraToggle');
  assert.equal(f.pause, false, 'KeyC inerte: sin flanco de pausa');
  // El nuevo empuje: KeyI = adelante; W sigue siendo solo yaw.
  input.keyPress(st, 'KeyI');
  f = input.buildFrame(st);
  assert.equal(f.thrustForward, 1, 'KeyI = adelante en el custom');
  assert.equal(f.camYaw, 1, 'W conserva camYaw');
  input.keyRelease(st, 'KeyI');
  assert.equal(input.buildFrame(st).thrustForward, 0, 'I liberado => sin empuje');

  // Inválido o conflictivo => throw en createInput (nunca llega al runtime).
  assert.throws(() => input.createInput(null), /createInput/);
  assert.throws(() => input.createInput({ ...DEFAULT_KEYMAP, version: 99 }), /version/);
  const clash = Object.freeze({
    version: 1,
    axes: Object.freeze({ KeyC: Object.freeze({ axis: 'thrustForward', sign: 1 }) }),
    brake: Object.freeze([]),
    edges: Object.freeze({ KeyC: 'cameraToggle' }),
  });
  assert.throws(() => input.createInput(clash), /conflic/i, 'código en dos secciones');

  // Input artesanal sin mapa: fail-fast con mensaje claro.
  const bogus = { heldKeys: new Set(), pendingEdges: new Set(), mouseDX: 0, mouseDY: 0, mouseButtons: new Set() };
  assert.throws(() => input.keyPress(bogus, 'KeyW'), /input\.map/);
  assert.throws(() => input.buildFrame(bogus), /input\.map/);
});
