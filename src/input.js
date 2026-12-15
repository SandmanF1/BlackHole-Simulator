// Capa de input (T4.1): capa PURA sin DOM — traduce teclas/ratón a comandos abstractos; sin estado de juego.

// --- Tablas de mapeo congeladas (contrato de controles, AGENTS.md) ---
// T11.2a: las flechas pasan de propulsores a cámara (redundancia del ratón);
// WASD/Space siguen siendo los propulsores.
export const THRUST_KEYS = Object.freeze({
  KeyW: Object.freeze({ axis: 'thrustForward', sign: 1 }),
  KeyS: Object.freeze({ axis: 'thrustForward', sign: -1 }),
  KeyA: Object.freeze({ axis: 'thrustLeft', sign: 1 }),
  KeyD: Object.freeze({ axis: 'thrustLeft', sign: -1 }),
  Space: Object.freeze({ axis: 'thrustUp', sign: 1 }),
  KeyX: Object.freeze({ axis: 'thrustUp', sign: -1 }), // T15.8a: abajo
});

// Flechas = cámara libre (mismo espacio de deltas que el ratón: +camYaw mira a
// +right, +camPitch mira abajo; camera.js los integra con CAM_KEY_RATE·dt).
export const CAM_KEY_BINDINGS = Object.freeze({
  ArrowUp: Object.freeze({ axis: 'camPitch', sign: -1 }),
  ArrowDown: Object.freeze({ axis: 'camPitch', sign: 1 }),
  ArrowLeft: Object.freeze({ axis: 'camYaw', sign: -1 }),
  ArrowRight: Object.freeze({ axis: 'camYaw', sign: 1 }),
});

// Brake: Shift izquierdo o derecho (nivel 1 mientras estén oprimidos).
export const BRAKE_KEYS = Object.freeze(['ShiftLeft', 'ShiftRight']);

// --- Teclas de flanco (UNA vez por pulsación física; se consumen en buildFrame) ---
export const EDGE_KEYS = Object.freeze({
  KeyC: 'cameraToggle',
  KeyP: 'pause',
  Enter: 'confirm',
  KeyR: 'restart',
  Digit1: 'preset1',
  Digit2: 'preset2',
  Digit3: 'preset3',
  Digit4: 'preset4',
  KeyM: 'muteToggle',
  KeyF: 'physicsToggle',
  KeyO: 'overlayToggle',
  KeyL: 'lensToggle',
  KeyG: 'gravToggle',
  KeyE: 'exportToggle',
});

// Estado mutable del input (lo mutan keyPress/keyRelease/mouseMove/mousePress; buildFrame lo drena).
export function createInput() {
  return {
    heldKeys: new Set(),      // teclas físicamente oprimidas ahora
    pendingEdges: new Set(),  // acciones de flanco pendientes de consumir
    mouseDX: 0,               // delta acumulado del ratón (consumido al build)
    mouseDY: 0,
    mouseButtons: new Set(),  // botones del ratón oprimidos ahora
  };
}

function assertCode(code) {
  if (typeof code !== 'string' || code.length === 0) {
    throw new Error(`keyPress/keyRelease: code debe ser string no vacío, recibido: ${String(code)}`);
  }
}

// Tecla oprimida: la agrega a heldKeys; si mapea a flanco, encola el flanco (aunque se suelte antes del build).
export function keyPress(input, code) {
  assertCode(code);
  if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
    throw new Error('keyPress: input inválido (use createInput)');
  }
  input.heldKeys.add(code);
  const action = Object.hasOwn(EDGE_KEYS, code) ? EDGE_KEYS[code] : null;
  if (action !== null) input.pendingEdges.add(action);
}

// Tecla liberada: la quita de heldKeys; NO borra flancos pendientes (una pulsación siempre produce su flanco).
export function keyRelease(input, code) {
  assertCode(code);
  if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
    throw new Error('keyRelease: input inválido (use createInput)');
  }
  input.heldKeys.delete(code);
}

// Delta de ratón (movimiento relativo): se acumula hasta el próximo buildFrame.
export function mouseMove(input, dx, dy) {
  if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
    throw new Error('mouseMove: input inválido (use createInput)');
  }
  if (!(typeof dx === 'number' && Number.isFinite(dx)) || !(typeof dy === 'number' && Number.isFinite(dy))) {
    throw new Error(`mouseMove: dx/dy deben finitos, recibidos: ${String(dx)}, ${String(dy)}`);
  }
  input.mouseDX += dx;
  input.mouseDY += dy;
}

// Botón de ratón oprimido/soltado (button entero ≥ 0; pressed booleano).
export function mousePress(input, button, pressed) {
  if (input === null || typeof input !== 'object' || !(input.mouseButtons instanceof Set)) {
    throw new Error('mousePress: input inválido (use createInput)');
  }
  if (!Number.isInteger(button) || button < 0) {
    throw new Error(`mousePress: button debe ser entero ≥ 0, recibido: ${String(button)}`);
  }
  if (typeof pressed !== 'boolean') {
    throw new Error(`mousePress: pressed debe ser booleano, recibido: ${String(pressed)}`);
  }
  if (pressed) input.mouseButtons.add(button);
  else input.mouseButtons.delete(button);
}

const clamp11 = (x) => (x < -1 ? -1 : x > 1 ? 1 : x);

// Construye el frame de comandos abstractos (congelado): niveles [0,1], flancos consumidos, deltas reiniciados.
export function buildFrame(input) {
  if (input === null || typeof input !== 'object'
      || !(input.heldKeys instanceof Set) || !(input.pendingEdges instanceof Set)
      || !(input.mouseButtons instanceof Set)) {
    throw new Error('buildFrame: input inválido (use createInput)');
  }
  const levels = { thrustForward: 0, thrustLeft: 0, thrustUp: 0, camYaw: 0, camPitch: 0 };
  for (const code of input.heldKeys) {
    const binding = Object.hasOwn(THRUST_KEYS, code) ? THRUST_KEYS[code] : null;
    if (binding !== null) levels[binding.axis] += binding.sign;
    const camBinding = Object.hasOwn(CAM_KEY_BINDINGS, code) ? CAM_KEY_BINDINGS[code] : null;
    if (camBinding !== null) levels[camBinding.axis] += camBinding.sign;
  }
  let brake = 0;
  for (const code of BRAKE_KEYS) {
    if (input.heldKeys.has(code)) { brake = 1; break; }
  }
  const frame = Object.freeze({
    // T15.8a: ejes de empuje firmados [-1,1] (retro-empuje S/D/X reales).
    thrustForward: clamp11(levels.thrustForward),
    thrustLeft: clamp11(levels.thrustLeft),
    thrustUp: clamp11(levels.thrustUp),
    // T11.2a: cámara por flechas — niveles [-1,1] en el espacio de deltas del
    // ratón (+camYaw => mira a +right; +camPitch => mira abajo).
    camYaw: clamp11(levels.camYaw),
    camPitch: clamp11(levels.camPitch),
    brake,
    cameraToggle: input.pendingEdges.has('cameraToggle'),
    pause: input.pendingEdges.has('pause'),
    confirm: input.pendingEdges.has('confirm'),
    restart: input.pendingEdges.has('restart'),
    muteToggle: input.pendingEdges.has('muteToggle'),
    physicsToggle: input.pendingEdges.has('physicsToggle'),
    overlayToggle: input.pendingEdges.has('overlayToggle'),
    lensToggle: input.pendingEdges.has('lensToggle'),
    gravToggle: input.pendingEdges.has('gravToggle'),
    exportToggle: input.pendingEdges.has('exportToggle'),
    // Preset de órbita (T5.1b): índice 1–4; 0 = ninguno; si varias caen en el mismo frame gana la mayor (determinista).
    preset: input.pendingEdges.has('preset4') ? 4
      : input.pendingEdges.has('preset3') ? 3
        : input.pendingEdges.has('preset2') ? 2
          : input.pendingEdges.has('preset1') ? 1 : 0,
    mouseDX: input.mouseDX,
    mouseDY: input.mouseDY,
    mouseButtons: Object.freeze(Array.from(input.mouseButtons).sort((a, b) => a - b)),
  });
  // Drenaje: flancos y deltas quedan consumidos (el próximo frame los ve en 0/false).
  input.pendingEdges.clear();
  input.mouseDX = 0;
  input.mouseDY = 0;
  return frame;
}

// Proyección del frame a los comandos del buque (los únicos 4 que acepta stepShip; las claves UI se descartan).
export function toShipCommands(frame) {
  if (frame === null || typeof frame !== 'object') {
    throw new Error(`toShipCommands: frame inválido, recibido: ${String(frame)}`);
  }
  return Object.freeze({
    thrustForward: frame.thrustForward ?? 0,
    thrustLeft: frame.thrustLeft ?? 0,
    thrustUp: frame.thrustUp ?? 0,
    brake: frame.brake ?? 0,
  });
}
