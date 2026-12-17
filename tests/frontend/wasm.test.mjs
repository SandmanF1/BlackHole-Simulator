// Tests W3: integridad y carga del núcleo Frontend WASM. Contrato:
// dist/frontend.wasm válido (magic+exports), wasm_bytes.js sincronizado con el
// binario, fwCall despacha por JSON con errores explícitos, y los módulos de
// lógica frontend delegan en wasm.js (sin reimplementar reglas en JS).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fwCall, deepFreeze } from '../../src/frontend/wasm.js';
import { FRONTEND_WASM_B64 } from '../../src/frontend/wasm_bytes.js';

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));

export default function wasmTests() {
  // Binario real y payload embebido coinciden byte a byte.
  const wasm = readFileSync(join(REPO, 'dist', 'frontend.wasm'));
  assert.deepEqual([...wasm.subarray(0, 4)], [0x00, 0x61, 0x73, 0x6d], 'magic \\0asm');
  assert.equal(Buffer.from(FRONTEND_WASM_B64, 'base64').equals(wasm), true,
    'src/frontend/wasm_bytes.js sincronizado con dist/frontend.wasm');
  const mod = new WebAssembly.Module(wasm);
  const exNames = WebAssembly.Module.exports(mod).map((e) => e.name);
  for (const name of ['memory', 'fw_alloc', 'fw_call', 'fw_result_ptr', 'fw_result_len']) {
    assert.ok(exNames.includes(name), `export WASM ${name}`);
  }
  assert.equal(WebAssembly.Module.imports(mod).length, 0, 'WASM autocontenido (sin imports)');

  // Despacho JSON directo + errores explícitos + determinismo.
  const q = '?probe=5&steps=64&campos=1,-2.5,3&spin=500';
  const h1 = fwCall('hooks.parse', {
    query: q,
    cfg: { renderSteps: 384, renderStepsCap: 512, probeCap: 100000, flashCap: 2400, maxSpin: 0.999 },
  });
  const h2 = fwCall('hooks.parse', {
    query: q,
    cfg: { renderSteps: 384, renderStepsCap: 512, probeCap: 100000, flashCap: 2400, maxSpin: 0.999 },
  });
  assert.deepEqual(h1, h2, 'llamadas WASM deterministas');
  assert.equal(h1.probe, 5);
  assert.equal(h1.spin, 0.5);
  assert.throws(() => fwCall('keymap.validate', { map: null }), /keymap debe ser un objeto/);
  assert.throws(() => fwCall('operacion.inexistente', {}), /operación desconocida/);
  assert.throws(() => fwCall('', {}), /op inválida/);

  // Congelamiento profundo del shell.
  const obj = deepFreeze({ a: { b: [1, 2] } });
  assert.ok(Object.isFrozen(obj) && Object.isFrozen(obj.a) && Object.isFrozen(obj.a.b));

  // Los módulos puros de frontend delegan en el núcleo WASM (shell mínimo).
  const delegates = {
    'src/frontend/hooks.js': "fwCall('hooks.parse'",
    'src/frontend/keymap.js': "fwCall('keymap.constants'",
    'src/frontend/settings.js': "fwCall('settings.constants'",
    'src/frontend/panel.js': "fwCall('panel.constants'",
    'src/frontend/input.js': "fwCall('input.buildFrame'",
  };
  for (const [file, needle] of Object.entries(delegates)) {
    const src = readFileSync(join(REPO, file), 'utf8');
    assert.ok(src.includes("from './wasm.js'"), `${file} importa wasm.js`);
    assert.ok(src.includes(needle), `${file} delega ${needle}`);
  }
  // Fuentes WASM del frontend presentes (reproducibilidad del build).
  assert.ok(readFileSync(join(REPO, 'wasm', 'frontend', 'Cargo.toml'), 'utf8').includes('serde_json'));
  const rust = readFileSync(join(REPO, 'wasm', 'frontend', 'src', 'lib.rs'), 'utf8');
  for (const op of ['hooks.parse', 'keymap.remap', 'settings.validate', 'panel.applyParam', 'input.buildFrame']) {
    assert.ok(rust.includes(`"${op}"`), `lib.rs despacha ${op}`);
  }
}
