// Tests T6.1 (bugs.md B10): lint de higiene + ratchet de dead-exports.
// Contrato: los invariantes que antes dependían de revisión manual quedan
// enforcedados por verify.sh —
//   1. A3: `Math.random` = 0 en src/ (también en comentarios: convención gl.test).
//   2. Sin marcadores TODO/FIXME/HACK/XXX/debugger.
//   3. A8: sin eval/new Function/fetch(/XMLHttpRequest/import dinámico.
//   4. console.*: solo console.error('main: ...') en main.js (señal del gate
//      browser-check; cualquier otro console.* rompe el contrato de errores).
//   5. Ratchet de dead-exports: un export de src/ sin ninguna referencia fuera
//      de su módulo y sin uso interno (solo la declaración) es código muerto.
//      KNOWN_DEAD es la lista cerrada vigente (bugs.md B2/B3): añadir muertos
//      nuevos falla; al corregirlos (T6.2/T6.3) la lista DEBE actualizarse
//      explícitamente — el ratchet solo se relaja con declaración escrita.
//   6. T6.4 — Frontera de módulos (A1/A8): los módulos PUROS no importan
//      módulos de plataforma (main/input/audio/hud/gl); TODO import de src/
//      es local relativo './x.js' (nada bare/absoluto — file:// sin
//      node_modules); package.json sin dependencias (ni jsdom ni stubs de
//      navegador — npm test corre puro Node). render.js cuenta como puro:
//      recibe el pipeline GL por parámetro (T3.6), sin DOM propio.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const srcDir = join(rootDir, 'src');

function collectFiles(dir, exts) {
  try {
    return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
      const abs = join(dir, entry.name);
      if (entry.isDirectory()) return collectFiles(abs, exts);
      return exts.some((e) => entry.name.endsWith(e)) ? [abs] : [];
    }).sort();
  } catch {
    return [];
  }
}

const srcFiles = collectFiles(srcDir, ['.js']);
// Referencias cruzadas: src + tests + tools (dist/ excluido: artefacto generado).
// Este propio archivo queda excluido: su lista KNOWN_DEAD son literales de
// contrato del ratchet, no consumidores (sino se auto-referenciarían y el
// ratchet nunca dispararía).
const SELF = join(rootDir, 'tests', 'integration', 'audit.test.mjs');
const refFiles = [
  ...collectFiles(srcDir, ['.js']),
  ...collectFiles(join(rootDir, 'tests'), ['.js', '.mjs']),
  ...collectFiles(join(rootDir, 'tools'), ['.js', '.mjs', '.sh']),
].filter((f) => f !== SELF);

// Dead-exports vigentes: lista vacía desde T6.2b (B2/B3 corregidos: eliminados
// randFloat, DOMAIN_R_MAX, DOMAIN_R_MIN, SHIP_MASS_KG). El ratchet sigue activo:
// un export muerto nuevo falla aquí y obliga a eliminarlo/cablearlo o declarar
// la excepción explícitamente.
const KNOWN_DEAD = [
  // Config física intacta: NT_LUT_N quedó sin consumidor runtime tras retirar
  // WebGL2/arr de gl.js (W2.4); se conserva por la regla de física intacta.
  'NT_LUT_N',
];

const wordCount = (text, name) => (text.match(new RegExp(`\\b${name}\\b`, 'g')) || []).length;

// Resuelve un import relativo a id POSIX dentro de src/ (physics/x.js, ...).
function pathFromSource(fromId, spec) {
  const parts = fromId.split('/');
  parts.pop();
  for (const seg of spec.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

export default function () {
  assert.ok(srcFiles.length >= 17, `src/ con los 17 módulos del bundle, encontrados: ${srcFiles.length}`);
  const refTexts = refFiles.map((f) => ({ f, text: readFileSync(f, 'utf8') }));

  // 1–4. Lint por archivo y por línea.
  for (const f of srcFiles) {
    const name = f.slice(srcDir.length + 1);
    const src = readFileSync(f, 'utf8');
    assert.ok(!src.includes('Math.random'), `${name}: Math.random prohibido en lógica (A3)`);
    for (const marker of ['TODO', 'FIXME', 'HACK', 'XXX', 'debugger']) {
      assert.ok(!src.includes(marker), `${name}: marcador '${marker}' sin resolver`);
    }
    for (const token of ['eval(', 'new Function', 'fetch(', 'XMLHttpRequest', 'import(']) {
      assert.ok(!src.includes(token), `${name}: '${token}' prohibido en runtime file:// (A8)`);
    }
    const lines = src.split('\n');
    for (let i = 0; i < lines.length; i += 1) {
      const m = /console\.(log|warn|info|debug|trace|error)\s*\(/.exec(lines[i]);
      if (m === null) continue;
      assert.equal(name, 'frontend/main.js', `${name}:${i + 1} console.${m[1]} fuera de frontend/main.js`);
      assert.equal(m[1], 'error', `${name}:${i + 1} solo console.error (señal del gate)`);
      assert.ok(
        lines[i].includes("console.error('main:") || lines[i].includes('console.error(`main:'),
        `${name}:${i + 1} console.error sin prefijo 'main:' (contrato browser-check)`,
      );
    }
  }

  // 5. Ratchet de dead-exports: export sin referencias externas ni uso interno.
  const dead = [];
  for (const f of srcFiles) {
    const src = readFileSync(f, 'utf8');
    const names = [...src.matchAll(/^export\s+(?:const|function|class)\s+([A-Za-z_][A-Za-z0-9_]*)/gm)]
      .map((m) => m[1]);
    for (const name of names) {
      let elsewhere = 0;
      for (const { f: g, text } of refTexts) {
        if (g !== f) elsewhere += wordCount(text, name);
      }
      // Muerto := cero referencias fuera del módulo + solo la declaración propia.
      if (elsewhere === 0 && wordCount(src, name) === 1) dead.push(name);
    }
  }
  assert.deepEqual(
    dead.sort(), [...KNOWN_DEAD].sort(),
    'ratchet dead-exports (bugs.md B2/B3): muertos nuevos → eliminarlos o cablearlos; '
    + 'corregidos → actualizar KNOWN_DEAD explícitamente',
  );

  // 6. T6.4 — Frontera de módulos por capas + cero dependencias.
  {
    // Capas: physics (puro, sin dependencias externas) <- render (GPU puro por
    // inyección; solo gl.js toca plataforma) <- frontend (DOM/audio/input).
    // physics nunca importa render/frontend; render nunca importa frontend.
    const LAYERS = new Set(['physics', 'render', 'frontend']);
    const PLATFORM = new Set([
      'render/gpu.js', 'frontend/main.js', 'frontend/input.js', 'frontend/audio.js', 'frontend/hud.js',
    ]);
    const fromRe = /\bimport\s+(?:[^;'"]*?)\bfrom\s*'([^']+)'/g;
    const bareRe = /\bimport\s*'([^']+)'/g;
    for (const f of srcFiles) {
      const name = f.slice(srcDir.length + 1).split('\\').join('/');
      const layer = name.split('/')[0];
      assert.ok(LAYERS.has(layer), `${name}: módulo fuera de physics/render/frontend`);
      const src = readFileSync(f, 'utf8');
      const specs = [...src.matchAll(fromRe), ...src.matchAll(bareRe)].map((m) => m[1]);
      for (const spec of specs) {
        assert.ok(
          spec.startsWith('./') || spec.startsWith('../'),
          `${name}: import '${spec}' no es local relativo (A8: file://, sin node_modules)`,
        );
        const target = pathFromSource(name, spec);
        assert.ok(
          PLATFORM.has(name) || !PLATFORM.has(target),
          `${name}: módulo puro importa '${target}' (plataforma) — viola A1`,
        );
        const tLayer = target.split('/')[0];
        if (layer === 'physics') {
          assert.equal(tLayer, 'physics', `${name}: physics importa '${target}' (capa prohibida)`);
        } else if (layer === 'render') {
          assert.ok(tLayer === 'render' || tLayer === 'physics',
            `${name}: render importa '${target}' (viola render↛frontend)`);
        }
      }
    }
    // Lint capa pura: módulos fuera de la allowlist de plataforma no tocan
    // DOM/WebGPU/WebGL (contrato heredado de gl.test, ahora por capas).
    const DOM_TOKENS = ['document', 'window', 'navigator', 'requestAnimationFrame', 'WebGL', 'WebGPU', 'HTMLElement'];
    for (const f of srcFiles) {
      const name = f.slice(srcDir.length + 1).split('\\').join('/');
      if (PLATFORM.has(name)) continue;
      const src = readFileSync(f, 'utf8');
      for (const tok of DOM_TOKENS) {
        assert.ok(!src.includes(tok), `${name}: módulo puro contiene token de plataforma '${tok}'`);
      }
    }
    // npm test sin jsdom ni stubs de navegador: cero dependencias en package.json.
    const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
    assert.deepEqual(pkg.dependencies ?? {}, {}, 'package.json sin dependencias de runtime');
    assert.deepEqual(pkg.devDependencies ?? {}, {}, 'package.json sin dependencias de dev');
  }
}