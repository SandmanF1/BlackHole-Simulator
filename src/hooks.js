// Parseo de los hooks de sonda `?probe=N&...` (B9/T6.3d): módulo PURO (A1) —
// fuente única de los 9 hooks del gate headless. Consolida el regex + la
// validación que main.js repetía 9 veces con chequeos ad-hoc inconsistentes:
//   - probe: clampeado a [0, PROBE_CAP] (drivea el loop de ticks; sin tope,
//     ?probe=1e9 cuelga el gate hasta el timeout).
//   - steps: clampeado a [1, RENDER_STEPS_CAP] (default RENDER_STEPS).
//   - flash: clampeado a [0, FLASH_CAP] (captureFlashLevel ya satura el nivel
//     a [0,1]; el tope es simetría de contrato).
//   - campos: componente no finito (p. ej. 400 dígitos → Infinity) se descarta
//     a null (antes crashaba después vía assertVec3 de la cámara).
//   - phys: valor crudo (se consume como `!== null && !== 0`; flag inofensivo).
// El resto de la semántica es idéntica a la de main.js pre-refactor.
import { RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP } from './config.js';

// Hook entero `nombre=<dígitos>`; null si no hay match (fronteras ?/&).
function intHook(query, name) {
  const m = new RegExp(`(?:^|[?&])${name}=(\\d+)(?:&|$)`).exec(query);
  return m === null ? null : Number(m[1]);
}

// Hook decimal con signo `nombre=<n[,n,n]>` para campos; null si no hay match.
function tripleHook(query) {
  const m = /(?:^|[?&])campos=(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:&|$)/.exec(query);
  if (m === null) return null;
  const v = Object.freeze([Number(m[1]), Number(m[2]), Number(m[3])]);
  return v.every((x) => Number.isFinite(x)) ? v : null;
}

// Parsea el query string completo y devuelve el objeto congelado de hooks.
// Sin efectos secundarios; puro y determinista (testeable sin DOM).
export function parseProbeQuery(query) {
  const probeRaw = intHook(query, 'probe');
  const stepsRaw = intHook(query, 'steps');
  const flashRaw = intHook(query, 'flash');
  const camMatch = /(?:^|[?&])cam=(ship|free)(?:&|$)/.exec(query);
  const presetMatch = /(?:^|[?&])preset=([1-4])(?:&|$)/.exec(query);
  const shotRaw = intHook(query, 'shot');
  const diskRaw = intHook(query, 'disk');
  const physRaw = intHook(query, 'phys');
  return Object.freeze({
    probe: probeRaw === null ? null : Math.min(probeRaw, PROBE_CAP),
    steps: stepsRaw === null ? RENDER_STEPS : Math.min(Math.max(stepsRaw, 1), RENDER_STEPS_CAP),
    shot: shotRaw === null ? 0 : (shotRaw !== 0 ? 1 : 0),
    disk: diskRaw === null ? 0 : (diskRaw !== 0 ? 1 : 0),
    cam: camMatch === null ? null : camMatch[1],
    campos: tripleHook(query),
    flash: flashRaw === null ? null : Math.min(flashRaw, FLASH_CAP),
    phys: physRaw,
    preset: presetMatch === null ? null : Number(presetMatch[1]),
  });
}