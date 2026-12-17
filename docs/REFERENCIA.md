# Referencia técnica — BlackHole/Alone (refactor Web W0–W4)

> **Plan activo:** `PLAN.md` (W0–W4, refactor modular Web: Physics intacto / Render WebGPU / Frontend WASM). Documentos activos: `PLAN.md`, `AGENTS.md`, `progress.md`, `EXPANSIONS.md`. La plantilla preliminar Rust+WGPU y el historial pre-refactor quedan archivados en `docs/plans/archive/2026-12-16-pre-web-refactor-*` y `docs/plans/archive/2026-12-16-pre-refactor-*`.

Detalle de la estructura, comandos y contratos vigentes. Consultar solo el tramo necesario.

## Estructura
```text
index.html  abrir.sh  package.json  verify.sh  PLAN.md  bugs.md  progress.md  AGENTS.md  EXPANSIONS.md
abrir.sh               # lanzador local: abre index.html en Brave/Chromium con WebGPU (Vulkan) habilitado
Documentación.html + Documentacion.html (symlink ASCII)   # docs v2, 100% offline file://
docs/  styles.css app.js changelog.js data-core.js data-nucleo-fisicas.js data-interface.js data-render-visuales.js REFERENCIA.md
src/physics/   # 13 módulos puros, contenido byte-idéntico al baseline W0
    config.js checks.js vec.js integrator.js rng.js state.js kerr.js gravity.js
    observables.js ship.js sim.js spectrum.js units.js
src/render/    # capa de render (6): camera.js gpu.js render.js uniforms.js wgsl.js
               #   shaders.js = mirrors JS float64 de referencia (solo tests; no entra al bundle)
src/frontend/  # capa de plataforma/UI (10): audio.js hooks.js hud.js input.js keymap.js
               #   main.js panel.js settings.js + wasm.js (loader) + wasm_bytes.js (payload base64 embebido)
               #   shells WASM: hooks/keymap/settings/panel/input; shell DOM/WebGPU/WebAudio: main/hud/audio
wasm/frontend/ # núcleo Rust→wasm32 (W3): Cargo.toml Cargo.lock src/lib.rs (913 líneas)
               #   ABI fw_alloc/fw_call JSON: hooks.parse, keymap.*, settings.*, panel.*, input.*
tools/build-wasm.sh    # cargo build --release --target wasm32-unknown-unknown + copia dist/frontend.wasm
tools/embed-wasm.mjs   # base64 dist/frontend.wasm → src/frontend/wasm_bytes.js (offline file://)
tools/bundle.mjs        # bundler propio ES→IIFE; default entry=src/frontend/main.js, root=src
tools/browser-check.sh  # gate headless WebGPU; arg4 windowSize (780×580 / 1080p)
tools/cdp-probe.mjs     # gate CDP: espera data-ready (WebGPU async) + flags SwiftShader/Vulkan
tools/shadow-edge.mjs   # borde de sombra analítico (criterio exacto de captura)
tools/ctx-gate.mjs      # gate de contexto/metadatos
tools/purge-docs.mjs + purge-map.json   # utilidad de purga de comentarios src→docs (T8.1)
dist/blackhole.js       # bundle generado, versionado (28 módulos, IDs physics/* render/* frontend/*)
dist/frontend.wasm      # binario WASM generado por build:wasm (~245 235 bytes, 0 imports), versionado
tests/run.mjs oracle.mjs harness.mjs bench.mjs
tests/physics/ (16 suites) render/ (5: camera gpu render shaders wgsl)
tests/frontend/ (8: audio hooks hud input keymap panel settings wasm)
tests/integration/ (3: audit bundle main)   # 32 suites + oráculo 12/212 + bench
```

### Frontera de capas (contrato de auditoría)
- `physics/*` solo importa `physics/*`; `render/*` importa `render/*` y `physics/*`; `frontend/*` puede importar las tres capas.
- Única plataforma permitida: `render/gpu.js` (WebGPU) y `frontend/{main,input,audio,hud}.js`.
- Enforcedado por `tests/integration/audit.test.mjs` (check 6: `LAYERS`, `PLATFORM`, imports relativos, lint DOM/WebGPU/WebGL fuera de allowlist, cero `node_modules`).
- Bundle: `tools/bundle.mjs` sin argumentos genera `src/frontend/main.js → dist/blackhole.js` con root `src/`; `tests/integration/bundle.test.mjs` pinea los 28 IDs por capa (13 physics + 5 render + 10 frontend, incluidos `frontend/wasm.js` y `frontend/wasm_bytes.js`; `render/shaders.js` no entra: mirrors de test).
- Contrato de edición independiente (W2.5): un agente de capa solo edita `src/<capa>/**` y `tests/<capa>/**`; los compartidos (`PLAN.md`, `progress.md`, `AGENTS.md`, `docs/`, `package.json`, `verify.sh`, `tools/bundle.mjs`, `tools/cdp-probe.mjs`, `tests/run.mjs`, `tests/oracle.mjs`, `tests/harness.mjs`, `tests/fixtures/`, `tests/integration/**`) son contrato de integración.

## Comandos
```bash
./verify.sh                    # tests (32 suites) + oráculo (12 casos/212 semillados)
npm test                       # node tests/run.mjs (todas las capas)
npm run test:physics           # node tests/run.mjs physics  (idem render|frontend|integration)
node tests/oracle.mjs          # doble replay canónico + sha256
npm run build                  # bash tools/build-wasm.sh && node tools/bundle.mjs (WASM + bundle 28 módulos)
npm run build:wasm             # solo Rust→wasm32 → dist/frontend.wasm + src/frontend/wasm_bytes.js
npm run build:bundle           # solo node tools/bundle.mjs → dist/blackhole.js (28 módulos)
npm run bench                  # node tests/bench.mjs
node --check docs/*.js         # sintaxis de datos/scripts de documentación
bash tools/browser-check.sh    # gate headless WebGPU (CDP + SwiftShader/Vulkan), 780×580 o 1080p
```

## Plan activo (PLAN.md W0–W4 · completado)
- **W0** — Planificación y baseline (archivo de plantilla Rust+WGPU, snapshot/hash de físicas). Completado.
- **W1** — Reorganización modular `src/physics|render|frontend`, bundle y auditoría por capa. Completado en `762f488`.
- **W2** — Render a WebGPU/WGSL: `render/gpu.js` (contexto/device, pipelines, bind groups, targets `rgba16float`, readback), `render/uniforms.js` (layout WGSL puro), `render/wgsl.js` (escena/disco/estrellas/nebulosa/captura + bright/blur/compose HDR), `frontend/main.js` async con 5 pasadas HDR y readback de sonda/captura; retirados `render/gl.js` y GLSL de runtime; `render/shaders.js` conserva mirrors JS float64; gate con `tools/cdp-probe.mjs` y atributo `data-wgsl-log`. Completado en `a07d78c`.
- **W2.5** — Capas independientes: tests por capa (16/5/7/3), scripts `test:<capa>` y contrato de edición paralela. Completado en `5d90536`.
- **W3** — Frontend a WebAssembly: `wasm/frontend/src/lib.rs` (Rust→wasm32, ABI JSON `fw_call`, ops `hooks.parse`, `keymap.*`, `settings.*`, `panel.*`, `input.*`), `tools/build-wasm.sh` + `tools/embed-wasm.mjs` → `dist/frontend.wasm` (~245 KB, 0 imports) + payload offline `src/frontend/wasm_bytes.js`, loader `src/frontend/wasm.js` (`fwCall`/`deepFreeze`), shells `hooks/keymap/settings/panel/input.js`, `tests/frontend/wasm.test.mjs`; bundle 28 módulos y 32 suites. Completado en `d44beea`.
- **W4** — Cierre y documentación: docs HTML v2 y `REFERENCIA.md` sincronizados con W3/estado final; verificación completa (32 suites + oráculo 12/212, gates 780×580 y 1920×1080, física 13/13 hash intacto, `node --check` + `DOC_VERIFY()`). Completado 2026-12-16.

## Gate browser WebGPU (ver `tools/cdp-probe.mjs` y `progress.md`)
- `tools/cdp-probe.mjs` lanza Brave/Chromium headless vía CDP (`--remote-debugging-port=0`), espera `data-ready` en `#screen` (WebGPU es async; `--dump-dom` con `--virtual-time-budget` puede salir antes del frame) y vuelca DOM + consola/stderr.
- Flags WebGPU en software: `--headless=new --no-sandbox --disable-extensions --enable-unsafe-swiftshader --enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --use-angle=swiftshader --enable-features=Vulkan,UseSkiaRenderer`.
- Si el perfil persistente `.browser-tmp/profile` falta o está corrupto, copiarlo a `/tmp/opencode` antes de ejecutar (un perfil nuevo cuelga el arranque headless).
- Exit 0 solo si: sin errores de consola (`"main:`, `Uncaught`, `FATAL:` en stderr) + `data-ready="1"` + `data-wgsl-log=""` (sustituye a `data-glsl-log`) + `data-probe="N"` en el canvas, con las métricas de sombra/disco/spin dentro de rango.
- Paridad W2/W3 (780×580 y 1920×1080, SwiftShader/Vulkan): sombra `frac=0.0401/0.0347`, borde `[324,455]` ≈ analítico ±3 px, disco ≈`0.538/0.515`, spin ratio L/R `3.58/3.54`, `data-shot` PNG real y 0 errores de consola; default a*=0 bit-idéntico al baseline y física 13/13 con hash intacto.

## Controles
Keybindings por defecto (editables en el panel F1; persistidos en `alone.keymap.v1`): WASD/Space/X = propulsores/abajo · flechas = cámara (modo libre; redundancia del ratón) · click = capturar ratón / Esc = soltar · Shift = freno · C = cámara (nave/libre; en libre la nave sale de la ecuación) · P = pausa · Enter = confirmar · R = reiniciar · 1–4 = presets de órbita · F = panel de física · O = overlays · L = lente sí/no · G = GR/newtoniana · E = export · M = mute · F1 = panel de control (Controles/Instrucciones/Parámetros) · Esc cierra panel. Selector de masa en HUD (click cicla `MASS_PRESETS`, solo display). Parámetros del panel (`alone.settings.v1`): Schwarzschild/Kerr + spin a*, masa de display, calidad (pasos/SSAA). (F12 = fotografía era T7.2 del Hito 7: OMITIDO.)

## Documentación técnica (HTML v2, desde T8.1)
- Punto de entrada `Documentación.html` (+ symlink ASCII `Documentacion.html`); datos en `docs/data-*.js` (`window.DOC_SITE` / `window.DOC_CHANGELOG`), renderer genérico `docs/app.js` con `window.DOC_VERIFY()`. 100% offline `file://`: cero fetch/CDN/build.
- Secciones temáticas: `sec-nucleo-fisicas` (data-nucleo-fisicas.js, 62 ítems), `sec-interface` (data-interface.js, 28 ítems), `sec-render-visuales` (data-render-visuales.js, 25 ítems); data-core.js conserva meta/navGroups/overview/catálogo (`sections: []`). Cada item lleva `source: { file, lines, symbols }` con rutas de la estructura vigente `src/<capa>/<módulo>.js`, `wasm/frontend/src/lib.rs` o `tools/*` (ítems nuevos y actualizados en W2/W2.5/W3 verificados contra el archivo actual; los históricos retirados `gl-module` y `plat-main-glsl` no llevan `source` y están etiquetados como retirados). Orden de carga en `Documentación.html`: changelog → data-core → data-nucleo-fisicas → data-interface → data-render-visuales → app.js.
- Ítems W2/W2.5/W3: `gpu-module`, `uniforms-module`, `wgsl-module`, `shaders-module` (mirrors JS float64), `plat-main-webgpu`, `tst-cdp-gate`, `gen-w25-layers`; W3: `wasm-core-module` (wasm/frontend/src/lib.rs), `wasm-loader` (src/frontend/wasm.js), `wasm-build` (tools/build-wasm.sh + embed-wasm.mjs), `wasm-shells` (hooks/keymap/settings/panel/input.js), `tst-wasm` (tests/frontend/wasm.test.mjs); changelog `chg-w2` (`a07d78c`), `chg-w25` (`5d90536`) y `chg-w3` (`d44beea`).
- Purga de comentarios (Hito 8, T8.1a–i): el detalle técnico vive en docs; en `src/` solo títulos cortos. Flujo: curar `tools/purge-map.json` (move con título / keep / drop) → `node tools/purge-docs.mjs apply --file <src>` → registrar cada título nuevo como `keep` con su texto real (indentación incluida) y retirar las entradas move → `node tools/purge-docs.mjs check` (exit 0, 0 huérfanos) → `node tools/bundle.mjs` → `./verify.sh` → gate Brave sobre `file://…/Documentación.html#<sec>` sin errores de consola.
- Antes de cerrar cambios de docs: `node --check docs/*.js` + `window.DOC_VERIFY()` (0 ids duplicados, 0 refs rotas related/changelog, 0 viewIds/grupos huérfanos) + carga `file://` sin errores de consola.

## Especificación física (anclas de tests)
Unidades geométricas G=c=1, `M` default 1 → `r_s = 2M`.
- **Fotones (null):** `b² = |r⃗×d|²`, `a⃗ = −3M·b²·r⃗/r⁵`. Deflexión débil `α ≈ 4M/b`; captura en `b_crit = √27·M`; esfera de fotones inestable en `r = 3M`.
- **Nave (temporal, plano ecuatorial):** `L = |r⃗×v⃗|`, `a⃗ = (−M/r² + L²/r³ − 3M·L²/r⁴)·r̂`. Preceso `Δφ ≈ 6πM/(a(1−e²))`; ISCO circular en `r = 6M` (estable fuera, inestable dentro); caída desde reposo contra integral cicloidal/`τ(r)` cerrada.
- **Observables:** `1+z = 1/√(1−r_s/r_emit)`; dilatación estática `√(1−r_s/r)`; marea `~2M/r³`.
- **Display:** `src/physics/units.js` es la única fuente de conversión (px, km, proper time).

## Oráculo — detalle
- Serialización canónica: claves ordenadas, números exactos, `-0`→`0`, `NaN` aborta; excluir solo lo visual (cámara).
- Invariantes: sin NaN/Infinity, `r ≥ 0`, conservación de `L`/`Ẽ` sin empuje, captura idempotente (evento 1×), sin entidades muertas residuales, paso determinista.
- Sabotajes bilaterales **solo en copia `tmp-sabotage/` dentro del repo** (restricción del usuario: prohibido salir de la carpeta del proyecto), borrada tras la prueba.
