// Bundler real ES → IIFE clásico (T4.5). Resuelve el grafo estático de imports
// desde una entrada (sólo imports nombrados, spec relativa) y emite UN script
// clásico determinista, sin eval: cada módulo se convierte en una factory
// registrada en un mini-registro runtime (__req(id) memoizado). Los ids de
// módulo son rutas POSIX relativas a root; los imports se reescriben en build
// time a __req('<id>') resuelto.
//
// Transformaciones por módulo:
//   - `import { a, b } from './x.js';`  →  `const { a, b } = __req('<id>');`
//   - `import { a as c } from './x.js';`  →  `const { a: c } = __req('<id>');`
//   - `export const|let|var|function|class|async function N`  →  se quita `export` y se
//     añade `__exports.N = N;` al final de la factory.
// Formas no soportadas abortan con mensaje explícito (export default/*/{ },
// import con namespace/default/efecto lateral, spec bare).
//
// Límite conocido: análisis regex (sin parser) — suficiente para el estilo de
// este repo; un comentario con el patrón exacto `import ...` o `export ...`
// al inicio de línea puede falsa-positivar. El bundle se recompila y se
// verifica con el gate browser en cada corrida.
//
// Uso CLI: node tools/bundle.mjs [entrada] [salida]
//   default: src/frontend/main.js → dist/blackhole.js  (contrato del gate browser).
import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = dirname(dirname(fileURLToPath(import.meta.url)));

// Imports nombrados (una o varias líneas) y declaraciones export simples.
const IMPORT_RE = /import\s*\{([\s\S]*?)\}\s*from\s*['"]([^'"]+)['"]\s*;?/g;
const EXPORT_DECL_RE = /^([ \t]*)export\s+(async\s+function|const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm;

const toId = (rootDir, absPath) => relative(rootDir, absPath).split(sep).join('/');

// Analiza un módulo: valida formas soportadas, resuelve sus deps (archivo
// existente, spec relativa) y devuelve el código transformado + exports.
function parseModule(src, file, rootDir) {
  const id = toId(rootDir, file);
  if (/^[ \t]*export\s+(default|\*|\{)/m.test(src)) {
    throw new Error(`bundle: forma de export no soportada en ${id} (sólo exports nombrados)`);
  }
  if (/^[ \t]*import\s+(?!\{)/m.test(src)) {
    throw new Error(`bundle: forma de import no soportada en ${id} (sólo imports nombrados)`);
  }
  const deps = [];
  let code = src.replace(IMPORT_RE, (_match, names, spec) => {
    if (!spec.startsWith('./') && !spec.startsWith('../')) {
      throw new Error(`bundle: spec bare '${spec}' en ${id} (sólo relativas './' o '../')`);
    }
    const abs = resolve(dirname(file), spec);
    let st = null;
    try { st = statSync(abs); } catch { st = null; }
    if (st === null || !st.isFile()) {
      throw new Error(`bundle: archivo inexistente: ${abs} (importado desde ${id})`);
    }
    const depId = toId(rootDir, abs);
    deps.push({ abs, id: depId });
    // Nombres normalizados: `X` se conserva; `X as Y` → `X: Y` (alias de
    // destructuring). Cualquier otra forma aborta con mensaje explícito.
    const normNames = names
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0)
      .map((s) => {
        const alias = s.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
        if (alias) return `${alias[1]}: ${alias[2]}`;
        if (/^[A-Za-z_$][\w$]*$/.test(s)) return s;
        throw new Error(`bundle: forma de import no soportada en ${id}: '${s}'`);
      })
      .join(', ');
    return `const {${normNames}} = __req('${depId}');`;
  });
  const exports = [];
  code = code.replace(EXPORT_DECL_RE, (_m, ws, kw, name) => {
    exports.push(name);
    return `${ws}${kw} ${name}`;
  });
  if (/^[ \t]*export\b/m.test(code)) {
    throw new Error(`bundle: forma de export no soportada en ${id} (export residual)`);
  }
  return { id, code, exports, deps };
}

// Construye el bundle como string. { entry, root } — root default: dir de entry.
// Orden de emisión: post-orden DFS desde la entrada (dependientes primero);
// misma entrada → mismos bytes (sin timestamps ni aleatoriedad).
export function buildBundle({ entry, root = dirname(entry) }) {
  const rootDir = resolve(root);
  const entryAbs = resolve(entry);
  const order = [];
  const sources = new Map();
  const visited = new Set();
  const stack = []; // ruta actual para el mensaje de ciclo

  const walk = (file) => {
    const abs = resolve(file);
    const id = toId(rootDir, abs);
    if (visited.has(id)) return;
    const cycleAt = stack.indexOf(id);
    if (cycleAt !== -1) {
      const path = [...stack.slice(cycleAt), id].join(' -> ');
      throw new Error(`bundle: ciclo de imports: ${path}`);
    }
    let src;
    try {
      src = readFileSync(abs, 'utf8');
    } catch {
      throw new Error(`bundle: archivo inexistente: ${abs}${stack.length > 0 ? ` (importado desde ${stack.at(-1)})` : ''}`);
    }
    const parsed = parseModule(src, abs, rootDir);
    stack.push(id);
    for (const dep of parsed.deps) walk(dep.abs);
    stack.pop();
    visited.add(id);
    order.push(id);
    sources.set(id, parsed);
  };
  walk(entryAbs);

  const indent = (text, pad) => text.split('\n').map((l) => (l.length > 0 ? pad + l : l)).join('\n');
  const parts = [];
  parts.push('// dist/blackhole.js — generado por tools/bundle.mjs (T4.5). NO editar.');
  parts.push(`// Entrada: ${toId(rootDir, entryAbs)} — ${order.length} módulo(s), orden topológico (dependientes primero).`);
  parts.push('(function () {');
  parts.push('  var __modules = Object.create(null);');
  parts.push('  var __cache = Object.create(null);');
  parts.push('  function __req(id) {');
  parts.push('    if (Object.prototype.hasOwnProperty.call(__cache, id)) return __cache[id];');
  parts.push('    var factory = __modules[id];');
  parts.push('    if (typeof factory !== "function") throw new Error("bundle: modulo no definido: " + id);');
  parts.push('    var mod = Object.create(null);');
  parts.push('    __cache[id] = mod;');
  parts.push('    factory(__req, mod);');
  parts.push('    return mod;');
  parts.push('  }');
  for (const id of order) {
    const { code, exports } = sources.get(id);
    parts.push(`  __modules[${JSON.stringify(id)}] = function (__req, __exports) {`);
    parts.push('    "use strict";');
    parts.push(indent(code, '    '));
    for (const name of exports) {
      parts.push(`    __exports[${JSON.stringify(name)}] = ${name};`);
    }
    parts.push('  };');
  }
  parts.push(`  __req(${JSON.stringify(toId(rootDir, entryAbs))});`);
  parts.push('})();');
  return `${parts.join('\n')}\n`;
}

// CLI: node tools/bundle.mjs [entrada] [salida] — contrato del gate browser:
// sin argumentos, src/frontend/main.js → dist/blackhole.js (root de ids: src/).
const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const explicitEntry = process.argv[2] !== undefined;
  const entry = resolve(process.argv[2] ?? join(REPO, 'src', 'frontend', 'main.js'));
  const out = resolve(process.argv[3] ?? join(REPO, 'dist', 'blackhole.js'));
  // Default del repo: ids relativos a src/ (physics/*, render/*, frontend/*).
  // Con entrada explícita (fixtures/CLI manual) se conserva el root de la entrada.
  const root = explicitEntry ? dirname(entry) : join(REPO, 'src');
  const code = buildBundle({ entry, root });
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, code, 'utf8');
  const count = (code.match(/__modules\["/g) ?? []).length;
  console.log(`bundle: ${entry} -> ${out} (${count} módulos)`);
}
