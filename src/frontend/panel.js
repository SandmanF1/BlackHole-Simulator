// Panel puro (W3): contenidos/modelo/applyParam en WASM; shell mínimo de config.
import { fwCall, deepFreeze } from './wasm.js';
import { MASS_PRESETS } from '../physics/units.js';
import { QUALITY_PRESETS, KERR_A_STAR_MAX } from '../physics/config.js';

const CFG = Object.freeze({
  maxSpin: KERR_A_STAR_MAX,
  masses: Object.freeze(MASS_PRESETS.map((p) => Object.freeze({
    id: p.id, label: p.label, mSolar: p.mSolar, distKpc: p.distKpc,
  }))),
  qualityPresets: Object.freeze(QUALITY_PRESETS.map((p) => Object.freeze({
    id: p.id, label: p.label, steps: p.steps, aa: p.aa,
  }))),
});

const C = deepFreeze(fwCall('panel.constants', { cfg: CFG }));
export const PANEL_TABS = C.PANEL_TABS;
export const PANEL_TAB_LABELS = C.PANEL_TAB_LABELS;
export const SPIN_PRESETS = C.SPIN_PRESETS;
const INSTRUCTIONS = deepFreeze(fwCall('panel.instructions', {}));

export function keyName(code) {
  return fwCall('panel.keyName', { code });
}

export function buildControlsTable(map) {
  return deepFreeze(fwCall('panel.controls', { map }));
}

export function buildInstructions() {
  return INSTRUCTIONS;
}

export function buildParamsPanel(settings) {
  return deepFreeze(fwCall('panel.params', { settings, cfg: CFG }));
}

export function applyParam(settings, id, value) {
  return deepFreeze(fwCall('panel.applyParam', { settings, id, value, cfg: CFG }));
}
