// Panel de control (T22.4a): contenido y modelo PURS — sin DOM (A1). El DOM lo
// cablea hud.js/main.js (T22.4b). Fuentes: KEYMAP_ACTIONS del keymap activo +
// texto estático ES. Todo congelado y determinista (misma entrada => misma salida).
import { KEYMAP_ACTIONS, validateKeymap } from './keymap.js';
// T22.6a: contrato de settings (masa/calidad/spin), masas canónicas y calidades.
import { BH_MODELS, validateSettings, qualityPresetById } from './settings.js';
import { MASS_PRESETS } from '../physics/units.js';
import { QUALITY_PRESETS, KERR_A_STAR_MAX } from '../physics/config.js';

// Pestañas del panel y sus etiquetas (orden = orden de la UI).
export const PANEL_TABS = Object.freeze(['controles', 'instrucciones', 'parametros']);
export const PANEL_TAB_LABELS = Object.freeze({
  controles: 'Controles',
  instrucciones: 'Instrucciones',
  parametros: 'Parámetros',
});

// --- Nombres legibles ES de códigos físicos (tabla cerrada + fallback) ---
const LETTER_NAMES = Object.freeze(Object.fromEntries(
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map((ch) => [`Key${ch}`, ch]),
));
const DIGIT_NAMES = Object.freeze(Object.fromEntries(
  '0123456789'.split('').map((ch) => [`Digit${ch}`, ch]),
));
const FUNCTION_NAMES = Object.freeze(Object.fromEntries(
  Array.from({ length: 12 }, (_, i) => [`F${i + 1}`, `F${i + 1}`]),
));
const SPECIAL_NAMES = Object.freeze({
  Space: 'Espacio',
  ShiftLeft: 'Mayús izq.', ShiftRight: 'Mayús der.',
  ControlLeft: 'Ctrl izq.', ControlRight: 'Ctrl der.',
  AltLeft: 'Alt izq.', AltRight: 'Alt der.',
  Enter: 'Intro', Escape: 'Esc', Tab: 'Tab', Backspace: 'Retroceso',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
});

// Tabla completa congelada (merge único en carga; keyName no asigna por llamada).
const KEY_NAMES = Object.freeze({
  ...LETTER_NAMES, ...DIGIT_NAMES, ...FUNCTION_NAMES, ...SPECIAL_NAMES,
});

// Código físico -> nombre presentable. Fallback determinista: se quita el
// prefijo conocido (Key/Digit/Arrow/Numpad) y se devuelve la cola; si no, el
// código tal cual. Lanza con code no-string o vacío (fail-fast, como input.js).
export function keyName(code) {
  if (typeof code !== 'string' || code.length === 0) {
    throw new Error(`keyName: code debe ser string no vacío, recibido: ${String(code)}`);
  }
  if (Object.hasOwn(KEY_NAMES, code)) return KEY_NAMES[code];
  for (const prefix of ['Key', 'Digit', 'Arrow', 'Numpad']) {
    if (code.startsWith(prefix) && code.length > prefix.length) return code.slice(prefix.length);
  }
  return code;
}

// Categoría de agrupación derivada del id de la acción (para el DOM):
// thrust/brake => vuelo; cam-look => cámara; el resto (camera-toggle, pausa,
// presets, toggles, panel, export) => ui.
function actionCategory(action) {
  if (action.id.startsWith('thrust') || action.id === 'brake') return 'vuelo';
  if (action.id.startsWith('cam-')) return 'camara';
  return 'ui';
}

// Tabla de controles derivada del keymap activo: una fila por acción de
// KEYMAP_ACTIONS, con las teclas ACTUALES resueltas desde el map (reasignadas
// incluidas). keys = nombres legibles unidos por ' / '; sin binding => '—'.
// Filas y objetos congelados; orden = orden de KEYMAP_ACTIONS (determinista).
export function buildControlsTable(map) {
  validateKeymap(map, 'buildControlsTable');
  const rows = KEYMAP_ACTIONS.map((action) => {
    let codes;
    if (action.kind === 'axis') {
      codes = Object.keys(map.axes)
        .filter((c) => map.axes[c].axis === action.axis && map.axes[c].sign === action.sign);
    } else if (action.kind === 'brake') {
      codes = [...map.brake];
    } else {
      codes = Object.keys(map.edges).filter((c) => map.edges[c] === action.action);
    }
    const sorted = [...codes].sort();
    return Object.freeze({
      id: action.id,
      label: action.label,
      category: actionCategory(action),
      kind: action.kind,
      keys: sorted.length === 0 ? '—' : sorted.map(keyName).join(' / '),
      bound: sorted.length > 0,
    });
  });
  return Object.freeze(rows);
}

// Secciones de instrucciones (texto ES estático, congelado). La tabla de
// controles va aparte (buildControlsTable) porque depende del keymap activo.
const INSTRUCTIONS = Object.freeze([
  Object.freeze({
    id: 'mision',
    title: 'Misión',
    body: 'Pilota una sonda en órbita alrededor de un agujero negro. Ajusta tu '
      + 'trayectoria con los propulsores, administra el combustible y observa el '
      + 'lensaje gravitatorio y el disco de acreción sin cruzar el horizonte de '
      + 'sucesos. Los presets 1–4 colocan órbitas de ejemplo (circular, elíptica, '
      + 'hiperbólica y caída radial).',
  }),
  Object.freeze({
    id: 'camaras',
    title: 'Cámaras: nave y libre',
    body: 'Dos modos de cámara. NAVE (ship): la cámara persigue y apunta a la sonda '
      + 'y los controles vuelan la nave. LIBRE (free): la cámara se mueve de forma '
      + 'independiente con el ratón y las flechas; la sonda sale de la ecuación '
      + '(queda congelada) hasta que vuelves al modo nave. Conmuta con la tecla de '
      + 'cambiar cámara.',
  }),
  Object.freeze({
    id: 'toggles',
    title: 'Comparaciones y capas',
    body: 'Alterna cielo lensado vs rectilíneo, gravedad relativista vs newtoniana, '
      + 'overlays geométricos (horizonte, ISCO, esfera de fotones), el panel de '
      + 'física con telemetría, exporta el estado y silencia el audio. Tras una '
      + 'captura puedes confirmar para reiniciar con otra semilla o reiniciar la '
      + 'misma órbita.',
  }),
  Object.freeze({
    id: 'unidades',
    title: 'Unidades',
    body: 'El interior integra en unidades geométricas (G = c = 1) con masa M = 1. '
      + 'El display convierte a km y segundos según la masa de display (1 M☉ por '
      + 'defecto): distancias en radios Schwarzschild r_s (r_s = 2M; ≈ 2.95 km por '
      + 'masa solar) y en unidades de M; duraciones en segundos de trayectoria '
      + '(GM/c³). El horizonte de Schwarzschild está en r = 2M y el ISCO en 6M.',
  }),
]);

// Devuelve las secciones de instrucciones congeladas (determinista: siempre el
// mismo contenido). El DOM las combina con buildControlsTable(keymapActivo).
export function buildInstructions() {
  return INSTRUCTIONS;
}

// --- T22.6a: modelo puro de parámetros (pestaña Parámetros) ---
// Fuentes puras: settings.js (contrato schema v1), units.js (masas canónicas),
// config.js (calidades + tope a*). El DOM (hud.js, T22.6b) consume esta
// descripción; la aplicación de cambios es applyParam (puro, sin mutación).

// Etiquetas ES de los modelos (BH_MODELS). a* = 0 siempre es geometría
// Schwarzschild: la rama del shader se conmuta por uSpin, no por el label.
const MODEL_LABELS = Object.freeze({
  schwarzschild: 'Schwarzschild (a* = 0)',
  kerr: 'Kerr (a* > 0)',
});

// Presets de a* (anclajes de literatura); el tope se deriva de config
// (KERR_A_STAR_MAX, no-extremal por estabilidad numérica).
export const SPIN_PRESETS = Object.freeze([
  Object.freeze({ value: 0, label: '0 — Schwarzschild' }),
  Object.freeze({ value: 0.5, label: '0.5' }),
  Object.freeze({ value: 0.9, label: '0.9' }),
  Object.freeze({ value: 0.998, label: '0.998 — Thorne' }),
  Object.freeze({ value: KERR_A_STAR_MAX, label: `${KERR_A_STAR_MAX} — tope` }),
]);

// Descripción congelada y determinista de la pestaña Parámetros: modelos,
// spin (presets + rango del slider), masas de display y calidades de render,
// valores vigentes y snapshot de lectura. Fail-fast si settings es inválido.
export function buildParamsPanel(settings) {
  validateSettings(settings, 'buildParamsPanel');
  const q = qualityPresetById(settings.quality);
  const models = BH_MODELS.map((id) => Object.freeze({ id, label: MODEL_LABELS[id] }));
  const masses = MASS_PRESETS.map((p) => Object.freeze({
    id: p.id, label: p.label, mSolar: p.mSolar, distKpc: p.distKpc,
  }));
  const qualities = QUALITY_PRESETS.map((p) => Object.freeze({
    id: p.id, label: p.label, steps: p.steps, aa: p.aa,
  }));
  const snapshot = `Modelo: ${MODEL_LABELS[settings.bhModel]} · a* = ${settings.spin}`
    + ` · masa de display: ${settings.massSun} M☉`
    + ` · calidad: ${q.label} (${q.steps} pasos, SSAA ${q.aa})`;
  return Object.freeze({
    models: Object.freeze(models),
    spin: Object.freeze({
      presets: SPIN_PRESETS,
      min: 0,
      max: KERR_A_STAR_MAX,
      step: 0.001, // granularidad del slider = semántica &spin=NNN (3 decimales)
      value: settings.spin,
    }),
    masses: Object.freeze(masses),
    qualities: Object.freeze(qualities),
    values: Object.freeze({
      bhModel: settings.bhModel,
      spin: settings.spin,
      massSun: settings.massSun,
      quality: settings.quality,
    }),
    snapshot,
  });
}

// Aplicación pura de un cambio de parámetro: devuelve settings NUEVO congelado
// (el original no se muta) que pasa validateSettings. Semántica:
// - 'bhModel': value ∈ BH_MODELS; 'schwarzschild' fuerza spin = 0 (invariante
//   cruzado del schema v1).
// - 'spin': número finito; se clampea a [0, KERR_A_STAR_MAX] y redondea a 3
//   decimales (semántica &spin=NNN). > 0 con modelo Schwarzschild ⇒ el modelo
//   pasa a 'kerr' en el mismo paso (invariante conservada por construcción).
// - 'massSun': número finito > 0 (sin tope superior: los presets son sugerencias).
// - 'quality': id ∈ QUALITY_PRESETS.
// Id desconocido o tipo/rango inválidos => throw (fail-fast).
export function applyParam(settings, id, value) {
  validateSettings(settings, 'applyParam');
  let next;
  if (id === 'bhModel') {
    if (!BH_MODELS.includes(value)) {
      throw new Error(`applyParam: bhModel inválido '${String(value)}' (esperado ${BH_MODELS.join('|')})`);
    }
    next = { ...settings, bhModel: value };
    if (value === 'schwarzschild') next = { ...next, spin: 0 };
  } else if (id === 'spin') {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
      throw new Error(`applyParam: spin debe ser número finito, recibido: ${String(value)}`);
    }
    const clamped = Math.min(KERR_A_STAR_MAX, Math.max(0, value));
    const spin = Math.round(clamped * 1000) / 1000;
    next = { ...settings, spin };
    if (spin > 0 && settings.bhModel === 'schwarzschild') {
      next = { ...next, bhModel: 'kerr' };
    }
  } else if (id === 'massSun') {
    if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) {
      throw new Error(`applyParam: massSun debe ser número finito > 0, recibido: ${String(value)}`);
    }
    next = { ...settings, massSun: value };
  } else if (id === 'quality') {
    if (!QUALITY_PRESETS.some((p) => p.id === value)) {
      throw new Error(`applyParam: quality inválido '${String(value)}' (esperado ${QUALITY_PRESETS.map((p) => p.id).join('|')})`);
    }
    next = { ...settings, quality: value };
  } else {
    throw new Error(`applyParam: parámetro desconocido '${String(id)}' (esperado bhModel|spin|massSun|quality)`);
  }
  const result = Object.freeze({ ...next });
  validateSettings(result, 'applyParam');
  return result;
}
