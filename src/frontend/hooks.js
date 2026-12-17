// Hooks de sonda (W3): parseo puro delegado al núcleo WASM (hooks.parse).
import { fwCall, deepFreeze } from './wasm.js';
import { RENDER_STEPS, RENDER_STEPS_CAP, PROBE_CAP, FLASH_CAP, KERR_A_STAR_MAX } from '../physics/config.js';

const CFG = Object.freeze({
  renderSteps: RENDER_STEPS,
  renderStepsCap: RENDER_STEPS_CAP,
  probeCap: PROBE_CAP,
  flashCap: FLASH_CAP,
  maxSpin: KERR_A_STAR_MAX,
});

export function parseProbeQuery(query) {
  return deepFreeze(fwCall('hooks.parse', { query, cfg: CFG }));
}
