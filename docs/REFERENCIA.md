# Referencia técnica — BlackHole/Alone (refactor Web W0–W4)

> **Plan activo:** `PLAN.md` (W0–W4, refactor modular Web: Physics intacto / Render → WebGPU / Frontend → WASM). Documentos activos: `PLAN.md`, `AGENTS.md`, `progress.md`, `EXPANSIONS.md`. La plantilla preliminar Rust+WGPU y el historial pre-refactor quedan archivados en `docs/plans/archive/2026-12-16-pre-web-refactor-*` y `docs/plans/archive/2026-12-16-pre-refactor-*`.

Detalle de la estructura, comandos y contratos vigentes. Consultar solo el tramo necesario.

## Estructura
```text
index.html  package.json  verify.sh  PLAN.md  bugs.md  progress.md  AGENTS.md  EXPANSIONS.md
Documentación.html + Documentacion.html (symlink ASCII)   # docs v2, 100% offline file://
docs/  styles.css app.js changelog.js data-core.js data-nucleo-fisicas.js data-interface.js data-render-visuales.js REFERENCIA.md
src/physics/   # 13 módulos puros, contenido byte-idéntico al baseline W0
    config.js checks.js vec.js integrator.js rng.js state.js kerr.js gravity.js
    observables.js ship.js sim.js spectrum.js units.js
src/render/    # capa de render (4): camera.js gl.js render.js shaders.js
src/frontend/  # capa de plataforma/UI (8): audio.js hooks.js hud.js input.js
    keymap.js main.js panel.js settings.js
tools/bundle.mjs        # bundler propio ES→IIFE; default entry=src/frontend/main.js, root=src
tools/browser-check.sh  # gate headless; arg4 windowSize (780×580 / 1080p)
tools/shadow-edge.mjs   # borde de sombra analítico (criterio exacto de captura)
tools/ctx-gate.mjs      # gate de contexto/metadatos
tools/purge-docs.mjs + purge-map.json   # utilidad de purga de comentarios src→docs (T8.1)
dist/blackhole.js       # bundle generado, versionado (25 módulos, IDs physics/* render/* frontend/*)
tests/run.mjs oracle.mjs harness.mjs bench.mjs *.test.mjs   # 30 suites + oráculo 12/212 + bench
```

### Frontera de capas (contrato de auditoría)
- `physics/*` solo importa `physics/*`; `render/*` importa `render/*` y `physics/*`; `frontend/*` puede importar las tres capas.
- Única plataforma permitida: `render/gl.js` y `frontend/{main,input,audio,hud}.js`.
- Enforcedado por `tests/audit.test.mjs` (check 6: `LAYERS`, `PLATFORM`, imports relativos, cero `node_modules`).
- Bundle: `tools/bundle.mjs` sin argumentos genera `src/frontend/main.js → dist/blackhole.js` con root `src/`; `tests/bundle.test.mjs` pinea los 25 IDs por capa.

## Comandos
```bash
./verify.sh                    # tests (30 suites) + oráculo (12 casos/212 semillados) + gate browser
npm test                       # node tests/run.mjs
node tests/oracle.mjs          # doble replay canónico + sha256
npm run build                  # node tools/bundle.mjs → dist/blackhole.js
npm run bench                  # node tests/bench.mjs
node --check docs/*.js         # sintaxis de datos/scripts de documentación
bash tools/browser-check.sh    # gate headless (perfil .browser-tmp/profile)
```

## Plan activo (PLAN.md W0–W4)
- **W0** — Planificación y baseline (archivo de plantilla Rust+WGPU, snapshot/hash de físicas). Completado.
- **W1** — Reorganización modular `src/physics|render|frontend`, bundle y auditoría por capa. Completado en `762f488`.
- **W2** — Render WebGPU/WGSL (sustituir WebGL2/GLSL; `render/gpu.js`, shaders WGSL, readback y gate con SwiftShader). Siguiente fase.
- **W3** — Frontend a WebAssembly (`wasm/` → `dist/frontend.wasm`, shell JS delgado, sin lógica duplicada).
- **W4** — Cierre, limpieza de artefactos obsoletos y documentación final.

## Flags del gate browser (ver `progress.md`)
`--headless=new --disable-gpu --no-sandbox --disable-extensions --enable-unsafe-swiftshader --enable-logging=stderr --virtual-time-budget=N --user-data-dir=<perfil> --dump-dom`.
Para W2 se añaden `--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-unsafe-swiftshader`. Si el perfil `.browser-tmp/profile` no existe o está corrupto, copiarlo a `/tmp/opencode` antes de ejecutar (un perfil nuevo cuelga `--dump-dom` en headless).

Exit 0 solo si: sin errores de consola (cualquier `CONSOLE` en stderr — Brave loguea `console.error` como `INFO:CONSOLE`) + `data-ready="1"` + `data-glsl-log=""` + `data-probe="N"` en el canvas.

## Controles
Keybindings por defecto (editables en el panel F1; persistidos en `alone.keymap.v1`): WASD/Space/X = propulsores/abajo · flechas = cámara (modo libre; redundancia del ratón) · click = capturar ratón / Esc = soltar · Shift = freno · C = cámara (nave/libre; en libre la nave sale de la ecuación) · P = pausa · Enter = confirmar · R = reiniciar · 1–4 = presets de órbita · F = panel de física · O = overlays · L = lente sí/no · G = GR/newtoniana · E = export · M = mute · F1 = panel de control (Controles/Instrucciones/Parámetros) · Esc cierra panel. Selector de masa en HUD (click cicla `MASS_PRESETS`, solo display). Parámetros del panel (`alone.settings.v1`): Schwarzschild/Kerr + spin a*, masa de display, calidad (pasos/SSAA). (F12 = fotografía era T7.2 del Hito 7: OMITIDO.)

## Documentación técnica (HTML v2, desde T8.1)
- Punto de entrada `Documentación.html` (+ symlink ASCII `Documentacion.html`); datos en `docs/data-*.js` (`window.DOC_SITE` / `window.DOC_CHANGELOG`), renderer genérico `docs/app.js` con `window.DOC_VERIFY()`. 100% offline `file://`: cero fetch/CDN/build.
- Secciones temáticas: `sec-nucleo-fisicas` (data-nucleo-fisicas.js, 61 ítems), `sec-interface` (data-interface.js, 23 ítems), `sec-render-visuales` (data-render-visuales.js, 20 ítems); data-core.js conserva meta/navGroups/overview/catálogo (`sections: []`). Cada item lleva `source: { file, lines, symbols }` con rutas de la estructura vigente `src/<capa>/<módulo>.js` (líneas ORIGINALES previas a la purga en módulos legacy; ítems nuevos verificados contra el archivo actual). Orden de carga en `Documentación.html`: changelog → data-core → data-nucleo-fisicas → data-interface → data-render-visuales → app.js.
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
