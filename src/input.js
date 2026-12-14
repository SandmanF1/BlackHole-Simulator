// Capa de input (T4.1): capa PURA sin DOM — recibe eventos sintéticos
// (códigos de tecla, deltas de ratón) y produce comandos abstractos.
// El cableado real (listeners → keyPress/keyRelease/mouseMove/mousePress)
// lo hace main.js en T4.3. Sin estado de juego: solo traduce teclas/ratón.
// Estilo fail-fast homólogo al resto de src/: errores con mensaje explícito.

// --- Tablas de mapeo congeladas (contrato de controles, AGENTS.md) ---
// Ejes de empuje: { axis, sign }. Claves opuestas del mismo eje se cancelan
// (suma con signo + clamp [0,1]): W+S → thrustForward = 0. El contrato del
// buque (ship.js) no tiene eje inverso/derecha: S y D solos son inertes
// (queda registrado en bugs.md #S11).
export const THRUST_KEYS = Object.freeze({
  KeyW: Object.freeze({ axis: 'thrustForward', sign: 1 }),
  ArrowUp: Object.freeze({ axis: 'thrustForward', sign: 1 }),
  KeyS: Object.freeze({ axis: 'thrustForward', sign: -1 }),
  ArrowDown: Object.freeze({ axis: 'thrustForward', sign: -1 }),
  KeyA: Object.freeze({ axis: 'thrustLeft', sign: 1 }),
  ArrowLeft: Object.freeze({ axis: 'thrustLeft', sign: 1 }),
  KeyD: Object.freeze({ axis: 'thrustLeft', sign: -1 }),
  ArrowRight: Object.freeze({ axis: 'thrustLeft', sign: -1 }),
  Space: Object.freeze({ axis: 'thrustUp', sign: 1 }),
});

// Brake: Shift izquierdo o derecho (nivel 1 mientras estén oprimidos).
export const BRAKE_KEYS = Object.freeze(['ShiftLeft', 'ShiftRight']);

// Teclas de flanco (disparan UNA vez por pulsación física; el flanco se
// consume en buildFrame): C = cámara, P = pausa, Enter = confirmar,
// R = reinicio con la misma semilla (T4.8; solo activo en captured),
// 1–4 = presets de órbita (T5.1b; frame.preset con el índice mayor),
// M = mute de audio (T5.4b; conmuta el mute propio de main.js),
// F = panel de física (T5.5; conmuta la visibilidad del panel en main.js).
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
});

// Estado mutable del input (lo mutan keyPress/keyRelease/mouseMove/mousePress;
// buildFrame lo drena: consume flancos pendientes y deltas acumulados).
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

// Tecla oprimida: la agrega a heldKeys; si mapea a una acción de flanco,
// encola el flanco (aunque la tecla se suelte antes del build).
export function keyPress(input, code) {
  assertCode(code);
  if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
    throw new Error('keyPress: input inválido (use createInput)');
  }
  input.heldKeys.add(code);
  const action = Object.hasOwn(EDGE_KEYS, code) ? EDGE_KEYS[code] : null;
  if (action !== null) input.pendingEdges.add(action);
}

// Tecla liberada: la quita de heldKeys. NO borra flancos pendientes (una
// pulsación siempre produce su flanco, aunque keyRelease preceda al build).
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

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);

// Construye el frame de comandos abstractos desde el estado actual:
// { thrustForward, thrustLeft, thrustUp, brake } — niveles [0,1] opuestos
// cancelados; { cameraToggle, pause, confirm, restart, muteToggle,
// physicsToggle } — flancos consumidos (una vez por pulsación); { preset } — índice 1–4 de preset de
// órbita (0 = ninguno, mayor índice gana); { mouseDX, mouseDY } — deltas
// consumidos y reiniciados; { mouseButtons } — botones oprimidos, ordenados.
// Congelada.
export function buildFrame(input) {
  if (input === null || typeof input !== 'object'
      || !(input.heldKeys instanceof Set) || !(input.pendingEdges instanceof Set)
      || !(input.mouseButtons instanceof Set)) {
    throw new Error('buildFrame: input inválido (use createInput)');
  }
  const levels = { thrustForward: 0, thrustLeft: 0, thrustUp: 0 };
  for (const code of input.heldKeys) {
    const binding = Object.hasOwn(THRUST_KEYS, code) ? THRUST_KEYS[code] : null;
    if (binding !== null) levels[binding.axis] += binding.sign;
  }
  let brake = 0;
  for (const code of BRAKE_KEYS) {
    if (input.heldKeys.has(code)) { brake = 1; break; }
  }
  const frame = Object.freeze({
    thrustForward: clamp01(levels.thrustForward),
    thrustLeft: clamp01(levels.thrustLeft),
    thrustUp: clamp01(levels.thrustUp),
    brake,
    cameraToggle: input.pendingEdges.has('cameraToggle'),
    pause: input.pendingEdges.has('pause'),
    confirm: input.pendingEdges.has('confirm'),
    restart: input.pendingEdges.has('restart'),
    muteToggle: input.pendingEdges.has('muteToggle'),
    physicsToggle: input.pendingEdges.has('physicsToggle'),
    // Preset de órbita (T5.1b): índice 1–4; 0 = ninguno. Si varias teclas
    // 1–4 caen en el mismo frame gana la de mayor índice (determinista).
    preset: input.pendingEdges.has('preset4') ? 4
      : input.pendingEdges.has('preset3') ? 3
        : input.pendingEdges.has('preset2') ? 2
          : input.pendingEdges.has('preset1') ? 1 : 0,
    mouseDX: input.mouseDX,
    mouseDY: input.mouseDY,
    mouseButtons: Object.freeze(Array.from(input.mouseButtons).sort((a, b) => a - b)),
  });
  // Drenaje: los flancos y deltas quedan consumidos (el próximo frame los
  // ve en 0/false hasta la próxima pulsación/movimiento).
  input.pendingEdges.clear();
  input.mouseDX = 0;
  input.mouseDY = 0;
  return frame;
}

// Proyección del frame a los comandos del buque (los únicos 4 que acepta
// stepShip; las claves UI cameraToggle/pause/confirm/restart/muteToggle/
// physicsToggle se descartan).
// Resultado listo para stepSim(sim, { commands: toShipCommands(buildFrame(input)) }).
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
