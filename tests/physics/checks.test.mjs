// Tests T6.2c1 (bugs.md B4): contrato unificado de las aserciones compartidas
// src/checks.js. Antes del fix cada módulo tenía su copia local (mensajes y
// límites idénticos pero triplicados); este test fija el contrato único y
// obliga a que cualquier divergencia futura (c2/c3) se note aquí.
// Dominios: idénticos a las copias locales que sustituye — la unificación es
// de mantenimiento, no de comportamiento (regresión: state.test/ship.test
// siguen verdes sin tocar sus aserciones de dominio).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertUint32, assertPositiveM, assertFinite, assertVec3 } from '../../src/physics/checks.js';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const checksPath = join(rootDir, 'src', 'physics', 'checks.js');

// Captura el mensaje de error de un throw esperado.
function errMsg(fn) {
  try {
    fn();
  } catch (e) {
    return e.message;
  }
  assert.fail('debería haber lanzado');
}

export default function () {
  // --- assertUint32: enteros en [0, 2^32−1] ---
  for (const v of [0, 1, 42, 0xFFFFFFFF, 123456789]) {
    assert.doesNotThrow(() => assertUint32(v, 'campo'), `uint32 aceptado: ${v}`);
  }
  for (const v of [-1, 1.5, NaN, Infinity, -Infinity, 0x100000000, '5', null, undefined, {}, []]) {
    assert.throws(() => assertUint32(v, 'campo'), /campo debe ser un entero uint32, recibido:/,
      `uint32 rechazado: ${String(v)}`);
  }
  assert.equal(errMsg(() => assertUint32(-5, 'seed')), 'seed debe ser un entero uint32, recibido: -5');

  // --- assertPositiveM: números finitos > 0 ---
  for (const v of [1e-300, 0.5, 1, 2, 1e300]) {
    assert.doesNotThrow(() => assertPositiveM(v), `M aceptado: ${v}`);
  }
  for (const v of [0, -1, -1e-300, NaN, Infinity, '1', null, undefined, {}, []]) {
    assert.throws(() => assertPositiveM(v), /M debe ser finita y > 0, recibido:/,
      `M rechazado: ${String(v)}`);
  }
  assert.equal(errMsg(() => assertPositiveM(0)), 'M debe ser finita y > 0, recibido: 0');
  assert.equal(errMsg(() => assertPositiveM(NaN)), 'M debe ser finita y > 0, recibido: NaN');

  // --- assertFinite: números finitos (cualquier signo) ---
  for (const v of [-1e300, -0.5, 0, 0.5, 1e300]) {
    assert.doesNotThrow(() => assertFinite(v, 'r'), `finito aceptado: ${v}`);
  }
  for (const v of [NaN, Infinity, -Infinity, '1', null, undefined, {}, []]) {
    assert.throws(() => assertFinite(v, 'r'), /r debe ser un número finito, recibido:/,
      `finito rechazado: ${String(v)}`);
  }
  assert.equal(errMsg(() => assertFinite(Infinity, 'r')), 'r debe ser un número finito, recibido: Infinity');

  // --- assertVec3: arrays de 3 números finitos (firma (name, v), estilo camera/render) ---
  for (const v of [[0, 0, 0], [1, 2, 3], [-1.5, 0, 3], [1e300, -1e300, 0]]) {
    assert.doesNotThrow(() => assertVec3('r', v), `vec3 aceptado: ${JSON.stringify(v)}`);
  }
  for (const v of [null, undefined, 'vec', 42, {}, [1, 0], [1, 0, 0, 0], [], [1, NaN, 0], [0, Infinity, 0], ['1', 0, 0], [0, null, 0]]) {
    assert.throws(() => assertVec3('r', v), /r: se esperaba vec3, recibido:|r: componente \d+ no finito:/,
      `vec3 rechazado: ${JSON.stringify(v)}`);
  }
  assert.equal(errMsg(() => assertVec3('r', [1, 0])), 'r: se esperaba vec3, recibido: 1,0');
  assert.equal(errMsg(() => assertVec3('dir', [0, NaN, 2])), 'dir: componente 1 no finito: NaN');

  // --- Lint A1: checks.js es puro (sin DOM/WebGL) ---
  {
    const text = readFileSync(checksPath, 'utf8');
    for (const tok of ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL']) {
      assert.ok(!text.includes(tok), `checks.js contiene token DOM prohibido: ${tok}`);
    }
    assert.ok(!text.includes('Math.random'), 'checks.js: Math.random prohibido (A3)');
  }

  // --- Paridad con los consumidores migrados: no re-declaran copias locales.
  //     (gravity/camera/render migran en T6.2c3/c4; no se les exige aún.) ---
  for (const f of ['state.js', 'ship.js']) {
    const text = readFileSync(join(rootDir, 'src', 'physics', f), 'utf8');
    assert.ok(!/function assertUint32/.test(text), `${f} no debe re-declarar assertUint32 (B4)`);
    assert.ok(text.includes("from './checks.js'"), `${f} importa de checks.js`);
  }
  {
    const rng = readFileSync(join(rootDir, 'src', 'physics', 'rng.js'), 'utf8');
    assert.ok(!/function assertUint32/.test(rng), 'rng.js no debe re-declarar assertUint32 (B4/T6.2c2)');
    assert.ok(rng.includes("from './checks.js'"), 'rng.js importa de checks.js');
  }
  {
    const obs = readFileSync(join(rootDir, 'src', 'physics', 'observables.js'), 'utf8');
    assert.ok(!/function assertFiniteNumber/.test(obs), 'observables.js no debe re-declarar assertFiniteNumber (B4/T6.2c2)');
    assert.ok(!/function assertPositiveM/.test(obs), 'observables.js no debe re-declarar assertPositiveM (B4/T6.2c2)');
    assert.ok(obs.includes("from './checks.js'"), 'observables.js importa de checks.js');
  }
  {
    const grav = readFileSync(join(rootDir, 'src', 'physics', 'gravity.js'), 'utf8');
    assert.ok(!/function assertVec3/.test(grav), 'gravity.js no debe re-declarar assertVec3 (B4/T6.2c3)');
    assert.ok(!/function assertPositiveM/.test(grav), 'gravity.js no debe re-declarar assertPositiveM (B4/T6.2c3)');
    assert.ok(grav.includes("from './checks.js'"), 'gravity.js importa de checks.js');
  }
  for (const f of ['camera.js', 'render.js']) {
    const text = readFileSync(join(rootDir, 'src', 'render', f), 'utf8');
    assert.ok(!/function assertVec3/.test(text), `${f} no debe re-declarar assertVec3 (B4/T6.2c4)`);
    assert.ok(text.includes("from '../physics/checks.js'"), `${f} importa de checks.js`);
  }
  {
    const units = readFileSync(join(rootDir, 'src', 'physics', 'units.js'), 'utf8');
    assert.ok(!/function assertFiniteNumber/.test(units), 'units.js no debe re-declarar assertFiniteNumber (B4/T6.2c4: 4ª copia detectada en barrido)');
    assert.ok(units.includes("from './checks.js'"), 'units.js importa de checks.js');
  }
}