// Keymap puro (T22.2a): fuente única de las tablas de mapeo (input.js las
// re-exporta por compatibilidad — contrato de controles bit-idéntico), tabla de
// acciones con labels ES, detección de conflictos, validación, serialización
// versionada determinista y persistencia inyectable. Capa pura (A1): sin DOM;
// storage = {getItem,setItem}.

export const KEYMAP_VERSION = 1;
export const KEYMAP_STORAGE_KEY = 'alone.keymap.v1';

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
  // T22.4a: apertura/cierre del panel de control (default F1; editable T22.5).
  F1: 'panelToggle',
});

// Conjuntos válidos derivados de las tablas de arriba (fuente única).
const AXIS_NAMES = Object.freeze([...new Set([
  ...Object.values(THRUST_KEYS), ...Object.values(CAM_KEY_BINDINGS),
].map((b) => b.axis))]);
const EDGE_ACTIONS = Object.freeze([...new Set(Object.values(EDGE_KEYS))]);

// Default derivado: axes = code -> {axis, sign}; brake = códigos; edges = code -> acción.
export const DEFAULT_KEYMAP = Object.freeze({
  version: KEYMAP_VERSION,
  axes: Object.freeze({
    ...Object.fromEntries(Object.entries(THRUST_KEYS).map(([c, b]) => [c, Object.freeze({ axis: b.axis, sign: b.sign })])),
    ...Object.fromEntries(Object.entries(CAM_KEY_BINDINGS).map(([c, b]) => [c, Object.freeze({ axis: b.axis, sign: b.sign })])),
  }),
  brake: Object.freeze([...BRAKE_KEYS]),
  edges: Object.freeze({ ...EDGE_KEYS }),
});

// Acciones para la UI del panel (T22.4/T22.5): una entrada por binding físico.
// kind 'axis' = nivel firmado [-1,1]; 'brake' = nivel 1 mientras sostengan;
// 'edge' = flanco único por pulsación. WASD/Space/X son duales: empuje en modo
// ship y traslación de cámara en modo free (el enrutamiento vive en main.js, T22.1).
export const KEYMAP_ACTIONS = Object.freeze([
  Object.freeze({ id: 'thrust-forward', label: 'Vuelo: adelante', kind: 'axis', code: 'KeyW', axis: 'thrustForward', sign: 1 }),
  Object.freeze({ id: 'thrust-back', label: 'Vuelo: atrás', kind: 'axis', code: 'KeyS', axis: 'thrustForward', sign: -1 }),
  Object.freeze({ id: 'thrust-left', label: 'Vuelo: izquierda', kind: 'axis', code: 'KeyA', axis: 'thrustLeft', sign: 1 }),
  Object.freeze({ id: 'thrust-right', label: 'Vuelo: derecha', kind: 'axis', code: 'KeyD', axis: 'thrustLeft', sign: -1 }),
  Object.freeze({ id: 'thrust-up', label: 'Vuelo: arriba', kind: 'axis', code: 'Space', axis: 'thrustUp', sign: 1 }),
  Object.freeze({ id: 'thrust-down', label: 'Vuelo: abajo', kind: 'axis', code: 'KeyX', axis: 'thrustUp', sign: -1 }),
  Object.freeze({ id: 'brake', label: 'Freno', kind: 'brake', codes: Object.freeze(['ShiftLeft', 'ShiftRight']) }),
  Object.freeze({ id: 'cam-look-up', label: 'Cámara: mirar arriba', kind: 'axis', code: 'ArrowUp', axis: 'camPitch', sign: -1 }),
  Object.freeze({ id: 'cam-look-down', label: 'Cámara: mirar abajo', kind: 'axis', code: 'ArrowDown', axis: 'camPitch', sign: 1 }),
  Object.freeze({ id: 'cam-look-left', label: 'Cámara: girar a la izquierda', kind: 'axis', code: 'ArrowLeft', axis: 'camYaw', sign: -1 }),
  Object.freeze({ id: 'cam-look-right', label: 'Cámara: girar a la derecha', kind: 'axis', code: 'ArrowRight', axis: 'camYaw', sign: 1 }),
  Object.freeze({ id: 'camera-toggle', label: 'Cambiar cámara (nave/libre)', kind: 'edge', code: 'KeyC', action: 'cameraToggle' }),
  Object.freeze({ id: 'pause', label: 'Pausa', kind: 'edge', code: 'KeyP', action: 'pause' }),
  Object.freeze({ id: 'confirm', label: 'Confirmar (tras captura)', kind: 'edge', code: 'Enter', action: 'confirm' }),
  Object.freeze({ id: 'restart', label: 'Reiniciar', kind: 'edge', code: 'KeyR', action: 'restart' }),
  Object.freeze({ id: 'preset-1', label: 'Preset órbita 1 (circular)', kind: 'edge', code: 'Digit1', action: 'preset1' }),
  Object.freeze({ id: 'preset-2', label: 'Preset órbita 2 (elíptica)', kind: 'edge', code: 'Digit2', action: 'preset2' }),
  Object.freeze({ id: 'preset-3', label: 'Preset órbita 3 (hiperbólica)', kind: 'edge', code: 'Digit3', action: 'preset3' }),
  Object.freeze({ id: 'preset-4', label: 'Preset órbita 4 (caída radial)', kind: 'edge', code: 'Digit4', action: 'preset4' }),
  Object.freeze({ id: 'mute', label: 'Silenciar audio', kind: 'edge', code: 'KeyM', action: 'muteToggle' }),
  Object.freeze({ id: 'physics-panel', label: 'Panel de física', kind: 'edge', code: 'KeyF', action: 'physicsToggle' }),
  Object.freeze({ id: 'overlays', label: 'Overlays geométricos', kind: 'edge', code: 'KeyO', action: 'overlayToggle' }),
  Object.freeze({ id: 'lens', label: 'Cielo lensado/rectilíneo', kind: 'edge', code: 'KeyL', action: 'lensToggle' }),
  Object.freeze({ id: 'gravity', label: 'Gravedad GR/newtoniana', kind: 'edge', code: 'KeyG', action: 'gravToggle' }),
  Object.freeze({ id: 'export', label: 'Exportar estado', kind: 'edge', code: 'KeyE', action: 'exportToggle' }),
  Object.freeze({ id: 'panel', label: 'Panel de control', kind: 'edge', code: 'F1', action: 'panelToggle' }),
]);

const isCode = (c) => typeof c === 'string' && c.length > 0;

// Validación estricta de forma (lanza con mensaje; no muta). Devuelve el map.
export function validateKeymap(map, where = 'keymap') {
  if (map === null || typeof map !== 'object' || Array.isArray(map)) {
    throw new Error(`${where}: keymap debe ser un objeto, recibido: ${String(map)}`);
  }
  if (map.version !== KEYMAP_VERSION) {
    throw new Error(`${where}: version esperada ${KEYMAP_VERSION}, recibida: ${String(map.version)}`);
  }
  for (const key of Object.keys(map)) {
    if (!['version', 'axes', 'brake', 'edges'].includes(key)) {
      throw new Error(`${where}: clave desconocida '${key}'`);
    }
  }
  if (map.axes === null || typeof map.axes !== 'object' || Array.isArray(map.axes)) {
    throw new Error(`${where}: axes debe ser un objeto`);
  }
  for (const code of Object.keys(map.axes)) {
    const b = map.axes[code];
    if (!isCode(code)) throw new Error(`${where}: código de tecla vacío en axes`);
    if (b === null || typeof b !== 'object' || !AXIS_NAMES.includes(b.axis)
        || !(b.sign === 1 || b.sign === -1)) {
      throw new Error(`${where}: binding inválido para '${code}': ${JSON.stringify(b)}`);
    }
  }
  if (!Array.isArray(map.brake) || map.brake.some((c) => !isCode(c))) {
    throw new Error(`${where}: brake debe ser un array de códigos no vacíos`);
  }
  if (map.edges === null || typeof map.edges !== 'object' || Array.isArray(map.edges)) {
    throw new Error(`${where}: edges debe ser un objeto`);
  }
  for (const code of Object.keys(map.edges)) {
    if (!isCode(code) || !EDGE_ACTIONS.includes(map.edges[code])) {
      throw new Error(`${where}: edge inválido para '${code}': ${String(map.edges[code])}`);
    }
  }
  return map;
}

// Conflictos: un código usado en dos secciones (axes/brake/edges) o repetido en
// brake. Default limpio; el editor (T22.5) lo usa al reasignar.
export function findConflicts(map) {
  validateKeymap(map, 'findConflicts');
  const seen = new Map();
  const out = [];
  const note = (code, section) => {
    const prev = seen.get(code);
    if (prev === undefined) seen.set(code, section);
    else out.push(Object.freeze({ code, sections: Object.freeze([prev, section]) }));
  };
  for (const code of Object.keys(map.axes)) note(code, 'axes');
  for (const code of map.brake) note(code, 'brake');
  for (const code of Object.keys(map.edges)) note(code, 'edges');
  return Object.freeze(out);
}

// Serialización determinista: claves ordenadas (mismo map => mismo string).
export function serializeKeymap(map) {
  validateKeymap(map, 'serializeKeymap');
  const axes = {};
  for (const code of Object.keys(map.axes).sort()) axes[code] = map.axes[code];
  const edges = {};
  for (const code of Object.keys(map.edges).sort()) edges[code] = map.edges[code];
  return JSON.stringify({
    version: KEYMAP_VERSION,
    axes,
    brake: [...map.brake].sort(),
    edges,
  });
}

// Parseo estricto: JSON válido + forma + versión; devuelve map congelado nuevo.
export function parseKeymap(json) {
  if (typeof json !== 'string') {
    throw new Error(`parseKeymap: se esperaba string, recibido: ${String(json)}`);
  }
  let data;
  try {
    data = JSON.parse(json);
  } catch (err) {
    throw new Error(`parseKeymap: JSON inválido: ${String(err.message ?? err)}`);
  }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('parseKeymap: la raíz del JSON debe ser un objeto');
  }
  for (const key of Object.keys(data)) {
    if (!['version', 'axes', 'brake', 'edges'].includes(key)) {
      throw new Error(`parseKeymap: clave desconocida '${key}'`);
    }
  }
  const map = Object.freeze({
    version: data.version,
    axes: Object.freeze(data.axes !== null && typeof data.axes === 'object' && !Array.isArray(data.axes)
      ? Object.fromEntries(Object.entries(data.axes).map(([c, b]) => [c, Object.freeze({ ...(b ?? {}) })]))
      : data.axes),
    brake: Array.isArray(data.brake) ? Object.freeze([...data.brake]) : data.brake,
    edges: Object.freeze(data.edges !== null && typeof data.edges === 'object' && !Array.isArray(data.edges)
      ? { ...data.edges } : data.edges),
  });
  validateKeymap(map, 'parseKeymap');
  return map;
}

// Persistencia inyectable (sin DOM): load es best-effort (cualquier fallo =>
// default; un mapa con conflictos persistido se descarta — createInput lo
// rechazaría y el arranque no debe poder morir por storage); save valida forma
// Y conflictos antes de escribir y reporta éxito.
export function loadKeymap(storage) {
  if (storage === null || storage === undefined || typeof storage.getItem !== 'function') {
    return DEFAULT_KEYMAP;
  }
  let raw;
  try {
    raw = storage.getItem(KEYMAP_STORAGE_KEY);
  } catch {
    return DEFAULT_KEYMAP;
  }
  if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_KEYMAP;
  try {
    const map = parseKeymap(raw);
    return findConflicts(map).length === 0 ? map : DEFAULT_KEYMAP;
  } catch {
    return DEFAULT_KEYMAP;
  }
}

export function saveKeymap(storage, map) {
  if (storage === null || storage === undefined || typeof storage.setItem !== 'function') {
    return false;
  }
  validateKeymap(map, 'saveKeymap');
  if (findConflicts(map).length > 0) {
    throw new Error('saveKeymap: keymap con conflictos (resolver antes de persistir)');
  }
  try {
    storage.setItem(KEYMAP_STORAGE_KEY, serializeKeymap(map));
    return true;
  } catch {
    return false;
  }
}

// Reasignación pura (T22.5): devuelve un map NUEVO congelado con la acción
// reasignada al código dado; el original no se muta. Semántica por kind:
// 'axis' => la acción queda enlazada SOLO a `code` (se retiran los códigos del
// par axis+sign y el destino si portaba otro binding); 'brake' => la lista
// brake queda enlazada solo a `code`; 'edge' => `code` pasa a portar la acción
// (si portaba otra, esa acción se queda sin ese código). Acción/código
// inválidos o conflicto resultante => throw (el editor lo muestra; saveKeymap
// rechazaría persistirlo).
export function remapBinding(map, actionId, code) {
  validateKeymap(map, 'remapBinding');
  if (typeof actionId !== 'string' || actionId.length === 0) {
    throw new Error(`remapBinding: actionId debe ser string no vacío, recibido: ${String(actionId)}`);
  }
  if (typeof code !== 'string' || code.length === 0) {
    throw new Error(`remapBinding: code debe ser string no vacío, recibido: ${String(code)}`);
  }
  const action = KEYMAP_ACTIONS.find((a) => a.id === actionId);
  if (action === undefined) {
    throw new Error(`remapBinding: acción desconocida '${actionId}'`);
  }
  const axes = {};
  for (const [c, b] of Object.entries(map.axes)) axes[c] = { ...b };
  const edges = { ...map.edges };
  let brake = [...map.brake];
  if (action.kind === 'axis') {
    for (const c of Object.keys(axes)) {
      if ((axes[c].axis === action.axis && axes[c].sign === action.sign) || c === code) {
        delete axes[c];
      }
    }
    axes[code] = { axis: action.axis, sign: action.sign };
  } else if (action.kind === 'brake') {
    brake = [code];
  } else {
    for (const c of Object.keys(edges)) {
      if (edges[c] === action.action || c === code) delete edges[c];
    }
    edges[code] = action.action;
  }
  const next = Object.freeze({
    version: KEYMAP_VERSION,
    axes: Object.freeze(Object.fromEntries(Object.entries(axes).map(([c, b]) => [c, Object.freeze(b)]))),
    brake: Object.freeze(brake),
    edges: Object.freeze(edges),
  });
  validateKeymap(next, 'remapBinding');
  const conflicts = findConflicts(next);
  if (conflicts.length > 0) {
    throw new Error(`remapBinding: conflicto al reasignar '${actionId}' a '${code}': `
      + conflicts.map((c) => `${c.code} (${c.sections.join('/')})`).join('; '));
  }
  return next;
}