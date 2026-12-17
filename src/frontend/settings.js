// Settings puro (W3): schema/validación/serialización en WASM; este shell solo
// adapta constantes de config física y persistencia inyectable localStorage.
import { fwCall, deepFreeze } from './wasm.js';
import {
  KERR_A_STAR, KERR_A_STAR_MAX, DISPLAY_MASS_SUN, QUALITY_PRESETS,
} from '../physics/config.js';

const CFG = Object.freeze({
  maxSpin: KERR_A_STAR_MAX,
  defaultSpin: KERR_A_STAR,
  defaultMass: DISPLAY_MASS_SUN,
  qualityPresets: Object.freeze(QUALITY_PRESETS.map((p) => Object.freeze({
    id: p.id, label: p.label, steps: p.steps, aa: p.aa,
  }))),
});

const C = deepFreeze(fwCall('settings.constants', { config: CFG }));
export const SETTINGS_VERSION = C.SETTINGS_VERSION;
export const SETTINGS_STORAGE_KEY = C.SETTINGS_STORAGE_KEY;
export const BH_MODELS = C.BH_MODELS;
export const DEFAULT_SETTINGS = C.DEFAULT_SETTINGS;

export function validateSettings(s, where = 'settings') {
  fwCall('settings.validate', { settings: s, where, cfg: CFG });
  return s;
}

export function qualityPresetById(id) {
  return deepFreeze(fwCall('settings.quality', { id, cfg: CFG }));
}

export function serializeSettings(s) {
  return fwCall('settings.serialize', { settings: s, cfg: CFG });
}

export function parseSettings(json) {
  return deepFreeze(fwCall('settings.parse', { json, cfg: CFG }));
}

export function loadSettings(storage) {
  if (storage === null || storage === undefined || typeof storage.getItem !== 'function') {
    return DEFAULT_SETTINGS;
  }
  let raw;
  try {
    raw = storage.getItem(SETTINGS_STORAGE_KEY);
  } catch {
    return DEFAULT_SETTINGS;
  }
  if (typeof raw !== 'string' || raw.length === 0) return DEFAULT_SETTINGS;
  try {
    return parseSettings(raw);
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(storage, s) {
  if (storage === null || storage === undefined || typeof storage.setItem !== 'function') {
    return false;
  }
  const serialized = serializeSettings(s);
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, serialized);
    return true;
  } catch {
    return false;
  }
}
