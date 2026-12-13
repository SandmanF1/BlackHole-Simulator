// Bundler stub (T0.1): copia src/main.js -> dist/blackhole.js.
// El bundler real (grafo ES -> IIFE clásico) llega en T4.5/T4.6.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const src = join(root, 'src', 'main.js');
const outDir = join(root, 'dist');
const out = join(outDir, 'blackhole.js');

mkdirSync(outDir, { recursive: true });
writeFileSync(out, readFileSync(src, 'utf8'), 'utf8');
console.log(`bundle stub: ${src} -> ${out}`);
