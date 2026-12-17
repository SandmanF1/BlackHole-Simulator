// Input (W3): reglas de mapeo/frame/validación en WASM; este shell mantiene
// los contenedores mutables (Set/deltas) que consumen DOM/main.
import { fwCall, deepFreeze } from './wasm.js';
import { DEFAULT_KEYMAP, validateKeymap, findConflicts } from './keymap.js';

export function createInput(keymap = DEFAULT_KEYMAP) {
  validateKeymap(keymap, 'createInput');
  const conflicts = findConflicts(keymap);
  if (conflicts.length > 0) {
    throw new Error(`createInput: keymap con conflictos: ${conflicts.map((c) => c.code).join(', ')}`);
  }
  return {
    heldKeys: new Set(),
    pendingEdges: new Set(),
    mouseDX: 0,
    mouseDY: 0,
    mouseButtons: new Set(),
    map: keymap,
  };
}

function assertMap(input, where) {
  const m = input === null || typeof input !== 'object' ? undefined : input.map;
  if (m === null || typeof m !== 'object' || m.axes === null || typeof m.axes !== 'object'
      || !Array.isArray(m.brake) || m.edges === null || typeof m.edges !== 'object') {
    throw new Error(`${where}: input.map inválido (use createInput)`);
  }
}

function assertCode(code) {
  if (typeof code !== 'string' || code.length === 0) {
    throw new Error(`keyPress/keyRelease: code debe ser string no vacío, recibido: ${String(code)}`);
  }
}

export function keyPress(input, code) {
  assertCode(code);
  if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
    throw new Error('keyPress: input inválido (use createInput)');
  }
  assertMap(input, 'keyPress');
  input.heldKeys.add(code);
  const action = fwCall('input.edgeAction', { code, edges: input.map.edges });
  if (action !== null) input.pendingEdges.add(action);
}

export function keyRelease(input, code) {
  assertCode(code);
  if (input === null || typeof input !== 'object' || !(input.heldKeys instanceof Set)) {
    throw new Error('keyRelease: input inválido (use createInput)');
  }
  input.heldKeys.delete(code);
}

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

export function buildFrame(input) {
  if (input === null || typeof input !== 'object'
      || !(input.heldKeys instanceof Set) || !(input.pendingEdges instanceof Set)
      || !(input.mouseButtons instanceof Set)) {
    throw new Error('buildFrame: input inválido (use createInput)');
  }
  assertMap(input, 'buildFrame');
  const frame = fwCall('input.buildFrame', {
    heldKeys: Array.from(input.heldKeys),
    pendingEdges: Array.from(input.pendingEdges),
    mouseDX: input.mouseDX,
    mouseDY: input.mouseDY,
    mouseButtons: Array.from(input.mouseButtons),
    map: input.map,
  });
  input.pendingEdges.clear();
  input.mouseDX = 0;
  input.mouseDY = 0;
  return deepFreeze(frame);
}

export function toShipCommands(frame) {
  if (frame === null || typeof frame !== 'object') {
    throw new Error(`toShipCommands: frame inválido, recibido: ${String(frame)}`);
  }
  return deepFreeze(fwCall('input.toShipCommands', { frame }));
}
