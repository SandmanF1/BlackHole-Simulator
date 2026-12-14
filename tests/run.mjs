// Runner de tests: descubre tests/*.test.mjs en orden alfabético.
// Dos estilos de suite, AMBOS obligatorios (exit 0 solo si todas pasan):
//   - default export: función (sync/async) que lanza ante fallo → invocada directa.
//   - estilo node:test (test() sin default) → delegado a `node --test <archivo>`
//     (exit ≠ 0 del runner = fallo de la suite; se trasan las últimas líneas).
// Detección de estilo por texto (export default a inicio de línea) SIN importar
// primero: importar un archivo node:test en el proceso padre registra tests que
// no completan antes del process.exit — agujero de enforcement observado en
// T4.2 (bugs.md #S12); el spawn aislado lo cierra.
// Exit 0 solo si todas pasan; cualquier error (import, ejecución o runner)
// cuenta como fallo. Nunca `|| true`.
import { readdir, readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const testsDir = dirname(fileURLToPath(import.meta.url));
const files = (await readdir(testsDir)).filter((f) => f.endsWith('.test.mjs')).sort();

const DEFAULT_RE = /^export\s+default\b/m;

let failed = 0;
for (const f of files) {
  const abs = join(testsDir, f);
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
    console.log(`ok   ${f}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${f}\n${(err && err.stack) || err}`);
  }
}
console.log(`tests: ${files.length} suites, ${failed} fallos`);
process.exit(failed === 0 ? 0 : 1);