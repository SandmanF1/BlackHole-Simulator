// HUD en pantalla (T4.4): capa de plataforma (DOM) — allowlist de gl.test.mjs.
// Construye la estructura DOM (panel de telemetría + overlay de pantallas) y
// la actualiza SOLO desde telemetry(sim): cero estado propio del HUD, cero
// física. Excepción acotada: el nombre del preset de órbita activo (label de
// update, T5.1b) — dato de UI, no físico. Tipografía monospace; layout fijo
// (panel arriba-izquierda, overlay centrado con tamaño acotado) => sin
// solapamiento desde 720p.
//
// Display físico: km y segundos vía units.js asumiendo M = 1 masa solar
// (default de units.js); r en r_s (r/RS) es adimensional y no depende de la
// masa. z_grav se clampea a HUD_Z_CLAMP (nunca Infinity en pantalla).
//
// Pantallas por fase: boot (título + prompt ENTER), flying (oculta), captured
// (título + estadísticas finales). El arranque con ENTER lo cablea main.js
// (flanco confirm de input.js); la reiniciación en captured es T4.8.
//
// Estilo fail-fast homólogo al resto de src/: errores con mensaje explícito.
import { RS, FUEL_MAX_KG, HUD_Z_CLAMP, PHOTON_SPHERE, ISCO } from './config.js';
import { geomToKm, geomToSeconds } from './units.js';
import { PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED, isKnownPhase } from './state.js';

// Valida el DTO de telemetry(sim): números finitos + fase conocida. La lista
// de claves finitas se DERIVA de FIELD_SPECS (B8/T6.3c) — sin listas paralelas.
function assertTelemetry(t) {
  if (t === null || typeof t !== 'object') {
    throw new Error(`hud: telemetry inválida, recibido: ${String(t)}`);
  }
  for (const key of FINITE_KEYS) {
    if (!(typeof t[key] === 'number' && Number.isFinite(t[key]))) {
      throw new Error(`hud: telemetry.${key} no finito: ${String(t[key])}`);
    }
  }
  if (!isKnownPhase(t.phase)) {
    throw new Error(`hud: telemetry.phase desconocida '${String(t.phase)}'`);
  }
}

// Formateo de duraciones con unidad SI adaptativa: para M = 1 masa solar los
// tiempos de misión orbitan en ms/µs (1 M⊙ = GEO_S_PER_SOLAR_MASS s); en
// segundos fijos la lectura colapsa a 0.000. Base: units.js (fuente única).
const DURATION_UNITS = Object.freeze([[1, 's'], [1e-3, 'ms'], [1e-6, 'µs'], [1e-9, 'ns']]);
function formatDuration(geomT) {
  const s = geomToSeconds(geomT, 1);
  if (s === 0) return '0.000 s'; // cero no cae en la notación exponencial
  for (const [scale, suffix] of DURATION_UNITS) {
    if (Math.abs(s) >= scale) return `${(s / scale).toFixed(3)} ${suffix}`;
  }
  return `${s.toExponential(2)} s`;
}

// Tabla ÚNICA campo→(clave DTO, formateador) (B8/T6.3c): deriva FIELDS (orden
// del panel) y FINITE_KEYS (validación de assertTelemetry). Añadir un campo
// exige editar solo esta tabla. `preset` no tiene DTO (viene del label de
// update); `phase` se valida con isKnownPhase, no con el chequeo finito.
const clampedZ = (t) => Math.min(t.z_grav, HUD_Z_CLAMP); // clamp único de 1+z
const FIELD_SPECS = Object.freeze({
  phase: { dto: null, format: (t) => t.phase },
  r: { dto: 'r', format: (t) => `${(t.r / RS).toFixed(3)} rs  (${geomToKm(t.r, 1).toFixed(2)} km)` },
  v: { dto: 'v', format: (t) => `${t.v.toFixed(4)} c` },
  '1+z': { dto: 'z_grav', format: (t) => clampedZ(t).toFixed(4) },
  dilation: { dto: 'dilation', format: (t) => t.dilation.toFixed(4) },
  tidal: { dto: 'tidal', format: (t) => t.tidal.toExponential(2) },
  fuel: { dto: 'fuel', format: (t) => `${t.fuel.toFixed(1)} / ${FUEL_MAX_KG} kg` },
  t_mission: { dto: 'missionTime', format: (t) => formatDuration(t.missionTime) },
  t_proper: { dto: 'properTime', format: (t) => formatDuration(t.properTime) },
  preset: { dto: null, format: null }, // se rellena aparte desde el label
});
const FIELDS = Object.freeze(Object.keys(FIELD_SPECS));
const FINITE_KEYS = Object.freeze(
  Object.values(FIELD_SPECS).filter((s) => s.dto !== null).map((s) => s.dto),
);

// Formateo de cada campo (monospace, alineación por padEnd). Derivado de la
// tabla única: `preset` queda fuera (format null — lo pone el label de update).
function formatFields(t) {
  const out = {};
  for (const name of FIELDS) {
    const spec = FIELD_SPECS[name];
    if (spec.format !== null) out[name] = spec.format(t);
  }
  return out;
}

// Contenido del panel de física (T5.5): radios de referencia desde config.js
// (horizonte RS, esfera de fotones PHOTON_SPHERE, ISCO) como guías en
// pantalla + el r actual contra cada uno y la región en la que se halla.
// Unidades: r en r_s (adimensional) y km vía units.js (M = 1 masa solar).
function formatPhysics(t) {
  const ref = (label, x) => `${label}`.padEnd(12) + `${(x / RS).toFixed(3)} rs  (${geomToKm(x, 1).toFixed(2)} km)`;
  const ratio = (label, x) => `${label}`.padEnd(12) + `×${(t.r / x).toFixed(2)}`;
  const zone = t.r < RS ? 'dentro del horizonte'
    : t.r < PHOTON_SPHERE ? 'horizonte–fotones'
      : t.r < ISCO ? 'fotones–ISCO' : 'fuera del ISCO';
  return [
    ref('horizonte', RS),
    ref('fotones', PHOTON_SPHERE),
    ref('ISCO', ISCO),
    ref('r actual', t.r),
    ratio('×horizonte', RS),
    ratio('×fotones', PHOTON_SPHERE),
    ratio('×ISCO', ISCO),
    'zona'.padEnd(12) + zone,
  ].join('\n');
}

function makeEl(doc, tag) {
  // Elemento real del DOM: style/children los aporta el navegador (son
  // getter-only en Element — asignarlos lanza TypeError en strict mode).
  return doc.createElement(tag);
}

// Crea el HUD y lo monta en document.body. Devuelve { root, update(t) }.
export function createHud(doc) {
  if (doc === null || typeof doc !== 'object' || typeof doc.createElement !== 'function'
      || doc.body === null || typeof doc.body !== 'object') {
    throw new Error('createHud: documento inválido (use document del navegador)');
  }

  const root = makeEl(doc, 'div');
  root.setAttribute('id', 'hud');
  Object.assign(root.style, {
    position: 'fixed', left: '0', top: '0', width: '100%', height: '100%',
    pointerEvents: 'none', zIndex: '10', fontFamily: 'monospace',
    color: '#cfd8ff', fontSize: '14px', textShadow: '0 0 4px #000',
  });

  // Panel de telemetría: arriba-izquierda, una línea por campo.
  const panel = makeEl(doc, 'div');
  Object.assign(panel.style, { position: 'absolute', left: '12px', top: '10px', whiteSpace: 'pre' });
  const fieldEls = {};
  for (const name of FIELDS) {
    const line = makeEl(doc, 'div');
    line.setAttribute('data-hud-field', name);
    line.textContent = `${name}`.padEnd(9) + '—';
    panel.appendChild(line);
    fieldEls[name] = line;
  }
  root.appendChild(panel);

  // Panel de física (T5.5, toggle F): arriba-derecha (sin solapar el panel de
  // telemetría ni el overlay centrado); oculto por defecto.
  const physPanel = makeEl(doc, 'div');
  physPanel.setAttribute('data-hud-phys', 'panel');
  Object.assign(physPanel.style, {
    position: 'absolute', right: '12px', top: '10px', whiteSpace: 'pre', display: 'none',
  });
  root.appendChild(physPanel);

  // Overlay de pantallas: centrado, tamaño acotado (sin solapar el panel).
  const screen = makeEl(doc, 'div');
  Object.assign(screen.style, {
    position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)',
    maxWidth: '70vw', padding: '18px 26px', textAlign: 'center',
    border: '1px solid #3a4668', background: 'rgba(0, 0, 0, 0.55)',
    whiteSpace: 'pre', display: 'none',
  });
  const screenTitle = makeEl(doc, 'div');
  screenTitle.setAttribute('data-hud-screen', 'title');
  Object.assign(screenTitle.style, { fontSize: '22px', marginBottom: '10px' });
  const screenBody = makeEl(doc, 'div');
  screenBody.setAttribute('data-hud-screen', 'body');
  screen.appendChild(screenTitle);
  screen.appendChild(screenBody);
  root.appendChild(screen);

  doc.body.appendChild(root);

  // Contenido estático por fase (boot/captured); flying oculta el overlay.
  const screens = {
    [PHASE_BOOT]: {
      title: 'ALONE',
      body: 'agujero negro Schwarzschild — simulación navegable\n\nPULSE ENTER — iniciar\nWASD propulsores · Shift freno · C cámara · P pausa',
    },
    [PHASE_CAPTURED]: {
      title: 'NAVE CAPTURADA',
      body: 'el horizonte no permite escapar',
    },
  };

  // Actualización: SOLO desde el DTO de telemetry(sim) (fuente única).
  // label (opcional, T5.1b): nombre del preset de órbita activo; null/undefined
  // limpia el campo ('—'). Fail-fast ante cualquier otro valor no string.
  // physics (opcional, T5.5): booleano que conmuta el panel de física;
  // undefined => false. Fail-fast ante cualquier valor no booleano.
  function update(t, label = null, physics = false) {
    assertTelemetry(t);
    if (label !== null && label !== undefined
        && (typeof label !== 'string' || label.length === 0)) {
      throw new Error(`hud: label debe ser string no vacío o null, recibido: ${String(label)}`);
    }
    if (typeof physics !== 'boolean') {
      throw new Error(`hud: physics debe ser booleano, recibido: ${String(physics)}`);
    }
    const fmt = formatFields(t);
    for (const name of FIELDS) {
      if (name === 'preset') continue; // se rellena aparte (no viene del DTO)
      fieldEls[name].textContent = `${name}`.padEnd(9) + fmt[name];
    }
    fieldEls.preset.textContent = 'preset'.padEnd(9) + (label ?? '—');
    // Panel de física (T5.5): visible solo con physics=true; contenido desde
    // el DTO + constantes de config.js (formatPhysics).
    physPanel.style.display = physics ? 'block' : 'none';
    if (physics) physPanel.textContent = formatPhysics(t);
    if (t.phase === PHASE_FLYING) {
      screen.style.display = 'none';
      return;
    }
    const cfg = screens[t.phase];
    screenTitle.textContent = cfg.title;
    if (t.phase === PHASE_CAPTURED) {
      // Last message (T5.3c): estadísticas finales de la vida con el mismo
      // formateo del panel (1+z clampeado vía clampedZ, tidal desde la tabla).
      screenBody.textContent = `${cfg.body}\n\nr ${(t.r / RS).toFixed(3)} rs · v ${t.v.toFixed(4)} c\n`
        + `1+z ${clampedZ(t).toFixed(4)} · tidal ${fmt.tidal}\n`
        + `misión ${fmt.t_mission} · propio ${fmt.t_proper} · combustible ${fmt.fuel}`;
    } else {
      screenBody.textContent = cfg.body;
    }
    screen.style.display = 'block';
  }

  return Object.freeze({ root, update });
}