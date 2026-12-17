// Keymap puro (W3): tablas/acciones/validación/conflictos/remap en WASM; aquí
// solo persistencia inyectable (localStorage) y congelamiento profundo.
import { fwCall, deepFreeze } from './wasm.js';

const C = deepFreeze(fwCall('keymap.constants', {}));
export const KEYMAP_VERSION = C.KEYMAP_VERSION;
export const KEYMAP_STORAGE_KEY = C.KEYMAP_STORAGE_KEY;
export const THRUST_KEYS = C.THRUST_KEYS;
export const CAM_KEY_BINDINGS = C.CAM_KEY_BINDINGS;
export const BRAKE_KEYS = C.BRAKE_KEYS;
export const EDGE_KEYS = C.EDGE_KEYS;
export const DEFAULT_KEYMAP = C.DEFAULT_KEYMAP;
export const KEYMAP_ACTIONS = C.KEYMAP_ACTIONS;

export function validateKeymap(map, where = 'keymap') {
  fwCall('keymap.validate', { map, where });
  return map;
}

export function findConflicts(map) {
  return deepFreeze(fwCall('keymap.conflicts', { map }));
}

export function serializeKeymap(map) {
  return fwCall('keymap.serialize', { map });
}

export function parseKeymap(json) {
  return deepFreeze(fwCall('keymap.parse', { json }));
}

export function remapBinding(map, actionId, code) {
  return deepFreeze(fwCall('keymap.remap', { map, actionId, code }));
}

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
