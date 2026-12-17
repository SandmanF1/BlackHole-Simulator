// Runner de tests: descubre tests/**/*.test.mjs (por capa: physics, render,
// frontend, integration) en orden alfabético. Uso opcional:
//   node tests/run.mjs [physics|render|frontend|integration]  (suite de una capa)
// Dos estilos de suite, AMBOS obligatorios (exit 0 solo si todas pasan):
//   - default export: función (sync/async) → invocada directa y awaited.
//   - estilo node:test (sin default) → `node --test <archivo>` en spawn aislado.
// Exit 0 solo si todas pasan; cualquier error cuenta como fallo. Nunca `|| true`.
import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, dirname, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const testsDir = dirname(fileURLToPath(import.meta.url));
const layer = process.argv[2] ?? null;
if (layer !== null && !['physics', 'render', 'frontend', 'integration'].includes(layer)) {
  console.error(`run: capa desconocida '${layer}' (physics|render|frontend|integration)`);
  process.exit(2);
}

async function collect(dir, rel = '') {
  const entries = await readdir(join(dir, rel), { withFileTypes: true });
  const out = [];
  for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) out.push(...await collect(dir, r));
    else if (e.name.endsWith('.test.mjs')) out.push(r.split(sep).join('/'));
  }
  return out;
}

const all = await collect(testsDir);
const files = all.filter((f) => layer === null || f.startsWith(`${layer}/`)).sort();
const DEFAULT_RE = /^export\s+default\b/m;

let failed = 0;
for (const rel of files) {
  const abs = join(testsDir, rel);
  try {
    const src = await readFile(abs, 'utf8');
    if (DEFAULT_RE.test(src)) {
      const mod = await import(pathToFileURL(abs).href);
      if (typeof mod.default !== 'function') {
        throw new Error('declara export default pero no es función');
      }
      await mod.default();
    } else {
      const res = spawnSync(process.execPath, ['--test', abs], { encoding: 'utf8' });
      if (res.status !== 0) {
        const tail = `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim().split('\n').slice(-15).join('\n');
        throw new Error(`node --test exit ${res.status}\n${tail}`);
      }
    }
    console.log(`ok   ${rel}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${rel}\n${(err && err.stack) || err}`);
  }
}
console.log(`tests: ${files.length} suites, ${failed} fallos${layer ? ` [${layer}]` : ''}`);
process.exit(failed === 0 ? 0 : 1);
