// Parseo de hooks de sonda (B9/T6.3d): módulo PURO (A1) — fuente única de los 14 hooks del gate headless.
import { RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP, KERR_A_STAR_MAX } from '../physics/config.js';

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

// Parsea el query string completo y devuelve el objeto congelado de hooks; puro y determinista.
export function parseProbeQuery(query) {
  const probeRaw = intHook(query, 'probe');
  const stepsRaw = intHook(query, 'steps');
  const flashRaw = intHook(query, 'flash');
  const camMatch = /(?:^|[?&])cam=(ship|free)(?:&|$)/.exec(query);
  const presetMatch = /(?:^|[?&])preset=([1-4])(?:&|$)/.exec(query);
  const shotRaw = intHook(query, 'shot');
  const diskRaw = intHook(query, 'disk');
  const physRaw = intHook(query, 'phys');
  const overlayRaw = intHook(query, 'overlay');
  const lensRaw = intHook(query, 'lens');
  const gravRaw = intHook(query, 'grav');
  const spinRaw = intHook(query, 'spin');
  const panelRaw = intHook(query, 'panel');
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
    // Modos de comparación y overlays (T15.6c1): 0/1 estrictos vía intHook; null = default.
    overlay: overlayRaw === null ? null : (overlayRaw !== 0 ? 1 : 0),
    lens: lensRaw === null ? null : (lensRaw !== 0 ? 1 : 0),
    grav: gravRaw === null ? null : (gravRaw !== 0 ? 1 : 0),
    // Spin de Kerr (T20.3): &spin=NNN (entero 0–999) ⇒ a* = NNN/1000 ∈ [0, KERR_A_STAR_MAX];
    // null = default (Schwarzschild). Clameado al tope del dominio.
    spin: spinRaw === null ? null : Math.min(spinRaw, Math.round(KERR_A_STAR_MAX * 1000)) / 1000,
    // Panel de control (T22.6b): &panel=1 abre el overlay al arranque (captura
    // del gate con panel visible; el loop lo congela mientras esté abierto).
    // null/0 = cerrado (default — gates bit-idénticos).
    panel: panelRaw === null ? null : (panelRaw !== 0 ? 1 : 0),
  });
}