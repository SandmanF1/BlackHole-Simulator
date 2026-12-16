# progress.md — BlackHole/Alone (refactor modular Web: Physics / Render WebGPU / Frontend WASM)

Bitácora activa compacta. Plan activo: `PLAN.md` (W0–W4). Plantilla preliminar Rust+WGPU pospuesta en `docs/plans/archive/2026-12-16-pre-web-refactor-*`.

## Estado actual (2026-12-16)
- **Baseline W0:** commit `baa1cdf`; `tests/oracle.mjs` → 12 casos (212 semillados), 0 fallos. Hash de los 25 archivos de `src/` guardado en la conversación de W0; `physics/*` debe quedar byte-idéntico tras W1.
- **Fase activa:** W1 — reorganización de `src/` en `physics/`, `render/`, `frontend/`.
- **Sin bloqueos.** Gate browser WebGPU headless verificado con Brave: flags `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-unsafe-swiftshader` (adapter swiftshader, device OK). El perfil debe existir (copiar `.browser-tmp/profile`); un perfil nuevo cuelga `--dump-dom` en headless.

## Lecciones clave
- Física intacta: mover archivos de `src/physics/` con `git mv` y verificar sha256 contra baseline; no editar su contenido.
- Frontera de capas en auditoría: `physics` no importa `render`/`frontend`; `render` no importa `frontend`.
- Gate browser: el perfil headless persistente evita el cuelgue de primer arranque; flags WebGPU SwiftShader permiten Dawn en software.
- Documentación: subagente en paralelo al cerrar cada hito; revisión solo al cerrar segmento.

## Próximos registros
Al cerrar cada tarea W*: cambio, verificación (comando/resultado) y lección nueva en 1–3 líneas.
