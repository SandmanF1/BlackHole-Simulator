// Settings puro (T22.2b): schema v1 de parámetros de simulación/display —
// bhModel (Schwarzschild/Kerr), spin a*, masa de display M☉, calidad de render
// y toggles iniciales (lentes/gravedad/overlays). Serialización determinista
// versionada y persistencia inyectable (storage = {getItem,setItem}, sin DOM).
// Defaults = contrato vigente: Schwarzschild a*=0, masa display 1 M☉, calidad
// 'media' (RENDER_STEPS pasos, SSAA 1 — gate bit-idéntico).
import {
  KERR_A_STAR, KERR_A_STAR_MAX, DISPLAY_MASS_SUN, QUALITY_PRESETS,
} from '../physics/config.js';

export const SETTINGS_VERSION = 1;
export const SETTINGS_STORAGE_KEY = 'alone.settings.v1';

// Modelos de BH soportados (T22.6 los conecta al spin vivo del loop).
export const BH_MODELS = Object.freeze(['schwarzschild', 'kerr']);

// Toggles persistibles y sus claves exactas (schema cerrado).
const TOGGLE_KEYS = Object.freeze(['lens', 'grav', 'overlays']);

// Default congelado profundamente: satisface el invariante cruzado
// bhModel 'schwarzschild' ⇒ spin === 0 y la calidad 'media' del gate.
export const DEFAULT_SETTINGS = Object.freeze({
  version: SETTINGS_VERSION,
  bhModel: 'schwarzschild',
  spin: KERR_A_STAR,
  massSun: DISPLAY_MASS_SUN,
  quality: 'media',
  toggles: Object.freeze({ lens: true, grav: true, overlays: false }),
});

const isPlainObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Validación estricta de forma + rangos + invariante cruzado (lanza con mensaje;
// no muta). Dominio declarado: spin ∈ [0, KERR_A_STAR_MAX] (tope no-extremal,
// T20.1); massSun > 0 finito (sin tope superior: los presets son sugerencias).
export function validateSettings(s, where = 'settings') {
  if (!isPlainObject(s)) {
    throw new Error(`${where}: settings debe ser un objeto, recibido: ${String(s)}`);
  }
  if (s.version !== SETTINGS_VERSION) {
    throw new Error(`${where}: version esperada ${SETTINGS_VERSION}, recibida: ${String(s.version)}`);
  }
  for (const key of Object.keys(s)) {
    if (!['version', 'bhModel', 'spin', 'massSun', 'quality', 'toggles'].includes(key)) {
      throw new Error(`${where}: clave desconocida '${key}'`);
    }
  }
  for (const key of ['version', 'bhModel', 'spin', 'massSun', 'quality', 'toggles']) {
    if (!Object.hasOwn(s, key)) throw new Error(`${where}: falta la clave '${key}'`);
  }
  if (!BH_MODELS.includes(s.bhModel)) {
    throw new Error(`${where}: bhModel inválido '${String(s.bhModel)}' (esperado ${BH_MODELS.join('|')})`);
  }
  if (typeof s.spin !== 'number' || !Number.isFinite(s.spin) || s.spin < 0 || s.spin > KERR_A_STAR_MAX) {
    throw new Error(`${where}: spin debe ser finito en [0, ${KERR_A_STAR_MAX}], recibido: ${String(s.spin)}`);
  }
  // Invariante cruzado: el selector Schwarzschild significa a*=0 (rama explícita).
  if (s.bhModel === 'schwarzschild' && s.spin !== 0) {
    throw new Error(`${where}: bhModel 'schwarzschild' exige spin === 0, recibido: ${String(s.spin)}`);
  }
  if (typeof s.massSun !== 'number' || !Number.isFinite(s.massSun) || s.massSun <= 0) {
    throw new Error(`${where}: massSun debe ser finito y > 0, recibido: ${String(s.massSun)}`);
  }
  if (!QUALITY_PRESETS.some((p) => p.id === s.quality)) {
    throw new Error(`${where}: quality inválido '${String(s.quality)}' (esperado ${QUALITY_PRESETS.map((p) => p.id).join('|')})`);
  }
  if (!isPlainObject(s.toggles)) {
    throw new Error(`${where}: toggles debe ser un objeto`);
  }
  for (const key of Object.keys(s.toggles)) {
    if (!TOGGLE_KEYS.includes(key)) {
      throw new Error(`${where}: toggle desconocido '${key}' (esperados ${TOGGLE_KEYS.join('|')})`);
    }
    if (typeof s.toggles[key] !== 'boolean') {
      throw new Error(`${where}: toggles.${key} debe ser booleano, recibido: ${String(s.toggles[key])}`);
    }
  }
  for (const key of TOGGLE_KEYS) {
    if (!Object.hasOwn(s.toggles, key)) throw new Error(`${where}: falta toggles.${key}`);
  }
  return s;
}

// Resolución de preset de calidad por id (T22.6 la consume para steps/aa).
export function qualityPresetById(id) {
  const preset = QUALITY_PRESETS.find((p) => p.id === id);
  if (preset === undefined) {
    throw new Error(`qualityPresetById: id desconocido '${String(id)}'`);
  }
  return preset;
}

// Serialización determinista: claves en orden fijo (mismos settings => mismo string).
export function serializeSettings(s) {
  validateSettings(s, 'serializeSettings');
  return JSON.stringify({
    version: s.version,
    bhModel: s.bhModel,
    spin: s.spin,
    massSun: s.massSun,
    quality: s.quality,
    toggles: { lens: s.toggles.lens, grav: s.toggles.grav, overlays: s.toggles.overlays },
  });
}

// Parseo estricto: JSON válido + raíz objeto + claves conocidas + forma +
// versión; devuelve settings congelado nuevo.
export function parseSettings(json) {
  if (typeof json !== 'string') {
    throw new Error(`parseSettings: se esperaba string, recibido: ${String(json)}`);
  }
  let data;
  try {
    data = JSON.parse(json);
  } catch (err) {
    throw new Error(`parseSettings: JSON inválido: ${String(err.message ?? err)}`);
  }
  if (!isPlainObject(data)) {
    throw new Error('parseSettings: la raíz del JSON debe ser un objeto');
  }
  for (const key of Object.keys(data)) {
    if (!['version', 'bhModel', 'spin', 'massSun', 'quality', 'toggles'].includes(key)) {
      throw new Error(`parseSettings: clave desconocida '${key}'`);
    }
  }
  const toggles = isPlainObject(data.toggles) ? { ...data.toggles } : data.toggles;
  const s = Object.freeze({
    version: data.version,
    bhModel: data.bhModel,
    spin: data.spin,
    massSun: data.massSun,
    quality: data.quality,
    toggles: Object.freeze(toggles),
  });
  validateSettings(s, 'parseSettings');
  return s;
}

// Persistencia inyectable (sin DOM): load es best-effort (cualquier fallo =>
// default); save valida antes de escribir y reporta éxito.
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
  validateSettings(s, 'saveSettings');
  try {
    storage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(s));
    return true;
  } catch {
    return false;
  }
}