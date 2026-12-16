// Tests T22.2a: src/keymap.js — módulo puro y fuente única de las tablas de
// mapeo (input.js las importa). CA: DEFAULT_KEYMAP derivado coherentemente de
// THRUST_KEYS/CAM_KEY_BINDINGS/BRAKE_KEYS/EDGE_KEYS (mismo módulo); acciones
// con ids/labels únicos que cubren el default; validación estricta (malformado =>
// throw explícito); conflictos cross-sección y en brake; serialización
// determinista (round-trip + mismo map => mismo string); persistencia inyectable
// best-effort (ausente/corrupto => default). Sin DOM/WebGL.
import assert from 'node:assert/strict';
import * as km from '../src/keymap.js';
import { THRUST_KEYS, CAM_KEY_BINDINGS, BRAKE_KEYS, EDGE_KEYS } from '../src/keymap.js';

export default function () {
  // --- 1. Derivación: DEFAULT_KEYMAP refleja las tablas del módulo ---
  {
    const axes = km.DEFAULT_KEYMAP.axes;
    assert.equal(Object.keys(axes).length,
      Object.keys(THRUST_KEYS).length + Object.keys(CAM_KEY_BINDINGS).length, 'cobertura de ejes');
    for (const [code, b] of Object.entries(THRUST_KEYS)) {
      assert.deepEqual(axes[code], { axis: b.axis, sign: b.sign }, `THRUST ${code}`);
    }
    for (const [code, b] of Object.entries(CAM_KEY_BINDINGS)) {
      assert.deepEqual(axes[code], { axis: b.axis, sign: b.sign }, `CAM ${code}`);
    }
    assert.deepEqual([...km.DEFAULT_KEYMAP.brake], [...BRAKE_KEYS], 'brake en orden');
    assert.deepEqual(km.DEFAULT_KEYMAP.edges, EDGE_KEYS, 'edges espejo');
    assert.equal(km.DEFAULT_KEYMAP.version, km.KEYMAP_VERSION);
  }

  // --- 2. Acciones: ids/labels únicos y cobertura exacta del default ---
  {
    const ids = new Set();
    const labels = new Set();
    const axisCodes = new Set();
    const brakeCodes = new Set();
    const edgeCodes = new Set();
    for (const a of km.KEYMAP_ACTIONS) {
      assert.ok(!ids.has(a.id), `id único: ${a.id}`);
      ids.add(a.id);
      assert.ok(!labels.has(a.label), `label único: ${a.label}`);
      labels.add(a.label);
      assert.ok(['axis', 'brake', 'edge'].includes(a.kind), `kind válido: ${a.kind}`);
      if (a.kind === 'axis') {
        assert.deepEqual(km.DEFAULT_KEYMAP.axes[a.code], { axis: a.axis, sign: a.sign }, `acción ${a.id}`);
        axisCodes.add(a.code);
      } else if (a.kind === 'brake') {
        for (const c of a.codes) brakeCodes.add(c);
      } else {
        assert.equal(km.DEFAULT_KEYMAP.edges[a.code], a.action, `acción ${a.id}`);
        edgeCodes.add(a.code);
      }
    }
    assert.deepEqual([...axisCodes].sort(), Object.keys(km.DEFAULT_KEYMAP.axes).sort(), 'acciones cubren todos los ejes');
    assert.deepEqual([...brakeCodes].sort(), [...km.DEFAULT_KEYMAP.brake].sort(), 'acciones cubren brake');
    assert.deepEqual([...edgeCodes].sort(), Object.keys(km.DEFAULT_KEYMAP.edges).sort(), 'acciones cubren edges');
  }

  // --- 3. Validación: default OK; malformado => throw con mensaje ---
  {
    km.validateKeymap(km.DEFAULT_KEYMAP); // no lanza
    const bad = [
      null, [], 'x',
      { ...km.DEFAULT_KEYMAP, version: 99 },
      { ...km.DEFAULT_KEYMAP, extra: 1 },
      { ...km.DEFAULT_KEYMAP, axes: null },
      { ...km.DEFAULT_KEYMAP, axes: { KeyW: { axis: 'nope', sign: 1 } } },
      { ...km.DEFAULT_KEYMAP, axes: { KeyW: { axis: 'thrustForward', sign: 2 } } },
      { ...km.DEFAULT_KEYMAP, brake: 'ShiftLeft' },
      { ...km.DEFAULT_KEYMAP, brake: [''] },
      { ...km.DEFAULT_KEYMAP, edges: { KeyC: 'accion-fantasma' } },
      { ...km.DEFAULT_KEYMAP, edges: [] },
    ];
    for (const b of bad) {
      assert.throws(() => km.validateKeymap(b), undefined, `rechaza ${JSON.stringify(b)?.slice(0, 44)}`);
    }
  }

  // --- 4. Conflictos: default limpio; código en dos secciones; repetido en brake ---
  {
    assert.deepEqual(km.findConflicts(km.DEFAULT_KEYMAP), [], 'default sin conflictos');
    const clash = Object.freeze({
      version: km.KEYMAP_VERSION,
      axes: Object.freeze({ KeyC: Object.freeze({ axis: 'thrustForward', sign: 1 }) }),
      brake: Object.freeze(['ShiftLeft']),
      edges: Object.freeze({ KeyC: 'cameraToggle' }),
    });
    km.validateKeymap(clash); // por separado es válido
    const conf = km.findConflicts(clash);
    assert.equal(conf.length, 1, 'un conflicto axes/edges');
    assert.equal(conf[0].code, 'KeyC');
    assert.deepEqual([...conf[0].sections], ['axes', 'edges']);
    const dupBrake = Object.freeze({
      version: km.KEYMAP_VERSION,
      axes: Object.freeze({}),
      brake: Object.freeze(['KeyA', 'KeyA']),
      edges: Object.freeze({}),
    });
    assert.equal(km.findConflicts(dupBrake).length, 1, 'duplicado en brake');
  }

  // --- 5. Serialización: determinista, round-trip, parseo estricto ---
  {
    const s1 = km.serializeKeymap(km.DEFAULT_KEYMAP);
    assert.equal(s1, km.serializeKeymap(km.DEFAULT_KEYMAP), 'mismo map => mismo string');
    const back = km.parseKeymap(s1);
    assert.deepEqual(back, km.DEFAULT_KEYMAP, 'round-trip');
    assert.ok(Object.isFrozen(back), 'parse devuelve objeto congelado');
    assert.throws(() => km.parseKeymap('{roto'), /JSON inválido/);
    assert.throws(() => km.parseKeymap(null), /string/);
    assert.throws(() => km.parseKeymap(JSON.stringify({ version: 2 })), /version/);
    assert.throws(() => km.parseKeymap(JSON.stringify({
      version: 1, axes: {}, brake: [], edges: {}, x: 1,
    })), /desconocida/);
  }

  // --- 6. Persistencia inyectable: best-effort (ausente/corrupto => default) ---
  {
    const mem = new Map();
    const storage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => { mem.set(k, v); },
    };
    assert.deepEqual(km.loadKeymap(storage), km.DEFAULT_KEYMAP, 'ausente => default');
    assert.equal(km.saveKeymap(storage, km.DEFAULT_KEYMAP), true, 'save OK');
    assert.ok(mem.has(km.KEYMAP_STORAGE_KEY), 'clave alone.keymap.v1');
    assert.deepEqual(km.loadKeymap(storage), km.DEFAULT_KEYMAP, 'round-trip persistencia');
    mem.set(km.KEYMAP_STORAGE_KEY, '{corrupto');
    assert.deepEqual(km.loadKeymap(storage), km.DEFAULT_KEYMAP, 'corrupto => default');
    assert.deepEqual(km.loadKeymap(null), km.DEFAULT_KEYMAP, 'storage null => default');
    assert.deepEqual(km.loadKeymap(undefined), km.DEFAULT_KEYMAP, 'storage undefined => default');
    assert.deepEqual(km.loadKeymap({ getItem: () => { throw new Error('x'); } }),
      km.DEFAULT_KEYMAP, 'getItem que lanza => default');
    assert.equal(km.saveKeymap(null, km.DEFAULT_KEYMAP), false, 'save sin storage => false');
    assert.throws(() => km.saveKeymap(storage, { version: 99 }), /version/, 'save valida antes de escribir');
  }

  // --- 7. Congelamiento profundo del default ---
  {
    assert.throws(() => { km.DEFAULT_KEYMAP.axes['KeyZ'] = { axis: 'camYaw', sign: 1 }; }, TypeError);
    assert.throws(() => { km.DEFAULT_KEYMAP.brake.push('KeyZ'); }, TypeError);
    assert.throws(() => { km.DEFAULT_KEYMAP.edges['KeyZ'] = 'pause'; }, TypeError);
  }
}