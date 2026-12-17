// T4.5/T4.6 — tools/bundle.mjs (bundler real).
// Contrato: el grafo ES se resuelve a un IIFE clásico determinista SIN eval;
// fixture de 3 módulos evaluado vía node:vm con el valor exportado correcto
// (grafo transitivo b → a → main); reejecución produce bytes idénticos;
// orden topológico (dependientes primero); el CLI sin argumentos produce el
// MISMO bundle que la API sobre src/main.js (contrato del gate browser).
// T4.6: los 3 modos de error abortan con mensaje explícito y SIN output
// parcial (spec bare, ciclo de imports, archivo inexistente; + export default).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { buildBundle } from '../../tools/bundle.mjs';

const REPO = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const FIX = join(REPO, 'tests', 'fixtures', 'bundle3');
const ERR = join(REPO, 'tests', 'fixtures', 'bundle-err');

test('bundle: fixture 3 módulos evaluado vía vm — valor correcto (grafo transitivo)', () => {
  const code = buildBundle({ entry: join(FIX, 'main.js'), root: FIX });
  const sandbox = {};
  vm.runInNewContext(code, sandbox, { filename: 'bundle3.js' });
  // b.ANSWER = 42 → a.DOUBLED = 84 → main.RESULT = 85.
  assert.equal(sandbox.RESULT, 85);
});

test('bundle: determinismo — reejecución produce bytes idénticos', () => {
  const a = buildBundle({ entry: join(FIX, 'main.js'), root: FIX });
  const b = buildBundle({ entry: join(FIX, 'main.js'), root: FIX });
  assert.equal(a, b);
  // Sin eval ni Function constructor en la salida.
  assert.ok(!/\beval\s*\(/.test(a), 'sin eval');
  assert.ok(!/new\s+Function/.test(a), 'sin Function constructor');
});

test('bundle: orden topológico — dependientes primero (b.js < a.js < main.js)', () => {
  const code = buildBundle({ entry: join(FIX, 'main.js'), root: FIX });
  const iB = code.indexOf('"lib/b.js"');
  const iA = code.indexOf('"lib/a.js"');
  const iM = code.indexOf('"main.js"');
  assert.ok(iB > -1 && iA > -1 && iM > -1, 'los 3 módulos emitidos');
  assert.ok(iB < iA && iA < iM, `orden b(${iB}) < a(${iA}) < main(${iM})`);
  // La entrada se ejecuta al final del IIFE.
  assert.ok(code.includes("__req(\"main.js\");"), 'la entrada se invoca al final');
});

test('bundle: salida válida y estricta — compila sin ejecutarse (entrada real)', () => {
  const code = buildBundle({ entry: join(REPO, 'src', 'frontend', 'main.js'), root: join(REPO, 'src') });
  assert.doesNotThrow(() => new vm.Script(code, { filename: 'blackhole.js' }), 'sintaxis válida');
  assert.ok(code.includes('"use strict";'), 'factory en modo estricto');
  assert.ok(code.startsWith('// dist/blackhole.js — generado por tools/bundle.mjs'), 'cabecera de generado');
  // W3: main.js cablea el grafo real — 28 módulos (WebGPU + frontend WASM;
  // (entrada + config + sim + gl + render + hud + camera + input + shaders +
  // audio + transitivos: state, ship, gravity, integrator, observables, rng,
  // units, checks, vec, hooks + spectrum vía shaders, T16.2 + kerr vía gravity,
  // T20.2 + keymap vía input, T22.2a + panel vía hud, T22.4b + settings vía
  // panel, T22.6a). La deriva (añadir/quitar un módulo del grafo) rompe este
  // test hasta reconocerse.
  const ids = [...code.matchAll(/__modules\["([^"]+)"\]/g)].map((m) => m[1]).sort();
  assert.deepEqual(ids, [
    'frontend/audio.js', 'frontend/hooks.js', 'frontend/hud.js', 'frontend/input.js',
    'frontend/keymap.js', 'frontend/main.js', 'frontend/panel.js', 'frontend/settings.js',
    'frontend/wasm.js', 'frontend/wasm_bytes.js',
    'physics/checks.js', 'physics/config.js', 'physics/gravity.js', 'physics/integrator.js',
    'physics/kerr.js', 'physics/observables.js', 'physics/rng.js', 'physics/ship.js',
    'physics/sim.js', 'physics/spectrum.js', 'physics/state.js', 'physics/units.js',
    'physics/vec.js', 'render/camera.js', 'render/gpu.js', 'render/render.js',
    'render/uniforms.js', 'render/wgsl.js',
  ]);
});

test('bundle: CLI sin argumentos == API sobre src/main.js (contrato del gate)', () => {
  const out = join(REPO, 'dist', 'blackhole.js');
  const res = spawnSync(process.execPath, [join(REPO, 'tools', 'bundle.mjs')], { encoding: 'utf8' });
  assert.equal(res.status, 0, `CLI falló: ${res.stderr}`);
  assert.match(res.stdout, /bundle: .* -> .* \(28 módulos\)/);
  const fromCli = readFileSync(out, 'utf8');
  const fromApi = buildBundle({ entry: join(REPO, 'src', 'frontend', 'main.js'), root: join(REPO, 'src') });
  assert.equal(fromCli, fromApi, 'CLI y API producen el mismo bundle');
});

// --- T4.6: modos de error explícitos (fixtures en tests/fixtures/bundle-err/) ---

test('bundle: spec bare → error explícito (sólo relativas)', () => {
  assert.throws(
    () => buildBundle({ entry: join(ERR, 'bare.js'), root: ERR }),
    /spec bare 'lodash' en bare\.js/,
  );
});

test('bundle: ciclo de imports → error explícito con la ruta del ciclo', () => {
  assert.throws(
    () => buildBundle({ entry: join(ERR, 'cycle-a.js'), root: ERR }),
    /ciclo de imports: cycle-a\.js -> cycle-b\.js -> cycle-a\.js/,
  );
});

test('bundle: archivo inexistente → error explícito con el importador', () => {
  assert.throws(
    () => buildBundle({ entry: join(ERR, 'missing.js'), root: ERR }),
    /archivo inexistente: .*no-existe\.js \(importado desde missing\.js\)/,
  );
});

test('bundle: export default → forma no soportada explícita', () => {
  assert.throws(
    () => buildBundle({ entry: join(ERR, 'bad-export.js'), root: ERR }),
    /forma de export no soportada en bad-export\.js/,
  );
});

test('bundle: CLI ante error → exit ≠ 0 y sin output parcial', () => {
  const out = join(REPO, '.browser-tmp', 't46-err-out.js');
  rmSync(out, { force: true });
  const res = spawnSync(process.execPath, [join(REPO, 'tools', 'bundle.mjs'), join(ERR, 'bare.js'), out], { encoding: 'utf8' });
  assert.notEqual(res.status, 0, 'el CLI debe fallar con exit ≠ 0');
  assert.match(res.stderr, /spec bare/, 'mensaje explícito en stderr');
  assert.ok(!existsSync(out), 'sin output parcial: el archivo no se crea ante error');
});
