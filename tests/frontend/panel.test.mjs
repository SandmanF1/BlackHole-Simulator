// Tests T22.4a: src/panel.js — módulo puro de contenido del panel (sin DOM).
// CA: pestañas congeladas con etiquetas únicas; keyName determinista (tabla
// cerrada + fallback + fail-fast); buildControlsTable derivada del keymap activo
// (reasignación reflejada, sin binding => '—', inválido => throw); instrucciones
// congeladas y deterministas. Sin DOM/WebGL.
import assert from 'node:assert/strict';
import * as pn from '../../src/frontend/panel.js';
import { KEYMAP_ACTIONS, DEFAULT_KEYMAP } from '../../src/frontend/keymap.js';
import { DEFAULT_SETTINGS, validateSettings } from '../../src/frontend/settings.js';

export default function () {
  // --- 1. Pestañas: congeladas, etiquetas únicas y coincidentes ---
  {
    assert.deepEqual([...pn.PANEL_TABS], ['controles', 'instrucciones', 'parametros']);
    assert.ok(Object.isFrozen(pn.PANEL_TABS), 'PANEL_TABS congelado');
    for (const tab of pn.PANEL_TABS) {
      assert.equal(typeof pn.PANEL_TAB_LABELS[tab], 'string', `label de ${tab}`);
      assert.ok(pn.PANEL_TAB_LABELS[tab].length > 0, `label no vacío: ${tab}`);
    }
    const labels = pn.PANEL_TABS.map((t) => pn.PANEL_TAB_LABELS[t]);
    assert.equal(new Set(labels).size, labels.length, 'etiquetas únicas');
    assert.ok(Object.isFrozen(pn.PANEL_TAB_LABELS), 'PANEL_TAB_LABELS congelado');
  }

  // --- 2. keyName: tabla cerrada, fallback y fail-fast ---
  {
    // Letras / dígitos / function.
    assert.equal(pn.keyName('KeyW'), 'W');
    assert.equal(pn.keyName('KeyA'), 'A');
    assert.equal(pn.keyName('Digit1'), '1');
    assert.equal(pn.keyName('Digit0'), '0');
    assert.equal(pn.keyName('F1'), 'F1');
    assert.equal(pn.keyName('F12'), 'F12');
    // Especiales (contrato del keymap default).
    assert.equal(pn.keyName('Space'), 'Espacio');
    assert.equal(pn.keyName('ShiftLeft'), 'Mayús izq.');
    assert.equal(pn.keyName('ShiftRight'), 'Mayús der.');
    assert.equal(pn.keyName('Enter'), 'Intro');
    assert.equal(pn.keyName('ArrowUp'), '↑');
    assert.equal(pn.keyName('ArrowLeft'), '←');
    // Fallback determinista: quita prefijo conocido.
    assert.equal(pn.keyName('Numpad5'), '5');
    assert.equal(pn.keyName('ArrowPageUp'), 'PageUp');
    // Desconocido sin prefijo: se devuelve tal cual.
    assert.equal(pn.keyName('FooBar'), 'FooBar');
    // Fail-fast.
    assert.throws(() => pn.keyName(''), /string no vacío/);
    assert.throws(() => pn.keyName(null), /string no vacío/);
    assert.throws(() => pn.keyName(42), /string no vacío/);
  }

  // --- 3. buildControlsTable(DEFAULT_KEYMAP): completa y toda enlazada ---
  {
    const rows = pn.buildControlsTable(DEFAULT_KEYMAP);
    assert.equal(rows.length, KEYMAP_ACTIONS.length, 'una fila por acción');
    assert.ok(Object.isFrozen(rows), 'tabla congelada');
    const ids = new Set();
    const cats = { vuelo: 0, camara: 0, ui: 0 };
    for (const row of rows) {
      assert.ok(Object.isFrozen(row), 'fila congelada');
      assert.ok(!ids.has(row.id), `id único: ${row.id}`);
      ids.add(row.id);
      assert.ok(['vuelo', 'camara', 'ui'].includes(row.category), `categoría: ${row.category}`);
      assert.ok(['axis', 'brake', 'edge'].includes(row.kind), `kind: ${row.kind}`);
      assert.equal(row.bound, true, `toda acción del default está enlazada: ${row.id}`);
      assert.ok(row.keys.length > 0 && row.keys !== '—', `keys resueltas: ${row.id}`);
      cats[row.category] += 1;
    }
    // Cobertura exacta de ids contra KEYMAP_ACTIONS (mismo orden).
    assert.deepEqual(rows.map((r) => r.id), KEYMAP_ACTIONS.map((a) => a.id), 'orden determinista');
    // Categorías coherentes: 6 thrust + brake = 7 vuelo; 4 cam-look = 4 cámara; resto ui.
    assert.equal(cats.vuelo, 7, 'vuelo: 6 thrust + freno');
    assert.equal(cats.camara, 4, 'cámara: 4 miradas');
    assert.equal(cats.ui, rows.length - 11, 'ui: el resto');
    // Filas concretas del contrato vigente.
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(byId['thrust-forward'].keys, 'W');
    assert.equal(byId['thrust-forward'].category, 'vuelo');
    assert.equal(byId['cam-look-up'].keys, '↑');
    assert.equal(byId['cam-look-up'].category, 'camara');
    assert.equal(byId.brake.keys, 'Mayús izq. / Mayús der.', 'freno: ambos Shift ordenados');
    assert.equal(byId.panel.keys, 'F1');
    assert.equal(byId.panel.category, 'ui');
    assert.equal(byId.confirm.keys, 'Intro');
  }

  // --- 4. buildControlsTable custom: reasignación reflejada + sin binding ---
  {
    // Reasigna thrust-forward de KeyW a KeyQ (clave libre) y elimina el flanco
    // KeyE (export) => esa fila queda sin enlazar.
    const axes = Object.fromEntries(
      Object.entries(DEFAULT_KEYMAP.axes).map(([c, b]) => (c === 'KeyW' ? ['KeyQ', b] : [c, b])),
    );
    const edges = Object.fromEntries(
      Object.entries(DEFAULT_KEYMAP.edges).filter(([c]) => c !== 'KeyE'),
    );
    const custom = Object.freeze({
      version: DEFAULT_KEYMAP.version,
      axes: Object.freeze(axes),
      brake: DEFAULT_KEYMAP.brake,
      edges: Object.freeze(edges),
    });
    const rows = pn.buildControlsTable(custom);
    const byId = Object.fromEntries(rows.map((r) => [r.id, r]));
    assert.equal(byId['thrust-forward'].keys, 'Q', 'reasignación reflejada');
    assert.equal(byId['thrust-back'].keys, 'S', 'resto intacto');
    assert.equal(byId.export.bound, false, 'export sin binding');
    assert.equal(byId.export.keys, '—', 'sin binding => guión largo');
    // Inválido => throw (validateKeymap).
    assert.throws(() => pn.buildControlsTable(null), /keymap/);
    assert.throws(() => pn.buildControlsTable({ ...DEFAULT_KEYMAP, version: 99 }), /version/);
  }

  // --- 5. buildInstructions: congeladas, deterministas y bien formadas ---
  {
    const inst = pn.buildInstructions();
    assert.ok(Array.isArray(inst) && inst.length > 0, 'secciones no vacías');
    assert.ok(Object.isFrozen(inst), 'array congelado');
    assert.equal(pn.buildInstructions(), inst, 'determinista: misma referencia cacheada');
    const ids = new Set();
    for (const sec of inst) {
      assert.ok(Object.isFrozen(sec), 'sección congelada');
      assert.equal(typeof sec.id, 'string');
      assert.ok(!ids.has(sec.id), `id único: ${sec.id}`);
      ids.add(sec.id);
      assert.ok(typeof sec.title === 'string' && sec.title.length > 0, `title: ${sec.id}`);
      assert.ok(typeof sec.body === 'string' && sec.body.length > 0, `body: ${sec.id}`);
    }
    // Cobertura temática mínima (misión, cámaras, toggles, unidades).
    for (const id of ['mision', 'camaras', 'toggles', 'unidades']) {
      assert.ok(ids.has(id), `sección esperada: ${id}`);
    }
  }

  // --- 6. T22.6a: buildParamsPanel — descripción congelada y determinista ---
  {
    const p = pn.buildParamsPanel(DEFAULT_SETTINGS);
    assert.ok(Object.isFrozen(p));
    // Modelos: los dos del schema, con labels ES.
    assert.deepEqual(p.models.map((m) => m.id), ['schwarzschild', 'kerr']);
    for (const m of p.models) {
      assert.ok(Object.isFrozen(m));
      assert.ok(m.label.length > 0);
    }
    // Spin: presets anclados + rango del slider derivado de config.
    assert.deepEqual(p.spin.presets.map((s) => s.value), [0, 0.5, 0.9, 0.998, 0.999]);
    assert.equal(p.spin.min, 0);
    assert.equal(p.spin.max, 0.999);
    assert.equal(p.spin.step, 0.001);
    assert.equal(p.spin.value, 0);
    // Masas: fuente canónica units.js (ids + metadata física).
    assert.deepEqual(p.masses.map((m) => m.id), ['stellar10', 'sgra', 'm87']);
    assert.equal(p.masses[0].mSolar, 10);
    assert.equal(p.masses[1].distKpc, 8.28);
    // Calidades: config.js; 'media' = contrato del gate (384 pasos, SSAA 1).
    assert.deepEqual(p.qualities.map((q) => q.id), ['baja', 'media', 'alta']);
    const media = p.qualities.find((q) => q.id === 'media');
    assert.equal(media.steps, 384);
    assert.equal(media.aa, 1);
    // Valores vigentes + snapshot de lectura.
    assert.deepEqual({ ...p.values }, {
      bhModel: 'schwarzschild', spin: 0, massSun: 1, quality: 'media',
    });
    assert.match(p.snapshot, /Schwarzschild/);
    assert.match(p.snapshot, /Media \(384 pasos, SSAA 1\)/);
    // Determinista: misma entrada => misma descripción.
    assert.deepEqual(pn.buildParamsPanel(DEFAULT_SETTINGS), p);
    // Fail-fast: settings inválido.
    assert.throws(() => pn.buildParamsPanel(null), /settings/);
    assert.throws(() => pn.buildParamsPanel({ ...DEFAULT_SETTINGS, quality: 'ultra' }), /quality/);
  }

  // --- 7. T22.6a: applyParam — puro, invariante cruzado, clamp, fail-fast ---
  {
    // bhModel: kerr conserva spin; schwarzschild fuerza spin = 0.
    const k = pn.applyParam(DEFAULT_SETTINGS, 'bhModel', 'kerr');
    assert.equal(k.bhModel, 'kerr');
    assert.equal(k.spin, 0, 'kerr con a*=0 sigue siendo válido (geometría plana)');
    const kSpin = pn.applyParam(k, 'spin', 0.9);
    assert.equal(kSpin.spin, 0.9);
    const back = pn.applyParam(kSpin, 'bhModel', 'schwarzschild');
    assert.equal(back.bhModel, 'schwarzschild');
    assert.equal(back.spin, 0, 'invariante cruzado: schwarzschild => spin 0');
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'bhModel', 'reissner'), /bhModel/);
    // spin: clamp a [0, 0.999], redondeo a 3 decimales, auto-modelo kerr.
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'spin', 0.5).spin, 0.5);
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'spin', 1.5).spin, 0.999, 'clamp superior');
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'spin', -0.2).spin, 0, 'clamp inferior');
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'spin', 0.9994).spin, 0.999, 'redondeo 3 dec');
    const auto = pn.applyParam(DEFAULT_SETTINGS, 'spin', 0.5);
    assert.equal(auto.bhModel, 'kerr', 'a* > 0 conmuta el modelo en el mismo paso');
    assert.equal(auto.spin, 0.5);
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'spin', '0.5'), /número finito/);
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'spin', Number.NaN), /número finito/);
    // massSun: finito > 0 (sin tope superior).
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'massSun', 10).massSun, 10);
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'massSun', 6.5e9).massSun, 6.5e9);
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'massSun', 0), /massSun/);
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'massSun', -1), /massSun/);
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'massSun', '10'), /massSun/);
    // quality: solo ids de presets.
    assert.equal(pn.applyParam(DEFAULT_SETTINGS, 'quality', 'alta').quality, 'alta');
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'quality', 'ultra'), /quality/);
    // Id desconocido => throw; toggles y resto preservados; original intacto.
    assert.throws(() => pn.applyParam(DEFAULT_SETTINGS, 'nope', 1), /desconocido/);
    const s = pn.applyParam(DEFAULT_SETTINGS, 'spin', 0.9);
    assert.deepEqual({ ...s.toggles }, { ...DEFAULT_SETTINGS.toggles });
    assert.equal(s.version, DEFAULT_SETTINGS.version);
    assert.deepEqual({ ...DEFAULT_SETTINGS }, {
      version: 1, bhModel: 'schwarzschild', spin: 0, massSun: 1, quality: 'media',
      toggles: { lens: true, grav: true, overlays: false },
    }, 'original no mutado');
    // Resultado congelado y válido según el contrato del schema.
    assert.ok(Object.isFrozen(s));
    validateSettings(s, 'test');
  }
}
