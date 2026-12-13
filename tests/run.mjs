// Runner de tests: descubre tests/*.test.mjs en orden alfabético.
// Cada suite puede exportar default (función sync/async) que lanza ante fallo.
// Exit 0 solo si todas pasan; cualquier error (import o ejecución) cuenta como fallo.
import { readdir } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const testsDir = dirname(fileURLToPath(import.meta.url));
const files = (await readdir(testsDir)).filter((f) => f.endsWith('.test.mjs')).sort();

let failed = 0;
for (const f of files) {
  try {
    const mod = await import(pathToFileURL(join(testsDir, f)).href);
    if (typeof mod.default === 'function') await mod.default();
    console.log(`ok   ${f}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${f}\n${(err && err.stack) || err}`);
  }
}
console.log(`tests: ${files.length} suites, ${failed} fallos`);
process.exit(failed === 0 ? 0 : 1);
