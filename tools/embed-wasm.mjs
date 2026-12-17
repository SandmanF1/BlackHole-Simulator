// Embebe dist/frontend.wasm en src/frontend/wasm_bytes.js (base64) para carga
// offline file:// sin fetch. Generado; no editar a mano.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const repo = dirname(dirname(fileURLToPath(import.meta.url)));
const wasm = readFileSync(join(repo, 'dist', 'frontend.wasm'));
const b64 = wasm.toString('base64');
const out = `// Generado por tools/build-wasm.sh + tools/embed-wasm.mjs. NO editar.\nexport const FRONTEND_WASM_B64 = '${b64}';\n`;
writeFileSync(join(repo, 'src', 'frontend', 'wasm_bytes.js'), out);
console.log(`embed-wasm: ${wasm.length} bytes -> ${out.length} chars base64`);
