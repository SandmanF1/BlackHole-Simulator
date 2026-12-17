# progress.md — BlackHole/Alone (refactor modular Web: Physics / Render WebGPU / Frontend WASM)

Bitácora activa compacta. Plan activo: `PLAN.md` (W0–W4). Plantilla preliminar Rust+WGPU pospuesta en `docs/plans/archive/2026-12-16-pre-web-refactor-*`.

## Estado actual (2026-12-16)
- **Baseline W0:** commit `baa1cdf`; `tests/oracle.mjs` → 12 casos (212 semillados), 0 fallos. Hash de los 25 archivos de `src/` guardado en la conversación de W0; `physics/*` debe quedar byte-idéntico tras W1.
- **W1 completado:** `src/` reorganizado en `src/physics/` (13 archivos byte-idénticos al baseline), `src/render/` (4) y `src/frontend/` (8); bundle root `src` con ids por capa; auditoría con frontera `physics↛render↛frontend`; `./verify.sh` 30 suites + oráculo 12/212 verdes; gate browser 780×580 verde (misma baseline `frac=0.0401`).
- **W2 completado:** Render migrado a WebGPU/WGSL (`src/render/gpu.js`, `uniforms.js`, `wgsl.js`; `main.js` WebGPU async, 5 pasadas HDR, readback de sonda/captura); retirados `gl.js` y GLSL de runtime; `tests/gpu.test.mjs` + `wgsl.test.mjs` + `main.test.mjs` WebGPU. Gate headless vía CDP (`tools/cdp-probe.mjs`) con flags SwiftShader/Vulkan; 780×580 métricas idénticas a baseline (`frac=0.0401`, borde `[324,455]`, disco `0.5380`, spin ratio `3.58`, `data-shot` PNG real). 31 suites + oráculo 12/212 verdes; física 13/13 hash intacto.
- **Capas independientes (W2.5):** tests movidos a `tests/{physics,render,frontend,integration}/` (31 suites) con scripts `npm run test:<capa>`; frontera de edición/contratos documentada en `PLAN.md`.
- **W3 completado:** núcleo de frontend en Rust→wasm32 (`wasm/frontend/src/lib.rs`, ABI JSON `fw_alloc/fw_call`) compilado a `dist/frontend.wasm` (245 KB) + payload embebido offline `src/frontend/wasm_bytes.js`; `hooks`, `keymap`, `settings`, `panel` e `input` son shells que delegan en WASM; `tools/build-wasm.sh` reproducible (CARGO_TARGET_DIR fuera del path con `:`); `tests/frontend/wasm.test.mjs` valida integridad/desync/delegación; 32 suites (8 frontend) + oráculo verdes; gate browser 780×580 verde con WASM embebido.
- **Fase activa:** W4 — cierre, documentación HTML por subagente y verificación final completa.
- **Sin bloqueos.** Gate browser WebGPU headless verificado con Brave: flags `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-unsafe-swiftshader` (adapter swiftshader, device OK). El perfil debe existir (copiar `.browser-tmp/profile`); un perfil nuevo cuelga `--dump-dom` en headless.

## Lecciones clave
- Física intacta: mover archivos de `src/physics/` con `git mv` y verificar sha256 contra baseline; no editar su contenido.
- Frontera de capas en auditoría: `physics` no importa `render`/`frontend`; `render` no importa `frontend`.
- Gate browser: el perfil headless persistente evita el cuelgue de primer arranque; flags WebGPU SwiftShader permiten Dawn en software.
- Documentación: subagente en paralelo al cerrar cada hito; revisión solo al cerrar segmento.

## Próximos registros
Al cerrar cada tarea W*: cambio, verificación (comando/resultado) y lección nueva en 1–3 líneas.
