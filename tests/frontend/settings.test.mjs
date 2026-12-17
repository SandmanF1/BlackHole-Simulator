// Tests T22.2b: src/settings.js — módulo puro. CA: defaults == contrato vigente
// (Schwarzschild a*=0, masa display 1 M☉, calidad 'media' = gate: RENDER_STEPS
// pasos + SSAA 1); invariante cruzado bhModel 'schwarzschild' ⇒ spin === 0;
// validación estricta de rangos/forma; serialización determinista round-trip;
// persistencia inyectable best-effort (alone.settings.v1); contrato del preset de
// calidad (QUALITY_PRESETS, config) y de los presets de masa (units.js, canónico).
// Sin DOM/WebGL.
import assert from 'node:assert/strict';
import * as st from '../../src/frontend/settings.js';
import {
  KERR_A_STAR, KERR_A_STAR_MAX, DISPLAY_MASS_SUN, RENDER_STEPS, RENDER_STEPS_CAP,
  AA_SUPERSAMPLE_DEFAULT, AA_SUPERSAMPLE_MAX, QUALITY_PRESETS,
} from '../../src/physics/config.js';
import { MASS_PRESETS } from '../../src/physics/units.js';

export default function () {
  // --- 1. Defaults: contrato vigente + congelamiento profundo ---
  {
    const d = st.DEFAULT_SETTINGS;
    assert.equal(d.version, st.SETTINGS_VERSION);
    assert.equal(d.bhModel, 'schwarzschild', 'default Schwarzschild');
    assert.equal(d.spin, KERR_A_STAR, 'default a* = KERR_A_STAR (0)');
    assert.equal(d.spin, 0);
    assert.equal(d.massSun, DISPLAY_MASS_SUN, 'masa display 1 M☉ (contrato HUD vigente)');
    assert.equal(d.quality, 'media', 'calidad default = media (gate bit-idéntico)');
    assert.deepEqual({ ...d.toggles }, { lens: true, grav: true, overlays: false },
      'toggles iniciales: lentes/GR on, overlays off');
    assert.ok(Object.isFrozen(d) && Object.isFrozen(d.toggles), 'congelado');
    assert.throws(() => { d.spin = 0.5; }, TypeError, 'inmutable en estricto');
    assert.throws(() => { d.toggles.lens = false; }, TypeError, 'toggles inmutables');
  }

  // --- 2. BH_MODELS ---
  {
    assert.deepEqual([...st.BH_MODELS], ['schwarzschild', 'kerr']);
    assert.ok(Object.isFrozen(st.BH_MODELS));
  }

  // --- 3. validateSettings: default OK; malformado/fuera de rango => throw ---
  {
    st.validateSettings(st.DEFAULT_SETTINGS); // no lanza
    const kerr = Object.freeze({ ...st.DEFAULT_SETTINGS, bhModel: 'kerr' });
    st.validateSettings(Object.freeze({ ...kerr, spin: 0 })); // kerr a*=0 válido (rama = S)
    st.validateSettings(Object.freeze({ ...kerr, spin: KERR_A_STAR_MAX })); // tope no-extremal
    st.validateSettings(Object.freeze({ ...kerr, spin: 0.5 }));
    const bad = [
      null, [], 'x',
      { ...st.DEFAULT_SETTINGS, version: 99 },
      { ...st.DEFAULT_SETTINGS, extra: 1 },
      { version: 1, bhModel: 'schwarzschild', spin: 0, massSun: 1, quality: 'media' }, // falta toggles
      { ...st.DEFAULT_SETTINGS, bhModel: 'reissner' },
      { ...st.DEFAULT_SETTINGS, bhModel: 'kerr', spin: Number.NaN },
      { ...st.DEFAULT_SETTINGS, bhModel: 'kerr', spin: -1e-9 },
      { ...st.DEFAULT_SETTINGS, bhModel: 'kerr', spin: 1.0 }, // > KERR_A_STAR_MAX
      { ...st.DEFAULT_SETTINGS, bhModel: 'kerr', spin: '0.5' },
      { ...st.DEFAULT_SETTINGS, spin: 0.5 }, // Schwarzschild con spin > 0: viola el cruzado
      { ...st.DEFAULT_SETTINGS, massSun: 0 },
      { ...st.DEFAULT_SETTINGS, massSun: -3 },
      { ...st.DEFAULT_SETTINGS, massSun: Number.POSITIVE_INFINITY },
      { ...st.DEFAULT_SETTINGS, quality: 'ultra' },
      { ...st.DEFAULT_SETTINGS, toggles: null },
      { ...st.DEFAULT_SETTINGS, toggles: [] },
      { ...st.DEFAULT_SETTINGS, toggles: { lens: 1, grav: true, overlays: false } },
      { ...st.DEFAULT_SETTINGS, toggles: { lens: true, grav: true } }, // falta overlays
      { ...st.DEFAULT_SETTINGS, toggles: { lens: true, grav: true, overlays: false, bloom: true } },
    ];
    for (const b of bad) {
      assert.throws(() => st.validateSettings(b), undefined,
        `rechaza ${JSON.stringify(b)?.slice(0, 52)}`);
    }
  }

  // --- 4. Serialización: determinista, round-trip, parseo estricto ---
  {
    const s1 = st.serializeSettings(st.DEFAULT_SETTINGS);
    assert.equal(s1, st.serializeSettings(st.DEFAULT_SETTINGS), 'mismos settings => mismo string');
    assert.ok(s1.startsWith('{"version":1,"bhModel":"schwarzschild"'), 'orden de claves fijo');
    const back = st.parseSettings(s1);
    assert.deepEqual(back, st.DEFAULT_SETTINGS, 'round-trip');
    assert.ok(Object.isFrozen(back) && Object.isFrozen(back.toggles), 'parse devuelve congelado');
    assert.throws(() => st.parseSettings('{roto'), /JSON inválido/);
    assert.throws(() => st.parseSettings(null), /string/);
    assert.throws(() => st.parseSettings(JSON.stringify({ version: 2 })), /version/);
    assert.throws(() => st.parseSettings(JSON.stringify({
      version: 1, bhModel: 'kerr', spin: 0.5, massSun: 1, quality: 'media',
      toggles: { lens: true, grav: true, overlays: false }, x: 1,
    })), /desconocida/);
    assert.throws(() => st.serializeSettings({ ...st.DEFAULT_SETTINGS, spin: Number.NaN }),
      /spin/, 'serialize valida antes de escribir');
  }

  // --- 5. Persistencia inyectable: best-effort (ausente/corrupto => default) ---
  {
    const mem = new Map();
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, v); },
    };
    assert.deepEqual(st.loadSettings(storage), st.DEFAULT_SETTINGS, 'ausente => default');
    assert.equal(st.saveSettings(storage, st.DEFAULT_SETTINGS), true, 'save OK');
    assert.ok(mem.has(st.SETTINGS_STORAGE_KEY), 'clave alone.settings.v1');
    assert.deepEqual(st.loadSettings(storage), st.DEFAULT_SETTINGS, 'round-trip persistencia');
    mem.set(st.SETTINGS_STORAGE_KEY, '{corrupto');
    assert.deepEqual(st.loadSettings(storage), st.DEFAULT_SETTINGS, 'corrupto => default');
    assert.deepEqual(st.loadSettings(null), st.DEFAULT_SETTINGS, 'storage null => default');
    assert.deepEqual(st.loadSettings(undefined), st.DEFAULT_SETTINGS, 'storage undefined => default');
    assert.deepEqual(st.loadSettings({ getItem: () => { throw new Error('x'); } }),
      st.DEFAULT_SETTINGS, 'getItem que lanza => default');
    assert.equal(st.saveSettings(null, st.DEFAULT_SETTINGS), false, 'save sin storage => false');
    assert.throws(() => st.saveSettings(storage, { ...st.DEFAULT_SETTINGS, quality: 'ultra' }),
      /quality/, 'save valida antes de escribir');
  }

  // --- 6. qualityPresetById + contrato QUALITY_PRESETS (T22.6 los consume) ---
  {
    const baja = st.qualityPresetById('baja');
    const media = st.qualityPresetById('media');
    const alta = st.qualityPresetById('alta');
    assert.throws(() => st.qualityPresetById('ultra'), /desconocido/);
    assert.deepEqual(QUALITY_PRESETS.map((p) => p.id), ['baja', 'media', 'alta'], 'ids en orden');
    // 'media' == default vigente del gate (bit-idéntico al baseline).
    assert.equal(media.steps, RENDER_STEPS, 'media: RENDER_STEPS');
    assert.equal(media.aa, AA_SUPERSAMPLE_DEFAULT, 'media: SSAA 1 (gate-safe)');
    assert.ok(baja.steps < media.steps, 'baja más barata que media');
    assert.equal(alta.steps, RENDER_STEPS_CAP, 'alta: tope del loop GLSL');
    assert.equal(alta.aa, AA_SUPERSAMPLE_MAX, 'alta: SSAA 2×2');
    for (const p of QUALITY_PRESETS) {
      assert.ok(p.steps > 0 && p.steps <= RENDER_STEPS_CAP, `steps acotado: ${p.id}`);
      assert.ok(p.aa >= 1 && p.aa <= AA_SUPERSAMPLE_MAX, `aa acotado: ${p.id}`);
      assert.ok(typeof p.label === 'string' && p.label.length > 0, `label: ${p.id}`);
    }
  }

  // --- 7. Presets de masa canónicos (units.js): el default 1 M☉ no es uno ---
  {
    // La fuente canónica es units.js (la pinea config_units.test); settings.js no
    // la consume, pero el selector de masa (T22.6) reutilizará estos presets.
    assert.deepEqual(MASS_PRESETS.map((p) => p.id), ['stellar10', 'sgra', 'm87']);
    assert.deepEqual(MASS_PRESETS.map((p) => p.mSolar), [10, 4.3e6, 6.5e9],
      'estelar 10 M☉, Sgr A*, M87*');
    const labels = new Set();
    for (const p of MASS_PRESETS) {
      assert.ok(Number.isFinite(p.mSolar) && p.mSolar > 0, `mSolar válido: ${p.id}`);
      assert.ok(Number.isFinite(p.distKpc) && p.distKpc > 0, `distKpc válido: ${p.id}`);
      assert.ok(typeof p.label === 'string' && p.label.length > 0, `label: ${p.id}`);
      assert.ok(!labels.has(p.label), `label único: ${p.label}`);
      labels.add(p.label);
    }
    // El default de display (1 M☉) no es un preset: es el contrato geométrico M=1.
    assert.ok(!MASS_PRESETS.some((p) => p.mSolar === DISPLAY_MASS_SUN),
      'default 1 M☉ fuera de presets (contrato HUD vigente)');
  }
}