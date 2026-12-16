// Panel de control (T22.4a): contenido y modelo PURS — sin DOM (A1). El DOM lo
// cablea hud.js/main.js (T22.4b). Fuentes: KEYMAP_ACTIONS del keymap activo +
// texto estático ES. Todo congelado y determinista (misma entrada => misma salida).
import { KEYMAP_ACTIONS, validateKeymap } from './keymap.js';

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
