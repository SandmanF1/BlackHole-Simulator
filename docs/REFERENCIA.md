# Referencia técnica — BlackHole/Alone (prototipo legacy archivado)

> **Documento histórico del prototipo anterior.** No es la guía activa del refactor Rust + WGPU; la planificación activa está en `PLAN.md`, `AGENTS.md`, `progress.md` y `EXPANSIONS.md`. Consultar solo si se porta una fórmula/decisión concreta.

Detalle de la implementación anterior. Consultar solo cuando la tarea lo requiera.

## Estructura
```text
index.html  package.json  verify.sh  PLAN.md  bugs.md  progress.md  AGENTS.md  EXPANSIONS.md
Documentación.html + Documentacion.html (symlink ASCII)   # docs v2, 100% offline file://
docs/  styles.css app.js changelog.js data-core.js data-nucleo-fisicas.js data-interface.js data-render-visuales.js REFERENCIA.md
tools/bundle.mjs        # bundler propio ES→IIFE (real desde T4.5/T4.6)
tools/browser-check.sh  # gate headless (T3.2); arg4 windowSize (gate 1080p desde T6.5)
tools/shadow-edge.mjs   # borde de sombra analítico (criterio exacto de captura, T3.5/S10)
tools/purge-docs.mjs + purge-map.json   # purga de comentarios src→docs (T8.1): scan/check/apply
dist/blackhole.js       # bundle generado, versionado
src/config.js units.js rng.js state.js gravity.js integrator.js observables.js
    checks.js vec.js ship.js sim.js kerr.js spectrum.js keymap.js settings.js panel.js
    # capa PURA (física/sim/Kerr/disco espectral/UI pura); checks = aserciones compartidas (B4/T6.2c),
    # vec = álgebra vectorial única (B5/T6.2d); panel/spectrum/keymap/settings sin DOM
src/shaders.js camera.js audio.js hooks.js   # GLSL canónico puro, cámara pura, audio con guard, parseo de hooks
src/input.js gl.js render.js hud.js main.js   # capa DOM/plataforma (input y hooks son puras/testables)
tests/run.mjs oracle.mjs harness.mjs bench.mjs *.test.mjs   # 30 suites + oráculo 12/212 + bench
```

## Flags del gate browser (ver `progress.md`)
`--headless=new --disable-gpu --no-sandbox --disable-extensions --enable-unsafe-swiftshader --enable-logging=stderr --virtual-time-budget=N --user-data-dir=<repo>/.browser-tmp/profile --dump-dom`.

Exit 0 solo si: sin errores de consola (cualquier `CONSOLE` en stderr — Brave loguea `console.error` como `INFO:CONSOLE`) + `data-ready="1"` + `data-glsl-log=""` + `data-probe="N"` en el canvas.

## Controles
Keybindings por defecto (editables en el panel F1; persistidos en `alone.keymap.v1`): WASD/Space/X = propulsores/abajo · flechas = cámara (modo libre; redundancia del ratón) · click = capturar ratón / Esc = soltar · Shift = freno · C = cámara (nave/libre; en libre la nave sale de la ecuación) · P = pausa · Enter = confirmar · R = reiniciar · 1–4 = presets de órbita · F = panel de física · O = overlays · L = lente sí/no · G = GR/newtoniana · E = export · M = mute · F1 = panel de control (Controles/Instrucciones/Parámetros) · Esc cierra panel. Selector de masa en HUD (click cicla `MASS_PRESETS`, solo display). Parámetros del panel (`alone.settings.v1`): Schwarzschild/Kerr + spin a*, masa de display, calidad (pasos/SSAA). (F12 = fotografía era T7.2 del Hito 7: OMITIDO.)

## Documentación técnica (HTML v2, desde T8.1)
- Punto de entrada `Documentación.html` (+ symlink ASCII `Documentacion.html`); datos en `docs/data-*.js` (`window.DOC_SITE` / `window.DOC_CHANGELOG`), renderer genérico `docs/app.js` con `window.DOC_VERIFY()`. 100% offline `file://`: cero fetch/CDN/build.
- Secciones temáticas (2026-12-16 pre-refactor, 103 ítems migrados 1:1): `sec-nucleo-fisicas` (data-nucleo-fisicas.js), `sec-interface` (data-interface.js), `sec-render-visuales` (data-render-visuales.js); data-core.js conserva meta/navGroups/overview/catálogo (`sections: []`). Cada item lleva `source: { file, lines, symbols }` a **líneas ORIGINALES** previas a la purga (localizador unívoco). Orden de carga en `Documentación.html`: changelog → data-core → data-nucleo-fisicas → data-interface → data-render-visuales → app.js.
- Purga de comentarios (Hito 8, T8.1a–i): el detalle técnico vive en docs; en `src/` solo títulos cortos. Flujo: curar `tools/purge-map.json` (move con título / keep / drop) → `node tools/purge-docs.mjs apply --file <src>` → registrar cada título nuevo como `keep` con su texto real (indentación incluida) y retirar las entradas move → `node tools/purge-docs.mjs check` (exit 0, 0 huérfanos) → `node tools/bundle.mjs` → `./verify.sh` → gate Brave sobre `file://…/Documentación.html#<sec>` sin errores de consola.
- Antes de cerrar cambios de docs: `node --check docs/*.js` + DOC_VERIFY-equivalente (0 ids duplicados, 0 refs rotas related/changelog, 0 viewIds/grupos huérfanos).

## Especificación física (anclas de tests)
Unidades geométricas G=c=1, `M` default 1 → `r_s = 2M`.
- **Fotones (null):** `b² = |r⃗×d|²`, `a⃗ = −3M·b²·r⃗/r⁵`. Deflexión débil `α ≈ 4M/b`; captura en `b_crit = √27·M`; esfera de fotones inestable en `r = 3M`.
- **Nave (temporal, plano ecuatorial):** `L = |r⃗×v⃗|`, `a⃗ = (−M/r² + L²/r³ − 3M·L²/r⁴)·r̂`. Preceso `Δφ ≈ 6πM/(a(1−e²))`; ISCO circular en `r = 6M` (estable fuera, inestable dentro); caída desde reposo contra integral cicloidal/`τ(r)` cerrada.
- **Observables:** `1+z = 1/√(1−r_s/r_emit)`; dilatación estática `√(1−r_s/r)`; marea `~2M/r³`.
- **Display:** `src/units.js` es la única fuente de conversión (px, km, proper time).

## Oráculo — detalle
- Serialización canónica: claves ordenadas, números exactos, `-0`→`0`, `NaN` aborta; excluir solo lo visual (cámara).
- Invariantes: sin NaN/Infinity, `r ≥ 0`, conservación de `L`/`Ẽ` sin empuje, captura idempotente (evento 1×), sin entidades muertas residuales, paso determinista.
- Sabotajes bilaterales **solo en copia `tmp-sabotage/` dentro del repo** (restricción del usuario: prohibido salir de la carpeta del proyecto), borrada tras la prueba.
